// 쿠팡 파트너스 OpenAPI (상품 검색). 응답의 productUrl 이 제휴 링크.
import { createHmac } from 'node:crypto';
import { getJson } from '../lib/http.mjs';

const HOST = 'https://api-gateway.coupang.com';
const PATH = '/v2/providers/affiliate_open_api/apis/openapi/products/search';

export function authorization(method, path, query, accessKey, secretKey, now = new Date()) {
  const signedDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '').slice(2); // yyMMddTHHmmssZ
  const signature = createHmac('sha256', secretKey).update(signedDate + method + path + query).digest('hex');
  return `CEA algorithm=HmacSHA256, access-key=${accessKey}, signed-date=${signedDate}, signature=${signature}`;
}

export default {
  id: 'coupang', label: '쿠팡', affiliate: true,
  maxCalls: Number(process.env.COUPANG_MAX_CALLS || 10), delayMs: 1500,
  enabled: () => !!(process.env.COUPANG_ACCESS_KEY && process.env.COUPANG_SECRET_KEY),
  async search(keyword) {
    const query = new URLSearchParams({ keyword, limit: '10' }).toString();
    const json = await getJson(`${HOST}${PATH}?${query}`, () => ({
      Authorization: authorization('GET', PATH, query, process.env.COUPANG_ACCESS_KEY, process.env.COUPANG_SECRET_KEY),
    }), 1);   // 호출 한도가 작아 재시도하지 않는다
    if (String(json.rCode) !== '0') throw new Error(`coupang rCode=${json.rCode}`);
    return (json.data?.productData ?? []).map(p => ({
      id: String(p.productId), title: p.productName, price: Number(p.productPrice),
      image: p.productImage, url: p.productUrl,
    }));
  },
};
