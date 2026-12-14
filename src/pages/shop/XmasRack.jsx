// "Spécial Noël": the season's tracksuits hang from a snowy barbell on a winter night.
// Swiping swings them on their pegs; touching one turns it around to show it worn; the gift
// tag underneath carries the price, the sizes and the add button. The whole space leaves the
// shop by itself when the offer ends (XMAS_END).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { money } from './money';
import { ArrowRight, Hand, RotateCw, ShoppingBag } from 'lucide-react';
import { getShopProduct } from '../../api/client';
import { jingle, whoosh } from './fx';
import { XMAS_END } from './xmas';
import { Forest, Hills, Holly, SantaHat, Snowman, Tree } from './XmasArt';
import './XmasRack.css';


const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const pct = (p) => Math.round((1 - p.promo / p.price) * 100);

// Reads a cut-out photo: its proportions and where each piece (jacket, trousers) starts at the
// top, so a peg can hold it there. Only same-origin cut-outs can be read; others keep defaults.
// An amount in dirhams, kept in order inside the sentence ("210 درهم" in Arabic).
const dh = money;
// A product photo from the API in a width for the screen (a smaller WebP copy, see the API's
// photo_sizes.py); other addresses (cut-outs, static files) stay as they are.
const sized = (src, w) => (/\/shop\/products\/\d+\/images\/\d+\?v=/.test(src || '') ? `${src}&w=${w}` : src);

function readPhoto(src, isCut) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const out = { src, isCut, ratio: img.naturalWidth / img.naturalHeight || 1, pins: [{ x: 30, y: 2 }, { x: 74, y: 2 }] };
      if (!isCut) { resolve(out); return; }
      try {
        const w = 90; const h = Math.max(1, Math.round(w / out.ratio));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data;
        const top = Array.from({ length: w }, (_, x) => { for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 140) return y; return h; });
        // pieces = runs of columns that hold something
        const runs = []; let start = -1;
        top.forEach((y, x) => { if (y < h && start < 0) start = x; if ((y >= h || x === w - 1) && start >= 0) { runs.push([start, y >= h ? x - 1 : x]); start = -1; } });
        let big = runs.filter(([a, b]) => b - a > w * 0.12).slice(0, 3);
        // a set laid out touching (sleeve over the trousers): split it at the deepest dip
        if (big.length === 1 && big[0][1] - big[0][0] > w * 0.55) {
          const [a, b] = big[0]; let cut = -1; let deep = -1;
          for (let x = Math.round(a + (b - a) * 0.3); x <= a + (b - a) * 0.7; x++) if (top[x] > deep) { deep = top[x]; cut = x; }
          if (deep > h * 0.12) big = [[a, cut - 1], [cut + 1, b]];
        }
        if (big.length) {
          out.pins = big.map(([a, b]) => {
            let m = h; for (let x = a; x <= b; x++) m = Math.min(m, top[x]);
            const cols = []; for (let x = a; x <= b; x++) if (top[x] <= m + 1) cols.push(x);
            return { x: ((cols[Math.floor(cols.length / 2)] + 0.5) / w) * 100, y: (m / h) * 100 };
          });
        }
      } catch { /* unreadable: keep the default pegs */ }
      resolve(out);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Flat photo (widest, the set laid out) for the rack; the narrowest one (worn) for the turn.
function useGarments(items, cutUrl) {
  const [g, setG] = useState({});
  const ids = items.map((p) => p.id).join(',');
  useEffect(() => {
    let live = true;
    items.forEach((p) => {
      getShopProduct(p.id).catch(() => null).then(async (d) => {
        const srcs = d?.images?.length ? d.images : [p.image_url].filter(Boolean);
        // Proportions are read on small copies (every photo of the product is looked at); the two
        // kept are then shown in a width for the rack.
        const photos = (await Promise.all(srcs.map((s) => { const c = cutUrl(s); return readPhoto(c || sized(s, 320), !!c).then((r) => r && { ...r, src: c || sized(s, 800) }); }))).filter(Boolean);
        if (!live || !photos.length) return;
        const byRatio = [...photos].sort((a, b) => b.ratio - a.ratio);
        const flat = byRatio[0];
        const worn = byRatio.length > 1 ? byRatio[byRatio.length - 1] : null;
        setG((s) => ({ ...s, [p.id]: { flat, worn, variants: d?.variants || p.variants || [] } }));
      });
    });
    return () => { live = false; };
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  return g;
}

function useWide(query) {
  const [on, setOn] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(query); if (!m) return undefined;
    const f = () => setOn(m.matches); m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
}

function useNow(active) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

// Snow over the section only, and only while it is on screen: three depths of flakes (far
// dots, mid flakes and crystals, near soft blurred ones) drifting in a slow wind.
function sprite(kind) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  if (kind === 'soft') {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(240,245,255,.75)'); r.addColorStop(1, 'rgba(240,245,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  } else {
    g.strokeStyle = '#fff'; g.lineWidth = 3.2; g.lineCap = 'round'; g.translate(32, 32);
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -27);
      g.moveTo(0, -13); g.lineTo(-8, -20); g.moveTo(0, -13); g.lineTo(8, -20);
      g.moveTo(0, -21); g.lineTo(-5, -26); g.moveTo(0, -21); g.lineTo(5, -26);
      g.stroke(); g.rotate(Math.PI / 3);
    }
  }
  return c;
}

function Snow({ host }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; const box = host.current;
    if (!cv || !box) return undefined;
    const g = cv.getContext('2d');
    const dpr = 1; // soft flakes need no retina canvas: a quarter of the pixels to clear each frame
    const soft = sprite('soft'); const crystal = sprite('crystal');
    let w = 0; let h = 0; let flakes = []; let raf = 0; let seen = false; let last = 0;
    const make = (y) => {
      const roll = Math.random();
      const kind = roll < 0.62 ? 'far' : roll < 0.84 ? 'mid' : roll < 0.93 ? 'crystal' : 'near';
      const size = { far: 1.2 + Math.random() * 1.6, mid: 4 + Math.random() * 4, crystal: 9 + Math.random() * 9, near: 14 + Math.random() * 14 }[kind];
      const speed = { far: 16, mid: 34, crystal: 30, near: 62 }[kind] * (0.75 + Math.random() * 0.5);
      return { kind, size, speed, x: Math.random() * w, y: y ?? Math.random() * h, ph: Math.random() * 6.3, rot: Math.random() * 6.3, spin: (Math.random() - 0.5) * 1.2, o: kind === 'near' ? 0.5 + Math.random() * 0.25 : 0.55 + Math.random() * 0.45 };
    };
    // Only a real change of size resizes the canvas (that clears and reallocates it); the flakes
    // already falling stay, a few are added or removed to keep the same density.
    const fit = () => {
      const nw = box.clientWidth; const nh = box.clientHeight;
      if (nw === w && nh === h) return;
      w = nw; h = nh;
      cv.width = w * dpr; cv.height = h * dpr; cv.style.width = `${w}px`; cv.style.height = `${h}px`;
      const n = Math.round(Math.min(140, (w * h) / 4200));
      flakes = flakes.filter((f) => f.x <= w + 30 && f.y <= h + 30).slice(0, n);
      while (flakes.length < n) flakes.push(make());
    };
    const draw = (t) => {
      const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
      const wind = Math.sin(t / 5200) * 14;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.speed * dt; f.x += (wind * (f.kind === 'far' ? 0.4 : 1) + Math.sin(t / 1300 + f.ph) * 9) * dt; f.rot += f.spin * dt;
        if (f.y > h + 30) Object.assign(f, make(-30));
        if (f.x > w + 30) f.x = -30; else if (f.x < -30) f.x = w + 30;
        g.globalAlpha = f.o;
        if (f.kind === 'far') { g.fillStyle = '#f4f7ff'; g.beginPath(); g.arc(f.x, f.y, f.size / 2, 0, 6.29); g.fill(); }
        else if (f.kind === 'crystal') { g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.drawImage(crystal, -f.size / 2, -f.size / 2, f.size, f.size); g.restore(); }
        else g.drawImage(soft, f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
      }
      if (seen) raf = requestAnimationFrame(draw);
    };
    // The canvas is sized (and drawn) only once the section is on screen: sizing it is costly and
    // the section's height still changes while the page loads.
    const ro = new ResizeObserver(() => { if (seen) fit(); }); ro.observe(box);
    if (reduced()) {
      const once = new IntersectionObserver(([e]) => { if (e.isIntersecting) { fit(); draw(0); once.disconnect(); } });
      once.observe(box);
      return () => { once.disconnect(); ro.disconnect(); };
    }
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (seen) { fit(); last = 0; raf = requestAnimationFrame(draw); }
    });
    io.observe(box);
    return () => { io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
  }, [host]);
  return <canvas ref={ref} className="xm__snow" aria-hidden="true" />;
}

// Fairy lights wound around the bar: a thin wire crossing it, a bulb at each turn.
function Lights({ count }) {
  const pts = Array.from({ length: count }, (_, i) => ({ x: (i / (count - 1)) * 100, up: i % 2 === 0 }));
  const d = pts.map((q, i) => `${i ? 'L' : 'M'}${q.x * 10} ${q.up ? 3 : 19}`).join(' ');
  return (
    <div className="xm__lights" aria-hidden="true">
      <svg viewBox="0 0 1000 22" preserveAspectRatio="none"><path d={d} /></svg>
      {pts.map((q, i) => <i key={i} className={`c${i % 3}${q.up ? ' up' : ''}`} style={{ left: `${q.x}%`, animationDelay: `${(i * 0.41) % 2.6}s` }} />)}
    </div>
  );
}

function Peg() {
  return (
    <svg viewBox="0 0 14 34" aria-hidden="true">
      <path d="M2.5 1h4l.6 32H3.4Z" fill="#c6f135" /><path d="M7.5 1h4L10.6 33H7.4Z" fill="#a9d11d" />
      <rect x="1" y="12" width="12" height="5" rx="2.5" fill="#1a1b15" /><rect x="2.3" y="13.3" width="9.4" height="2.4" rx="1.2" fill="#8e9083" />
    </svg>
  );
}

const MAX_SWING = 7; // degrees: a gentle sway, never a lurch

export default function XmasRack({ items, cutUrl, onAdd, onOpen }) {
  const { t } = useTranslation();
  const host = useRef(null);
  const track = useRef(null);
  const swings = useRef([]);
  const fronts = useRef([]);
  const phys = useRef(items.map(() => ({ a: 0, v: 0 })));
  const loop = useRef(0);
  const [sel, setSel] = useState(0);
  const [turned, setTurned] = useState({});
  const [sizes, setSizes] = useState({});
  const [needSize, setNeedSize] = useState(0);
  const garments = useGarments(items, cutUrl);
  const now = useNow(true);
  // wide screens: the tree and the snowman stand on the snow on each side of the rail
  const wide = useWide('(min-width: 1240px)');

  // ── swinging: a well-damped spring per garment (one soft overshoot, settles in about half a second),
  // driven only while something moves; the angle goes straight to transform (no style recalculation). ──
  const step = () => {
    let prev = 0;
    const tick = (tm) => {
      if (!prev) prev = tm - 16;
      const dt = Math.min(0.032, (tm - prev) / 1000); prev = tm;
      let moving = false;
      phys.current.forEach((s, i) => {
        s.v += (-46 * s.a - 10 * s.v) * dt; s.a = Math.max(-MAX_SWING, Math.min(MAX_SWING, s.a + s.v * dt));
        if (Math.abs(s.a) > 0.02 || Math.abs(s.v) > 0.05) moving = true; else { s.a = 0; s.v = 0; }
        const el = swings.current[i]; if (el) el.style.transform = `rotate(${s.a.toFixed(2)}deg)`;
      });
      loop.current = moving ? requestAnimationFrame(tick) : 0;
    };
    loop.current = requestAnimationFrame(tick);
  };
  const kick = (i, v) => {
    if (reduced()) return;
    const s = phys.current[i]; if (!s) return;
    s.v = Math.max(-90, Math.min(90, s.v + v));
    if (!loop.current) step();
  };
  useEffect(() => () => cancelAnimationFrame(loop.current), []);
  useEffect(() => { phys.current = items.map((_, i) => phys.current[i] || { a: 0, v: 0 }); }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // The garment in the middle of the rail is the one on the tag (phones); a swipe swings them all.
  const lastScroll = useRef({ x: 0, t: 0 });
  const scrollFrame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);
  // Scroll events come faster than frames: measure once per frame, never in the middle of one.
  const onScroll = () => { if (!scrollFrame.current) scrollFrame.current = requestAnimationFrame(afterScroll); };
  const afterScroll = (tm) => {
    scrollFrame.current = 0;
    const el = track.current; if (!el) return;
    const x = el.scrollLeft;
    const dt = tm - lastScroll.current.t;
    if (dt > 0 && dt < 120) { const vel = (x - lastScroll.current.x) / dt; items.forEach((_, i) => kick(i, -vel * 9)); }
    lastScroll.current = { x, t: tm };
    if (el.scrollWidth <= el.clientWidth + 4) return;
    const mid = el.getBoundingClientRect().left + el.clientWidth / 2;
    let best = 0; let dist = Infinity;
    swings.current.forEach((sw, i) => { const r = sw?.parentElement?.getBoundingClientRect(); if (!r) return; const d = Math.abs(r.left + r.width / 2 - mid); if (d < dist) { dist = d; best = i; } });
    setSel((s) => { if (s !== best) whoosh(); return best; });
  };
  const center = (i) => {
    const el = track.current; const it = swings.current[i]?.parentElement;
    if (!el || !it || el.scrollWidth <= el.clientWidth + 4) return;
    const a = el.getBoundingClientRect(); const b = it.getBoundingClientRect();
    el.scrollBy({ left: b.left + b.width / 2 - (a.left + a.width / 2), behavior: reduced() ? 'auto' : 'smooth' });
  };
  const pick = (i) => {
    if (i === sel) {
      const g = garments[items[i].id];
      if (g?.worn) { setTurned((s) => ({ ...s, [items[i].id]: !s[items[i].id] })); jingle(); }
      kick(i, 55);
      return;
    }
    setSel(i); center(i); kick(i, 40); whoosh();
  };
  const onHover = (i, e) => { if (e.pointerType === 'mouse') kick(i, Math.max(-6, Math.min(6, e.movementX)) * 0.9); };

  const p = items[Math.min(sel, items.length - 1)];
  const g = p ? garments[p.id] : null;
  const variants = (g?.variants?.length ? g.variants : p?.variants) || [];
  const size = variants.find((v) => v.id === sizes[p?.id]) || null;
  const soldOut = p && (!p.in_stock || (variants.length > 0 && !variants.some((v) => v.in_stock)));

  const add = () => {
    if (variants.length && !size) { setNeedSize((n) => n + 1); return; }
    onAdd(p, size, fronts.current[sel]);
    kick(sel, -60);
  };

  // Lede numbers from the products themselves.
  const sameDeal = items.every((x) => x.promo === items[0].promo && x.price === items[0].price);
  const names = useMemo(() => [...new Set(items.flatMap((x) => (garments[x.id]?.variants || x.variants || []).map((v) => v.name)))], [items, garments]);
  const left = Math.max(0, XMAS_END - now);
  const parts = [Math.floor(left / 864e5), Math.floor(left / 36e5) % 24, Math.floor(left / 6e4) % 60, Math.floor(left / 1e3) % 60];
  if (!items.length || left <= 0) return null;
  const pad = (n) => String(n).padStart(2, '0');
  const units = [t('shop.xmasD', 'j'), t('shop.xmasH', 'h'), t('shop.xmasM', 'min'), t('shop.xmasS', 's')];

  return (
    <section ref={host} id="noel" className="xm" aria-labelledby="xm-title">
      <span className="xm__stars" aria-hidden="true" />
      <span className="xm__moon" aria-hidden="true" />
      <Snow host={host} />

      <header className="xm__head">
        {!wide && <Tree className="is-head" />}
        <h2 id="xm-title"><span className="xm__w1">{t('shop.xmasA', 'Spécial')}<SantaHat /></span> {t('shop.xmasB', 'Noël')}</h2>
        <p className="xm__lede">
          {items.length === 1
            ? t('shop.xmasLede1', 'Survêtement d’entraînement à {{price}} au lieu de {{old}}.', { price: dh(items[0].promo), old: dh(items[0].price) })
            : sameDeal
            ? t('shop.xmasLede', '{{n}} survêtements d’entraînement à {{price}} au lieu de {{old}}.', { n: items.length, price: dh(items[0].promo), old: dh(items[0].price) })
            : t('shop.xmasLedeFrom', '{{n}} survêtements d’entraînement en promo, dès {{price}}.', { n: items.length, price: dh(Math.min(...items.map((x) => x.promo))) })}
          {names.length > 1 && <> {t('shop.xmasSizes', 'Tailles {{from}} à {{to}}.', { from: names[0], to: names[names.length - 1] })}</>}
          {' '}<b>{t('shop.xmasGift', 'L’idée cadeau, pour toi ou pour un proche.')}</b>
        </p>
        <div className="xm__clock" role="timer" aria-label={t('shop.xmasEndsAria', 'L’offre se termine le 31 décembre à minuit')}>
          <span className="xm__clock-l">{t('shop.xmasEnds', 'Fin de l’offre dans')}</span>
          <span className="xm__clock-t" dir="ltr">
            {parts.map((n, i) => <span key={i}><b>{i ? pad(n) : n}</b><small>{units[i]}</small></span>)}
          </span>
        </div>
      </header>

      <div className="xm__scene">
      <Forest />
      <div className="xm__track" ref={track} onScroll={onScroll}>
        <div className="xm__rail" style={{ '--n': items.length }}>
          <span className="xm__bar" aria-hidden="true" />
          <Lights count={items.length * 8 + 3} />
          {items.map((x, i) => {
            const gx = garments[x.id];
            const on = i === sel;
            const flip = !!turned[x.id];
            return (
              <div key={x.id} className={`xm__hang${on ? ' is-on' : ''}`}>
                <button
                  type="button" className="xm__swing" ref={(el) => { swings.current[i] = el; }}
                  onClick={() => pick(i)} onPointerMove={(e) => onHover(i, e)}
                  aria-pressed={on}
                  aria-label={on && gx?.worn ? `${x.name} — ${flip ? t('shop.xmasFlat', 'voir à plat') : t('shop.xmasWorn', 'voir porté')}` : x.name}
                >
                  <span className={`xm__flip${flip ? ' is-turned' : ''}${gx ? '' : ' is-wait'}`}>
                    <span className={`xm__face is-front${gx && !gx.flat.isCut ? ' is-raw' : ''}`}>
                      {gx && <img ref={(el) => { fronts.current[i] = el; }} src={gx.flat.src} alt={`${x.name} — ${t('shop.photoView', 'vue')} 1`} draggable="false" />}
                      {gx?.flat.isCut && gx.flat.pins.map((pin, k) => <span key={k} className="xm__peg" style={{ left: `${pin.x}%`, top: `${pin.y}%` }}><Peg /></span>)}
                    </span>
                    {gx?.worn && (
                      <span className={`xm__face is-back${gx.worn.isCut ? '' : ' is-raw'}`}>
                        <img src={gx.worn.src} alt={`${x.name} — ${t('shop.photoView', 'vue')} 2`} draggable="false" loading="lazy" />
                      </span>
                    )}
                  </span>
                </button>
                <span className="xm__spot" aria-hidden="true" />
              </div>
            );
          })}
        </div>
      </div>

      </div>

      <div className="xm__ground">
      <Hills />
      {wide && <Tree className="is-side" />}
      {wide && <Snowman className="is-side" />}
      <div className="xm__nav">
        <div className="xm__dots" role="group" aria-label={t('shop.xmasModels', 'Modèles')}>
          {items.map((x, i) => <button key={x.id} type="button" aria-pressed={i === sel} aria-label={x.name} onClick={() => pick(i)} />)}
        </div>
        <span className="xm__hint">
          {g?.worn ? <RotateCw size={14} aria-hidden="true" /> : <Hand size={14} aria-hidden="true" />}
          {g?.worn ? (window.matchMedia?.('(hover: hover)').matches ? t('shop.xmasHintClick', 'Clique sur le survêtement pour le voir porté') : t('shop.xmasHint', 'Touche le survêtement pour le voir porté')) : t('shop.xmasHintSwipe', 'Glisse pour voir les modèles')}
        </span>
      </div>

      {p && (
        <article key={p.id} className="xm__tag" aria-live="polite">
          <span className="xm__string" aria-hidden="true" />
          <span className="xm__hole" aria-hidden="true" />
          <Holly />
          <span className="xm__stamp" aria-hidden="true"><b dir="ltr">−{pct(p)}%</b></span>
          <h3>{p.name}</h3>
          <p className="xm__set">{t('shop.xmasSet', 'Ensemble veste + pantalon')}</p>
          <p className="xm__price">
            <s>{dh(p.price)}</s>
            <b>{dh(p.promo)}</b>
            <span className="xm__save">{t('shop.xmasSave', '{{amount}} d’économie', { amount: dh(Math.round(p.price - p.promo)) })}</span>
          </p>

          {variants.length > 0 && (
            <fieldset className={`xm__sizes${needSize ? ' is-need' : ''}`} key={needSize}>
              <legend>{t('shop.size', 'Taille')}{size ? <> : <b>{size.name}</b></> : ''}</legend>
              <div role="radiogroup" aria-label={t('shop.size', 'Taille')}>
                {variants.map((v) => (
                  <button
                    key={v.id} type="button" role="radio" aria-checked={size?.id === v.id} disabled={!v.in_stock}
                    onClick={() => { setSizes((s) => ({ ...s, [p.id]: v.id })); setNeedSize(0); }}
                  >
                    {v.name}
                    {v.in_stock && v.low_stock && <small>{t('shop.xmasLast', 'dernières')}</small>}
                  </button>
                ))}
              </div>
              {needSize > 0 && <p className="xm__need" role="alert">{t('shop.xmasPickSize', 'Choisis d’abord ta taille')}</p>}
            </fieldset>
          )}

          {soldOut
            ? <p className="xm__out">{t('shop.outOfStockLong', 'Rupture de stock pour le moment')}</p>
            : (
              <button type="button" className="xm__add" onClick={add}>
                <ShoppingBag size={18} aria-hidden="true" />
                {t('shop.xmasAdd', 'Ajouter au panier')} <span className="xm__dot" aria-hidden="true">·</span> <bdi>{dh(p.promo)}</bdi>
              </button>
            )}
          <div className="xm__foot">
            <span>{t('shop.factCod', 'Paiement à la livraison')} · {t('shop.factPickup', 'Retrait gratuit à la salle')}</span>
            <button type="button" className="xm__more" onClick={() => onOpen(p)}>{t('shop.xmasMore', 'Voir la fiche')} <ArrowRight size={14} className="flip-rtl" aria-hidden="true" /></button>
          </div>
        </article>
      )}
      {!wide && (
        <div className="xm__vignette">
          <Snowman />
          <p>{t('shop.xmasWish', 'Joyeuses fêtes de toute l’équipe ASAAS Club !')}</p>
        </div>
      )}
      </div>
    </section>
  );
}
