// Instagram-like stories at the top of the shop (most visitors arrive from Instagram).
// Bubbles open a full-screen viewer: progress bars, auto-advance, tap left/right, hold to pause,
// swipe down to close, a cube turn between groups. Each product story can be added to the cart.
import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Truck, X } from 'lucide-react';
import { whoosh } from './fx';

const SEEN_KEY = 'asaas_shop_stories_seen_v1';
const DUR = 5200;
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch { return {}; } };

export function StoryBubbles({ groups, onOpen, waiting = false }) {
  const [seen] = useState(readSeen);
  // While the catalogue loads, empty bubbles hold the row's place: the hero under it no longer
  // jumps down when the products arrive (it was most of the page's layout shift on a slow phone).
  if (!groups.length && waiting) {
    return (
      <div className="rk-stories is-wait" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => <span key={i} className="rk-st"><i /><b /></span>)}
      </div>
    );
  }
  if (!groups.length) return null;
  return (
    <div className="rk-stories" role="list">
      {groups.map((g, i) => (
        <button key={g.key} role="listitem" className={`rk-st${seen[g.key] && !g.promo ? ' is-seen' : ''}${g.promo ? ' is-promo' : ''}`} style={{ transitionDelay: `${200 + i * 60}ms` }} onClick={() => onOpen(i)}>
          <i>{g.info ? <Truck size={28} /> : g.cover}</i>
          <b>{g.label}</b>
        </button>
      ))}
    </div>
  );
}

export function StoryViewer({ groups, start, onClose, renderSlide, logo, account }) {
  const { t } = useTranslation();
  const [g, setG] = useState(start);
  const [i, setI] = useState(0);
  const [turn, setTurn] = useState(0); // -1 / 1 while the cube turns
  const bar = useRef(null);
  const t0 = useRef(0);
  const paused = useRef(false);
  const pausedAt = useRef(0);
  const down = useRef(null);
  const group = groups[g];
  const n = group?.info ? 1 : group?.items.length || 0;

  useEffect(() => {
    const s = readSeen(); s[group.key] = 1;
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(s)); } catch { /* private mode */ }
  }, [group.key]);

  // auto: the timer moved on by itself, so the cube turns in silence.
  const next = useCallback((auto = false) => {
    if (i < n - 1) { setI(i + 1); return; }
    if (g < groups.length - 1) { setTurn(1); if (auto !== true) whoosh(); setTimeout(() => { setG(g + 1); setI(0); setTurn(0); }, 240); return; }
    onClose();
  }, [i, n, g, groups.length, onClose]);
  const prev = useCallback(() => {
    if (i > 0) { setI(i - 1); return; }
    if (g > 0) { setTurn(-1); whoosh(); setTimeout(() => { setG(g - 1); setI(0); setTurn(0); }, 240); return; }
    t0.current = performance.now();
  }, [i, g]);

  // Progress of the current slide; the bar is written directly, no re-render per frame.
  useEffect(() => {
    t0.current = performance.now();
    let raf;
    const tick = (now) => {
      if (!paused.current) {
        const k = Math.min((now - t0.current) / DUR, 1);
        if (bar.current) bar.current.style.width = `${k * 100}%`;
        if (k >= 1) { next(true); return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [g, i, next]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, onClose]);

  const onDown = (e) => {
    down.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (!e.target.closest('button, a')) { paused.current = true; pausedAt.current = performance.now(); }
  };
  const onUp = (e) => {
    const d = down.current; down.current = null;
    if (paused.current) { t0.current += performance.now() - pausedAt.current; paused.current = false; }
    if (!d || e.target.closest('button, a')) return;
    const dx = e.clientX - d.x; const dy = e.clientY - d.y;
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) { onClose(); return; }
    if (Math.abs(dx) > 60) { if (dx < 0) { if (g < groups.length - 1) { setTurn(1); setTimeout(() => { setG(g + 1); setI(0); setTurn(0); }, 240); } else onClose(); } else if (g > 0) { setTurn(-1); setTimeout(() => { setG(g - 1); setI(0); setTurn(0); }, 240); } return; }
    if (performance.now() - d.t > 350) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX - r.left < r.width * 0.35) prev(); else next();
  };

  return (
    <div className="rk-story" role="dialog" aria-modal="true" aria-label={group.label} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { down.current = null; paused.current = false; }}>
      <div className={`rk-story__face${turn ? ` is-turn${turn > 0 ? 'L' : 'R'}` : ''}${(group.limeOf ? group.limeOf(group.items[i]) : group.lime) ? ' is-lime' : ''}`} key={`${g}-${i}`}>
        <div className="rk-story__bars">
          {Array.from({ length: n }, (_, k) => <span key={k}><i ref={k === i ? bar : null} style={{ width: k < i ? '100%' : '0%' }} /></span>)}
        </div>
        <div className="rk-story__top">
          <img src={logo} alt="" />
          <div><b>{account}</b><span>{group.label}</span></div>
          <button onClick={onClose} aria-label={t('shop.close', 'Fermer')}><X size={22} /></button>
        </div>
        <div className="rk-story__stage">
          {group.info ? (
            <>
              <div className="rk-story__glow" />
              <div className="rk-story__info">
                {group.info.map(([icon, title, sub], k) => <div key={k} style={{ animationDelay: `${0.05 + k * 0.07}s` }}>{createElement(icon, { size: 26 })}<p><b>{title}</b><span>{sub}</span></p></div>)}
              </div>
              {group.action}
            </>
          ) : renderSlide(group.items[i], group)}
        </div>
      </div>
    </div>
  );
}

