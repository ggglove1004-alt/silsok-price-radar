import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { addPoint, pickOffer, rotate, stats } from '../scripts/lib/core.mjs';
import { authorization } from '../scripts/providers/coupang.mjs';

const offer = (id, price, title = '상품') => ({ id, price, title, url: 'https://example.com/' + id });

test('같은 상품을 계속 추적하고 범위 밖·제외어는 뺀다', () => {
  const seed = { min: 1000, max: 9000, exclude: ['중고'] };
  const list = [offer('a', 500), offer('b', 3000, '중고 상품'), offer('c', 5000), offer('d', 4000)];
  assert.equal(pickOffer(seed, list).id, 'c');
  assert.equal(pickOffer(seed, list, 'd').id, 'd');
  assert.equal(pickOffer(seed, [offer('a', 500)]), null);
});
test('하루 한 점, 그날 최저가', () => {
  assert.deepEqual(addPoint(addPoint([], '2026-12-16', 100), '2026-12-16', 120), [['2026-12-16', 100]]);
});
test('최저가 뱃지는 7일 이상 쌓이고 변동이 있을 때만', () => {
  const days = p => p.map((v, i) => [`2026-12-0${i + 1}`, v]);
  assert.equal(stats(days([100, 90]), 90).isLowest, false);
  assert.equal(stats(days([100, 100, 100, 100, 100, 100, 100]), 100).isLowest, false);
  assert.equal(stats(days([100, 100, 100, 100, 100, 100, 80]), 80).isLowest, true);
  assert.equal(stats([], 80, 100).discountRate, 20);
});
test('호출 한도 순환', () => {
  assert.deepEqual(rotate([1, 2, 3], 2, 2), [3, 1]);
});
test('쿠팡 서명 형식', () => {
  const h = authorization('GET', '/p', 'q=1', 'AK', 'SK', new Date('2026-12-16T01:02:03.456Z'));
  const sig = createHmac('sha256', 'SK').update('261216T010203ZGET/pq=1').digest('hex');
  assert.equal(h, `CEA algorithm=HmacSHA256, access-key=AK, signed-date=261216T010203Z, signature=${sig}`);
});

test('이전 상품은 가격대를 벗어나도 유지', () => {
  assert.equal(pickOffer({ max: 100 }, [offer('a', 50), offer('b', 500)], 'b').id, 'b');
});
test('30일은 날짜로 자르고, 점 7개라도 하루치면 최저가 아님', () => {
  const old = [['2026-10-01', 10], ['2026-12-01', 100], ['2026-12-10', 100], ['2026-12-16', 90]];
  const s = stats(old, 90, undefined, '2026-12-16');
  assert.equal(s.min30, 90);
  assert.equal(s.isLowest, true);
  assert.equal(stats([['2026-12-16', 90]], 90, 100, '2026-12-16').isLowest, false);
});
