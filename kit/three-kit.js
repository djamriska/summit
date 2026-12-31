// The look shared by every game: lighting, shadows, glow, toy-like figures and name tags.
import * as THREE from '../vendor/three.module.min.js';
export { THREE };
const { RoundedBoxGeometry, RoomEnvironment, EffectComposer, UnrealBloomPass, OutputPass, Pass } = THREE;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Draws one or several camera views into the same picture, before the glow is added.
class Views extends Pass {
  constructor(s) { super(); this.s = s; this.needsSwap = false; }
  render(R, write, read) {
    const s = this.s, W = read.width, H = read.height; read.scissorTest = true; R.setRenderTarget(read);
    for (const v of s.views) { const [x, y, w, h] = v.rect; read.viewport.set(x * W, (1 - y - h) * H, w * W, h * H); read.scissor.copy(read.viewport); v.before?.(); R.setRenderTarget(read); R.clear(); R.render(s.scene, v.cam); }
    read.viewport.set(0, 0, W, H); read.scissor.set(0, 0, W, H); read.scissorTest = false;
  }
}
export function studio(cv, { fov = 35, env = .55, exposure = 1, bloom = .45, sun = null } = {}) {
  const R = new THREE.WebGLRenderer({ canvas: cv, powerPreference: 'high-performance' }); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = exposure; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.autoClear = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(fov, 1, .1, 400), pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = env;
  const S = { R, scene, cam, views: [{ cam, rect: [0, 0, 1, 1] }] };
  if (sun) { const l = S.sun = new THREE.DirectionalLight(sun.color || '#fff1dc', sun.power || 3); l.position.set(...sun.at); l.castShadow = true; const c = l.shadow.camera, z = sun.size; c.left = -z; c.right = z; c.top = z; c.bottom = -z; c.near = 1; c.far = sun.far || 120; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -.0006; l.shadow.normalBias = .04; l.shadow.radius = 4; scene.add(l, l.target); }
  const comp = new EffectComposer(R, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); comp.addPass(new Views(S)); const glow = new UnrealBloomPass(new THREE.Vector2(4, 4), bloom, .6, 1); comp.addPass(glow); comp.addPass(new OutputPass());
  // If the computer can't keep up, sharpness drops a step, then the glow turns off.
  let w0 = 0, h0 = 0, level = 0, slow = 0, last = 0; const STEPS = [1.5, 1, .75];
  S.draw = (w, h) => { const t = performance.now(), ms = t - last; last = t; if (ms < 400) { slow = slow * .97 + ms * .03; if (slow > 30 && level < 3) { level++; slow = 0; w0 = 0; glow.enabled = level < 3; } } if (w !== w0 || h !== h0) { w0 = w; h0 = h; const p = Math.min(devicePixelRatio || 1, w > 1900 ? 1 : 1.5, STEPS[Math.min(level, 2)]); R.setPixelRatio(p); R.setSize(w, h, false); comp.setPixelRatio(p); comp.setSize(w, h); } for (const v of S.views) { const a = v.rect[2] * w / (v.rect[3] * h); if (Math.abs(v.cam.aspect - a) > .001) { v.cam.aspect = a; v.cam.updateProjectionMatrix(); } } comp.render(); };
  return S;
}
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .62, metalness: 0, ...o });
export const glowMat = (color, power = 2.5) => new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: power });
const geo = new Map(), once = (k, f) => { if (!geo.has(k)) geo.set(k, f()); return geo.get(k); };
export const G3 = { box: (w, h, d, r = .08) => once(['b', w, h, d, r].join(), () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01))), ball: r => once('s' + r, () => new THREE.SphereGeometry(r, 24, 18)), cap: (r, l) => once('c' + r + ',' + l, () => new THREE.CapsuleGeometry(r, l, 6, 16)), cyl: (a, b, h, n = 24) => once(['y', a, b, h, n].join(), () => new THREE.CylinderGeometry(a, b, h, n)), cone: (r, h, n = 20) => once(['k', r, h, n].join(), () => new THREE.ConeGeometry(r, h, n)) };
export function put(g, m, parent, x = 0, y = 0, z = 0, shadow = true) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shadow; parent.add(o); return o; }
export function sky(stops) { const c = document.createElement('canvas'); c.width = 8; c.height = 512; const g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 0, 512); stops.forEach(([p, k]) => s.addColorStop(p, k)); g.fillStyle = s; g.fillRect(0, 0, 8, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export const softDot = () => canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.4, '#ffffff77'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
export const SKIN = ['#f0b98f', '#c98a5e', '#8d5a3b', '#ffd2ad'];

// A little vinyl-toy person, about 1.75 tall, facing +z.
export function figure({ color = '#c44', skin = SKIN[0], hat = 'cap', beard = null, orc = false, wide = 1, pants = '#2c3540' } = {}) {
  const g = new THREE.Group(), C = mat(color, { roughness: .45 }), K = mat(orc ? '#7fa548' : skin, { roughness: .5 }), P = mat(pants), D = mat('#15181c', { roughness: .3 });
  const limb = (x, y, r, l, m, tip, tr) => { const j = new THREE.Group(); j.position.set(x, y, 0); put(G3.cap(r, l), m, j, 0, -l / 2 - r * .4, 0); put(G3.ball(tr), tip, j, 0, -l - r * 1.3, .03); g.add(j); return j; };
  const legs = [limb(-.16 * wide, .52, .12, .22, P, D, .15), limb(.16 * wide, .52, .12, .22, P, D, .15)], body = put(G3.cap(.29, .3), C, g, 0, .84, 0); body.scale.set(wide, 1, .88);
  const arms = [limb(-.36 * wide, 1.06, .095, .28, C, K, .125), limb(.36 * wide, 1.06, .095, .28, C, K, .125)], head = new THREE.Group(); head.position.y = 1.43; g.add(head); put(G3.ball(.3), K, head);
  [-1, 1].forEach(s => { put(G3.ball(.042), orc ? glowMat('#ffd23d', 1.6) : D, head, s * .11, .04, .275); });
  if (beard) { const B = mat(beard, { roughness: .95 }), b = put(G3.ball(.27), B, head, 0, -.2, .12); b.scale.set(1.02, 1.15, .75); const tip = put(G3.cone(.2, .42), B, head, 0, -.5, .17); tip.rotation.x = Math.PI; put(G3.ball(.07), K, head, 0, -.02, .31); } else if (!orc) put(G3.ball(.05), K, head, 0, -.03, .3);
  if (orc) [-1, 1].forEach(s => { const e = put(G3.cone(.1, .42), K, head, s * .38, .08, 0); e.rotation.z = -s * 1.2; const t = put(G3.cone(.035, .13), mat('#fff8e0'), head, s * .11, -.12, .27); });
  const M = mat('#aeb8c2', { metalness: .85, roughness: .28 });
  if (hat === 'helmet') { const h = put(new THREE.SphereGeometry(.325, 24, 12, 0, 6.3, 0, 1.5), M, head, 0, .06, 0); put(new THREE.TorusGeometry(.32, .035, 8, 28), mat('#d9a93a', { metalness: .9, roughness: .3 }), head, 0, .08, 0).rotation.x = Math.PI / 2; } else if (hat === 'cap') { put(new THREE.SphereGeometry(.32, 24, 12, 0, 6.3, 0, 1.4), C, head, 0, .06, 0); put(G3.ball(.08), mat('#fff'), head, 0, .4, 0); put(new THREE.TorusGeometry(.3, .05, 8, 28), mat('#fff', { roughness: .9 }), head, 0, .1, 0).rotation.x = Math.PI / 2; }
  else if (hat === 'sailor') { const W = mat('#fff'); put(G3.cyl(.24, .2, .14), W, head, 0, .33, 0); put(G3.cyl(.31, .29, .1), W, head, 0, .27, 0); } else if (hat === 'mask') { put(new THREE.SphereGeometry(.315, 24, 12, 0, 6.3, 0, 1.25), C, head, 0, .02, 0); const b = put(G3.box(.5, .15, .2, .07), mat('#1b1f26'), head, 0, .04, .16); [-1, 1].forEach(s => put(G3.ball(.05), glowMat('#ffffff', .9), head, s * .11, .04, .25)); }
  else if (hat === 'guard') { put(G3.cyl(.34, .3, .13), mat('#1d2c4a'), head, 0, .27, 0); put(G3.box(.42, .04, .24, .02), D, head, 0, .2, .27); put(G3.ball(.05), mat('#f3c64a', { metalness: .9, roughness: .25 }), head, 0, .3, .32); }
  g.userData = { legs, arms, head, body, mats: [C, K] }; return g;
}
export function stride(f, phase, amt, armsUp = 0) { const { legs, arms } = f.userData, s = Math.sin(phase) * amt; legs[0].rotation.x = s; legs[1].rotation.x = -s; arms[0].rotation.x = -s - armsUp; arms[1].rotation.x = s - armsUp; }

// Soft round particles that drift: dust, sparks, bubbles, snow.
export class Motes {
  constructor(scene, n, size, color, o = {}) { this.n = n; this.p = new Float32Array(n * 3).fill(-999); this.v = Array.from({ length: n }, () => [0, 0, 0, 0]); this.k = 0; this.o = o; const g = new THREE.BufferGeometry(); g.setAttribute('position', this.a = new THREE.BufferAttribute(this.p, 3)); this.m = new THREE.Points(g, new THREE.PointsMaterial({ size, color, map: softDot(), transparent: true, depthWrite: false, opacity: o.opacity ?? .8, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending })); if (o.hot) this.m.material.color.multiplyScalar(o.hot); this.m.frustumCulled = false; scene.add(this.m); }
  emit(x, y, z, vx, vy, vz, life) { const i = this.k = (this.k + 1) % this.n; this.p.set([x, y, z], i * 3); this.v[i] = [vx, vy, vz, life]; }
  step(dt) { const g = this.o.gravity || 0; for (let i = 0; i < this.n; i++) { const v = this.v[i]; if (v[3] <= 0) continue; v[3] -= dt; v[1] -= g * dt; for (let k = 0; k < 3; k++) this.p[i * 3 + k] += v[k] * dt; if (v[3] <= 0) this.p[i * 3 + 1] = -999; } this.a.needsUpdate = true; }
}
// Crisp text that follows things in the 3D scene.
export class Tags {
  constructor(hud) { this.box = document.createElement('div'); this.box.className = 'tags'; hud.append(this.box); this.m = new Map(); this.v = new THREE.Vector3(); }
  set(id, text, p, cam, rect = [0, 0, 1, 1], cls = '') { let e = this.m.get(id); if (!e) { e = document.createElement('span'); this.box.append(e); this.m.set(id, e); } e.live = 1; if (e.textContent !== text) e.textContent = text; if (e.className !== cls) e.className = cls; const q = this.v.copy(p).project(cam); e.style.left = (rect[0] + (q.x * .5 + .5) * rect[2]) * 100 + '%'; e.style.top = (rect[1] + (.5 - q.y * .5) * rect[3]) * 100 + '%'; }
  flush() { for (const [k, e] of this.m) { if (!e.live) { e.remove(); this.m.delete(k); } e.live = 0; } }
}
export const ease = (cur, goal, rate, dt) => cur + (goal - cur) * (1 - Math.exp(-rate * dt));
