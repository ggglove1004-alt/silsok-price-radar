// 가격 갱신: 키가 있는 곳만 조회. 한 곳이라도 전부 실패하면 저장 후 종료 코드 1.
import { readFile, writeFile, rename } from 'node:fs/promises';
import coupang from './providers/coupang.mjs';
import aliexpress from './providers/aliexpress.mjs';
import { sleep } from './lib/http.mjs';
import { STALE_DAYS, addPoint, kstDay, pickOffer, rotate, stats } from './lib/core.mjs';

const at = p => new URL(`../${p}`, import.meta.url);
const read = async (p, fallback) => { try { return JSON.parse(await readFile(at(p), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; } };
const save = async (p, data) => { await writeFile(at(p + '.tmp'), JSON.stringify(data)); await rename(at(p + '.tmp'), at(p)); };

const providers = [coupang, aliexpress].filter(p => p.enabled());
if (!providers.length) { console.log('API 키가 없어 건너뜁니다. 기존 데이터를 유지합니다.'); process.exit(0); }

const seeds = await read('data/seeds.json');
let db = await read('site/data/products.json', { mode: 'sample', items: [] });
let history = await read('site/data/history.json', {});
const state = await read('data/state.json', { cursor: {} });
if (db.mode !== 'live') { db = { mode: 'live', items: [] }; history = {}; }   // 첫 실데이터: 샘플 제거

const items = new Map(db.items.map(i => [i.id, i]));
const now = new Date().toISOString(), day = kstDay();
let found = 0;
const broken = [];

for (const provider of providers) {
  const cursor = state.cursor[provider.id] ?? 0;
  const batch = rotate(seeds, cursor, provider.maxCalls);
  let done = 0, ok = 0, got = 0, streak = 0;
  for (const seed of batch) {
    try {
      const item = items.get(seed.id) ?? { id: seed.id, offers: {} };
      const offer = pickOffer(seed, await provider.search(seed.keyword), item.offers[provider.id]?.productId);
      ok++; streak = 0;
      if (offer) {
        got++;
        const key = `${seed.id}:${provider.id}:${offer.id}`;   // 상품별 이력: 잠깐 바뀌어도 지우지 않는다
        history[key] = addPoint(history[key] ?? [], day, offer.price);
        item.offers[provider.id] = {
          productId: offer.id, title: offer.title, price: offer.price, originalPrice: offer.originalPrice,
          image: offer.image, url: offer.url, label: provider.label, affiliate: provider.affiliate,
          updatedAt: now, ...stats(history[key], offer.price, offer.originalPrice, day),
        };
        items.set(seed.id, item);
      }
    } catch (e) {
      console.warn(`[${provider.id}] ${seed.id}: ${e.message}`);
      if (++streak >= 3) { console.warn(`[${provider.id}] 연속 실패로 중단`); break; }
    }
    done++;
    await sleep(provider.delayMs);
  }
  // 중단했으면 실패한 품목부터 다시
  state.cursor[provider.id] = (cursor + done - (done < batch.length ? streak - 1 : 0)) % seeds.length;
  found += got;
  console.log(`[${provider.id}] 조회 성공 ${ok}/${batch.length}, 상품 ${got}`);
  if (!got) broken.push(provider.id);
}

const bySeed = new Map(seeds.map(s => [s.id, s]));
const limit = new Date(Date.now() - STALE_DAYS * 864e5).toISOString();
db.items = [...items.values()]
  .map(i => ({ ...i, offers: Object.fromEntries(Object.entries(i.offers).filter(([, o]) => o.updatedAt >= limit)) }))
  .filter(i => bySeed.has(i.id) && Object.keys(i.offers).length)
  .map(i => ({ ...i, name: bySeed.get(i.id).keyword, category: bySeed.get(i.id).category }));
db.updatedAt = now;
if (found) {   // 하나도 못 찾았으면 기존 데이터를 그대로 둔다
  await save('site/data/products.json', db);
  await save('site/data/history.json', history);
  await save('data/state.json', state);
}
if (broken.length) { console.error(`상품을 하나도 못 받은 곳: ${broken.join(', ')}`); process.exitCode = 1; }
