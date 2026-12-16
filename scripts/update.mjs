// 가격 갱신: 키가 있는 곳만 조회. 실패한 품목은 이전 값을 유지.
import { readFile, writeFile, rename } from 'node:fs/promises';
import coupang from './providers/coupang.mjs';
import naver from './providers/naver.mjs';
import aliexpress from './providers/aliexpress.mjs';
import { sleep } from './lib/http.mjs';
import { addPoint, kstDay, pickOffer, rotate, stats } from './lib/core.mjs';

const at = p => new URL(`../${p}`, import.meta.url);
const read = async (p, fallback) => { try { return JSON.parse(await readFile(at(p), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; } };
const save = async (p, data) => { await writeFile(at(p + '.tmp'), JSON.stringify(data)); await rename(at(p + '.tmp'), at(p)); };

const providers = [coupang, naver, aliexpress].filter(p => p.enabled());
if (!providers.length) { console.log('API 키가 없어 건너뜁니다. 기존 데이터를 유지합니다.'); process.exit(0); }

const seeds = await read('data/seeds.json');
let db = await read('site/data/products.json', { mode: 'sample', items: [] });
let history = await read('site/data/history.json', {});
const state = await read('data/state.json', { cursor: {} });
if (db.mode !== 'live') { db = { mode: 'live', items: [] }; history = {}; }   // 첫 실데이터: 샘플 제거

const items = new Map(db.items.map(i => [i.id, i]));
const now = new Date().toISOString(), day = kstDay();
let okCount = 0, failCount = 0;

for (const provider of providers) {
  const { items: batch, next } = rotate(seeds, state.cursor[provider.id] ?? 0, provider.maxCalls);
  let fails = 0;
  for (const seed of batch) {
    try {
      const item = items.get(seed.id) ?? { id: seed.id, offers: {} };
      const prev = item.offers[provider.id];
      const offer = pickOffer(seed, await provider.search(seed.keyword), prev?.productId);
      okCount++; fails = 0;
      if (offer) {
        const key = `${seed.id}:${provider.id}`;
        if (prev && prev.productId !== offer.id) delete history[key];   // 다른 상품이면 새 이력
        history[key] = addPoint(history[key] ?? [], day, offer.price);
        item.offers[provider.id] = {
          productId: offer.id, title: offer.title, price: offer.price, originalPrice: offer.originalPrice,
          image: offer.image, url: offer.url, label: provider.label, affiliate: provider.affiliate,
          updatedAt: now, ...stats(history[key], offer.price, offer.originalPrice),
        };
        items.set(seed.id, item);
      }
    } catch (e) {
      failCount++;
      console.warn(`[${provider.id}] ${seed.id}: ${e.message}`);
      if (++fails >= 3) { console.warn(`[${provider.id}] 연속 실패로 중단`); break; }
    }
    await sleep(provider.delayMs);
  }
  state.cursor[provider.id] = next;
}

if (!okCount) { console.error('모든 조회가 실패했습니다. 데이터를 바꾸지 않습니다.'); process.exit(1); }
const bySeed = new Map(seeds.map(s => [s.id, s]));
db.items = [...items.values()].filter(i => bySeed.has(i.id))
  .map(i => ({ ...i, name: bySeed.get(i.id).keyword, category: bySeed.get(i.id).category }));
db.updatedAt = now;
if (db.items.length) {
  await save('site/data/products.json', db);
  await save('site/data/history.json', history);
}
await save('data/state.json', state);
console.log(`완료: 성공 ${okCount}, 실패 ${failCount}, 품목 ${db.items.length}`);
