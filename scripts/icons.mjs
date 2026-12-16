// 아이콘 PNG 생성 (코랄 바탕 + 장바구니 + 번개). 채널 로고가 있으면 교체.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFile } from 'node:fs/promises';
const inside = (x, y, poly) => poly.reduce((c, [x1, y1], i) => {
  const [x2, y2] = poly[(i + 1) % poly.length];
  return (y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1 ? !c : c;
}, false);
const basket = [[.24, .42], [.76, .42], [.69, .70], [.31, .70]];
const handle = [[.18, .28], [.29, .28], [.35, .42], [.29, .42], [.25, .33], [.18, .33]];
const bolt = [[.54, .44], [.43, .58], [.50, .58], [.46, .68], [.58, .53], [.51, .53]];
const wheel = (x, y) => [.38, .62].some(cx => (x - cx) ** 2 + (y - .77) ** 2 < .045 ** 2);
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]), head = Buffer.alloc(4), tail = Buffer.alloc(4);
  head.writeUInt32BE(data.length); tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
};
for (const size of [180, 192, 512]) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5) / size, y = (j + .5) / size;
    const white = !inside(x, y, bolt) && (inside(x, y, basket) || inside(x, y, handle) || wheel(x, y));
    raw.set(white ? [255, 255, 255] : [255, 107, 87], j * (size * 3 + 1) + 1 + i * 3);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  await writeFile(new URL(`../site/icons/icon-${size}.png`, import.meta.url), Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
console.log('아이콘 3개');
