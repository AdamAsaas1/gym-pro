// Small effects of the shop: iron-plate "clank", a "whoosh", and chalk dust.
// Sound is on by default (owner's choice); the visitor can mute it, and the choice is kept.
const MUTE_KEY = 'asaas_shop_mute_v1';
let ctx = null;
let muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } })();
const listeners = new Set();
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try { localStorage.setItem(MUTE_KEY, v ? '1' : '0'); } catch { /* private mode */ }
  listeners.forEach((f) => f(v));
}
export const onMuteChange = (f) => { listeners.add(f); return () => listeners.delete(f); };

// Browsers only allow sound after the visitor touched the page; before that, stay silent.
let touched = false;
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { touched = true; }, { once: true, passive: true, capture: true }));

function audio() {
  if (!touched) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// A struck iron plate: a few inharmonic partials and a short noisy attack.
export function clank(strength = 1) {
  if (muted) return;
  try {
    const a = audio(); if (!a) return;
    const t = a.currentTime; const out = a.createGain();
    out.gain.value = 0.22 * strength; out.connect(a.destination);
    [[180, 1], [497, 0.55], [1012, 0.35], [1730, 0.2]].forEach(([f, amp]) => {
      const o = a.createOscillator(); const g = a.createGain();
      o.type = 'sine'; o.frequency.value = f * (0.96 + Math.random() * 0.08);
      g.gain.setValueAtTime(amp, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5 + amp * 0.4);
      o.connect(g).connect(out); o.start(t); o.stop(t + 1);
    });
    const len = Math.floor(a.sampleRate * 0.06); const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    const n = a.createBufferSource(); const hp = a.createBiquadFilter(); const ng = a.createGain();
    hp.type = 'highpass'; hp.frequency.value = 1800; ng.gain.value = 0.8;
    n.buffer = buf; n.connect(hp).connect(ng).connect(out); n.start(t);
  } catch { /* audio unavailable */ }
}

export function whoosh() {
  if (muted) return;
  try {
    const a = audio(); if (!a) return;
    const t = a.currentTime; const len = Math.floor(a.sampleRate * 0.35); const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / len);
    const n = a.createBufferSource(); const bp = a.createBiquadFilter(); const g = a.createGain();
    bp.type = 'bandpass'; bp.frequency.setValueAtTime(600, t); bp.frequency.exponentialRampToValueAtTime(2600, t + 0.3); bp.Q.value = 1.2;
    g.gain.value = 0.12; n.buffer = buf; n.connect(bp).connect(g).connect(a.destination); n.start(t);
  } catch { /* audio unavailable */ }
}

// Sleigh bells: a few quick, bright metal taps, for the Christmas rack.
export function jingle() {
  if (muted) return;
  try {
    const a = audio(); if (!a) return;
    const out = a.createGain(); out.gain.value = 0.09; out.connect(a.destination);
    for (let k = 0; k < 4; k++) {
      const t = a.currentTime + k * 0.07 + Math.random() * 0.02;
      [[2637, 1], [3951, 0.5], [5274, 0.3]].forEach(([f, amp]) => {
        const o = a.createOscillator(); const g = a.createGain();
        o.type = 'sine'; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.02);
        g.gain.setValueAtTime(amp * (1 - k * 0.18), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        o.connect(g).connect(out); o.start(t); o.stop(t + 0.3);
      });
    }
  } catch { /* audio unavailable */ }
}

// Chalk dust: one fixed canvas for the whole page, drawn only while particles live.
let canvas = null; let c2d = null; let parts = []; let running = false;
function ensureCanvas() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'ps-dust';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  c2d = canvas.getContext('2d');
  const fit = () => { canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio; };
  fit(); window.addEventListener('resize', fit);
}
function frame() {
  if (!parts.length) { c2d.setTransform(1, 0, 0, 1, 0, 0); c2d.clearRect(0, 0, canvas.width, canvas.height); running = false; return; }
  c2d.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  c2d.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life > 0);
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vx *= 0.93; p.vy = p.vy * 0.93 + 0.03; p.life -= 0.03; p.r += 0.035;
    c2d.globalAlpha = Math.max(p.life, 0) * (p.lime ? 0.8 : 0.38);
    c2d.fillStyle = p.lime ? '#c6f135' : '#ecebe3';
    c2d.beginPath(); c2d.arc(p.x, p.y, p.r, 0, 7); c2d.fill();
  }
  requestAnimationFrame(frame);
}
export function puff(x, y, n = 22, spread = 1, lime = false) {
  if (reduced()) return;
  ensureCanvas();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2; const s = (Math.random() * 3.2 + 0.6) * spread;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, r: Math.random() * 1.8 + 0.5, life: 0.6 + Math.random() * 0.4, lime: lime && Math.random() < 0.5 });
  }
  if (!running) { running = true; requestAnimationFrame(frame); }
}
export function puffAt(el, n, spread, lime) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  puff(r.left + r.width / 2, r.top + r.height / 2, n, spread, lime);
}
