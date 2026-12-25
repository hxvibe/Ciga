// 개발용 정적 서버: node tools/serve.mjs [포트]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary' };
export const server = http.createServer(async (req, res) => {
  try {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); const f = join(root, p.endsWith('/') ? p + 'index.html' : p);
    const body = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('not found'); }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) { const port = +process.argv[2] || 8080; server.listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`)); }
