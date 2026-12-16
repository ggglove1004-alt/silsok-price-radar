// 화면 확인용 가짜 데이터. 실데이터(live)가 있으면 덮어쓰지 않는다.
import { readFile, writeFile } from 'node:fs/promises';
import { addPoint, kstDay, stats } from './lib/core.mjs';
const at = p => new URL(p, import.meta.url);
const current = await readFile(at('../site/data/products.json'), 'utf8').then(JSON.parse, () => null);
if (current?.mode === 'live') { console.error('실데이터가 있어 중단합니다.'); process.exit(1); }

const seeds = JSON.parse(await readFile(at('../data/seeds.json'), 'utf8'));
const picks = ['life', 'car', 'it', 'gadget'].flatMap(c => seeds.filter(s => s.id.startsWith(c + '-')).slice(0, 6));
const history = {}, now = new Date();
let n = 7;
const rand = () => (n = (n * 48271) % 2147483647) / 2147483647;   // 실행마다 같은 값

const items = picks.map((seed, i) => {
  const [pid, label] = [['coupang', '쿠팡'], ['aliexpress', '알리'], ['naver', '네이버']][i % 3];
  const base = Math.round((5000 + rand() * 25000) / 100) * 100;
  const key = `${seed.id}:${pid}`;
  let points = [], price = base;
  for (let d = 29; d >= 0; d--) {
    price = Math.round(base * (0.88 + rand() * 0.24) / 100) * 100;
    if (d === 0 && i % 4 === 0) price = Math.round(base * 0.8 / 100) * 100;   // 일부는 오늘이 최저가
    points = addPoint(points, kstDay(new Date(now - d * 864e5)), price);
  }
  history[key] = points;
  const originalPrice = i % 3 === 1 ? Math.round(base * 1.35 / 100) * 100 : undefined;
  return {
    id: seed.id, name: seed.keyword, category: seed.category,
    offers: { [pid]: {
      productId: `sample-${i}`, title: `[샘플] ${seed.keyword}`, price, originalPrice, image: '',
      url: `https://example.com/sample/${seed.id}`, label, affiliate: pid !== 'naver',
      updatedAt: now.toISOString(), ...stats(points, price, originalPrice),
    } },
  };
});
await writeFile(at('../site/data/products.json'), JSON.stringify({ mode: 'sample', updatedAt: now.toISOString(), items }));
await writeFile(at('../site/data/history.json'), JSON.stringify(history));
console.log(`샘플 ${items.length}개`);
