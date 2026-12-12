// React pieces of the "rack" shop: the hero's 3D plate and the cart barbell.
import { useEffect, useRef, useState } from 'react';
import { clank, puff } from './fx';
import { loadRack } from './rackHooks';

// The hero's lime plate. `state` is a ref shared with the dial ({ spin, tx, ty }).
export function HeroPlate({ state }) {
  const canvas = useRef(null);
  const [gl, setGl] = useState(false);
  useEffect(() => {
    let dispose = null; let alive = true;
    loadRack().then((m) => { if (!alive || !canvas.current) return; dispose = m.mountHeroPlate(canvas.current, state.current); setGl(true); }).catch(() => {});
    return () => { alive = false; dispose?.(); };
  }, [state]);
  return (
    <>
      <canvas ref={canvas} className="rk-hero__gl" aria-hidden="true" />
      {!gl && <span className="rk-hero__flat" aria-hidden="true" />}
    </>
  );
}

// The cart drawn as a barbell: one pair of plates per item (up to four), heaviest at the collar.
// `lift` turning true lifts the bar (free delivery reached, order sent); `hold` keeps it up.
export function CartBar({ items, lift, hold, className = '' }) {
  const canvas = useRef(null);
  const state = useRef({ items: [], ver: 0, liftAt: -1e9, hold: false });
  const [gl, setGl] = useState(false);
  const sig = items.map((i) => Math.round(i.price)).join(',');
  useEffect(() => {
    const s = state.current;
    s.items = items; s.ver += 1;
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Opening already at free delivery: lift once the plates are on.
    if (lift) state.current.liftAt = performance.now() + (state.current.ver <= 1 ? 1400 : 300);
  }, [lift]);
  useEffect(() => { state.current.hold = !!hold; }, [hold]);
  useEffect(() => {
    let dispose = null; let alive = true;
    const s = state.current;
    s.onHit = (x, y, size) => { clank(0.35 + size * 0.8); puff(x, y, 8); };
    s.onLand = () => clank(0.9);
    loadRack().then((m) => { if (!alive || !canvas.current) return; dispose = m.mountCartBar(canvas.current, s); setGl(true); }).catch(() => {});
    return () => { alive = false; dispose?.(); };
  }, []);
  return (
    <div className={`rk-bar ${className}${gl ? ' is-gl' : ''}`} aria-hidden="true">
      <canvas ref={canvas} />
      {!gl && (
        <div className="rk-bar__flat">
          <span className="rk-bar__shaft" />
          {items.slice(0, 4).map((it, i) => <span key={i} className={`rk-bar__p is-${it.price >= 500 ? 'big' : it.price >= 150 ? 'mid' : 'sm'}`} style={{ '--i': i }} />)}
        </div>
      )}
    </div>
  );
}
