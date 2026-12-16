import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const mock = `globalThis.fetch = async url => {
  if (url.includes('coupang')) return { ok: false, status: 401 };
  return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 200,
    result: { products: { product: [{ product_id: 3, product_title: '알리', target_sale_price: '7700', promotion_link: 'https://example.com/a' }] } } } } }) };
};`;

test('한 곳이 실패해도 다른 곳은 저장하고 종료 코드 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'radar-'));
  try {
    for (const p of ['scripts', 'data', 'site', 'package.json']) cpSync(join(root, p), join(dir, p), { recursive: true });
    writeFileSync(join(dir, 'mock.mjs'), mock);
    const keys = Object.fromEntries(['COUPANG_ACCESS_KEY', 'COUPANG_SECRET_KEY', 'ALIEXPRESS_APP_KEY', 'ALIEXPRESS_APP_SECRET', 'ALIEXPRESS_TRACKING_ID'].map(k => [k, 'x']));
    const r = spawnSync(process.execPath, ['--import', pathToFileURL(join(dir, 'mock.mjs')).href, join(dir, 'scripts/update.mjs')],
      { env: { ...process.env, ...keys, ALIEXPRESS_MAX_CALLS: '2' }, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stderr);
    const db = JSON.parse(readFileSync(join(dir, 'site/data/products.json'), 'utf8'));
    assert.equal(db.mode, 'live');
    assert.equal(db.items.length, 2);
    assert.equal(JSON.parse(readFileSync(join(dir, 'data/state.json'), 'utf8')).cursor.coupang, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
