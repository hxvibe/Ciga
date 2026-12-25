// 실기기 날숨 시험 화면
import * as THREE from '../vendor/three.js';
import { calibrate, BreathDetector, PULSE_MAX } from './breath.js';
import { openMic } from './mic.js';

const $ = (id) => document.getElementById(id);
const stats = window.__breath = { long: 0, short: 0, recent: [], xrFrames: 0, endXR: () => renderer?.xr.getSession()?.end() };
const STEPS = [
  { phase: 'quiet', sec: 2, text: '조용히 계세요. 주변 소리를 재고 있어요.' },
  { phase: 'ready', sec: 1.2, text: '곧 "후-" 하고 부세요.' },
  { phase: 'blow', sec: 2, text: '지금! 담배 연기를 내뿜듯 "후-"' },
  { phase: 'rest', sec: .8, text: '좋아요. 잠깐 멈추세요.' },
];
let ctx, mic, det, step = -1, t = 0, quiet = [], blow = [], last = 0, renderer, panel;

const state = (s) => { $('state').textContent = s; };
const setPhase = (p) => { document.body.dataset.phase = p; };

function begin() { step = 0; t = 0; quiet = []; blow = []; det = null; setPhase(STEPS[0].phase); state(STEPS[0].text); }

async function start() {
  $('start').disabled = true;
  try {
    if (!mic) {
      ctx ??= new AudioContext(); await ctx.resume();
      mic = await openMic(ctx);
      mic.onlost = () => { mic = null; det = null; step = -1; setPhase('lost'); state('마이크가 끊겼어요. 다시 시작을 눌러 주세요.'); $('start').disabled = false; $('start').textContent = '다시 시작'; };
    }
    begin();
  } catch (e) {
    console.warn(e.name || e); setPhase('nomic');
    state(window.isSecureContext ? '마이크를 쓸 수 없어요. 게임은 마이크 없이도 시작할 수 있어요.' : 'https 주소로 열어야 마이크를 쓸 수 있어요. 게임은 마이크 없이도 시작할 수 있어요.');
    $('start').disabled = false;
  }
}

function showCounts() {
  $('long').textContent = stats.long; $('short').textContent = stats.short;
  $('recent').textContent = stats.recent.length ? stats.recent.map((r) => `${r.ms}ms·${r.peak}%`).join('   ') : '아직 없음';
}

function tick(time) {
  const dt = Math.min(.1, Math.max(.001, (time - last) / 1000)); last = time;
  if (renderer?.xr.isPresenting) stats.xrFrames++;
  const level = mic ? mic.level() : 0; $('level').value = Math.min(1, Math.sqrt(level) * 1.6);
  if (mic && step >= 0) {
    const s = STEPS[step]; t += dt;
    if (s.phase === 'quiet' && t > .3) quiet.push(level);
    if (s.phase === 'blow' && t > .4) blow.push(level);
    if (t >= s.sec) {
      t = 0; step++;
      if (step < STEPS.length) { setPhase(STEPS[step].phase); state(STEPS[step].text); } else {
        step = -1; const cal = calibrate(quiet, blow); $('start').disabled = false; $('start').textContent = '감도 다시 맞추기';
        if (cal.ok) { det = new BreathDetector(cal); setPhase('test'); state('준비됐어요. "후-"와 "훅"을 해 보세요.'); $('reset').disabled = false; } else { setPhase('unclear'); state('숨소리와 주변 소리가 구분되지 않아요. 더 조용한 곳에서 다시 맞춰 주세요.'); }
      }
    }
  } else if (mic && det) {
    const r = det.push(level, dt);
    if (r.ended) {
      const short = r.ended.duration <= PULSE_MAX; stats[short ? 'short' : 'long']++;
      stats.recent = [{ ms: Math.round(r.ended.duration * 1000), peak: Math.round(r.ended.peak * 100) }, ...stats.recent].slice(0, 10);
      state(short ? '"훅" 짧은 숨' : '"후-" 긴 숨'); showCounts();
    } else if (r.blowing) state('숨을 내쉬는 중…');
  }
  if (renderer) { drawPanel(level); renderer.render(panel.scene, panel.camera); }
}

function drawPanel(level) {
  const g = panel.g; g.fillStyle = '#14100d'; g.fillRect(0, 0, 1024, 640);
  g.fillStyle = '#ffb964'; g.font = '700 46px "Noto Sans KR",sans-serif'; g.fillText($('state').textContent, 50, 100, 924);
  g.fillStyle = '#3a2d22'; g.fillRect(50, 150, 924, 40); g.fillStyle = '#e59a3c'; g.fillRect(50, 150, 924 * Math.min(1, Math.sqrt(level) * 1.6), 40);
  g.fillStyle = '#f7ecd9'; g.font = '700 60px "Noto Sans KR",sans-serif'; g.fillText(`후- ${stats.long}번`, 50, 300); g.fillText(`훅 ${stats.short}번`, 540, 300);
  g.font = '500 34px "Noto Sans KR",sans-serif'; g.fillText('최근: ' + (stats.recent.map((r) => r.ms + 'ms').join('  ') || '아직 없음'), 50, 400, 924);
  g.fillStyle = '#b8a48c'; g.fillText('엄지와 검지를 붙이거나 트리거를 당기면 횟수를 지워요.', 50, 500, 924);
  panel.tex.needsUpdate = true;
}

async function enterVR() {
  try {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local');
      const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0706);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .75), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(0, 0, -1.3); scene.add(m);
      panel = { g: c.getContext('2d'), tex, scene, camera: new THREE.PerspectiveCamera() };
      for (const i of [0, 1]) renderer.xr.getController(i).addEventListener('select', clear);
      stopLoop(); renderer.setAnimationLoop(tick);
    }
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['hand-tracking'] });
    await renderer.xr.setSession(session);
  } catch (e) { console.warn(e); state('VR을 시작하지 못했어요: ' + e.message); }
}
function clear() { stats.long = stats.short = 0; stats.recent = []; showCounts(); }

let raf; const loop = (time) => { raf = requestAnimationFrame(loop); tick(time); };
const stopLoop = () => cancelAnimationFrame(raf);
raf = requestAnimationFrame(loop);
$('start').onclick = start; $('vr').onclick = enterVR; $('reset').onclick = clear;
navigator.xr?.isSessionSupported('immersive-vr').then((ok) => { $('vr').disabled = !ok; }).catch(() => {});
