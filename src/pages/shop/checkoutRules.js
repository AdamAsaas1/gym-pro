// Rules of the shop's cart and order form, kept free of React and i18n so `npm test` (node --test,
// checkoutRules.test.js) can check them without a browser. Shop.jsx turns the codes into messages.

// 06 12 34 56 78, +212 6…, 00212 6…: a Moroccan mobile or landline once spaces, dashes, dots
// and brackets are removed. The server applies the same rule (normalize_phone in shop.py).
export const MOROCCAN_PHONE = /^(?:\+212|00212|0)[5-7]\d{8}$/;
export const MIN_ADDRESS = 5; // as the server (MIN_ADDRESS in shop.py)

// The city the order goes to: the one picked, or the one typed after "Autre ville…".
export const orderCity = (form) => (form.city === '__other' ? form.otherCity.trim() : form.city);

// What stops the order, by field: {} when it can be sent. `bot` is the hidden field only robots fill
// (the server refuses those orders too).
export const checkoutProblems = (form) => {
  const e = {};
  if (form.name.trim().replace(/\s+/g, ' ').length < 2) e.name = 'name';
  if (!MOROCCAN_PHONE.test(form.phone.replace(/[\s\-.()]/g, ''))) e.phone = 'phone';
  if (form.delivery === 'delivery') {
    const city = orderCity(form);
    if (form.city === '__other' && !city) e.city = 'otherCity';
    else if (!city) e.city = 'city';
    if (form.address.trim().length < MIN_ADDRESS) e.address = 'address';
  }
  if ((form.website || '').trim()) e.bot = 'bot';
  return e;
};

// What a shaker is for, from the cart's lines ({ product }): 'protein' (a protein or a gainer),
// 'other' (creatine, pre-workout, amino acids, cream of rice, or a supplement without tags), or
// null: a shaker is already there, or nothing to mix (capsules, accessories, clothing).
const SHAKE_PROTEIN = ['proteine', 'gainer'];
const SHAKE_OTHER = ['creatine', 'pre-workout', 'acides-amines', 'glucides'];
const hasTag = (p, tag) => !!p.tags?.includes(tag);
export const isShaker = (p) => hasTag(p, 'shaker') || /shaker/i.test(p.name || '');
export const shakerUse = (lines) => {
  if (lines.some((l) => isShaker(l.product))) return null;
  if (lines.some((l) => SHAKE_PROTEIN.some((tg) => hasTag(l.product, tg)))) return 'protein';
  if (lines.some((l) => SHAKE_OTHER.some((tg) => hasTag(l.product, tg)) || (l.product.category === 'supplements' && !l.product.tags?.length))) return 'other';
  return null;
};
