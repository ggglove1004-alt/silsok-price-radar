// 네이버 쇼핑 검색 오픈API. 제휴 링크가 아니므로 가격 참고용.
import { getJson } from '../lib/http.mjs';

const clean = s => s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export default {
  id: 'naver', label: '네이버', affiliate: false,
  maxCalls: Number(process.env.NAVER_MAX_CALLS || 300), delayMs: 150,
  enabled: () => !!(process.env.NAVER_CLIENT_ID && process.env.NAVER_CLIENT_SECRET),
  async search(keyword) {
    const q = new URLSearchParams({ query: keyword, display: '20', sort: 'sim', exclude: 'used:rental:cbshop' });
    const json = await getJson(`https://openapi.naver.com/v1/search/shop.json?${q}`, () => ({
      'X-Naver-Client-Id': process.env.NAVER_CLIENT_ID,
      'X-Naver-Client-Secret': process.env.NAVER_CLIENT_SECRET,
    }));
    return (json.items ?? []).map(p => ({
      id: String(p.productId), title: clean(p.title), price: Number(p.lprice),
      image: p.image, url: p.link,
    }));
  },
};
