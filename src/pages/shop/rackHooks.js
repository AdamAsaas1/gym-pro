// Loading the 3D module on demand, and the plate pictures it draws for the flat parts of the page.
import { useEffect, useState } from 'react';

// WebGL only with a real graphics chip: a browser that would draw it in software (no GPU, or a
// GPU it does not trust: failIfMajorPerformanceCaveat) keeps the flat CSS plates, since drawing the
// 3D plate there takes the main thread every frame and the page stops answering taps.
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
const probeHere = () => {
  try {
    const opts = { failIfMajorPerformanceCaveat: true };
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', opts) || c.getContext('webgl', opts);
    const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const ok = !!gl && !SOFTWARE.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return ok;
  } catch { return false; }
};
// The question is asked in a worker (glProbe.worker.js) where the browser allows WebGL there; a
// browser without WebGL in workers (older Safari) is asked here, where a real GPU answers at once.
let glAnswer = null;
const webgl = () => {
  if (glAnswer) return glAnswer;
  glAnswer = new Promise((resolve) => {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') { resolve(probeHere()); return; }
    let worker;
    try { worker = new Worker(new URL('./glProbe.worker.js', import.meta.url), { type: 'module' }); } catch { resolve(probeHere()); return; }
    const done = (ok) => { worker.terminate(); resolve(ok); };
    worker.onmessage = (e) => done(e.data?.gl ? !!e.data.ok : probeHere());
    worker.onerror = () => done(probeHere());
    worker.postMessage(0);
  });
  return glAnswer;
};
let rackPromise = null;
export function loadRack() {
  return webgl().then((ok) => {
    if (!ok) throw new Error('no hardware webgl');
    if (!rackPromise) {
      rackPromise = (document.fonts?.load('900 120px "Big Shoulders Display"') || Promise.resolve())
        .catch(() => {})
        .then(() => import('./rack3d'));
    }
    return rackPromise;
  });
}

// Front pictures of real plates, published as CSS variables (--pf black, --pfl lime) for the
// card backdrops and categories. Until they exist, the CSS draws a flat plate.
export function usePlateImages() {
  useEffect(() => {
    let alive = true;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
    idle(() => loadRack().then((m) => {
      if (!alive) return;
      const root = document.documentElement.style;
      root.setProperty('--pf', `url(${m.plateImage({ big: '20', small: 'KG' })})`);
      root.setProperty('--pfl', `url(${m.plateImage({ big: '20', small: 'KG', lime: true })})`);
    }).catch(() => {}));
    return () => { alive = false; };
  }, []);
}

export function usePlateImage(spec) {
  const [url, setUrl] = useState(null);
  const key = `${spec.big}${spec.small}${spec.lime}`;
  useEffect(() => {
    let alive = true;
    loadRack().then((m) => { if (alive) setUrl(m.plateImage(spec)); }).catch(() => {});
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return url;
}

// Marks each part of the page (main's sections, the footer) data-off while it is out of the
// screen: ShopRack.css pauses its CSS animations, so the browser does no work for them every frame.
// Sections that appear later (catalogue loaded, legal page…) are picked up as they come.
export function usePauseOffscreen(root) {
  useEffect(() => {
    const main = root.current?.querySelector('main');
    if (!main || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => e.target.toggleAttribute('data-off', !e.isIntersecting));
    }, { rootMargin: '150px 0px' });
    const watch = () => {
      io.disconnect();
      [...main.children, root.current.querySelector('.ps-footer')].filter(Boolean).forEach((el) => io.observe(el));
    };
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(main, { childList: true });
    return () => { mo.disconnect(); io.disconnect(); };
  }, [root]);
}
