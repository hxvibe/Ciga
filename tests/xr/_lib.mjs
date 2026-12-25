import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { server } from '../../tools/serve.mjs';
let pw; try { pw = await import('playwright'); } catch { pw = createRequire('/tmp/')('playwright'); }
export const { chromium } = pw.default ?? pw;
export const IWER = fileURLToPath(new URL('../../node_modules/iwer/build/iwer.min.js', import.meta.url));
export const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let base;
export async function url(path) {
  base ??= new Promise((r) => server.listen(0, '127.0.0.1', () => r(`http://localhost:${server.address().port}`)));
  return (await base) + path;
}
let failed = 0;
export function check(name, ok, detail = '') { console.log(`${ok ? 'ok' : 'NOT OK'} - ${name}${ok || detail === '' ? '' : ` (${detail})`}`); if (!ok) failed++; }
export function finish() { process.exit(failed ? 1 : 0); }
export const until = async (fn, ms = 8000) => { const end = Date.now() + ms; let v; while (!(v = await fn()) && Date.now() < end) await new Promise((r) => setTimeout(r, 60)); return v; };
