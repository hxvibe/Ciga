import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, IWER, GL, url, check, finish, until } from './_lib.mjs';

// 가짜 마이크: 조용 3s, 불기 2.6s, 조용 1s, "훅" 세 번, 조용 3s, "후-" 1s, 조용 1s, "훅" 0.12s, 조용 (화면의 안내 순서와 맞춤)
const R = 48000, plan = [[3, 0], [2.6, .25], [1.2, 0], [.15, .25], [.6, 0], [.15, .25], [.6, 0], [.15, .25], [3.6, 0], [1, .25], [1, 0], [.3, .25], [9, 0]];
const pcm = Buffer.alloc(44 + plan.reduce((n, [s]) => n + Math.round(s * R), 0) * 2);
pcm.write('RIFF', 0); pcm.writeUInt32LE(pcm.length - 8, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
pcm.writeUInt32LE(R, 24); pcm.writeUInt32LE(R * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(pcm.length - 44, 40);
let o = 44; for (const [s, a] of plan) for (let i = Math.round(s * R); i--; o += 2) pcm.writeInt16LE(Math.round((Math.random() * 2 - 1) * (a + .002) * 32767), o);
const wav = join(mkdtempSync(join(tmpdir(), 'ciga-')), 'breath.wav'); writeFileSync(wav, pcm);

const spy = () => {
  const md = navigator.mediaDevices, real = md.getUserMedia.bind(md); window.__asked = [];
  md.getUserMedia = async (c) => { window.__asked.push(c); const s = await real(c); window.__stream = s; return s; };
};

async function granted() {
  const b = await chromium.launch({ args: [...GL, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`, '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 760 } }); const errors = []; p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript({ path: IWER });
  await p.addInitScript(() => { const d = new IWER.XRDevice(IWER.metaQuest3); d.installRuntime({ forceInstall: true }); });
  await p.addInitScript(spy);
  await p.goto(await url('/breath-test.html'));
  check('시작 전에는 마이크를 요청하지 않는다', (await p.evaluate(() => __asked.length)) === 0);
  await p.click('#start');
  const c = await until(() => p.evaluate(() => __asked[0]?.audio));
  check('소리를 가공하는 기능을 모두 끈다', c && c.echoCancellation === false && c.noiseSuppression === false && c.autoGainControl === false, JSON.stringify(c));
  check('소리가 들어오면 세기가 0보다 커진다', await until(() => p.evaluate(() => +document.querySelector('#level').value > 0)));
  check('감도 맞추기가 끝나고 시험이 시작된다', await until(() => p.evaluate(() => document.body.dataset.phase === 'test'), 14000), await p.textContent('#state'));
  await p.click('#vr');
  check('VR 안에서 화면이 갱신된다', await until(() => p.evaluate(() => __breath.xrFrames > 5)));
  check('VR 안에서 "후-"를 한 번 센다', await until(() => p.evaluate(() => __breath.long === 1)), await p.evaluate(() => JSON.stringify(__breath)));
  check('VR 안에서 "훅"을 한 번 센다', await until(() => p.evaluate(() => __breath.short === 1)), await p.evaluate(() => JSON.stringify(__breath)));
  check('더 세지 않는다', (await p.evaluate(() => [__breath.long, __breath.short].join())) === '1,1', await p.evaluate(() => JSON.stringify(__breath)));
  await p.evaluate(() => __stream.getAudioTracks()[0].dispatchEvent(new Event('ended')));
  check('마이크가 끊기면 알려준다', (await p.textContent('#state')).includes('마이크가 끊겼어요'));
  await p.evaluate(() => __breath.endXR()); await p.waitForTimeout(400);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  check('오류가 없다', !errors.length, errors.join('; '));
  await b.close();
}
async function denied() {
  const b = await chromium.launch({ args: GL }); const p = await b.newPage(); p.setDefaultTimeout(8000);
  await p.goto(await url('/breath-test.html')); await p.click('#start');
  check('거절해도 시작할 수 있다고 알려준다', await until(() => p.evaluate(() => document.querySelector('#state').textContent.includes('마이크 없이도 시작할 수 있어요'))), await p.textContent('#state'));
  await b.close();
}
await Promise.all([granted(), denied()]);
finish();
