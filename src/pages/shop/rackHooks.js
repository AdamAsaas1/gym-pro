// Loading the 3D module on demand, and the plate pictures it draws for the flat parts of the page.
import { useEffect, useState } from 'react';

const webgl = (() => {
  let ok = null;
  return () => {
    if (ok !== null) return ok;
    try { const c = document.createElement('canvas'); ok = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { ok = false; }
    return ok;
  };
})();
let rackPromise = null;
export function loadRack() {
  if (!webgl()) return Promise.reject(new Error('no webgl'));
  if (!rackPromise) {
    rackPromise = (document.fonts?.load('900 120px "Big Shoulders Display"') || Promise.resolve())
      .catch(() => {})
      .then(() => import('./rack3d'));
  }
  return rackPromise;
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
