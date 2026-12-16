// 공통 로직: 상품 고르기, 가격 이력, 뱃지 계산 (외부 의존성 없음)
export const HISTORY_DAYS = 180;
export const MIN_DAYS_FOR_LOWEST = 7;
export const STALE_DAYS = 5;   // 이보다 오래 갱신 안 된 가격은 버린다 (app.js 도 같은 값)

/** KST 기준 YYYY-MM-DD */
export const kstDay = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const daysBefore = (day, n) => new Date(Date.parse(day) - n * 864e5).toISOString().slice(0, 10);

/** 지난번 상품(id)이 검색에 있으면 가격대를 벗어나도 유지해야 가격 비교가 의미 있다. */
export function pickOffer(seed, offers, previousId) {
  const usable = offers.filter(o => o.price > 0 && o.url?.startsWith('https://'));
  return usable.find(o => o.id === previousId) ?? usable.find(o =>
    (!seed.min || o.price >= seed.min) && (!seed.max || o.price <= seed.max) &&
    !(seed.exclude ?? []).some(w => o.title.includes(w))) ?? null;
}

/** 하루에 한 점. 같은 날 여러 번이면 그날 최저가. */
export function addPoint(points, day, price) {
  const rest = points.filter(p => p[0] !== day && p[0] > daysBefore(day, HISTORY_DAYS));
  const today = points.find(p => p[0] === day);
  rest.push([day, today ? Math.min(today[1], price) : price]);
  return rest.sort((a, b) => a[0].localeCompare(b[0]));
}

/** 30일 통계는 점 개수가 아니라 날짜로 자른다. */
export function stats(points, price, originalPrice, today = kstDay()) {
  const recent = points.filter(p => p[0] > daysBefore(today, 30));
  const values = recent.map(p => p[1]);
  const min = Math.min(...values, price), max = Math.max(...values, price);
  const avg = Math.round(values.reduce((s, v) => s + v, 0) / (values.length || 1)) || price;
  const longEnough = values.length >= 3 && recent[0][0] <= daysBefore(today, MIN_DAYS_FOR_LOWEST - 1);
  const hasList = originalPrice > price;
  const base = hasList ? originalPrice : avg;
  return {
    min30: min, avg30: avg,
    isLowest: longEnough && price <= min && max > min,
    discountRate: base > price ? Math.round((1 - price / base) * 100) : 0,
    discountBasis: hasList ? 'list' : 'avg30',
  };
}

/** 호출 한도에 맞춰 시드를 돌아가며 처리한다. */
export function rotate(list, cursor, n) {
  const count = Math.min(n, list.length);
  return Array.from({ length: count }, (_, i) => list[(cursor + i) % list.length]);
}
