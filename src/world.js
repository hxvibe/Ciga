// VR 전용 배경: 밤의 옥상. MR에서는 숨긴다.
import * as THREE from '../vendor/three.js';
import { tex, canvasTexture } from './textures.js';

export function buildWorld() {
  const root = new THREE.Group();
  const std = (o) => new THREE.MeshStandardMaterial(o);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){ float h=normalize(d).y;
      vec3 c=mix(vec3(.13,.055,.07),vec3(.022,.03,.085),smoothstep(-.02,.2,h)); c=mix(c,vec3(.003,.006,.022),smoothstep(.15,.75,h));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  }));
  root.add(sky);

  const sp = [];
  for (let i = 0; i < 700; i++) {
    const a = Math.random() * 6.283, h = .12 + Math.random() * .85, r = Math.sqrt(1 - h * h);
    sp.push(Math.cos(a) * r * 170, h * 170, Math.sin(a) * r * 170);
  }
  root.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)),
    new THREE.PointsMaterial({ color: 0xbfd0ff, size: 2, sizeAttenuation: false, transparent: true, opacity: .7 })));
  const moon = new THREE.Mesh(new THREE.CircleGeometry(6, 40), new THREE.MeshBasicMaterial({ color: 0xfff2d6 }));
  moon.position.set(-62, 78, -125); moon.lookAt(0, 0, 0); root.add(moon);

  // 도시
  const win = canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = '#05060a'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 16) for (let x = 5; x < w; x += 16) {
      if (Math.random() > .36) continue;
      g.fillStyle = ['#ffcf8a', '#ffe2b0', '#a8c8ff', '#ffb765'][(Math.random() * 4) | 0];
      g.globalAlpha = .25 + Math.random() * .75; g.fillRect(x, y, 8, 9); g.globalAlpha = 1;
    }
  });
  const N = 170, city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: win }), N);
  const o = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = i / N * 6.283 + Math.random() * .1, r = 26 + Math.random() ** .7 * 110, h = 34 + Math.random() * 38 + (Math.random() < .12 ? 26 : 0);
    o.position.set(Math.cos(a) * r, -44 + h / 2, Math.sin(a) * r);
    o.scale.set(7 + Math.random() * 9, h, 7 + Math.random() * 9); o.rotation.y = -a; o.updateMatrix();
    city.setMatrixAt(i, o.matrix); city.setColorAt(i, col.setScalar(1.15 - r / 170));
  }
  root.add(city);

  // 옥상 데크와 난간
  const plank = canvasTexture(512, 512, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(24,28%,${20 + Math.random() * 7}%)`; g.fillRect(i * 64, 0, 64, h);
      for (let k = 0; k < 22; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .16})`; g.fillRect(i * 64 + Math.random() * 60, 0, 1 + Math.random() * 2, h); }
      g.fillStyle = '#070504'; g.fillRect(i * 64, 0, 3, h);
    }
  }, { repeat: [7, 7] });
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), std({ map: plank, roughness: .75 }));
  deck.rotation.x = -Math.PI / 2; root.add(deck);
  const wallM = std({ color: 0x3b3a40, roughness: .9 }), metal = std({ color: 0x23252b, metalness: .7, roughness: .4 });
  const wire = [];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Group(); s.rotation.y = i * Math.PI / 2; root.add(s);
    const w = new THREE.Mesh(new THREE.BoxGeometry(7.2, .55, .16), wallM); w.position.set(0, .275, -3.55); s.add(w);
    for (const y of [.8, 1.08]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 7.1, 8), metal); r.rotation.z = Math.PI / 2; r.position.set(0, y, -3.55); s.add(r); }
    for (let k = 0; k < 6; k++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .55, 6), metal); r.position.set(-3 + k * 1.2, .82, -3.55); s.add(r); }
    for (let k = 0; k < 12; k++) {
      const t = (k + .5) / 12, v = new THREE.Vector3((t - .5) * 7, 2.65 - Math.sin(t * Math.PI) * .38, -3.45).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.rotation.y);
      wire.push(v);
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.03, .035, 2.7, 10), metal); pole.position.set(-3.5, 1.35, -3.45); s.add(pole);
    const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, k) => new THREE.Vector3((k / 12 - .5) * 7, 2.69 - Math.sin(k / 12 * Math.PI) * .38, -3.45))), 24, .005, 4), metal);
    s.add(line);
  }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.032, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd08a }), wire.length);
  wire.forEach((v, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(v.x, v.y, v.z)));
  root.add(bulbs);
  const gp = new THREE.Points(new THREE.BufferGeometry().setFromPoints(wire), new THREE.PointsMaterial({ map: tex.glow(), color: 0xff9a40, size: .5, transparent: true, opacity: .4, depthWrite: false, blending: THREE.AdditiveBlending }));
  root.add(gp);

  // 화분 두 개
  const potM = std({ color: 0x8a4b32, roughness: .85 }), leafM = std({ color: 0x24452b, roughness: .8, side: THREE.DoubleSide });
  for (const [x, z] of [[-2.7, -2.7], [2.75, -2.5]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(.24, .17, .42, 20), potM); pot.position.set(x, .21, z); root.add(pot);
    const lg = new THREE.PlaneGeometry(.13, .95, 1, 6), p = lg.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / .95 + .5; p.setXYZ(i, p.getX(i) * Math.sin(Math.min(1, t * .93 + .07) * Math.PI), t * .85, t * t * .42); }
    lg.computeVertexNormals();
    const leaves = new THREE.InstancedMesh(lg, leafM, 16);
    for (let i = 0; i < 16; i++) { o.position.set(x, .38, z); o.rotation.set(0, i * 2.4, 0); o.scale.setScalar(.7 + Math.random() * .6); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); }
    leaves.frustumCulled = false; root.add(leaves);
  }
  const warm = new THREE.PointLight(0xffb870, 9, 9, 1.6); warm.position.set(.5, 2.5, .3); root.add(warm);
  const cold = new THREE.DirectionalLight(0x86a4ff, .5); cold.position.set(-3, 5, -4); root.add(cold);
  return root;
}
