const $ = s => document.querySelector(s);
/** 텍스트는 textNode 로만 넣는다 (API 가 준 상품명을 HTML 로 해석하지 않음) */
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v);
  n.append(...kids.filter(Boolean));
  return n;
}
const won = v => v.toLocaleString('ko-KR') + '원';
const when = s => new Date(s).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const https = u => typeof u === 'string' && u.startsWith('https://');

let db = { items: [] }, history = {}, category = '전체', pushed = false;
const STALE_MS = 5 * 864e5;   // scripts/lib/core.mjs 의 STALE_DAYS 와 같게

// 대표 가격: 가장 싼 곳
const offers = item => Object.entries(item.offers).sort(([, a], [, b]) => a.price - b.price);
const best = item => offers(item)[0][1];

function thumb(o, name) {
  const fallback = () => el('div', { class: 'thumb', 'aria-hidden': 'true' }, '🛍️');
  if (!https(o.image)) return fallback();
  const img = el('img', { class: 'thumb', src: o.image, alt: name, loading: 'lazy', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => img.replaceWith(fallback()));
  return img;
}
const badges = o => el('div', {},
  o.isLowest && el('span', { class: 'badge low' }, '30일 최저가'),
  o.discountRate > 0 && el('span', { class: 'badge' }, `${o.discountBasis === 'list' ? '정가' : '평균'} 대비 ${o.discountRate}%↓`));

function render() {
  const cats = ['전체', ...new Set(db.items.map(i => i.category))];
  $('#chips').replaceChildren(...cats.map(c => el('button', { type: 'button', 'aria-pressed': String(c === category), onclick: () => { category = c; render(); $('#chips [aria-pressed=true]').focus(); } }, c)));
  const q = $('#q').value.trim().toLowerCase();
  const sorters = {
    discount: (a, b) => best(b).discountRate - best(a).discountRate,
    price: (a, b) => best(a).price - best(b).price,
    recent: (a, b) => best(b).updatedAt.localeCompare(best(a).updatedAt),
  };
  const list = db.items
    .filter(i => category === '전체' || i.category === category)
    .filter(i => !q || (i.name + best(i).title).toLowerCase().includes(q))
    .sort(sorters[$('#sort').value]);
  $('#grid').replaceChildren(...list.map(item => {
    const o = best(item);
    return el('li', {}, el('button', { type: 'button', class: 'card', onclick: () => { pushed = true; location.hash = item.id; } },
      thumb(o, item.name), badges(o), el('span', { class: 'title' }, o.title), el('span', { class: 'price' }, won(o.price)),
      el('span', { class: 'muted' }, `${o.label} · ${when(o.updatedAt)}`)));
  }));
  if (!list.length) $('#grid').replaceChildren(el('li', { class: 'muted' }, '표시할 상품이 없습니다.'));
}

function chart(points) {
  if (points.length < 2) return el('p', { class: 'muted' }, '가격 이력이 2일 이상 쌓이면 그래프가 나옵니다.');
  const s = (tag, a, text) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in a) n.setAttribute(k, a[k]);
    if (text) n.textContent = text;
    return n;
  };
  const prices = points.map(p => p[1]), min = Math.min(...prices), max = Math.max(...prices);
  const x = i => 10 + i * 300 / (points.length - 1);
  const y = v => max === min ? 70 : 25 + (max - v) * 90 / (max - min);
  const low = prices.lastIndexOf(min);
  const svg = s('svg', { viewBox: '0 0 320 150', role: 'img', 'aria-label': `가격 추이, 최저 ${won(min)}, 최고 ${won(max)}` });
  svg.append(
    s('polyline', { points: points.map((p, i) => `${x(i)},${y(p[1])}`).join(' '), fill: 'none', stroke: '#ff6b57', 'stroke-width': 2 }),
    s('circle', { cx: x(low), cy: y(min), r: 4, fill: '#c93a27' }),
    s('text', { x: Math.min(Math.max(x(low), 45), 275), y: y(min) + 16, 'text-anchor': 'middle', 'font-size': 11, fill: '#c93a27' }, `최저 ${won(min)}`),
    s('text', { x: 10, y: 14, 'font-size': 11, fill: '#666' }, `최고 ${won(max)}`),
    s('text', { x: 10, y: 146, 'font-size': 10, fill: '#666' }, points[0][0]),
    s('text', { x: 310, y: 146, 'font-size': 10, fill: '#666', 'text-anchor': 'end' }, points.at(-1)[0]));
  return svg;
}

function route() {
  const d = $('#detail'), item = db.items.find(i => i.id === location.hash.slice(1));
  if (!item) { if (d.open) d.close(); return; }
  const sections = offers(item).map(([pid, o]) => el('section', { class: 'offer' },
    el('h3', {}, `${o.label} · ${won(o.price)}`), el('p', { class: 'title' }, o.title), badges(o), chart(history[`${item.id}:${pid}:${o.productId}`] ?? []),
    el('div', { class: 'summary' }, ...[['현재가', o.price], ['30일 최저', o.min30], ['30일 평균', o.avg30]].map(([k, v]) => el('div', {}, el('div', { class: 'muted' }, k), el('b', {}, won(v))))),
    el('p', { class: 'muted' }, `${when(o.updatedAt)} 갱신 시점 기준이며 실제 가격과 다를 수 있습니다.`),
    db.mode === 'sample' ? el('p', { class: 'muted' }, '샘플 상품이라 구매 링크가 없습니다.') : https(o.url) && el('a', { class: 'buy', href: o.url, target: '_blank', rel: o.affiliate ? 'sponsored noopener noreferrer' : 'noopener noreferrer' },
      o.affiliate ? `${o.label}에서 구매하기 (제휴 링크)` : `${o.label}에서 가격 보기`)));
  d.replaceChildren(el('p', { class: 'disclosure' }, document.querySelector('header .disclosure').textContent), el('button', { type: 'button', class: 'close', 'aria-label': '닫기', onclick: () => d.close() }, '✕'), el('h2', {}, item.name), ...sections);
  if (!d.open) d.showModal();
}

$('#detail').addEventListener('close', () => {
  if (!location.hash) return;   // 뒤로가기로 닫힌 경우
  if (pushed) window.history.back(); else window.history.replaceState(null, '', location.pathname + location.search);
  pushed = false;
});
addEventListener('hashchange', route);
$('#q').addEventListener('input', render);
$('#sort').addEventListener('change', render);

try {
  const get = async p => { const r = await fetch(p); if (!r.ok) throw new Error(r.status); return r.json(); };
  [db, history] = await Promise.all([get('data/products.json'), get('data/history.json')]);
  if (db.mode === 'live') db.items = db.items
    .map(i => ({ ...i, offers: Object.fromEntries(Object.entries(i.offers).filter(([, o]) => Date.now() - Date.parse(o.updatedAt) < STALE_MS)) }))
    .filter(i => Object.keys(i.offers).length);
  if (db.mode === 'sample') { $('#notice').hidden = false; $('#notice').textContent = '지금 보이는 상품과 가격은 화면 확인용 샘플입니다. 실제 판매 가격이 아닙니다.'; }
  $('#updated').textContent = `마지막 갱신 ${when(db.updatedAt)}`;
  render(); route();
} catch {
  $('#grid').replaceChildren(el('li', {}, '데이터를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.'));
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
