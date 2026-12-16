// 공통 로직: 상품 고르기, 가격 이력, 뱃지 계산 (외부 의존성 없음)
export const HISTORY_DAYS = 180;
export const MIN_DAYS_FOR_LOWEST = 7;

/** KST 기준 YYYY-MM-DD */
export const kstDay = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);

/** 지난번과 같은 상품(id)이 있으면 유지해야 가격 비교가 의미 있다. */
export function pickOffer(seed, offers, previousId) {
  const ok = offers.filter(o =>
    o.price > 0 && o.url?.startsWith('https://') &&
    (!seed.min || o.price >= seed.min) && (!seed.max || o.price <= seed.max) &&
    !(seed.exclude ?? []).some(w => o.title.includes(w)));
  return ok.find(o => o.id === previousId) ?? ok[0] ?? null;
}

/** 하루에 한 점. 같은 날 여러 번이면 그날 최저가. */
export function addPoint(points, day, price) {
  const rest = points.filter(p => p[0] !== day);
  const today = points.find(p => p[0] === day);
  rest.push([day, today ? Math.min(today[1], price) : price]);
  return rest.sort((a, b) => a[0].localeCompare(b[0])).slice(-HISTORY_DAYS);
}

export function stats(points, price, originalPrice) {
  const recent = points.slice(-30).map(p => p[1]);
  const min = Math.min(...recent, price), max = Math.max(...recent, price);
  const avg = Math.round(recent.reduce((s, v) => s + v, 0) / (recent.length || 1)) || price;
  const hasList = originalPrice > price;
  const base = hasList ? originalPrice : avg;
  return {
    min30: min, avg30: avg,
    isLowest: recent.length >= MIN_DAYS_FOR_LOWEST && price <= min && max > min,
    discountRate: base > price ? Math.round((1 - price / base) * 100) : 0,
    discountBasis: hasList ? 'list' : 'avg30',
  };
}

/** 호출 한도에 맞춰 시드를 돌아가며 처리한다. */
export function rotate(list, cursor, n) {
  const count = Math.min(n, list.length);
  const items = Array.from({ length: count }, (_, i) => list[(cursor + i) % list.length]);
  return { items, next: list.length ? (cursor + count) % list.length : 0 };
}
