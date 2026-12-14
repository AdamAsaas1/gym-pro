// Art of the Christmas space. The decorated fir and the snowman are photoreal 3D renders
// (three.js, rendered offline into public/xmas/); two extra layers carry the glow of each
// half of the light string so they can twinkle out of phase. The Santa hat on the title,
// the holly on the gift tag and the snowy forest on the horizon are authored SVG.

const RED = '#cf3329';
const SNOW = '#eef3fb';

// Each render ships a 320 px copy next to the 600 px original; srcset lets a phone or a
// 1x screen take the light one while a 2-3x screen still gets enough pixels.
const treeSet = (name) => `/xmas/${name}-320.webp 320w, /xmas/${name}.webp 600w`;

export function Tree({ className = '' }) {
  const sizes = className.includes('is-side') ? 'clamp(200px, 17vw, 300px)' : 'min(42vw, 200px)';
  return (
    <span className={`xm-tree ${className}`} aria-hidden="true">
      <img src="/xmas/tree.webp" srcSet={treeSet('tree')} sizes={sizes} width="600" height="951" alt="" decoding="async" draggable="false" />
      <img className="xm-tree__tw is-a" src="/xmas/tree-lights-a.webp" srcSet={treeSet('tree-lights-a')} sizes={sizes} width="600" height="951" alt="" loading="lazy" decoding="async" draggable="false" />
      <img className="xm-tree__tw is-b" src="/xmas/tree-lights-b.webp" srcSet={treeSet('tree-lights-b')} sizes={sizes} width="600" height="951" alt="" loading="lazy" decoding="async" draggable="false" />
    </span>
  );
}

export function Snowman({ className = '' }) {
  return <img className={`xm-snowman ${className}`} src="/xmas/snowman.webp" srcSet="/xmas/snowman-260.webp 260w, /xmas/snowman.webp 480w" sizes={className.includes('is-side') ? 'clamp(190px, 15vw, 260px)' : '118px'} width="480" height="599" alt="" loading="lazy" decoding="async" draggable="false" aria-hidden="true" />;
}

export function SantaHat() {
  return (
    <svg className="xm-hat" viewBox="0 0 64 50" aria-hidden="true">
      <path d="M8 36 Q18 8 44 6 Q60 8 58 26 Q52 18 44 22 Q46 30 50 36 Z" fill={RED} />
      <path d="M44 6 Q60 8 58 26 Q55 20 50 20 Q52 12 44 6Z" fill="#a92820" />
      <rect x="3" y="32" width="52" height="13" rx="6.5" fill={SNOW} />
      <circle cx="57" cy="27" r="7" fill={SNOW} />
    </svg>
  );
}

export function Holly() {
  return (
    <svg className="xm-holly" viewBox="0 0 80 52" aria-hidden="true">
      <path d="M38 30 C30 20 22 24 16 18 C18 24 10 26 6 24 C10 30 6 34 2 36 C10 38 14 44 12 50 C20 44 28 42 38 30Z" fill="#1f6b40" />
      <path d="M38 30 C24 34 16 38 12 50" stroke="#3f9a63" strokeWidth="1.4" fill="none" />
      <path d="M40 30 C50 18 58 22 64 14 C64 22 72 22 78 20 C74 28 78 32 80 36 C72 36 66 42 66 50 C58 42 50 42 40 30Z" fill="#185a35" />
      <path d="M40 30 C54 34 62 40 66 50" stroke="#3f9a63" strokeWidth="1.4" fill="none" />
      <circle cx="35" cy="30" r="5.5" fill={RED} /><circle cx="44" cy="31" r="5.5" fill={RED} /><circle cx="39.5" cy="23" r="5.5" fill="#e0453a" />
      <circle cx="37.5" cy="21.5" r="1.6" fill="#fff" opacity=".7" /><circle cx="33" cy="28.5" r="1.4" fill="#fff" opacity=".6" />
    </svg>
  );
}

// Snowy pines on the horizon, as repeating backgrounds (far and near rows).
function pines(color, snow, list, w, h) {
  const body = list.map(([x, ph]) => {
    const tiers = [0, 1, 2].map((k) => {
      const top = h - ph + k * ph * 0.26; const bot = top + ph * 0.42; const hw = 7 + k * 6 + ph * 0.08;
      const capB = top + (bot - top) * 0.32;
      return `<path d="M${x} ${top} L${x + hw} ${bot} L${x - hw} ${bot}Z" fill="${color}"/>${snow ? `<path d="M${x} ${top} L${x + hw * 0.32} ${capB} L${x + 2} ${capB - 2} L${x - 3} ${capB + 1} L${x - hw * 0.32} ${capB}Z" fill="${snow}"/>` : ''}`;
    }).join('');
    return `${tiers}<rect x="${x - 2}" y="${h - 6}" width="4" height="6" fill="${color}"/>`;
  }).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`)}")`;
}
const FAR = pines('#17283a', '#3a5068', [[18, 70], [52, 96], [86, 62], [120, 110], [158, 78], [196, 100], [232, 66], [268, 90]], 300, 120);
const NEAR = pines('#0c1720', '#cfdbea', [[30, 104], [96, 76], [150, 120], [214, 88], [262, 70]], 300, 130);

export function Forest() {
  return (
    <div className="xm-forest" aria-hidden="true">
      <i style={{ backgroundImage: FAR }} />
      <i style={{ backgroundImage: NEAR }} />
    </div>
  );
}

// The snow field's edge: two rows of soft hills.
export function Hills() {
  return (
    <svg className="xm-hills" viewBox="0 0 1200 90" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 52 C140 18 260 30 380 44 S640 14 800 36 S1060 54 1200 26 V90 H0Z" fill="#b8c7dc" />
      <path d="M0 64 C160 40 300 58 460 50 S760 30 900 52 S1110 66 1200 50 V90 H0Z" fill="#dce5f1" />
    </svg>
  );
}
