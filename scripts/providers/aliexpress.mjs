// 알리익스프레스 어필리에이트 OpenAPI (aliexpress.affiliate.product.query)
import { createHmac } from 'node:crypto';
import { getJson } from '../lib/http.mjs';

export function sign(params, secret) {
  const base = Object.keys(params).sort().map(k => k + params[k]).join('');
  return createHmac('sha256', secret).update(base).digest('hex').toUpperCase();
}

export default {
  id: 'aliexpress', label: '알리', affiliate: true,
  maxCalls: Number(process.env.ALIEXPRESS_MAX_CALLS || 120), delayMs: 500,
  enabled: () => !!(process.env.ALIEXPRESS_APP_KEY && process.env.ALIEXPRESS_APP_SECRET),
  async search(keyword) {
    const params = {
      method: 'aliexpress.affiliate.product.query', app_key: process.env.ALIEXPRESS_APP_KEY,
      sign_method: 'sha256', timestamp: String(Date.now()), keywords: keyword,
      target_currency: 'KRW', target_language: 'KO', ship_to_country: 'KR', page_size: '10',
    };
    if (process.env.ALIEXPRESS_TRACKING_ID) params.tracking_id = process.env.ALIEXPRESS_TRACKING_ID;
    params.sign = sign(params, process.env.ALIEXPRESS_APP_SECRET);
    const json = await getJson(`https://api-sg.aliexpress.com/sync?${new URLSearchParams(params)}`);
    const resp = json.aliexpress_affiliate_product_query_response?.resp_result;
    if (!resp || Number(resp.resp_code) !== 200) throw new Error(`aliexpress resp_code=${resp?.resp_code ?? json.error_response?.code}`);
    return (resp.result?.products?.product ?? []).map(p => ({
      id: String(p.product_id), title: p.product_title,
      price: Math.round(Number(p.target_sale_price)),
      originalPrice: Math.round(Number(p.target_original_price)) || undefined,
      image: p.product_main_image_url, url: p.promotion_link,
    }));
  },
};
