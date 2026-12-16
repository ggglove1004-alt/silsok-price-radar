// 로컬 미리보기: node scripts/serve.mjs → http://localhost:4173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, sep } from 'node:path';
const dir = fileURLToPath(new URL('../site', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const target = join(dir, url === '/' ? 'index.html' : url);
    if (!target.startsWith(dir + sep)) return res.writeHead(403).end();
    const body = await readFile(target);
    res.writeHead(200, { 'Content-Type': types[extname(target)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end('not found'); }
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
