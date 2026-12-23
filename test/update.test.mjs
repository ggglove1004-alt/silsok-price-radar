import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { kstDay } from '../scripts/lib/core.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const seeds = ['a', 'b', 'c'].map(id => ({
  id, keyword: '시험 상품 ' + id, category: '시험', min: 1000, max: 20000,
}));
const mock = `globalThis.fetch = async url => {
  const host = new URL(url).hostname;
  if (host === 'api-gateway.coupang.com') return { ok: false, status: 401 };
  if (host !== 'api-sg.aliexpress.com') throw new Error('Unexpected test host');
  if (process.env.RADAR_TEST_ALI_FAIL === '1') return { ok: false, status: 401 };
  return { ok: true, status: 200, json: async () => ({
    aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 200,
      result: { products: { product: [{ product_id: 3, product_title: '알리', target_sale_price: '7700', promotion_link: 'https://example.com/a' }] } }
    } }
  }) };
};`;

const productsPath = 'site/data/products.json';
const historyPath = 'site/data/history.json';
const statePath = 'data/state.json';
const read = (dir, path) => JSON.parse(readFileSync(join(dir, path), 'utf8'));
const write = (dir, path, value) => writeFileSync(join(dir, path), JSON.stringify(value));

// Copy executable code only. Every test owns its own seeds, prices, history and cursor.
function fixture(t, { db = { mode: 'sample', items: [] }, history = {}, state = { cursor: {} } } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'radar-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const p of ['scripts', 'package.json']) cpSync(join(root, p), join(dir, p), { recursive: true });
  mkdirSync(join(dir, 'data'));
  mkdirSync(join(dir, 'site', 'data'), { recursive: true });
  write(dir, 'data/seeds.json', seeds);
  write(dir, productsPath, db);
  write(dir, historyPath, history);
  write(dir, statePath, state);
  writeFileSync(join(dir, 'mock.mjs'), mock);
  return dir;
}

function update(dir, { aliFail = false } = {}) {
  const keys = Object.fromEntries(['COUPANG_ACCESS_KEY', 'COUPANG_SECRET_KEY', 'ALIEXPRESS_APP_KEY', 'ALIEXPRESS_APP_SECRET', 'ALIEXPRESS_TRACKING_ID'].map(k => [k, 'test-only']));
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(join(dir, 'mock.mjs')).href, join(dir, 'scripts/update.mjs')], {
    env: { ...process.env, ...keys, COUPANG_MAX_CALLS: '3', ALIEXPRESS_MAX_CALLS: '2', RADAR_TEST_ALI_FAIL: aliFail ? '1' : '0' },
    encoding: 'utf8', timeout: 30000,
  });
  assert.ifError(r.error);
  assert.equal(r.signal, null);
  assert.equal(r.status, 1, r.stderr);
  return r;
}

function verifyAli(dir, db) {
  const history = read(dir, historyPath);
  for (const id of ['a', 'b']) {
    const offer = db.items.find(i => i.id === id).offers.aliexpress;
    assert.equal(offer.productId, '3');
    assert.equal(offer.price, 7700);
    assert.equal(offer.url, 'https://example.com/a');
    assert.deepEqual(history[id + ':aliexpress:3'], [[kstDay(new Date(offer.updatedAt)), 7700]]);
  }
}

test('한 곳이 실패해도 다른 곳은 저장하고 종료 코드 1', t => {
  const dir = fixture(t, {
    db: { mode: 'sample', items: [{ id: 'sample-only', offers: {} }] },
    history: { 'sample-only': [['2020-01-01', 1]] },
  });
  update(dir);
  const db = read(dir, productsPath);
  assert.equal(db.mode, 'live');
  assert.equal(db.items.length, 2);
  assert.deepEqual(db.items.map(i => i.id).sort(), ['a', 'b']);
  verifyAli(dir, db);
  assert.equal(read(dir, historyPath)['sample-only'], undefined);
  assert.deepEqual(read(dir, statePath).cursor, { coupang: 0, aliexpress: 2 });
});

function liveFixture() {
  const now = new Date();
  const yesterday = kstDay(new Date(now.getTime() - 864e5));
  const offer = (id, price) => ({
    productId: id, title: '쿠팡 시험 상품', price, url: 'https://example.com/' + id,
    updatedAt: now.toISOString(), label: '쿠팡', affiliate: true,
  });
  const items = [
    { id: 'a', offers: { coupang: offer('old-a', 12300) } },
    { id: 'c', offers: { coupang: offer('old-c', 18000) } },
  ];
  return {
    db: { mode: 'live', updatedAt: now.toISOString(), items },
    history: { 'a:coupang:old-a': [[yesterday, 12300]], 'c:coupang:old-c': [[yesterday, 18000]] },
    state: { cursor: { coupang: 1, aliexpress: 0 } },
  };
}

test('부분 실패 시 기존 live 상품·가격 이력과 실패 cursor를 보존한다', t => {
  const before = liveFixture();
  const dir = fixture(t, before);
  update(dir);
  const db = read(dir, productsPath);
  assert.equal(db.mode, 'live');
  assert.deepEqual(db.items.map(i => i.id).sort(), ['a', 'b', 'c']);
  for (const i of before.db.items) {
    assert.deepEqual(db.items.find(x => x.id === i.id).offers.coupang, i.offers.coupang);
  }
  const history = read(dir, historyPath);
  for (const [key, points] of Object.entries(before.history)) assert.deepEqual(history[key], points);
  verifyAli(dir, db);
  assert.deepEqual(read(dir, statePath).cursor, { coupang: 1, aliexpress: 2 });
});

test('모든 제공처 실패 시 기존 상품·이력·cursor 파일을 그대로 유지한다', t => {
  const dir = fixture(t, liveFixture());
  const paths = [productsPath, historyPath, statePath];
  const before = paths.map(p => readFileSync(join(dir, p), 'utf8'));
  update(dir, { aliFail: true });
  assert.deepEqual(paths.map(p => readFileSync(join(dir, p), 'utf8')), before);
});
