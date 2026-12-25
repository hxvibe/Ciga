// tests/xr/*.mjs 를 각각 별도 프로세스로, 동시에 최대 3개씩 실행한다. (_로 시작하는 파일은 보조 모듈)
import { readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../tests/xr/', import.meta.url));
const only = process.argv.slice(2);
const queue = readdirSync(dir).filter((f) => f.endsWith('.mjs') && !f.startsWith('_') && (!only.length || only.some((o) => f.includes(o))));
if (!queue.length) { console.error('실행할 시험이 없습니다'); process.exit(1); }
const total = queue.length; let bad = 0;
const run = (f) => new Promise((done) => {
  let out = ''; const p = spawn(process.execPath, [dir + f], { timeout: 60000 });
  p.stdout.on('data', (d) => out += d); p.stderr.on('data', (d) => out += d);
  p.on('close', (code, sig) => { if (code !== 0) bad++; console.log(`${code === 0 ? 'PASS' : 'FAIL'} ${f}${sig ? ` (${sig})` : ''}\n${out.trimEnd().replace(/^/gm, '  ')}`); done(); });
});
await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) await run(queue.shift()); }));
console.log(`${total - bad}/${total} 통과`);
process.exit(bad ? 1 : 0);
