// Shop search engine: every typed word must match a whole word (accents, case and plurals ignored),
// small typos forgiven, product tags and common French / English / Arabic words understood.
// Ranking: name > tags > flavours > category > description, products in stock first on a tie.
import { SHOP_TAGS } from './shop/shopTags';

// Arabic short vowels, Quranic marks and the tatweel stretch.
const ARABIC_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g;
const NOT_LETTER = /[^a-z0-9\u0600-\u06FF]+/;
// Little words that carry no meaning in a product search ("prise de masse" -> "prise masse").
const STOPWORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'et', 'en', 'pour', 'au', 'aux', 'of', 'the', 'for', 'and', 'with', 'avec']);

// One comparable form per word: no accents, lower case, Arabic letter variants folded.
export const fold = (s) => (s || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(ARABIC_MARKS, '')
  .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627').replace(/\u0629/g, '\u0647').replace(/\u0649/g, '\u064A');

// Singular form so "gants" finds "gant" and "proteines" finds "proteine" ("mass" and "iso100" stay as they are).
const stem = (w) => (w.length > 3 && /[sx]$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w);
export const words = (s) => fold(s).split(NOT_LETTER).filter(Boolean);
const stems = (s) => words(s).map(stem);
const compact = (s) => words(s).join('');

const SYNONYM_GROUPS = [
  ['whey', 'proteine', 'protein', 'isolate', 'isolat', 'بروتين', 'واي'],
  ['creatine', 'creatin', 'kreatin', 'كرياتين'],
  ['gainer', 'mass', 'masse', 'grossir', 'ماس', 'جينر', 'جاينر'],
  ['preworkout', 'booster', 'pump', 'energie', 'energy', 'طاقه'],
  ['vitamine', 'vitamin', 'multivitamine', 'multivitamin', 'فيتامين', 'فيتامينات'],
  ['omega', 'omega3', 'fish', 'اوميغا', 'اوميجا'],
  ['bcaa', 'eaa', 'amino', 'امينو'],
  ['collagene', 'collagen', 'كولاجين'],
  ['magnesium', 'مغنيسيوم'],
  ['zinc', 'زنك'],
  ['bruleur', 'burner', 'carnitine', 'fatburner', 'minceur', 'حارق'],
  ['chocolat', 'chocolate', 'choco', 'cacao', 'شوكولا', 'شوكولاته'],
  ['vanille', 'vanilla', 'فانيلا'],
  ['fraise', 'strawberry', 'فراوله'],
  ['gant', 'glove', 'قفازات'],
  ['ceinture', 'belt', 'حزام'],
  ['shaker', 'شيكر'],
  ['tshirt', 'teeshirt', 'maillot', 'تيشيرت'],
].map((g) => [...new Set(g.map((w) => stem(compact(w))))]);

const SYNONYMS = new Map();
SYNONYM_GROUPS.forEach((g) => g.forEach((w) => SYNONYMS.set(w, g)));

// Extra words each tag answers to, on top of its slug and its French / Arabic labels.
const TAG_EXTRA = {
  proteine: 'protein whey isolat isolate hydrolysat بروتين واي',
  creatine: 'creatin kreatin كرياتين',
  gainer: 'gainer mass masse grossir ماس جينر جاينر',
  'pre-workout': 'preworkout booster pump energie energy طاقه',
  'acides-amines': 'bcaa eaa amino امينو',
  'vitamines-mineraux': 'vitamine vitamin multivitamine multivitamin mineraux فيتامين فيتامينات',
  'omega-3': 'omega omega3 fish اوميغا اوميجا',
  collagene: 'collagen كولاجين',
  bruleur: 'burner carnitine fatburner minceur حارق',
  'bien-etre': 'ashwagandha stress sommeil',
  gants: 'glove قفازات',
  ceinture: 'belt حزام',
  protections: 'protege protection tibia dent',
  chaussettes: 'chaussette socks',
  survetement: 'tracksuit jogging',
  't-shirt': 'tshirt teeshirt maillot تيشيرت',
  kimono: 'karate',
};
const TAG_WORDS = Object.fromEntries(SHOP_TAGS.map((t) => [t.slug, new Set(
  stems(`${t.slug} ${t.label} ${t.ar} ${TAG_EXTRA[t.slug] || ''}`).filter((w) => w.length > 2 && !STOPWORDS.has(w)),
)]));

// Edit distance with swapped letters counted once ("protien" → "protein" is one slip).
export function distance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}
// Typos are only forgiven on longer words: a short word must be typed right.
const tolerance = (w) => (w.length >= 8 ? 2 : w.length >= 5 ? 1 : 0);

// The words a typed word can stand for: itself, its synonyms, or the synonyms of what it was probably meant to be.
function alternatives(token) {
  const group = SYNONYMS.get(token)
    || (token.length >= 5 && SYNONYM_GROUPS.find((g) => g.some((w) => distance(w, token, 1) <= 1)));
  return group ? [token, ...group.filter((w) => w !== token)] : [token];
}

const queryTokens = (q) => stems(q).filter((w) => !STOPWORDS.has(w) && (w.length > 1 || /\d/.test(w)));

const NAME = 10;
const TAG = 7;
const VARIANT = 5;
const TYPO = 4;
const CATEGORY = 4;
const COMPLETION = 3;
const DESCRIPTION = 2;

// Best score of one typed word on one product. `last` allows completing the word still being typed,
// `typos` forgiving a slip (only tried when nothing matches as typed, so "proteine" never finds "protège").
function scoreToken(token, idx, last, typos) {
  let best = 0;
  let variant = null;
  alternatives(token).forEach((a, i) => {
    const weight = i === 0 ? 1 : 0.8;
    let s = 0;
    if (idx.name.includes(a)) s = NAME;
    else if (idx.tagWords.has(a)) s = TAG;
    const v = !s && idx.variants.find((x) => x.words.includes(a));
    if (v) { s = VARIANT; variant = v.variant; }
    if (!s && typos && i === 0 && tolerance(a) && idx.name.some((w) => distance(w, a, tolerance(a)) <= tolerance(a))) s = TYPO;
    if (!s && idx.category.includes(a)) s = CATEGORY;
    if (!s && last && i === 0 && a.length >= 3 && (idx.name.some((w) => w.startsWith(a)) || [...idx.tagWords].some((w) => w.startsWith(a)))) s = COMPLETION;
    if (!s && a.length >= 3 && idx.description.includes(a)) s = DESCRIPTION;
    if (s * weight > best) best = s * weight;
  });
  return { score: best, variant };
}

// Built once per product list and language: the words each product can be found by.
export function createSearch(products, catLabel) {
  const index = products.map((p) => ({
    p,
    name: stems(p.name),
    nameText: ` ${stems(p.name).join(' ')} `,
    tagWords: new Set((p.tags || []).flatMap((t) => [...(TAG_WORDS[t] || stems(t))])),
    category: stems(`${p.category || ''} ${catLabel(p.category) || ''}`),
    description: stems(p.description),
    variants: (p.variants || []).map((v) => ({ variant: v, words: stems(v.name) })),
  }));
  const vocabulary = [...new Set(index.flatMap((i) => i.name).filter((w) => w.length >= 3 && !/^\d+$/.test(w)))];

  // `complete`: the last word may still be half typed (live search box), so it may match the start of a name word.
  const search = (q, { complete = false } = {}) => {
    const tokens = queryTokens(q);
    if (!tokens.length) return [];
    const typing = complete && !/\s$/.test(q);
    const exact = run(tokens, typing, false);
    return exact.length ? exact : run(tokens, typing, true);
  };

  const run = (tokens, typing, typos) => {
    const phrase = ` ${tokens.join(' ')} `;
    const results = [];
    index.forEach((idx) => {
      let total = 0;
      let variant = null;
      let weak = false;
      for (let k = 0; k < tokens.length; k++) {
        const r = scoreToken(tokens[k], idx, typing && k === tokens.length - 1, typos);
        if (!r.score) return;
        total += r.score;
        if (r.score <= DESCRIPTION) weak = true;
        variant = variant || r.variant;
      }
      if (tokens.length > 1 && idx.nameText.includes(phrase)) total += idx.nameText.startsWith(phrase) ? 8 : 5;
      if (idx.p.in_stock) total += 2;
      results.push({ p: idx.p, score: total, variant, weak });
    });
    // A product found only through its description is dropped when others match by name or tag.
    const strong = results.some((r) => !r.weak);
    return results.filter((r) => !strong || !r.weak).sort((a, b) => b.score - a.score);
  };

// "Did you mean": each unknown word swapped for the closest word of a product name.
  const suggest = (q) => {
    const tokens = queryTokens(q);
    let changed = false;
    const fixed = tokens.map((tk) => {
      if (vocabulary.includes(tk) || SYNONYMS.has(tk)) return tk;
      let best = null;
      let bestD = 3;
      vocabulary.forEach((w) => {
        const d = distance(w, tk, 2);
        if (d < bestD && d <= Math.max(1, tolerance(tk) + 1)) { best = w; bestD = d; }
      });
      if (best) { changed = true; return best; }
      return tk;
    });
    const next = fixed.join(' ');
    return changed && search(next).length ? next : null;
  };

  return { search, suggest };
}

// Splits text into plain and matched parts so the typed words can be highlighted in a product name.
export function highlight(text, q) {
  const tokens = queryTokens(q).flatMap((tk) => alternatives(tk)).filter((w) => w.length >= 2);
  if (!text || !tokens.length) return [{ text, hit: false }];
  let folded = '';
  const origin = [];
  [...text].forEach((ch, i) => {
    const f = fold(ch).replace(new RegExp(NOT_LETTER.source, 'g'), '');
    for (const c of f) { folded += c; origin.push(i); }
  });
  const chars = [...text];
  const hit = new Array(chars.length).fill(false);
  tokens.forEach((tk) => {
    let at = folded.indexOf(tk);
    while (at !== -1) {
      for (let k = at; k < at + tk.length; k++) hit[origin[k]] = true;
      at = folded.indexOf(tk, at + tk.length);
    }
  });
  // Spaces between two highlighted letters belong to the same highlight.
  for (let i = 1; i < chars.length - 1; i++) if (!hit[i] && /\s/.test(chars[i]) && hit[i - 1] && hit[i + 1]) hit[i] = true;
  const parts = [];
  chars.forEach((ch, i) => {
    const last = parts[parts.length - 1];
    if (last && last.hit === hit[i]) last.text += ch; else parts.push({ text: ch, hit: hit[i] });
  });
  return parts;
}
