// Real 3D bumper plates and an olympic barbell for the shop (three.js).
// Loaded on demand: the shop's first download stays light, and phones without WebGL keep the
// flat CSS plates. Everything a scene needs comes in its `state` object; nothing is global.
import * as THREE from 'three';
import { amount, currency } from './money';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const LIME = '#c6f135';
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (u) => 1 - (1 - u) ** 3;
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const slideEase = (u) => 0.86 * (2 * u - u * u) + 0.14 * u; // still moving when it hits the previous plate

/* ---------- textures ---------- */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
let T = null;
function textures() {
  if (T) return T;
  T = {
    rubber: canvasTex(256, 256, (g, w, h) => {
      const d = g.createImageData(w, h);
      for (let i = 0; i < d.data.length; i += 4) { const v = 100 + Math.random() * 110; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      g.putImageData(d, 0, 0);
    }, [10, 3]),
    knurl: canvasTex(64, 64, (g) => {
      g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 64, 64); g.lineWidth = 6;
      for (let i = -64; i < 128; i += 16) {
        g.strokeStyle = '#4a4a4a'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke();
        g.strokeStyle = '#5a5a5a'; g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke();
      }
    }, [14, 3]),
    blob: canvasTex(256, 256, (g) => {
      const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(0.5, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    }),
  };
  return T;
}
function arcText(g, text, r, center, size, bottom) {
  g.save(); g.font = `900 ${size}px "Big Shoulders Display", Impact, sans-serif`;
  const ws = [...text].map((ch) => g.measureText(ch).width + size * 0.12);
  const total = ws.reduce((a, b) => a + b, 0) / r;
  let a = bottom ? center + total / 2 : center - total / 2;
  [...text].forEach((ch, i) => {
    const w = ws[i] / r; const mid = bottom ? a - w / 2 : a + w / 2;
    g.save(); g.rotate(mid); g.translate(r, 0); g.rotate(bottom ? -Math.PI / 2 : Math.PI / 2); g.fillText(ch, 0, 0); g.restore();
    a = bottom ? a - w : a + w;
  });
  g.restore();
}

/* ---------- plate parts, shared by every plate ---------- */
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
let M = null;
function materials() {
  if (M) return M;
  const tx = textures();
  M = {
    black: new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.82, metalness: 0, bumpMap: tx.rubber, bumpScale: 0.35, envMapIntensity: 0.55 }),
    lime: new THREE.MeshStandardMaterial({ color: '#86c20a', roughness: 0.55, metalness: 0, bumpMap: tx.rubber, bumpScale: 0.3, envMapIntensity: 0.7 }),
    steel: new THREE.MeshStandardMaterial({ color: '#e4e5de', metalness: 1, roughness: 0.18, envMapIntensity: 1.4 }),
    bolt: new THREE.MeshStandardMaterial({ color: '#8d8f88', metalness: 1, roughness: 0.35 }),
    bar: new THREE.MeshStandardMaterial({ color: '#d9dad3', metalness: 1, roughness: 0.22, envMapIntensity: 1.3 }),
    knurl: new THREE.MeshStandardMaterial({ color: '#bdbeb6', metalness: 1, roughness: 0.42, bumpMap: tx.knurl, bumpScale: 2, envMapIntensity: 1.1 }),
    blob: new THREE.MeshBasicMaterial({ map: tx.blob, transparent: true, depthWrite: false }),
  };
  return M;
}
const lathe = (pts) => { const g = new THREE.LatheGeometry(pts.reverse().map(([x, y]) => new THREE.Vector2(x, y)), 72); g.rotateX(Math.PI / 2); return g; };
const bodyGeo = (th) => once(`body${th}`, () => {
  const t = th / 2;
  return lathe([[0.212, -t * 0.8], [0.212, t * 0.8], [0.25, t * 0.86], [0.29, t * 0.78], [0.86, t * 0.78], [0.895, t], [0.975, t], [1, t * 0.78],
    [1, -t * 0.78], [0.975, -t], [0.895, -t], [0.86, -t * 0.78], [0.29, -t * 0.78], [0.25, -t * 0.86], [0.212, -t * 0.8]]);
});
const hubGeo = (th) => once(`hub${th}`, () => { const h = (th / 2) * 0.93; return lathe([[0.111, -h], [0.111, h], [0.198, h], [0.214, h * 0.86], [0.214, -h * 0.86], [0.198, -h], [0.111, -h]]); });
const boltGeo = (th) => once(`bolt${th}`, () => {
  const h = (th / 2) * 0.93; const parts = [];
  for (let i = 0; i < 6; i++) {
    for (const side of [1, -1]) {
      const a = (i / 6) * Math.PI * 2 + 0.3; const g = new THREE.CylinderGeometry(0.014, 0.014, 0.014, 12); g.rotateX(Math.PI / 2);
      g.translate(Math.cos(a) * 0.163, Math.sin(a) * 0.163, side * (h + 0.004)); parts.push(g);
    }
  }
  return mergeGeometries(parts);
});
const ringGeo = () => once('ring', () => new THREE.RingGeometry(0.29, 0.86, 72));
function decalMat(big, small, lime) {
  return once(`decal${big}${small}${lime}`, () => {
    const ink = lime ? '#10110d' : LIME; const groove = lime ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.07)';
    const t = canvasTex(1024, 1024, (g) => {
      g.translate(512, 512); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.strokeStyle = groove; g.lineWidth = 6;
      [188, 228, 470, 500].forEach((r) => { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); });
      g.fillStyle = ink;
      g.font = `900 ${big.length > 2 ? 150 : 190}px "Big Shoulders Display", Impact, sans-serif`; g.fillText(big, -335, 6);
      g.font = `900 ${small.length > 2 ? 90 : 120}px "Big Shoulders Display", Impact, sans-serif`; g.fillText(small, 335, 6);
      arcText(g, 'ASAASPRO', 350, -Math.PI / 2, 92, false);
      arcText(g, 'ASAAS CLUB · TANGER', 352, Math.PI / 2, 62, true);
    });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.55, metalness: 0, bumpMap: t, bumpScale: 1.5, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 0.6 });
  });
}
function plate({ big = '20', small = 'KG', lime = false, th = 0.26 } = {}) {
  const m = materials(); const g = new THREE.Group(); const t = th / 2; const dm = decalMat(big, small, lime);
  g.add(new THREE.Mesh(bodyGeo(th), lime ? m.lime : m.black));
  g.add(new THREE.Mesh(hubGeo(th), m.steel));
  g.add(new THREE.Mesh(boltGeo(th), m.bolt));
  const f = new THREE.Mesh(ringGeo(), dm); f.position.z = t * 0.78 + 0.002; g.add(f);
  const b = new THREE.Mesh(ringGeo(), dm); b.rotation.y = Math.PI; b.position.z = -(t * 0.78 + 0.002); g.add(b);
  return g;
}

/* ---------- renderer, lights, render loop ---------- */
function renderer(canvas, dpr = DPR) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  r.setPixelRatio(dpr); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}
function stage(r) {
  const sc = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r);
  sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  const key = new THREE.DirectionalLight('#ffffff', 2.6); key.position.set(-3, 4, 5); sc.add(key);
  const fill = new THREE.DirectionalLight('#ffffff', 0.6); fill.position.set(4, -1, 3); sc.add(fill);
  const rim = new THREE.PointLight(LIME, 30, 14); rim.position.set(3.2, 1.6, -2.6); sc.add(rim);
  const rim2 = new THREE.PointLight('#ffffff', 12, 12); rim2.position.set(-3, 2, -3); sc.add(rim2);
  return sc;
}
// One loop drives every scene; a scene draws only while visible and while something moves.
const scenes = new Set();
let looping = false;
function loop(t) {
  for (const o of scenes) {
    if (!o.vis) continue;
    const resized = sizeTo(o);
    const busy = o.update(t);
    if (busy) o.until = t + 400;
    if (o.always || resized || t < o.until) o.r.render(o.sc, o.cam);
  }
  if (scenes.size) requestAnimationFrame(loop); else looping = false;
}
function addScene(canvas, cam, sc, r, update, always = false) {
  const o = { canvas, cam, sc, r, update, vis: false, w: 0, h: 0, until: 0, always };
  // Several entries can arrive together (hidden, then visible): the last one is the current state.
  o.io = new IntersectionObserver((es) => { o.vis = es[es.length - 1].isIntersecting; if (o.vis) o.until = performance.now() + 600; });
  o.io.observe(canvas);
  scenes.add(o);
  if (!looping) { looping = true; requestAnimationFrame(loop); }
  o.dispose = () => {
    scenes.delete(o); o.io.disconnect();
    sc.environment?.dispose();
    r.dispose(); r.forceContextLoss?.();
  };
  return o;
}
function sizeTo(o) {
  const w = o.canvas.clientWidth; const h = o.canvas.clientHeight;
  if (!w || !h || (w === o.w && h === o.h)) return false;
  o.w = w; o.h = h; o.r.setSize(w, h, false); o.cam.aspect = w / h; o.cam.updateProjectionMatrix(); return true;
}
function toScreen(obj, o) {
  const v = new THREE.Vector3(); obj.getWorldPosition(v); v.project(o.cam);
  const b = o.canvas.getBoundingClientRect();
  return [b.left + ((v.x + 1) / 2) * b.width, b.top + ((1 - v.y) / 2) * b.height];
}

/* ---------- barbell rig: a centre shaft and two sleeves that can flex ---------- */
export const plateKind = (price) => (price >= 500 ? 'big' : price >= 150 ? 'mid' : 'sm');
const cur = currency;
const PLATE = {
  big: (p) => ({ big: amount(p), small: cur(), lime: true, scale: 0.62, th: 0.26 }),
  mid: (p) => ({ big: amount(p), small: cur(), lime: false, scale: 0.5, th: 0.23 }),
  sm: (p) => ({ big: amount(p), small: cur(), lime: false, scale: 0.36, th: 0.21 }),
};
function rig(sc) {
  const m = materials();
  const root = new THREE.Group(); sc.add(root);
  const bar = new THREE.Group(); root.add(bar);
  const cyl = (parent, r, l, mat, x) => {
    const geo = once(`cyl${r}${l}`, () => { const g = new THREE.CylinderGeometry(r, r, l, 40); g.rotateZ(Math.PI / 2); return g; });
    const me = new THREE.Mesh(geo, mat); me.position.x = x; parent.add(me); return me;
  };
  cyl(bar, 0.03, 1.58, m.knurl, 0);
  const sides = [-1, 1].map((s) => {
    const pv = new THREE.Group(); pv.position.x = s * 0.78; bar.add(pv);
    cyl(pv, 0.08, 0.06, m.bar, s * 0.03); cyl(pv, 0.062, 0.03, m.bar, s * 0.075); cyl(pv, 0.052, 0.86, m.bar, s * 0.51); cyl(pv, 0.057, 0.03, m.bar, s * 0.95);
    pv.userData.s = s; return pv;
  });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.5), m.blob.clone()); blob.rotation.x = -Math.PI / 2; blob.position.y = -0.64; root.add(blob);
  const st = { root, bar, sides, blob, flex: 0, flexV: 0, mass: 0, y: 0, shake: 0, landed: false };
  st.kick = (amt) => { st.flexV += amt; st.shake = Math.max(st.shake, amt * 2.2); };
  st.step = (cam, base) => {
    const rest = st.mass * 0.006;
    st.flexV += (rest - st.flex) * 0.16; st.flexV *= 0.86; st.flex += st.flexV;
    sides[0].rotation.z = st.flex; sides[1].rotation.z = -st.flex;
    bar.position.y = st.y;
    blob.material.opacity = Math.max(0, 0.9 - st.y * 1.6) * Math.min(1, st.mass * 1.5);
    blob.scale.setScalar(1 + st.y * 0.8);
    st.shake *= 0.88;
    if (cam && base) cam.position.set(base.x + (Math.random() - 0.5) * st.shake * 0.25, base.y + (Math.random() - 0.5) * st.shake * 0.25, base.z);
    return Math.abs(st.flexV) > 1e-5 || st.shake > 1e-3;
  };
  return st;
}
function mountPlate(spec, side, slot) {
  const g = new THREE.Group(); const p = plate(spec);
  p.scale.setScalar(spec.scale);
  p.rotation.y = side.userData.s * (Math.PI / 2); g.add(p); side.add(g);
  const s = side.userData.s;
  return { g, p, s, spec, slot, x: s * 1.6, from: s * 1.6, to: s * slot, t0: 0, dur: 620, phase: 'wait', bounceT: 0, spin: 4 + Math.random() * 2 };
}
function stepPlate(m, t, onHit) {
  if (m.phase === 'wait' || (m.phase === 'in' && t < m.t0)) { m.g.visible = false; return true; }
  m.g.visible = true;
  if (m.phase === 'in' || m.phase === 'out') {
    const u = clamp01((t - m.t0) / m.dur); const e = m.phase === 'in' ? slideEase(u) : easeInOut(u);
    m.x = m.from + (m.to - m.from) * e;
    m.p.rotation.x = m.spin * (1 - e) * (m.phase === 'in' ? 1 : -1);
    m.g.rotation.y = 0.22 * (1 - e) * m.s;
    if (u >= 1) { if (m.phase === 'in') { m.phase = 'bounce'; m.bounceT = t; onHit?.(m); } else m.phase = 'gone'; }
  } else if (m.phase === 'bounce') {
    const k = (t - m.bounceT) / 1000;
    m.x = m.to + m.s * 0.03 * Math.exp(-7 * k) * Math.abs(Math.sin(k * 22));
    m.p.rotation.x *= 0.9; m.g.rotation.y *= 0.8;
    if (k > 0.8) { m.phase = 'idle'; m.x = m.to; }
  } else if (m.phase === 'move') {
    m.x += (m.to - m.x) * 0.18; if (Math.abs(m.to - m.x) < 1e-4) { m.x = m.to; m.phase = 'idle'; }
  }
  m.g.position.x = m.x;
  return m.phase !== 'idle';
}

/* ================================================================ public API */

// The lime 20 kg plate of the hero; state.spin (degrees) turns it, state.tx/ty tilt it.
export function mountHeroPlate(canvas, state) {
  const r = renderer(canvas); const sc = stage(r);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 0, 5.3);
  const pivot = new THREE.Group(); sc.add(pivot);
  const p = plate({ big: '20', small: 'KG', lime: true, th: 0.3 }); pivot.add(p);
  let ry = -0.62; let rx = 0.1;
  const o = addScene(canvas, cam, sc, r, (t) => {
    p.rotation.z = (-state.spin * Math.PI) / 180;
    const idle = reduceMotion() ? 0 : 1;
    ry += (-0.62 + Math.sin(t * 0.0005) * 0.1 * idle + (state.tx || 0) * 0.35 - ry) * 0.08;
    rx += (0.1 + Math.cos(t * 0.0004) * 0.05 * idle + (state.ty || 0) * 0.2 - rx) * 0.08;
    pivot.rotation.y = ry; pivot.rotation.x = rx;
    return true;
  }, true);
  return () => o.dispose();
}

// The cart as a loaded barbell. state.items: [{price}], heaviest first; state.ver changes with
// them; state.liftAt (ms) starts a lift; state.hold keeps it up (order done).
// Hooks: state.onHit(screenX, screenY, size) for sound and chalk.
export function mountCartBar(canvas, state) {
  const r = renderer(canvas); const sc = stage(r);
  const cam = new THREE.PerspectiveCamera(22, 1.7, 0.1, 50);
  const R = rig(sc); R.root.rotation.y = -0.42; R.root.rotation.x = 0.04;
  let live = []; let ver = -1; let openedAt = performance.now();
  const base = new THREE.Vector3(0, 0.5, 5.6);
  const o = addScene(canvas, cam, sc, r, (t) => {
    if (state.ver !== ver) { ver = state.ver; sync(t); }
    const d = reduceMotion() ? 1 : easeOutCubic(clamp01((t - openedAt) / 1400));
    base.set(Math.sin(-0.25 * (1 - d)) * 2, 0.2 + 0.3 * d, 7.4 - 1.8 * d);
    let busy = d < 1;
    live = live.filter((m) => { const a = stepPlate(m, t, hit); if (m.phase === 'gone') { m.g.parent.remove(m.g); return false; } busy = busy || a; return true; });
    R.mass = live.filter((m) => m.phase !== 'out').reduce((a, m) => a + m.spec.scale * m.spec.scale, 0) / 2;
    const k = (t - (state.liftAt || -1e9)) / 1800;
    let y = 0;
    if (k >= 0 && k < 1) {
      busy = true;
      if (k < 0.12) y = -0.04 * Math.sin((k / 0.12) * Math.PI);
      else if (k < 0.42) y = 0.5 * easeOutCubic((k - 0.12) / 0.3);
      else if (k < 0.62) y = 0.5 + Math.sin((k - 0.42) * 30) * 0.006;
      else { const u = (k - 0.62) / 0.38; y = 0.5 * (1 - u * u); }
      R.flexV += (R.y - y) * 0.18; // the sleeves lag behind the shaft: the bar whips
      if (k > 0.99 && !R.landed && !state.hold) { R.landed = true; R.kick(0.02); state.onLand?.(); }
    } else R.landed = false;
    if (state.hold && k >= 0.42) { y = 0.5 + Math.sin(t * 0.004) * 0.012; busy = true; }
    R.y = y;
    busy = R.step(cam, base) || busy;
    cam.lookAt(0, R.y * 0.5, 0);
    return busy;
  });
  function hit(m) {
    R.kick(0.006 + m.spec.scale * 0.012);
    if (m.s > 0) { const [x, y] = toScreen(m.g, o); state.onHit?.(x, y, m.spec.scale); }
  }
  function sync(t) {
    const want = (state.items || []).slice(0, 4).map((it) => PLATE[plateKind(it.price)](Math.round(it.price)));
    const next = []; let off = 0.105; const count = {};
    want.forEach((sp) => {
      count[sp.big] = (count[sp.big] || 0) + 1;
      const key = `${sp.big}${sp.lime}${count[sp.big]}`;
      const w = sp.th * sp.scale + 0.01; const slot = off + w / 2; off += w;
      next.push({ sp, key, slot });
    });
    const used = new Set(); let delay = 0;
    next.forEach(({ sp, key, slot }) => {
      const pair = live.filter((m) => m.key === key && m.phase !== 'out');
      if (pair.length) { pair.forEach((m) => { used.add(m); m.to = m.s * slot; if (m.phase === 'idle') m.phase = 'move'; }); return; }
      R.sides.forEach((side) => {
        const m = mountPlate(sp, side, slot); m.key = key;
        m.t0 = t + 250 + delay; m.phase = 'in'; m.from = m.s * 1.6; m.x = m.from; used.add(m); live.push(m);
      });
      delay += 230;
    });
    live.forEach((m) => { if (!used.has(m) && m.phase !== 'out') { m.phase = 'out'; m.from = m.x; m.to = m.s * 1.7; m.t0 = t; m.dur = 450; } });
    o.until = t + 4000;
  }
  return () => o.dispose();
}

// Pictures of a plate seen from the front, for the flat parts of the page (cards, categories).
let thumb = null;
const imgCache = new Map();
export function plateImage({ big = '20', small = 'KG', lime = false } = {}) {
  const key = `${big}${small}${lime}`;
  if (imgCache.has(key)) return imgCache.get(key);
  if (!thumb) {
    const canvas = document.createElement('canvas');
    const r = renderer(canvas, 1); r.setSize(560, 560, false);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 0, 4.45);
    thumb = { r, sc: stage(r), cam, canvas };
  }
  const p = plate({ big, small, lime, th: 0.3 }); thumb.sc.add(p);
  thumb.r.render(thumb.sc, thumb.cam);
  const url = thumb.canvas.toDataURL('image/png');
  thumb.sc.remove(p);
  imgCache.set(key, url);
  return url;
}
