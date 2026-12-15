import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShoppingBag, Plus, Minus, X, Search, Truck, Store, Phone, MessageCircle, Instagram, Trash2, ChevronLeft, ArrowRight,
  Menu, MapPin, Heart, Share2, Check, Wallet, Dumbbell, Shirt, FlaskConical, LayoutGrid, Package, SlidersHorizontal, Clock3,
  ChevronRight, SearchX, CornerDownLeft, Gift, Volume2, VolumeX, RotateCw, Navigation,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { getShopInfo, getShopLegal, getShopProducts, takeShopProducts, getShopProduct, createShopOrder, trackShopOrder, getShopPacks, getShopPromos, createStockAlert } from '../api/client';
import { SHOP_ORIGIN, LEGAL_SLUGS, langFromPath, legalLabel, legalPath, legalSlug, linkedProductId, productLink, productPath, queryWithoutProduct, shopBase, unknownShopPath } from './shopUrls';
import { createSearch, fold, highlight } from './shopSearch';
import { CartBar, HeroPlate } from './shop/RackParts';
import { usePauseOffscreen, usePlateImages } from './shop/rackHooks';
import { StoryBubbles, StoryViewer } from './shop/Stories';
import { clank, isMuted, onMuteChange, puff, puffAt, setMuted, whoosh } from './shop/fx';
import CUTOUTS from './shop/cutouts.json';
import BLACKOUTS from './shop/blackouts.json';
import PRODUCTS_AR from './shop/products-ar.json';
import { TAG_BY_SLUG, tagHeading, tagLabel, tagPageTitle } from './shop/shopTags';
import { checkoutProblems, isShaker, orderCity, shakerUse } from './shop/checkoutRules';
import { plainText } from './shop/plainText';
import { money } from './shop/money';
import XmasRack from './shop/XmasRack';
import ShopMissing from './shop/ShopMissing';
import ShopLegal from './shop/ShopLegal';
import { isXmasItem, xmasOn } from './shop/xmas';
import './Shop.css';
import './ShopRack.css';

const CART_KEY = 'asaas_shop_cart_v1';
const UTM_KEY = 'asaas_shop_utm_v1';
const FAV_KEY = 'asaas_shop_favs_v1';
const RECENT_KEY = 'asaas_shop_recent_v1';
const LAST_ORDER_KEY = 'asaas_shop_last_order_v1';
// Last catalogue seen: a returning visitor sees the products (and the hero price) at once, refreshed from the API right after.
const CATALOG_KEY = 'asaas_shop_catalog_v1';
const CATALOG_MAX_AGE = 24 * 3600 * 1000;
const cachedCatalog = () => {
  const c = safeRead(CATALOG_KEY, null);
  return c && Array.isArray(c.list) && Date.now() - c.at < CATALOG_MAX_AGE ? c.list : null;
};
// The shop's brand. The gym's own name (ASAAS GYM) comes from the settings, in `info.name`.
const SHOP_NAME = 'ASAASpro';
const LANG_KEY = 'asaas_shop_lang_v1';
const SEARCHES_KEY = 'asaas_shop_searches_v1';
// Shortcuts by need: [key, label, tag]. Each one filters on the product tags and only shows when it finds products.
const SEARCH_GOALS = [
  ['proteins', 'Protéines', 'proteine'],
  ['creatine', 'Créatine', 'creatine'],
  ['mass', 'Prise de masse', 'gainer'],
  ['preworkout', 'Pré-workout', 'pre-workout'],
  ['aminos', 'BCAA & acides aminés', 'acides-amines'],
  ['vitamins', 'Vitamines', 'vitamines-mineraux'],
  ['omega', 'Oméga-3', 'omega-3'],
  ['collagen', 'Collagène', 'collagene'],
  ['burner', 'Brûle-graisse', 'bruleur'],
  ['gloves', 'Gants', 'gants'],
  ['belt', 'Ceinture', 'ceinture'],
  ['shaker', 'Shaker', 'shaker'],
];
const hasTag = (p, tag) => !!p.tags?.includes(tag);
const goalByTag = (tag) => SEARCH_GOALS.find((g) => g[2] === tag);
const CITIES = [
  'Tanger', 'Casablanca', 'Rabat', 'Marrakech', 'Fès', 'Meknès', 'Agadir', 'Tétouan', 'Oujda', 'Kénitra', 'Salé',
  'Témara', 'Mohammedia', 'El Jadida', 'Nador', 'Larache', 'Asilah', 'Al Hoceima', 'Chefchaouen', 'Safi',
  'Béni Mellal', 'Khouribga', 'Settat', 'Taza', 'Essaouira', 'Ouarzazate', 'Errachidia', 'Guelmim', 'Laâyoune', 'Dakhla',
];
const CATEGORY_LABELS = { supplements: 'Compléments', accessories: 'Accessoires', clothing: 'Vêtements' };
// The shop's page title, built like the server's (shop_pages.py _range_phrase): only what the shop sells.
const CATEGORY_WORDS = { supplements: 'compléments alimentaires', accessories: 'accessoires', clothing: 'vêtements' };
const shopTitleFor = (categories) => {
  const cats = ['supplements', 'accessories', 'clothing'].filter((c) => categories.includes(c));
  const words = cats.map((c) => CATEGORY_WORDS[c]);
  if (!words.length) words.push(CATEGORY_WORDS.supplements);
  let phrase = words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} et ${words[words.length - 1]}`;
  if (['accessories', 'clothing'].includes(cats[cats.length - 1])) phrase += ' de sport';
  return `${phrase[0].toUpperCase()}${phrase.slice(1)} à Tanger | ${SHOP_NAME}`;
};
const AR_WORDS = { supplements: 'مكملات غذائية', accessories: 'إكسسوارات', clothing: 'ملابس' };
const shopTitleAr = (categories) => {
  const cats = ['supplements', 'accessories', 'clothing'].filter((c) => categories.includes(c));
  const words = cats.map((c) => AR_WORDS[c]);
  if (!words.length) words.push(AR_WORDS.supplements);
  let phrase = words.length === 1 ? words[0] : `${words.slice(0, -1).join('، ')} و${words[words.length - 1]}`;
  if (['accessories', 'clothing'].includes(cats[cats.length - 1])) phrase += ' رياضية';
  return `${phrase} في طنجة | ${SHOP_NAME}`;
};
// Catalogue filters live in the address (?cat=&tag=&sort=&q=): shareable, restored on load and by the back button.
const SORTS = ['featured', 'price-asc', 'price-desc', 'discount'];
const readFilters = (search) => {
  const q = new URLSearchParams(search);
  const sort = q.get('sort');
  return {
    category: q.get('cat') || 'all',
    tag: q.get('tag') || '',
    sort: SORTS.includes(sort) ? sort : 'featured',
    query: (q.get('q') || '').slice(0, 80),
  };
};
const filtersSearch = (search, f) => {
  const q = new URLSearchParams(search);
  const put = (k, v, none) => { if (v && v !== none) q.set(k, v); else q.delete(k); };
  put('cat', f.category, 'all'); put('tag', f.tag, ''); put('sort', f.sort, 'featured'); put('q', f.query.trim(), '');
  const out = q.toString();
  return out ? `?${out}` : '';
};
// /shop… <-> /ar/shop…: the same page in the other language, without reloading.
const moveToLang = (lang) => {
  if (!/^\/(ar\/)?shop(\/|$)/.test(window.location.pathname)) return; // an unknown address keeps its URL (404)
  const rest = window.location.pathname.replace(/^\/(ar\/)?shop/, '');
  const path = `${shopBase(lang)}${rest}`;
  if (path !== window.location.pathname) window.history.replaceState(window.history.state, '', `${path}${window.location.search}`);
};
// A normal click on a product link opens the sheet; Ctrl/Cmd/Shift-click or middle click keeps the browser's new tab.
const plainClick = (e) => !(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
const setCanonical = (href) => {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
  link.href = href;
};
// The same page in French and in Arabic, French as the default, as the server sends them (shop_pages.py
// _head). frPath is the French address (/shop, /shop/p/12-whey, /shop?tag=creatine); null removes them (404).
const setAlternates = (frPath) => {
  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((l) => l.remove());
  if (!frPath) return;
  const arPath = frPath.replace(/^\/shop/, '/ar/shop');
  [['fr', frPath], ['ar', arPath], ['x-default', frPath]].forEach(([code, path]) => {
    const link = document.createElement('link');
    link.rel = 'alternate'; link.hreflang = code; link.href = `${SHOP_ORIGIN}${path}`;
    document.head.appendChild(link);
  });
};
const setDescription = (text) => {
  let meta = document.querySelector('meta[name="description"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'description'; document.head.appendChild(meta); }
  meta.content = text;
};
// A tag's page (/shop?tag=creatine) has its own title, description and address for Google.
const tagPageDescription = (slug, lang) => (lang === 'ar'
  ? `${tagHeading(slug, lang)} في طنجة. الدفع عند الاستلام في كل المغرب (طنجة خلال 24 ساعة، والمدن الأخرى خلال 2 إلى 3 أيام)، والاستلام مجانًا من قاعة ASAAS Club.`
  : `${tagHeading(slug, lang)} à Tanger. Paiement à la livraison partout au Maroc (Tanger en 24 h, autres villes en 2 à 3 jours), retrait gratuit à la salle ASAAS Club.`);
// The shop's own description, built from its title like the server's (shop_pages.py _shop_texts).
const shopDescription = (title, lang) => {
  const heading = title.replace(/ \| [^|]+$/, '');
  return lang === 'ar'
    ? `${heading}. الدفع عند الاستلام في كل المغرب (طنجة خلال 24 ساعة، والمدن الأخرى خلال 2 إلى 3 أيام)، والاستلام مجانًا من قاعة ASAAS Club.`
    : `${heading}. Paiement à la livraison partout au Maroc (Tanger en 24 h, autres villes en 2 à 3 jours), retrait gratuit à la salle ASAAS Club.`;
};
// A 404 stays out of search results; leaving it removes the tag again.
const setNoindex = (on) => {
  let meta = document.querySelector('meta[name="robots"]');
  if (!on) { meta?.remove(); return; }
  if (!meta) { meta = document.createElement('meta'); meta.name = 'robots'; document.head.appendChild(meta); }
  meta.content = 'noindex';
};
// Sizes in their real order: XS < S < M … and kids' sizes 6 … 18, then the adult kimono sizes 1 and 2.
const LETTER_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '3XL', '4XL'];
const sizeRank = (name) => {
  const n = String(name).trim().toUpperCase();
  if (LETTER_SIZES.includes(n)) return LETTER_SIZES.indexOf(n);
  if (/^\d+$/.test(n)) return Number(n) < 6 ? 1000 + Number(n) : 100 + Number(n);
  return null;
};
const withSortedSizes = (p) => {
  if (p.category !== 'clothing' || !(p.variants?.length > 1) || p.variants.some((v) => sizeRank(v.name) == null)) return p;
  return { ...p, variants: [...p.variants].sort((a, b) => sizeRank(a.name) - sizeRank(b.name)) };
};
// "Dans la même catégorie": most tags in common first, else the same category; in stock first; 8 at most.
const relatedTo = (p, list) => {
  const others = list.filter((x) => x.id !== p.id);
  const tags = p.tags || [];
  const common = (x) => (x.tags || []).filter((tg) => tags.includes(tg)).length;
  let picked = tags.length ? others.filter((x) => common(x) > 0) : [];
  if (!picked.length) picked = others.filter((x) => x.category === p.category);
  return picked.sort((a, b) => (b.in_stock - a.in_stock) || (common(b) - common(a))).slice(0, 8);
};
// Modal dialog: the focus moves in and stays in (Tab loops), the rest of the page is inert,
// and on close the focus goes back to what opened it (the product card).
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
function useDialog(ref, returnTo) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    const opener = document.activeElement;
    const overlay = dialog.closest('.ps-overlay') || dialog;
    const outside = [...(overlay.parentElement?.children || [])].filter((el) => el !== overlay && !el.inert);
    outside.forEach((el) => { el.inert = true; });
    dialog.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    dialog.addEventListener('keydown', onKey);
    return () => {
      dialog.removeEventListener('keydown', onKey);
      outside.forEach((el) => { el.inert = false; });
      const back = opener && opener !== document.body && opener.isConnected ? opener : returnTo?.();
      back?.focus({ preventScroll: true });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
const CATEGORY_ICONS = { supplements: FlaskConical, accessories: Dumbbell, clothing: Shirt };

const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9؀-ۿ]/g, '');
// Prices: "1 700 DH" / "1 700 درهم" (shop/money.js).
const fmt = money;
// Arabic version: product names, descriptions and option names written in Arabic
// (shop/products-ar.json, by product id); brands stay in Latin letters as on the packs.
const AR_OPTION = { chocolat: 'شوكولاتة', vanille: 'فانيليا', fraise: 'فراولة', bleu: 'أزرق', noir: 'أسود', rouge: 'أحمر', vert: 'أخضر', blanc: 'أبيض', orange: 'برتقالي', gris: 'رمادي', rose: 'وردي', jaune: 'أصفر' };
const localizeProducts = (list, lang) => (lang !== 'ar' ? list : list.map((p) => {
  const ar = PRODUCTS_AR[p.id];
  const variants = p.variants?.map((v) => ({ ...v, name: AR_OPTION[v.name.trim().toLowerCase()] || v.name }));
  return { ...p, frName: p.name, ...(ar ? { name: ar.name, description: ar.description } : {}), variants };
}));
// Place names shown in Arabic (the values sent with an order stay as they are).
const AR_PLACE = { Tanger: 'طنجة', Casablanca: 'الدار البيضاء', Rabat: 'الرباط', Marrakech: 'مراكش', 'Fès': 'فاس', 'Meknès': 'مكناس', Agadir: 'أكادير', 'Tétouan': 'تطوان', Oujda: 'وجدة', 'Kénitra': 'القنيطرة', 'Salé': 'سلا', Boukhalef: 'بوخالف' };
const placeName = (c) => (i18next.language === 'ar' && AR_PLACE[c]) || c;
const unitPrice = (p) => (p.promo && p.promo > 0 && p.promo < p.price ? p.promo : p.price);
const discount = (p) => (p.promo > 0 && p.promo < p.price ? Math.round((1 - p.promo / p.price) * 100) : 0);
// Dates in the shop's language (the browser's own locale may differ).
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// "17 mars", or "17 mars 2028" when the day is more than about 11 months away.
const longDay = (d) => d.toLocaleDateString(i18next.language === 'ar' ? 'ar-MA' : 'fr-FR',
  { day: 'numeric', month: 'long', ...((d - Date.now()) / 864e5 > 330 ? { year: 'numeric' } : {}) });
// The checkout's reminder sentence: when, for which product, for how many tubs.
const remindText = (t, tubs, day, days) => {
  const first = tubs[0];
  const name = first.product.name.replace(/\s*\(\d+\s*(?:doses?|جرعة)\)\s*$/i, '');
  const when = days >= 60
    ? t('shop.remindInMonths', { count: Math.round(days / 30.4), defaultValue: 'dans environ {{count}} mois' })
    : t('shop.remindInDays', { count: days, defaultValue: 'dans {{count}} jours', defaultValue_one: 'dans {{count}} jour' });
  const main = first.qty > 1
    ? t('shop.remindSubQty', 'Un WhatsApp vers le {{day}} ({{when}}) pour vos {{qty}} pots : {{name}}, {{n}} doses en tout.', { day: longDay(day), when, qty: first.qty, name, n: first.product.doses * first.qty })
    : t('shop.remindSub2', 'Un WhatsApp vers le {{day}} ({{when}}) pour {{name}} ({{n}} doses).', { day: longDay(day), when, name, n: first.product.doses });
  return tubs.length > 1 ? `${main} ${t('shop.remindFirst', 'C’est le produit de votre panier qui se termine en premier.')}` : main;
};
const shopDate = (iso, opts) => new Date(`${iso}T12:00`).toLocaleDateString(i18next.language === 'ar' ? 'ar-MA' : 'fr-FR', opts);
const safeRead = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const safeWrite = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const cartKey = (productId, variantId) => (variantId ? `${productId}:${variantId}` : String(productId));
const hasVariants = (p) => (p?.variants?.length || 0) > 0;
// Cart amount from which delivery is free, set in the staff app ("Réglages boutique"). null: never.
const freeShippingFrom = (info) => (info?.free_shipping_from > 0 ? info.free_shipping_from : null);
// Clothing and accessories come in sizes, or colours when every option is named after one;
// everything else (supplements) in flavours.
const SIZED_CATEGORIES = ['clothing', 'accessories'];
const COLOUR_NAME = /^(أزرق|أسود|أحمر|أخضر|أبيض|برتقالي|رمادي|وردي|أصفر|vert|verte|rouge|bleu|bleue|noir|noire|blanc|blanche|orange|rose|jaune|gris|grise|violet|violette|marron|beige|kaki|transparent|transparente|multicolore)(\s.*)?$/i;
const VARIANT_TEXT = {
  flavour: {
    one: ['shop.flavour', 'Goût'],
    count: ['shop.nFlavours', '{{count}} goûts'],
    choose: ['shop.chooseFlavour', 'Choisir le goût'],
    required: ['shop.errFlavour', 'Choisissez un goût pour {{name}} : retirez-le du panier puis ajoutez-le depuis sa page.'],
  },
  size: {
    one: ['shop.size', 'Taille'],
    count: ['shop.nSizes', '{{count}} tailles'],
    choose: ['shop.chooseSize', 'Choisir la taille'],
    required: ['shop.errSize', 'Choisissez une taille pour {{name}} : retirez-le du panier puis ajoutez-le depuis sa page.'],
  },
  colour: {
    one: ['shop.colour', 'Couleur'],
    count: ['shop.nColours', '{{count}} couleurs'],
    choose: ['shop.chooseColour', 'Choisir la couleur'],
    required: ['shop.errColour', 'Choisissez une couleur pour {{name}} : retirez-le du panier puis ajoutez-le depuis sa page.'],
  },
};
const variantKind = (p) => {
  if (!SIZED_CATEGORIES.includes(p?.category)) return 'flavour';
  return hasVariants(p) && p.variants.every((v) => COLOUR_NAME.test(v.name.trim())) ? 'colour' : 'size';
};
const variantText = (t, p, which, opts) => {
  const [key, fallback] = VARIANT_TEXT[variantKind(p)][which];
  return t(key, fallback, opts);
};

// "0612..." -> "212612..." for wa.me links.
const waNumber = (phone) => {
  const d = (phone || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0') && d.length === 10) return `212${d.slice(1)}`;
  return d;
};
// "212665088199" -> "+212 6 65 08 81 99", the way a Moroccan mobile number is read.
const phoneText = (number) => (/^2126\d{8}$|^2127\d{8}$|^2125\d{8}$/.test(number || '')
  ? `+212 ${number[3]} ${number.slice(4).match(/../g).join(' ')}` : number ? `+${number}` : '');
// The gym's hours from the API ([{days: ['Monday', …], opens: '18:30', closes: '00:30'}]), one line per
// group of days with its time slots: "lundi, mercredi : 11h – 16h, 18h30 – 00h30" ("…: 11:00 – 16:00…" in Arabic).
const DAY_INDEX = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 0 };
const DAY_NAMES = new Map(); // toLocaleDateString builds a formatter each call: once per day and language
const dayName = (day, lang) => {
  const key = `${lang}:${day}`;
  if (!DAY_NAMES.has(key)) DAY_NAMES.set(key, new Date(2024, 0, 7 + DAY_INDEX[day]).toLocaleDateString(lang === 'ar' ? 'ar-MA' : 'fr-FR', { weekday: 'long' }));
  return DAY_NAMES.get(key);
};
const clock = (hm, lang) => {
  if (lang === 'ar') return hm;
  const [h, m] = hm.split(':');
  return `${h === '00' ? '00' : Number(h)}h${m === '00' ? '' : m}`;
};
const hoursLines = (hours, lang) => {
  const groups = [];
  hours.forEach((h) => {
    const key = h.days.join();
    let g = groups.find((x) => x.key === key);
    if (!g) { g = { key, days: h.days, slots: [] }; groups.push(g); }
    g.slots.push(`${clock(h.opens, lang)} – ${clock(h.closes, lang)}`);
  });
  const sep = lang === 'ar' ? '، ' : ', ';
  return groups.map((g) => ({ key: g.key, days: g.days.map((d) => dayName(d, lang)).join(sep), slots: g.slots.join(' · ') })); // times read left to right
};
const waLink = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(plainText(text))}`;

function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
}

// Phone bottom sheet: pull it down (from the top of its content) to close it, like a native app.
// Follows the finger, closes past ~110 px or on a quick flick, springs back otherwise.
function useSwipeDown(ref, onClose) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(max-width: 759px)').matches) return undefined;
    const overlay = el.parentElement;
    let y0 = 0, x0 = 0, t0 = 0, dy = 0, drag = false, track = false;
    const set = (y, anim) => {
      el.style.transition = anim ? 'transform .26s cubic-bezier(.2,.8,.2,1)' : 'none';
      el.style.transform = y ? `translateY(${y}px)` : '';
      if (overlay) { overlay.style.transition = el.style.transition.replace('transform', 'background-color'); overlay.style.backgroundColor = y ? `rgba(0,0,0,${Math.max(0, 0.6 - y / 900)})` : ''; }
    };
    const start = (e) => {
      if (e.touches.length !== 1) return;
      track = el.scrollTop <= 0; drag = false; dy = 0;
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = performance.now();
    };
    const move = (e) => {
      if (!track) return;
      const d = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
      if (!drag) {
        if (Math.abs(dx) > Math.abs(d) || d < 0) { if (Math.abs(dx) > 8 || d < -8) track = false; return; }
        if (d < 8 || el.scrollTop > 0) return;
        drag = true; y0 += 8;
      }
      dy = Math.max(0, e.touches[0].clientY - y0);
      e.preventDefault();
      set(dy, false);
    };
    const end = () => {
      if (!drag) { track = false; return; }
      drag = false; track = false;
      const fast = dy > 40 && dy / Math.max(1, performance.now() - t0) > 0.6;
      if (dy > 110 || fast) {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { close.current(); return; }
        set(el.offsetHeight + 40, true);
        setTimeout(() => close.current(), 220);
      } else set(0, true);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [ref]);
}

// Packs: complete packs in the cart take their discount, biggest first, each product in one pack at
// a time. The server applies the same rule to the real prices when the order arrives.
function packDiscount(packs, lines) {
  const left = {}; const price = {};
  lines.forEach((l) => { left[l.product.id] = (left[l.product.id] || 0) + l.qty; price[l.product.id] = unitPrice(l.product); });
  const offers = packs
    .filter((pk) => pk.product_ids.length >= 2 && pk.discount_pct > 0)
    .map((pk) => ({ pk, per: (pk.product_ids.reduce((s, id) => s + (price[id] || 0), 0) * Math.min(pk.discount_pct, 50)) / 100 }))
    .sort((a, b) => b.per - a.per);
  let amount = 0; const names = [];
  offers.forEach(({ pk, per }) => {
    if (!pk.product_ids.every((id) => left[id] > 0)) return;
    const sets = Math.min(...pk.product_ids.map((id) => left[id]));
    pk.product_ids.forEach((id) => { left[id] -= sets; });
    amount += per * sets; names.push(sets > 1 ? `${pk.name} ×${sets}` : pk.name);
  });
  return { amount: Math.round(amount), names }; // whole dirhams, like the server
}

// The gym on Google Maps (ASAAS Club, Boukhalef).
const MAPS_URL = 'https://maps.app.goo.gl/EMsmbFxAEeuiEE3a8';
// Cut-out photos (studio background removed once, each one checked by eye) are static files
// in public/shop-cut, named <product>-<photo>-<photo version>. A photo without a checked
// cut-out (a new product, or a photo the owner replaced) is shown as it is, in a light label.
const CUT_KEYS = new Set(CUTOUTS);
const cutUrl = (src) => {
  const m = src && src.match(/\/shop\/products\/(\d+)\/images\/(\d+)\?v=([\w-]+)/);
  const key = m && `${m[1]}-${m[2]}-${m[3]}`;
  return key && CUT_KEYS.has(key) ? `/shop-cut/${key}.webp` : null;
};
// Clothing and accessories: the same photo with the product on a plain black studio background
// (public/shop-black, made once and checked like the cut-outs). Without one, the photo as it is.
const BLACK_KEYS = new Set(BLACKOUTS);
const API_PHOTO = /\/shop\/products\/\d+\/images\/\d+\?v=/;
const blackUrl = (src) => {
  const m = src && src.match(/\/shop\/products\/(\d+)\/images\/(\d+)\?v=([\w-]+)/);
  const key = m && `${m[1]}-${m[2]}-${m[3]}`;
  return key && BLACK_KEYS.has(key) ? `/shop-black/${key}.webp` : null;
};

// Product photo; without one, a quiet frame with the category mark and the product's name.
// With `cut`, the cut-out version is shown on the dark page; a photo without one keeps its own
// background inside a light label. `priority`: the hero's photo, the page's largest paint (LCP),
// fetched first and never lazily (the server also preloads it, see shop_pages.py _hero_preload).
// `w`: the width asked of the API for a photo shown without cut-out (a smaller WebP copy).
function ProductImage({ src, alt, name, category, cut, priority = false, w = 640 }) {
  const [broken, setBroken] = useState(false);
  const [raw, setRaw] = useState(false);
  const [plain, setPlain] = useState(false); // the black-background file failed: show the photo itself
  const cutSrc = cut && !raw ? cutUrl(src) : null;
  const black = !plain && blackUrl(src);
  const rawSrc = black || (API_PHOTO.test(src || '') && !plain ? `${src}&w=${w}` : src);
  const onRawError = () => (rawSrc !== src ? setPlain(true) : setBroken(true));
  const load = priority ? { loading: 'eager', fetchPriority: 'high' } : { loading: 'lazy', decoding: 'async' };
  if (src && !broken && cut) {
    return cutSrc
      ? <img className="is-cut" src={cutSrc} alt={alt} {...load} onError={() => setRaw(true)} />
      : <img className="is-raw" src={rawSrc} alt={alt} {...load} onError={onRawError} />;
  }
  if (!src || broken) {
    const Icon = CATEGORY_ICONS[category] || Package;
    return (
      <span className="ps-noimg" aria-hidden="true">
        <Icon size={30} strokeWidth={1.4} />
        <span>{name}</span>
      </span>
    );
  }
  return <img src={rawSrc} alt={alt} loading="lazy" decoding="async" onError={onRawError} />;
}

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" /><path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}
function BarbellIcon() {
  return (
    <svg width="34" height="22" viewBox="0 0 40 24" aria-hidden="true">
      <rect x="2" y="10.5" width="36" height="3" rx="1.5" fill="currentColor" />
      <rect x="7" y="4" width="4" height="16" rx="1.2" fill="currentColor" />
      <rect x="29" y="4" width="4" height="16" rx="1.2" fill="currentColor" />
      <rect x="12" y="7" width="2.6" height="10" rx="1" fill="currentColor" />
      <rect x="25.4" y="7" width="2.6" height="10" rx="1" fill="currentColor" />
    </svg>
  );
}

function Stepper({ value, onChange, min = 1, small }) {
  const { t } = useTranslation();
  return (
    <div className={`ps-stepper${small ? ' ps-stepper--sm' : ''}`}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={t('shop.less', 'Moins')}><Minus size={15} /></button>
      <span aria-live="polite">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(20, value + 1))} disabled={value >= 20} aria-label={t('shop.more', 'Plus')}><Plus size={15} /></button>
    </div>
  );
}

function Price({ p, large }) {
  const pct = discount(p);
  return (
    <p className={`ps-price${large ? ' ps-price--lg' : ''}`}>
      <span>{fmt(unitPrice(p))}</span>
      {pct > 0 && <s>{fmt(p.price)}</s>}
    </p>
  );
}

function ProductCard({ p, qty, fav, onFav, onOpen, onAdd, onQty, catLabel, onNotify }) {
  const { t } = useTranslation();
  const pct = discount(p);
  return (
    <article className={`ps-card${p.in_stock ? '' : ' is-out'}`}>
      <div className="ps-card__media">
        <a className="ps-card__img" data-pid={p.id} href={productPath(p)} onClick={(e) => { if (plainClick(e)) { e.preventDefault(); onOpen(p); } }} aria-label={`${t('shop.details', 'Détails')} : ${p.name}`}>
          <span className="rk-disc" aria-hidden="true" />
          <ProductImage src={p.image_url} alt={p.name} name={p.name} category={p.category} cut />
        </a>
        {pct > 0 && <span className="ps-badge">-{pct}%</span>}
        {!p.in_stock && <span className="rk-stamp" aria-hidden="true">{t('shop.soldOut', 'Épuisé')}</span>}
        {p.in_stock && p.low_stock && <span className="rk-low"><i />{t('shop.almostGone', 'Presque épuisé')}</span>}
        <button className={`ps-fav${fav ? ' is-on' : ''}`} onClick={() => onFav(p.id)} aria-pressed={fav} aria-label={fav ? t('shop.unfav', 'Retirer des favoris') : t('shop.fav', 'Ajouter aux favoris')}>
          <Heart size={18} />
        </button>
      </div>
      <div className="ps-card__body">
        {p.category && <span className="ps-card__cat">{catLabel(p.category)}</span>}
        <a className="ps-card__name" href={productPath(p)} onClick={(e) => { if (plainClick(e)) { e.preventDefault(); onOpen(p); } }}>{p.name}</a>
        {hasVariants(p) && <span className="ps-card__flavours">{variantText(t, p, 'count', { count: p.variants.length })}</span>}
        <div className="ps-card__foot">
          <Price p={p} />
          {!p.in_stock && onNotify && (
            <button className="rk-bell" onClick={() => onNotify(p)} aria-label={`${t('shop.notifyMe', 'Me prévenir du retour')} : ${p.name}`}><BellIcon /></button>
          )}
          {p.in_stock && !qty && (
            <button className="ps-quickadd rk-load" onClick={(e) => (hasVariants(p) ? onOpen(p) : onAdd(p, e.currentTarget))} aria-label={hasVariants(p) ? `${variantText(t, p, 'choose')} : ${p.name}` : `${t('shop.addToCart', 'Ajouter au panier')} : ${p.name}`}>
              <Plus size={24} strokeWidth={2.75} />
            </button>
          )}
        </div>
        {/* Once in the cart, the card becomes its own quantity control (down to zero removes it). */}
        {p.in_stock && qty > 0 && !hasVariants(p) && <Stepper small value={qty} min={0} onChange={(v) => onQty(p.id, v)} />}
      </div>
    </article>
  );
}

export default function Shop() {
  const { t, i18n } = useTranslation();
  const [info, setInfo] = useState(null);
  const [rawProducts, setProducts] = useState(() => cachedCatalog() || []);
  const products = useMemo(() => localizeProducts(rawProducts, i18n.language).map(withSortedSizes), [rawProducts, i18n.language]);
  const [loaded, setLoaded] = useState(() => rawProducts.length > 0);
  const [fetched, setFetched] = useState(false); // the fresh catalogue arrived (not only the saved copy)
  // 404: 'page' for an unknown address under /shop, 'product' for a product no longer online.
  const [missing, setMissing] = useState(() => (unknownShopPath(window.location.pathname) ? 'page' : null));
  // A legal page (/shop/conditions-de-vente…) shown instead of the catalogue, and its text.
  const [legal, setLegal] = useState(() => legalSlug(window.location.pathname));
  const [legalDoc, setLegalDoc] = useState(null);
  const [legalFailed, setLegalFailed] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [startFilters] = useState(() => readFilters(window.location.search));
  const [category, setCategory] = useState(startFilters.category);
  const [query, setQuery] = useState(startFilters.query);
  const [tag, setTag] = useState(startFilters.tag); // sub-category picked from a shortcut (proteine, creatine…)
  const [sort, setSort] = useState(startFilters.sort);
  const [onlyStock, setOnlyStock] = useState(false);
  const [onlyPromo, setOnlyPromo] = useState(false);
  const [onlyFav, setOnlyFav] = useState(false);
  const [cart, setCart] = useState(() => safeRead(CART_KEY, {})); // { productId: qty }
  const [favs, setFavs] = useState(() => safeRead(FAV_KEY, []));
  const [recent, setRecent] = useState(() => safeRead(RECENT_KEY, []));
  const [searches, setSearches] = useState(() => safeRead(SEARCHES_KEY, []));
  const [detail, setDetail] = useState(null);
  const [detailVariant, setDetailVariant] = useState(null); // flavour to preselect, e.g. found by a search
  // All photos of the products opened in this visit, so a cart line can show its flavour's packaging.
  const [photos, setPhotos] = useState({});
  const [panel, setPanel] = useState(null); // null | 'cart' | 'checkout' | 'done'
  const [order, setOrder] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [storyAt, setStoryAt] = useState(null);
  const [packs, setPacks] = useState([]);
  const [promos, setPromos] = useState([]);
  const [packSheet, setPackSheet] = useState(null);
  const [alertFor, setAlertFor] = useState(null); // { product, variant }
  const [toast, setToast] = useState(null);
  // The WhatsApp bubble steps aside while product cards, packs or filters pass under it (it
  // would cover their "+" buttons); it comes back over the hero, the bento and the footer.
  const [waAway, setWaAway] = useState(false);
  const toastTimer = useRef(null);
  const cartBtn = useRef(null);
  const [muted, setMutedState] = useState(isMuted);
  useEffect(() => onMuteChange(setMutedState), []);
  usePlateImages();
  const shopRoot = useRef(null);
  usePauseOffscreen(shopRoot);
  // The shop's title, sent by the server with /shop ("Compléments alimentaires… | ASAASpro").
  // Arriving on a product page, the server sent that product's title instead.
  // A tag's page (/shop?tag=…) came with that tag's title instead: the shop's is then rebuilt here.
  const pageTitle = useRef(linkedProductId(window.location) == null && !unknownShopPath(window.location.pathname) && !legalSlug(window.location.pathname)
    && !TAG_BY_SLUG[readFilters(window.location.search).tag] && document.title.includes('|')
    ? { lang: langFromPath(window.location.pathname), title: document.title, description: document.querySelector('meta[name="description"]')?.content } : null);

  const loadProducts = (first = false) => (first ? takeShopProducts() : getShopProducts())
    .then((list) => { setProducts(list); safeWrite(CATALOG_KEY, { at: Date.now(), list }); })
    .catch(() => setLoadError(true))
    .finally(() => { setLoaded(true); setFetched(true); });

  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const rtl = document.querySelector('.shop.ps')?.dir === 'rtl';
      const x = rtl ? 44 : window.innerWidth - 44;
      const y = window.innerHeight - 44;
      const busy = [y - 30, y, y + 30].some((yy) => document.elementsFromPoint(x, yy).some((el) => el.closest?.('.ps-card, .rk-pk, .ps-filters, .ps-mini, .rk-goal, .xm__tag, .xm__nav, .xm__hang')));
      setWaAway(busy);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(look); };
    look();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [products.length, packs.length]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    // The address decides the language (/ar/shop is Arabic); on /shop a visitor who chose Arabic before gets it back.
    const want = langFromPath(window.location.pathname) === 'ar' ? 'ar' : safeRead(LANG_KEY, 'fr');
    if (want !== i18n.language) i18n.changeLanguage(want);
    if (want === 'ar' || want === 'fr') moveToLang(want);
    getShopInfo().then(setInfo).catch(() => setLoadError(true));
    getShopPacks().then(setPacks).catch(() => {});
    getShopPromos().then(setPromos).catch(() => {});
    loadProducts(true);
    // Remember where the visitor came from (e.g. ?utm_source=instagram on the ad link).
    const src = new URLSearchParams(window.location.search).get('utm_source');
    if (src) safeWrite(UTM_KEY, src.slice(0, 50));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { safeWrite(CART_KEY, cart); }, [cart]);
  useEffect(() => { safeWrite(FAV_KEY, favs); }, [favs]);
  useEffect(() => { safeWrite(RECENT_KEY, recent); }, [recent]);
  useEffect(() => { safeWrite(SEARCHES_KEY, searches); }, [searches]);
  // The browser tab names the open product. Title, description and canonical address for
  // Google come with the page itself, from the server.

  // A product's address (/shop/p/12-whey, or an old /shop?p=12) opens that product. The
  // address under it becomes /shop, so closing the product shows the shop.
  // Coming back with a saved cart: a banner "Ta barre t'attend", once per visit.
  const [welcome, setWelcome] = useState(false);
  const welcomed = useRef(false);
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || !products.length) return;
    const id = linkedProductId(window.location);
    const p = id != null && products.find((x) => x.id === id);
    // A product missing from the saved catalogue may be new: wait for the fresh one before saying 404.
    if (id != null && !p && !fetched) return;
    deepLinked.current = true;
    if (id == null) return;
    if (!p) { setMissing('product'); return; }
    window.history.replaceState(window.history.state, '', `${shopBase()}${queryWithoutProduct(window.location.search)}`);
    setDetail(p);
  }, [products, fetched]);

  // Scroll lock, and the phone's back button closes what is open instead of leaving the shop.
  const overlayBack = useRef(false); // the sheet's own history entry is being removed (history.back pending)
  const pendingFilters = useRef(null);
  const overlayOpen = !!(detail || panel || menuOpen || searchOpen || storyAt !== null || packSheet || alertFor);
  useEffect(() => {
    if (!overlayOpen) return undefined;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = 'hidden';
    window.history.pushState({ shopOverlay: true }, '');
    const onPop = () => { setDetail(null); setPanel(null); setMenuOpen(false); setSearchOpen(false); setStoryAt(null); setPackSheet(null); setAlertFor(null); };
    window.addEventListener('popstate', onPop);
    return () => {
      root.style.overflow = prev;
      window.removeEventListener('popstate', onPop);
      if (window.history.state?.shopOverlay) { overlayBack.current = true; window.history.back(); }
    };
  }, [overlayOpen]);
  // Filters -> address (tidied in place on arrival, a new history entry afterwards). A filter changed
  // while a sheet's history entry is being removed waits for it.
  const filtersSynced = useRef(false);
  const missingRef = useRef(missing);
  missingRef.current = missing || legal;
  useEffect(() => {
    const next = filtersSearch(window.location.search, { category, tag, sort, query });
    const first = !filtersSynced.current;
    filtersSynced.current = true;
    if (next === window.location.search) return;
    const url = `${!first && missingRef.current ? shopBase() : window.location.pathname}${next}`;
    if (!first && missingRef.current) { setMissing(null); setLegal(null); }
    if (first) window.history.replaceState(window.history.state, '', url);
    else if (overlayBack.current) pendingFilters.current = url;
    else window.history.pushState({ shopFilters: true }, '', url);
  }, [category, tag, sort, query]);
  // Back / forward between filter states.
  useEffect(() => {
    const onPop = () => {
      if (overlayBack.current) {
        overlayBack.current = false;
        if (pendingFilters.current) { window.history.pushState({ shopFilters: true }, '', pendingFilters.current); pendingFilters.current = null; }
        return;
      }
      if (window.history.state?.shopOverlay) return;
      setLegal(legalSlug(window.location.pathname));
      const f = readFilters(window.location.search);
      setCategory(f.category); setTag(f.tag); setSort(f.sort); setQuery(f.query);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // While a product is open the address is its own page, ready to copy or share.
  useEffect(() => {
    if (!window.history.state?.shopOverlay) return;
    const path = detail ? productPath(detail) : legal ? legalPath(legal) : shopBase();
    if (window.location.pathname !== path) window.history.replaceState(window.history.state, '', `${path}${window.location.search}`);
  }, [detail, overlayOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))]
    .sort((a, b) => (b === 'supplements') - (a === 'supplements')), [products]);
  // Closing the product puts back the shop's own title and canonical address.
  useEffect(() => {
    const lang = i18n.language === 'ar' ? 'ar' : 'fr';
    const shopTitle = pageTitle.current?.lang === lang ? pageTitle.current.title : (lang === 'ar' ? shopTitleAr(categories) : shopTitleFor(categories));
    const missingTitle = missing === 'product' ? t('shop.nfProduct', 'Ce produit n’est plus en ligne') : t('shop.nfPage', 'Page introuvable');
    const legalTitle = legal && `${legalDoc?.title || legalLabel(t, legal)} | ${SHOP_NAME}`;
    const tagPage = !detail && !missing && !legal && TAG_BY_SLUG[tag] ? tag : null;
    document.title = detail ? `${detail.name} | ${SHOP_NAME}` : missing ? `${missingTitle} | ${SHOP_NAME}` : legal ? legalTitle
      : tagPage ? tagPageTitle(tagPage, lang, SHOP_NAME) : shopTitle;
    // The French address of what is shown; the canonical is its version in the language shown.
    const frPath = detail ? productPath(detail, 'fr') : legal ? legalPath(legal, 'fr') : tagPage ? `/shop?tag=${tagPage}` : '/shop';
    setCanonical(`${SHOP_ORIGIN}${lang === 'ar' ? frPath.replace(/^\/shop/, '/ar/shop') : frPath}`);
    setNoindex(!!missing && !detail);
    setAlternates(missing && !detail ? null : frPath);
    if (tagPage) setDescription(tagPageDescription(tagPage, lang));
    else if (!detail && !legal && !missing) setDescription(pageTitle.current?.lang === lang && pageTitle.current.description ? pageTitle.current.description : shopDescription(shopTitle, lang));
  }, [detail, categories, i18n.language, missing, legal, legalDoc, tag, t]);
  // The legal page's text, again when the language changes.
  useEffect(() => {
    if (!legal) return undefined;
    let live = true;
    setLegalDoc(null); setLegalFailed(false);
    getShopLegal(legal, i18n.language === 'ar' ? 'ar' : 'fr')
      .then((doc) => { if (live) setLegalDoc(doc); })
      .catch(() => { if (live) setLegalFailed(true); });
    return () => { live = false; };
  }, [legal, i18n.language]);
  // On a tag's page the catalogue's heading is the page's h1 (the hero's title steps down to an h2).
  const tagH1 = !detail && !onlyFav && !!TAG_BY_SLUG[tag];
  const catLabel = useCallback((c) => t(`shop.categories.${c}`, CATEGORY_LABELS[c] || c), [t]);
  const goalLabel = useCallback((tg) => {
    const g = goalByTag(tg);
    return g ? t(`shop.goals.${g[0]}`, g[1]) : tagLabel(tg, i18n.language);
  }, [t, i18n.language]);
  const engine = useMemo(() => createSearch(products, catLabel), [products, catLabel]);

  // The catalogue's first cards come with the page; the others when the visitor gets near (or uses
  // a filter): building ~70 cards at once kept a phone busy for a second while the page opened.
  const [gridAll, setGridAll] = useState(() => window.location.search.length > 1 || window.scrollY > 0);
  const gridMore = useRef(null);
  useEffect(() => {
    if (gridAll) return undefined;
    const el = gridMore.current;
    if (!el || !('IntersectionObserver' in window)) { setGridAll(true); return undefined; }
    // Watched from the first scroll: while the page loads (photos not there yet) it is still short
    // and the end of the first cards looks close.
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setGridAll(true); }, { rootMargin: '1200px 0px' });
    const start = () => io.observe(el);
    window.addEventListener('scroll', start, { once: true, passive: true });
    return () => { window.removeEventListener('scroll', start); io.disconnect(); };
  }, [gridAll, loaded]);
  useEffect(() => {
    if (category !== 'all' || tag || query || onlyStock || onlyPromo || onlyFav || sort !== 'featured') setGridAll(true);
  }, [category, tag, query, onlyStock, onlyPromo, onlyFav, sort]);

  const visible = useMemo(() => {
    // With a search, the catalogue keeps only what the search finds, best matches first.
    const rank = query.trim() ? new Map(engine.search(query).map((r, i) => [r.p.id, i])) : null;
    const list = products.filter((p) => (category === 'all' || p.category === category)
      && (!tag || hasTag(p, tag))
      && (!rank || rank.has(p.id))
      && (!onlyStock || p.in_stock)
      && (!onlyPromo || discount(p) > 0)
      && (!onlyFav || favs.includes(p.id)));
    const sorted = [...list];
    // Price and discount sorts keep sold-out products at the end.
    const stockFirst = (a, b) => b.in_stock - a.in_stock;
    if (sort === 'price-asc') sorted.sort((a, b) => stockFirst(a, b) || unitPrice(a) - unitPrice(b));
    if (sort === 'price-desc') sorted.sort((a, b) => stockFirst(a, b) || unitPrice(b) - unitPrice(a));
    if (sort === 'discount') sorted.sort((a, b) => stockFirst(a, b) || discount(b) - discount(a));
    if (sort === 'featured') {
      sorted.sort(rank
        ? (a, b) => rank.get(a.id) - rank.get(b.id)
        : (a, b) => (b.in_stock - a.in_stock) || ((b.category === 'supplements') - (a.category === 'supplements')) || (discount(b) > 0) - (discount(a) > 0));
    }
    return sorted;
  }, [products, category, tag, query, engine, onlyStock, onlyPromo, onlyFav, favs, sort]);

  // Packs whose products all exist and are in stock, with their full price and pack price.
  const shopPacks = useMemo(() => packs.map((pk) => {
    const items = pk.product_ids.map((id) => byId[id]);
    if (items.some((x) => !x || !x.in_stock)) return null;
    const full = items.reduce((s, x) => s + unitPrice(x), 0);
    return { ...pk, items, full, price: full - Math.round((full * Math.min(pk.discount_pct, 50)) / 100) };
  }).filter(Boolean), [packs, byId]);
  const onSale = useMemo(() => products.filter((p) => p.in_stock && discount(p) > 0).sort((a, b) => discount(b) - discount(a)), [products]);
  // Christmas: the season's tracksuits get their own space until the offer ends (see XmasRack).
  const xmasItems = useMemo(() => (xmasOn() ? products.filter(isXmasItem) : []), [products]);
  const recentProducts = useMemo(() => recent.map((id) => byId[id]).filter(Boolean), [recent, byId]);
  // Products the hero plate turns through: in stock, with a photo, supplements first, promos first.
  const heroList = useMemo(() => {
    const ready = products.filter((p) => p.in_stock && p.image_url && !p.image_url.startsWith('/assets/'));
    const sup = ready.filter((p) => p.category === 'supplements');
    return (sup.length >= 3 ? sup : ready).sort((a, b) => (discount(b) - discount(a)) || (unitPrice(b) - unitPrice(a))).slice(0, 4);
  }, [products]);
  // Shortcuts by goal that really find products (proteins, mass gain, creatine, pre-workout).
  const goals = useMemo(() => (products.length ? ['mass', 'proteins', 'creatine', 'preworkout', 'vitamins']
    .map((k) => SEARCH_GOALS.find((g) => g[0] === k))
    .map((g) => ({ key: g[0], label: g[1], tag: g[2], items: products.filter((p) => hasTag(p, g[2]) && p.image_url).sort((a, b) => b.in_stock - a.in_stock) }))
    .filter((g) => g.items.length)
    .slice(0, 4) : []), [products]);

  const lines = useMemo(() => Object.entries(cart)
    .map(([key, qty]) => {
      const [pid, vid] = key.split(':').map(Number);
      const product = byId[pid];
      const variant = vid ? product?.variants?.find((v) => v.id === vid) : null;
      // A line whose flavour no longer exists, or a flavoured product saved without a flavour, is dropped.
      if (!product || (hasVariants(product) ? !variant : vid)) return { product: null, qty };
      const photo = variant?.image_index != null ? photos[pid]?.[variant.image_index] : null;
      return { key, product, variant, qty, photo: photo || product.image_url };
    })
    .filter((l) => l.product && l.qty > 0), [cart, byId, photos]);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const deal = useMemo(() => packDiscount(packs, lines), [packs, lines]);
  // It waits until the visitor has scrolled past the hero (it used to cover the hero's "Charger"),
  // and steps aside while a button, link or field is under it.
  const [wbBlocked, setWbBlocked] = useState(false);
  useEffect(() => {
    if (welcomed.current || !products.length) return undefined;
    welcomed.current = true;
    let seen = false; try { seen = sessionStorage.getItem('asaas_shop_welcomed') === '1'; } catch { /* private mode */ }
    if (!lines.length || seen) return undefined;
    let hide = 0;
    let frame = 0;
    const look = () => {
      frame = 0;
      const hero = document.querySelector('.rk-hero');
      if (hero && hero.getBoundingClientRect().bottom > 64) return; // the hero is still on screen
      window.removeEventListener('scroll', onScroll);
      try { sessionStorage.setItem('asaas_shop_welcomed', '1'); } catch { /* private mode */ }
      setWelcome(true); // silent: no sound without a tap from the visitor
      hide = setTimeout(() => setWelcome(false), 9000);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(look); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (frame) cancelAnimationFrame(frame); clearTimeout(hide); };
  }, [products.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!welcome) return undefined;
    let frame = 0;
    const look = () => {
      frame = 0;
      // Where the banner sits once shown (fixed, bottom centre; its size does not depend on the slide).
      const wb = document.querySelector('.rk-wb');
      if (!wb) return;
      const w = wb.offsetWidth; const h = wb.offsetHeight;
      const left = (window.innerWidth - w) / 2; const bottom = window.innerHeight - 14;
      const under = (el) => !el.closest('.rk-wb, .ps-wafab') && el.closest('button, a[href], input, select, textarea, [role="button"], [role="slider"]');
      let blocked = false;
      // Every 12 px over the whole banner, its right edge and the 14 px its entrance bounces up included.
      const top = bottom - h - 14;
      const ys = []; for (let y = bottom - 3; y > top; y -= 12) ys.push(y); ys.push(top + 1);
      const xs = []; for (let x = left + 3; x < left + w; x += 16) xs.push(x); xs.push(left + w - 2);
      for (const y of ys) for (const x of xs) if (!blocked) blocked = document.elementsFromPoint(x, y).some(under);
      setWbBlocked(blocked);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(look); };
    look();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    // The page also moves without a scroll: the rest of the catalogue arriving, photos loading.
    const ro = 'ResizeObserver' in window ? new ResizeObserver(onScroll) : null;
    ro?.observe(document.body);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); ro?.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, [welcome]);
  const subtotal = lines.reduce((s, l) => s + unitPrice(l.product) * l.qty, 0);

  const setQty = (id, qty) => setCart((c) => {
    const next = { ...c };
    if (qty <= 0) delete next[id]; else next[id] = Math.min(qty, 20);
    return next;
  });

  const showToast = (kind, payload) => {
    setToast({ kind, payload });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  };

  // The product itself flies to the barbell in the header, which jumps; clank and chalk on arrival.
  const fly = (from) => {
    const target = cartBtn.current;
    const land = () => {
      clank(1);
      if (!target) return;
      puffAt(target, 20, 0.9, true);
      target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3) rotate(-8deg)' }, { transform: 'scale(.92) rotate(4deg)' }, { transform: 'scale(1)' }], { duration: 480, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    };
    if (!from || !target || reducedMotion()) { land(); return; }
    const pic = from.tagName === 'IMG' ? from : from.closest('.ps-card, .rk-hero, .ps-res, .ps-detail')?.querySelector('img');
    const a = (pic || from).getBoundingClientRect();
    const b = target.getBoundingClientRect();
    let el;
    if (pic) {
      el = pic.cloneNode(); el.className = 'rk-flyer'; el.removeAttribute('loading');
      const w = Math.min(a.width, 120);
      Object.assign(el.style, { left: `${a.left + (a.width - w) / 2}px`, top: `${a.top + (a.height - w * (a.height / a.width || 1)) / 2}px`, width: `${w}px` });
    } else {
      el = document.createElement('span'); el.className = 'ps-flydot';
      Object.assign(el.style, { left: `${a.left + a.width / 2 - 12}px`, top: `${a.top + a.height / 2 - 12}px` });
    }
    document.body.appendChild(el);
    whoosh();
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    el.animate([
      { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 140}px) scale(.7) rotate(-25deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(-60deg)`, opacity: 0.6 },
    ], { duration: 820, easing: 'cubic-bezier(.5,0,.6,1)' }).onfinish = () => { el.remove(); land(); };
  };

  const add = (p, qty = 1, from, variant) => {
    const key = cartKey(p.id, variant?.id);
    setQty(key, (cart[key] || 0) + qty);
    fly(from);
    navigator.vibrate?.(12);
    showToast('added', p);
  };
  // A pack goes in as its products; with flavours or sizes to pick, a small sheet asks first.
  const addPack = (pk, from) => {
    if (pk.items.some(hasVariants)) { setPackSheet(pk); return; }
    setCart((c) => { const next = { ...c }; pk.items.forEach((x) => { const k = cartKey(x.id); next[k] = Math.min((next[k] || 0) + 1, 20); }); return next; });
    const imgs = [...(from?.closest('.rk-pk')?.querySelectorAll('img') || [])];
    if (imgs.length) imgs.forEach((im, i) => setTimeout(() => fly(im), i * 160)); else fly(from);
    navigator.vibrate?.([15, 25, 15]);
    showToast('added', { name: pk.name });
  };
  const rememberSearch = (q) => {
    const v = q.trim();
    if (v.length < 2) return;
    setSearches((list) => [v, ...list.filter((x) => fold(x) !== fold(v))].slice(0, 6));
  };
  const toggleFav = (id) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [id, ...f]));
  const openProduct = (p, variantId = null) => {
    setDetailVariant(variantId);
    setDetail(p);
    setRecent((r) => [p.id, ...r.filter((x) => x !== p.id)].slice(0, 10));
  };
  const share = async (p) => {
    const url = productLink(p);
    try {
      if (navigator.share) { await navigator.share({ title: p.name, text: plainText(`${p.name} — ${fmt(unitPrice(p))}`), url }); return; }
      await navigator.clipboard.writeText(url);
      showToast('copied');
    } catch { /* share sheet dismissed */ }
  };

  const gymName = (info?.name || 'ASAAS GYM').trim();
  const freeFrom = freeShippingFrom(info);
  const wa = waNumber(info?.whatsapp);
  const city = placeName(info?.local_city || 'Tanger');
  const isAr = i18n.language === 'ar';
  // Legal pages open in place (a normal click); Ctrl-click or a new tab keeps the browser's way.
  const openLegal = (e, slug) => {
    if (e && !plainClick(e)) return;
    e?.preventDefault();
    setMenuOpen(false); setMissing(null); setLegal(slug);
    window.history.pushState({ shopLegal: true }, '', legalPath(slug));
    window.scrollTo({ top: 0 });
  };
  const leaveLegal = () => {
    setLegal(null);
    window.history.pushState({ shopFilters: true }, '', `${shopBase()}${window.location.search}`);
  };
  const switchLang = () => { const next = isAr ? 'fr' : 'ar'; i18n.changeLanguage(next); safeWrite(LANG_KEY, next); moveToLang(next); };

  const goTo = (id) => {
    setMenuOpen(false);
    setSearchOpen(false);
    if (legal && id !== 'contact') leaveLegal();
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' }), 60);
  };
  // Stories: promotions, then the goals, then delivery and payment.
  const storyGroups = (() => {
    if (!products.length) return [];
    const cover = (p) => <ProductImage src={p.image_url} alt={p.name} name="" category={p.category} cut />;
    const list = [];
    if (promos.length) {
      list.push({
        key: `owner-${promos.map((x) => x.id).join('-')}`, label: t('shop.storyPromos', 'Promos'), items: promos, kind: 'promo', promo: true,
        cover: <span className="rk-st__pct">%</span>, limeOf: (x) => x.bg !== 'dark',
      });
    }
    const sale = onSale.filter((p) => p.image_url).slice(0, 6);
    if (sale.length) list.push({ key: 'promos', label: t('shop.navPromos', 'Promotions'), items: sale, cover: <span className="rk-st__pct">%</span>, promo: true, lime: true });
    goals.forEach((g) => list.push({ key: g.key, label: t(`shop.goal.${g.key}`, g.label), items: g.items.slice(0, 5), cover: cover(g.items[0]) }));
    if (info) {
      list.push({
        key: 'delivery', label: t('shop.storyDelivery', 'Livraison'), info: [
          [Truck, t('shop.stLocal', '{{city}} · 24 h', { city }), t('shop.stLocalSub', 'Livraison {{fee}}', { fee: fmt(info.fee_local) })],
          [Truck, t('shop.stOther', 'Maroc · 2 à 3 jours'), t('shop.stLocalSub', 'Livraison {{fee}}', { fee: fmt(info.fee_other) })],
          [Store, t('shop.factPickup', 'Retrait gratuit à la salle'), t('shop.stPickupSub', 'À Boukhalef, {{city}}', { city })],
          freeFrom ? [Gift, t('shop.freeFrom', 'Livraison offerte dès {{amount}}', { amount: fmt(freeFrom) }), t('shop.btCashSub', 'Tu paies à la livraison, sans compte.')] : [Wallet, t('shop.factCod', 'Paiement à la livraison'), t('shop.btCashSub', 'Tu paies à la livraison, sans compte.')],
        ],
        action: <div className="rk-story__acts"><button className="ps-btn rk-btn" onClick={() => { setStoryAt(null); goTo('catalogue'); }}>{t('shop.shopNow', 'Découvrir la boutique')}</button></div>,
      });
    }
    return list;
  })();
  const openCategory = (c) => { setCategory(c); setTag(''); setOnlyFav(false); goTo('catalogue'); };
  const openTag = (tg) => { setTag(tg); setQuery(''); setCategory('all'); setOnlyFav(false); goTo('catalogue'); };
  const showFavs = () => { setCategory('all'); setTag(''); setOnlyFav(true); goTo('catalogue'); };
  const resetFilters = () => { setCategory('all'); setTag(''); setQuery(''); setOnlyStock(false); setOnlyPromo(false); setOnlyFav(false); setSort('featured'); };
  const filtersOn = category !== 'all' || tag || query || onlyStock || onlyPromo || onlyFav || sort !== 'featured';

  const cartWaText = () => {
    const rows = lines.map((l) => `• ${l.qty} × ${l.product.name}${l.variant ? ` (${l.variant.name})` : ''} — ${fmt(unitPrice(l.product) * l.qty)}`).join('\n');
    return `${t('shop.waCartIntro', 'Bonjour, je voudrais commander :')}\n${rows}\n${t('shop.subtotal', 'Sous-total')} : ${fmt(subtotal)}`;
  };

  const cardProps = (p) => ({
    p, qty: cart[cartKey(p.id)], fav: favs.includes(p.id), onFav: toggleFav, onOpen: openProduct, onNotify: (prod) => setAlertFor({ product: prod, variant: null }),
    onAdd: (prod, el) => add(prod, 1, el), onQty: (id, v) => setQty(cartKey(id), v), catLabel,
  });

  // The cart reminder steps aside for open sheets and for toasts (both use the bottom of the screen).
  const welcomeOn = welcome && !wbBlocked && !overlayOpen && !toast;
  const navLinks = [
    ['catalogue', t('shop.navShop', 'Boutique')],
    onSale.length > 0 && ['promos', t('shop.navPromos', 'Promotions')],
    ['categories', t('shop.navCategories', 'Catégories')],
    ['about', t('shop.navAbout', 'La salle')],
    ['contact', t('shop.navContact', 'Contact')],
  ].filter(Boolean);

  return (
    <div ref={shopRoot} className="shop ps" dir={isAr ? 'rtl' : 'ltr'} lang={isAr ? 'ar' : 'fr'}>
      <header className="ps-header">
        <div className="ps-header__row">
          <button className="ps-logo" onClick={() => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })} aria-label={SHOP_NAME}>
            <img src={info?.logo_base64 || '/logo_asaas-128.webp'} alt={SHOP_NAME} />
            <span>ASAAS<em>pro</em></span>
          </button>
          <nav className="ps-nav" aria-label={t('shop.menu', 'Menu')}>
            {navLinks.map(([id, label]) => <button key={id} onClick={() => goTo(id)}>{label}</button>)}
          </nav>
          <div className="ps-actions">
            <button className="ps-iconbtn" onClick={() => { setMuted(!muted); if (muted) setTimeout(() => clank(0.6), 30); showToast(muted ? 'soundOn' : 'soundOff'); }} aria-pressed={!muted} aria-label={muted ? t('shop.soundOn', 'Activer le son') : t('shop.soundOff', 'Couper le son')}>
              {muted ? <VolumeX size={21} /> : <Volume2 size={21} />}
            </button>
            <button className="ps-searchbtn" onClick={() => setSearchOpen(true)} aria-label={t('shop.searchPh', 'Rechercher un produit')}>
              <Search size={20} /><span>{t('shop.searchPh', 'Rechercher un produit')}</span>
            </button>
            <button className="ps-lang ps-hide-sm" onClick={switchLang} aria-label={isAr ? 'Français' : 'العربية'}>{isAr ? 'FR' : 'ع'}</button>
            <button className="ps-iconbtn ps-hide-sm" onClick={showFavs} aria-label={`${t('shop.favorites', 'Favoris')} (${favs.length})`}>
              <Heart size={21} />{favs.length > 0 && <span className="ps-count">{favs.length}</span>}
            </button>
            <button ref={cartBtn} className="ps-iconbtn ps-cartbtn" onClick={() => setPanel('cart')} aria-label={`${t('shop.cart', 'Panier')} (${count})`}>
              <BarbellIcon />{count > 0 && <span className="ps-count ps-count--lime">{count}</span>}
            </button>
            <button className="ps-iconbtn ps-menubtn" onClick={() => setMenuOpen(true)} aria-label={t('shop.menu', 'Menu')}><Menu size={22} /></button>
          </div>
        </div>
      </header>

      <div className={`rk-wb${welcomeOn ? ' is-on' : ''}`} role="status" aria-hidden={!welcomeOn}>
        <span className="rk-wb__imgs" aria-hidden="true">{lines.slice(0, 2).map((l) => <ProductImage key={l.key} src={l.photo} alt="" name="" category={l.product.category} cut />)}</span>
        <div><b>{t('shop.wbTitle', 'Ta barre t’attend')}</b><span>{t('shop.nResults', '{{count}} produit(s)', { count })} · {fmt(subtotal)}</span></div>
        <button className="ps-btn rk-btn rk-wb__go" tabIndex={welcomeOn ? 0 : -1} onClick={() => { setWelcome(false); setPanel('cart'); }}>{t('shop.wbGo', 'Reprendre')}</button>
        <button className="ps-iconbtn rk-wb__x" tabIndex={welcomeOn ? 0 : -1} onClick={() => setWelcome(false)} aria-label={t('shop.close', 'Fermer')}><X size={18} /></button>
      </div>

      <main>
        {legal ? (
          <ShopLegal slug={legal} doc={legalDoc} failed={legalFailed} onOpen={openLegal}
            onShop={() => { leaveLegal(); window.scrollTo({ top: 0 }); }} />
        ) : <>
        {missing ? (
          <ShopMissing
            kind={missing}
            onShop={() => { setMissing(null); window.history.replaceState(window.history.state, '', `${shopBase()}${window.location.search}`); goTo('catalogue'); }}
            onSearch={() => setSearchOpen(true)}
            wa={wa}
          />
        ) : <StoryBubbles groups={storyGroups} waiting={!loaded && !loadError} onOpen={(i) => { setStoryAt(i); whoosh(); }} />}
        {!missing && <RackHero
          items={heroList} gymName={gymName} city={city} wa={wa} demoted={!!detail || tagH1} waiting={!loaded && !loadError}
          onOpen={openProduct}
          onAdd={(p, el) => (hasVariants(p) ? openProduct(p) : add(p, 1, el))}
          onShop={() => goTo('catalogue')}
        />}

        <div className="rk-tickers" aria-hidden="true">
          <div className="rk-ticker is-b"><div>{Array.from({ length: 2 }, (_, k) => <span key={k}>{[SHOP_NAME, 'ASAAS Club', city, placeName('Boukhalef'), SHOP_NAME, 'ASAAS Club', city, placeName('Boukhalef')].map((w, i) => <b key={i}>{w}<i /></b>)}</span>)}</div></div>
          <div className="rk-ticker is-a"><div>{Array.from({ length: 2 }, (_, k) => <span key={k}>{[
            info ? t('shop.tkLocal', 'Livraison {{city}} 24 h', { city }) : null,
            t('shop.factCod', 'Paiement à la livraison'),
            t('shop.factPickup', 'Retrait gratuit à la salle'),
            freeFrom ? t('shop.freeFrom', 'Livraison offerte dès {{amount}}', { amount: fmt(freeFrom) }) : null,
            t('shop.tkCoach', 'Choisi par les coachs'),
          ].filter(Boolean).concat(['']).slice(0, -1).flatMap((w, i) => [<b key={i}>{w}<i /></b>])}</span>)}</div></div>
        </div>

        {xmasItems.length > 0 && (
          <XmasRack items={xmasItems} cutUrl={cutUrl} onOpen={openProduct} onAdd={(p, v, el) => add(p, 1, el, v)} />
        )}

        <section className="rk-bento" aria-label={t('shop.infoTitle', 'Livraison et paiement')}>
          <div className="rk-bt is-wide">
            <b><bdi>{t('shop.h24', '24 h')} <em>{city}</em></bdi></b>
            <span>{info ? t('shop.btLocal', 'Livré chez toi en 24 h à {{city}} pour {{local}}. Ailleurs au Maroc : 2 à 3 jours, {{other}}.', { city, local: fmt(info.fee_local), other: fmt(info.fee_other) }) : ''}</span>
            <div className="rk-route" aria-hidden="true"><i className="a" /><i className="z" /><span className="tr"><Truck size={28} /></span><small className="l">ASAAS Club</small><small className="r">{t('shop.atYours', 'Chez toi')}</small></div>
          </div>
          <div className="rk-bt"><span className="rk-cash" aria-hidden="true"><i /></span><b>{t('shop.btCash', 'Cash')}</b><span>{t('shop.btCashSub', 'Tu paies à la livraison, sans compte.')}</span></div>
          <div className="rk-bt"><span className="rk-pin" aria-hidden="true"><MapPin size={28} /></span><b><bdi>{fmt(0)}</bdi></b><span>{t('shop.btPickup', 'Retrait gratuit à la salle, Boukhalef.')}</span></div>
          {freeFrom && (
            <div className="rk-bt is-wide">
              <b>{t('shop.btFreeA', 'Offerte')} <em>{t('shop.btFreeB', 'dès {{amount}}', { amount: fmt(freeFrom) })}</em></b>
              <span>{t('shop.btFreeSub', 'Charge ta barre jusqu’à {{amount}} : la livraison devient gratuite.', { amount: fmt(freeFrom) })}</span>
              <div className="rk-segs" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />)}</div>
            </div>
          )}
        </section>

        {goals.length > 0 && (
          <section id="categories" className="rk-goals">
            <h2>{t('shop.goalTitleA', 'Ton objectif')}<br /><span>{t('shop.goalTitleB', 'du moment ?')}</span></h2>
            <div className="rk-goals__grid">
              {goals.map((g) => (
                <button key={g.key} className="rk-goal" onClick={() => { openTag(g.tag); whoosh(); }}>
                  <i aria-hidden="true" />
                  <ProductImage src={g.items[0].image_url} alt={g.items[0].name} name="" category={g.items[0].category} cut />
                  <b>{t(`shop.goal.${g.key}`, g.label)}</b>
                  <span>{g.items.length > 1 ? t('shop.nProducts', '{{count}} produits', { count: g.items.length }) : t('shop.oneProduct', '1 produit')}</span>
                  <span className="rk-goal__go" aria-hidden="true"><ArrowRight size={16} className="flip-rtl" /></span>
                </button>
              ))}
            </div>
          </section>
        )}

        {shopPacks.length > 0 && (
          <section id="packs" className="rk-packs">
            <h2>{t('shop.packsA', 'Les packs')}<br /><span>{t('shop.packsB', 'prêts à charger')}</span></h2>
            <div className="rk-packs__row">
              {shopPacks.map((pk) => (
                <article key={pk.id} className="rk-pk">
                  <span className="rk-pk__save">−{fmt(pk.full - pk.price)}</span>
                  <div className="rk-pk__vis" aria-hidden="true">{pk.items.slice(0, 3).map((x) => <ProductImage key={x.id} src={x.image_url} alt="" name="" category={x.category} cut />)}</div>
                  <h3>{pk.name}</h3>
                  <p className="rk-pk__inc">{pk.items.map((x) => x.name).join(' · ')}</p>
                  <div className="rk-pk__row">
                    <div><s>{fmt(pk.full)}</s><b>{fmt(pk.price)}</b></div>
                    <button className="ps-btn rk-btn" onClick={(e) => addPack(pk, e.currentTarget)}><Plus size={18} strokeWidth={2.75} /> {pk.items.some(hasVariants) ? t('shop.chooseLoad', 'Choisir') : t('shop.load', 'Charger')}</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {onSale.length > 0 && (
          <section id="promos" className="ps-section">
            <div className="ps-section__head">
              <h2>{t('shop.navPromos', 'Promotions')}</h2>
              <button className="ps-link" onClick={() => { resetFilters(); setOnlyPromo(true); goTo('catalogue'); }}>{t('shop.seeAll', 'Tout voir')} <ArrowRight size={16} className="flip-rtl" /></button>
            </div>
            <div className="ps-rail">{onSale.map((p) => <ProductCard key={p.id} {...cardProps(p)} />)}</div>
          </section>
        )}

        <section id="catalogue" className="ps-section">
          <div className="ps-section__head">
            {tagH1
              ? <h1>{tagHeading(tag, i18n.language)}</h1>
              : <h2>{onlyFav ? t('shop.favorites', 'Favoris') : tag ? goalLabel(tag) : category === 'all' ? t('shop.catalogue', 'Toute la boutique') : catLabel(category)}</h2>}
            <span className="ps-muted">{t('shop.nResults', '{{count}} produit(s)', { count: visible.length })}</span>
          </div>

          <div className="ps-toolbar">
            <div className="ps-chips" role="tablist" aria-label={t('shop.navCategories', 'Catégories')}>
              <button role="tab" aria-selected={category === 'all' && !onlyFav && !tag} onClick={() => { setCategory('all'); setTag(''); setOnlyFav(false); }}>{t('shop.all', 'Tout')}</button>
              {categories.map((c) => (
                <button key={c} role="tab" aria-selected={category === c && !onlyFav && !tag} onClick={() => { setCategory(c); setTag(''); setOnlyFav(false); }}>{catLabel(c)}</button>
              ))}
              {favs.length > 0 && <button role="tab" aria-selected={onlyFav} onClick={() => { setOnlyFav(true); setTag(''); setCategory('all'); }}><Heart size={14} /> {t('shop.favorites', 'Favoris')} ({favs.length})</button>}
            </div>
            <div className="ps-filters">
              <label className="ps-sort">
                <SlidersHorizontal size={16} />
                <span className="ps-sr">{t('shop.sortBy', 'Trier par')}</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('shop.sortBy', 'Trier par')}>
                  <option value="featured">{t('shop.sortFeatured', 'Recommandés')}</option>
                  <option value="price-asc">{t('shop.sortPriceAsc', 'Prix croissant')}</option>
                  <option value="price-desc">{t('shop.sortPriceDesc', 'Prix décroissant')}</option>
                  <option value="discount">{t('shop.sortDiscount', 'Meilleures remises')}</option>
                </select>
              </label>
              <button className="ps-toggle" aria-pressed={onlyStock} onClick={() => setOnlyStock((v) => !v)}>{onlyStock && <Check size={15} />} {t('shop.inStockOnly', 'En stock')}</button>
              <button className="ps-toggle" aria-pressed={onlyPromo} onClick={() => setOnlyPromo((v) => !v)}>{onlyPromo && <Check size={15} />} {t('shop.promoOnly', 'En promo')}</button>
              {tag && <button className="ps-toggle is-query" onClick={() => setTag('')}>{goalLabel(tag)} <X size={14} /></button>}
              {query && <button className="ps-toggle is-query" onClick={() => setQuery('')}>« {query} » <X size={14} /></button>}
              {filtersOn && <button className="ps-link" onClick={resetFilters}>{t('shop.reset', 'Réinitialiser')}</button>}
            </div>
          </div>

          <div className="ps-grid">
            {loadError && (
              <div className="ps-empty">
                <p>{t('shop.loadError', 'La boutique est momentanément indisponible. Réessayez dans un instant.')}</p>
                <button className="ps-btn ps-btn--line" onClick={() => { setLoadError(false); loadProducts(); }}>{t('shop.retry', 'Réessayer')}</button>
              </div>
            )}
            {!loaded && !loadError && Array.from({ length: 4 }, (_, i) => <div key={i} className="ps-card ps-card--skeleton" aria-hidden="true" />)}
            {(gridAll ? visible : visible.slice(0, 8)).map((p) => <ProductCard key={p.id} {...cardProps(p)} />)}
            {loaded && !loadError && products.length > 0 && visible.length === 0 && (
              <div className="ps-empty">
                <p>{onlyFav ? t('shop.noFav', 'Aucun favori pour le moment. Touchez le cœur d’un produit pour le garder ici.') : t('shop.noResult', 'Aucun produit ne correspond.')}</p>
                <button className="ps-btn ps-btn--line" onClick={resetFilters}>{t('shop.showAll', 'Voir tous les produits')}</button>
              </div>
            )}
            {loaded && !loadError && products.length === 0 && <div className="ps-empty"><p>{t('shop.emptyShop', 'Les produits arrivent bientôt.')}</p></div>}
          </div>
          {!gridAll && <div ref={gridMore} className="ps-grid__more" aria-hidden="true" />}
        </section>

        {recentProducts.length > 0 && (
          <section className="ps-section">
            <div className="ps-section__head">
              <h2><Clock3 size={22} /> {t('shop.recent', 'Vus récemment')}</h2>
              <button className="ps-link" onClick={() => setRecent([])}>{t('shop.clearRecent', 'Effacer')}</button>
            </div>
            <div className="ps-rail">{recentProducts.map((p) => <ProductCard key={p.id} {...cardProps(p)} />)}</div>
          </section>
        )}

        <section id="about" className="ps-section ps-about">
          <div className="ps-about__copy">
            <h2>{t('shop.aboutTitle', 'Une vraie salle derrière la boutique.')}</h2>
            <p>{t('shop.aboutP1', '{{name}} est une salle de sport à {{city}}. Les compléments et accessoires de cette boutique sont choisis par les coachs de la salle.', { name: gymName, city })}</p>
            <p>{t('shop.aboutP2', 'Vous vous entraînez chez nous ? Retirez votre commande gratuitement à l’accueil. Ailleurs au Maroc ? Nous livrons chez vous.')}</p>
            {wa && <a className="ps-btn ps-btn--wa" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle size={18} /> {t('shop.aboutCtaWa', 'Nous écrire sur WhatsApp')}</a>}
          </div>
        </section>
        </>}
      </main>

      <footer id="contact" className="ps-footer">
        <div className="ps-footer__inner">
          <div className="ps-footer__brand">
            <span className="ps-logo ps-logo--static"><img src={info?.logo_base64 || '/logo_asaas-128.webp'} alt={SHOP_NAME} /><span aria-hidden="true">{SHOP_NAME}</span></span>
            <p>{t('shop.footerLine', 'Salle de sport et boutique de nutrition sportive à {{city}}.', { city })}</p>
            <button className="ps-lang ps-lang--wide" onClick={switchLang}>{isAr ? 'Français' : 'العربية'}</button>
          </div>
          <div className="ps-footer__col">
            <h3>{t('shop.navShop', 'Boutique')}</h3>
            {categories.map((c) => <button key={c} onClick={() => openCategory(c)}>{catLabel(c)}</button>)}
            {onSale.length > 0 && <button onClick={() => goTo('promos')}>{t('shop.navPromos', 'Promotions')}</button>}
            <button onClick={showFavs}>{t('shop.favorites', 'Favoris')}</button>
            <button onClick={() => setPanel('track')}>{t('shop.trackTitle', 'Suivre ma commande')}</button>
          </div>
          <div className="ps-footer__col">
            <h3>{t('shop.infoTitle', 'Livraison et paiement')}</h3>
            {info && <p>{city} : {fmt(info.fee_local)}</p>}
            {info && <p>{t('shop.otherCities', 'Autres villes')} : {fmt(info.fee_other)}</p>}
            {freeFrom && <p>{t('shop.freeFrom', 'Livraison offerte dès {{amount}}', { amount: fmt(freeFrom) })}</p>}
            <p>{t('shop.cod', 'Paiement à la livraison')}</p>
            <p>{t('shop.pickup', 'Retrait à la salle')} : {t('shop.free', 'Gratuit')}</p>
          </div>
          <div className="ps-footer__col">
            <h3>{t('shop.navContact', 'Contact')}</h3>
            {wa && <a href={`tel:+${wa}`}><Phone size={17} /> <span dir="ltr">{phoneText(wa)}</span></a>}
            {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle size={17} /> WhatsApp</a>}
            {info?.instagram_url && <a href={info.instagram_url} target="_blank" rel="noreferrer"><Instagram size={17} /> Instagram</a>}
          </div>
          <div className="ps-footer__col ps-footer__visit">
            <h3>{t('shop.visitTitle', 'La salle')}</h3>
            <address><MapPin size={17} aria-hidden="true" /> <span>{(isAr ? info?.address_ar : info?.address) || `${gymName}, ${city}`}</span></address>
            {info?.maps_url && <a className="ps-footer__route" href={info.maps_url} target="_blank" rel="noreferrer"><Navigation size={17} aria-hidden="true" /> {t('shop.route', 'Itinéraire')}</a>}
            {info?.hours?.length > 0 && (
              <div className="ps-footer__hours">
                <Clock3 size={17} aria-hidden="true" />
                <dl aria-label={t('shop.hoursTitle', 'Horaires de la salle')}>
                  {hoursLines(info.hours, i18n.language).map((g) => <div key={g.key}><dt>{g.days}</dt><dd dir="ltr">{g.slots}</dd></div>)}
                </dl>
              </div>
            )}
          </div>
        </div>
        <div className="ps-footer__legal">
          <span>© {new Date().getFullYear()} {SHOP_NAME}</span>
          <nav aria-label={t('shop.legalTitle', 'Informations')}>
            {LEGAL_SLUGS.map((slug) => <a key={slug} href={legalPath(slug)} onClick={(e) => openLegal(e, slug)}>{legalLabel(t, slug)}</a>)}
          </nav>
        </div>
      </footer>

      {wa && !overlayOpen && (
        <a className={`ps-wafab${toast ? ' is-raised' : ''}${welcomeOn ? ' is-lifted' : ''}${waAway && !toast ? ' is-away' : ''}`} tabIndex={waAway && !toast ? -1 : 0} href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={26} /></a>
      )}
      {/* The cart drawer already shows what was added. */}
      {toast && !panel && (
        <div className="ps-toast" role="status">
          {toast.kind === 'added' ? (
            <>
              <span><Check size={18} /> {t('shop.addedToCart', 'Ajouté au panier')}</span>
              <button onClick={() => { setToast(null); setPanel('cart'); }}>{t('shop.viewCart', 'Voir le panier')}</button>
            </>
          ) : toast.kind === 'soundOn' || toast.kind === 'soundOff'
            ? <span>{toast.kind === 'soundOn' ? <Volume2 size={18} /> : <VolumeX size={18} />} {toast.kind === 'soundOn' ? t('shop.soundIsOn', 'Son activé') : t('shop.soundIsOff', 'Son coupé')}</span>
            : <span><Check size={18} /> {t('shop.linkCopied', 'Lien copié')}</span>}
        </div>
      )}

      {menuOpen && (
        <div className="ps-overlay ps-overlay--left" onMouseDown={(e) => { if (e.target === e.currentTarget) setMenuOpen(false); }}>
          <nav className="ps-menu" aria-label={t('shop.menu', 'Menu')}>
            <div className="ps-menu__head">
              <span className="ps-logo ps-logo--static"><img src={info?.logo_base64 || '/logo_asaas-128.webp'} alt={SHOP_NAME} /><span aria-hidden="true">{SHOP_NAME}</span></span>
              <button className="ps-iconbtn" onClick={() => setMenuOpen(false)} aria-label={t('shop.close', 'Fermer')}><X size={22} /></button>
            </div>
            <button className="ps-menu__search" onClick={() => { setMenuOpen(false); setSearchOpen(true); }}><Search size={18} /> {t('shop.searchPh', 'Rechercher un produit')}</button>
            <p className="ps-menu__label">{t('shop.navCategories', 'Catégories')}</p>
            {categories.map((c) => {
              const Icon = CATEGORY_ICONS[c] || Package;
              return <button key={c} onClick={() => openCategory(c)}><Icon size={20} strokeWidth={1.6} /> {catLabel(c)}</button>;
            })}
            {onSale.length > 0 && <button className="is-promo" onClick={() => goTo('promos')}><span className="ps-badge ps-badge--inline">%</span> {t('shop.navPromos', 'Promotions')}</button>}
            <p className="ps-menu__label">{SHOP_NAME}</p>
            <button onClick={showFavs}><Heart size={20} strokeWidth={1.6} /> {t('shop.favorites', 'Favoris')} ({favs.length})</button>
            <button onClick={() => { setMenuOpen(false); setPanel('cart'); }}><ShoppingBag size={20} strokeWidth={1.6} /> {t('shop.cart', 'Panier')} ({count})</button>
            <button onClick={() => { setMenuOpen(false); setPanel('track'); }}><Package size={20} strokeWidth={1.6} /> {t('shop.trackTitle', 'Suivre ma commande')}</button>
            <button onClick={() => goTo('about')}><Store size={20} strokeWidth={1.6} /> {t('shop.navAbout', 'La salle')}</button>
            <button onClick={() => goTo('contact')}><Phone size={20} strokeWidth={1.6} /> {t('shop.navContact', 'Contact')}</button>
            <div className="ps-menu__foot">
              <button className="ps-lang ps-lang--wide" onClick={switchLang}>{isAr ? 'Français' : 'العربية'}</button>
              {wa && <a className="ps-btn ps-btn--wa ps-btn--sm" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle size={17} /> WhatsApp</a>}
            </div>
          </nav>
        </div>
      )}

      {storyAt !== null && storyGroups[storyAt] && (
        <StoryViewer
          groups={storyGroups} start={storyAt} logo={info?.logo_base64 || '/logo_asaas.jpg'} account="asaas_pro"
          onClose={() => setStoryAt(null)}
          renderSlide={(p, g) => (g.kind === 'promo' ? (() => {
            const linked = p.product_id ? byId[p.product_id] : null;
            return (
              <>
                <div className="rk-story__glow" />
                {linked && <span className="rk-story__disc" aria-hidden="true" />}
                {linked && <div className="rk-story__pic"><ProductImage src={linked.image_url} alt={linked.name} name={linked.name} category={linked.category} cut /></div>}
                <div className="rk-story__tag">{t('shop.storyPromo', 'Promo')}</div>
                <h3 className="rk-story__name rk-story__name--big">{p.title}</h3>
                {p.text && <p className="rk-story__text">{p.text}</p>}
                {p.ends_on && <p className="rk-story__until">{t('shop.until', 'Jusqu’au {{day}}', { day: shopDate(p.ends_on, { day: 'numeric', month: 'long' }) })}</p>}
                <div className="rk-story__acts">
                  {linked && linked.in_stock
                    ? <button className="ps-btn rk-btn" onClick={(e) => (hasVariants(linked) ? (setStoryAt(null), openProduct(linked)) : add(linked, 1, e.currentTarget))}><Plus size={18} strokeWidth={2.75} /> {fmt(unitPrice(linked))}</button>
                    : <button className="ps-btn rk-btn" onClick={() => { setStoryAt(null); goTo('catalogue'); }}>{t('shop.shopNow', 'Découvrir la boutique')}</button>}
                  {linked && <button className="ps-btn ps-btn--line" onClick={() => { setStoryAt(null); openProduct(linked); }}>{t('shop.view', 'Voir')}</button>}
                </div>
              </>
            );
          })() : (
            <>
              <div className="rk-story__glow" />
              <span className="rk-story__disc" aria-hidden="true" />
              <div className="rk-story__pic"><ProductImage src={p.image_url} alt={p.name} name={p.name} category={p.category} cut /></div>
              <div className="rk-story__tag">{g.label}{discount(p) > 0 && <em> −{discount(p)}%</em>}</div>
              <h3 className="rk-story__name">{p.name}</h3>
              <div className="rk-story__price">{discount(p) > 0 && <s>{fmt(p.price)}</s>}<b>{fmt(unitPrice(p))}</b></div>
              <div className="rk-story__acts">
                {p.in_stock && <button className="ps-btn rk-btn" onClick={(e) => (hasVariants(p) ? (setStoryAt(null), openProduct(p)) : add(p, 1, e.currentTarget))}><Plus size={18} strokeWidth={2.75} /> {hasVariants(p) ? t('shop.chooseLoad', 'Choisir') : t('shop.load', 'Charger')}</button>}
                <button className="ps-btn ps-btn--line" onClick={() => { setStoryAt(null); openProduct(p); }}>{t('shop.view', 'Voir')}</button>
              </div>
            </>
          ))}
        />
      )}

      {packSheet && (
        <PackSheet pk={packSheet} onClose={() => setPackSheet(null)}
          onLoad={(choices) => {
            setCart((c) => { const next = { ...c }; choices.forEach(({ product, variant }) => { const k = cartKey(product.id, variant?.id); next[k] = Math.min((next[k] || 0) + 1, 20); }); return next; });
            setPackSheet(null); fly(null); navigator.vibrate?.([15, 25, 15]); showToast('added', { name: packSheet.name });
          }} />
      )}
      {alertFor && (
        <AlertSheet {...alertFor} similar={products.filter((x) => x.category === alertFor.product.category && x.in_stock && x.id !== alertFor.product.id).slice(0, 3)}
          onClose={() => setAlertFor(null)} onOpen={(x) => { setAlertFor(null); openProduct(x); }} />
      )}

      {searchOpen && (
        <SearchOverlay
          engine={engine} products={products} catLabel={catLabel} categories={categories} onSale={onSale}
          recentProducts={recentProducts} searches={searches} onForget={() => setSearches([])} wa={wa}
          initial={query}
          onClose={() => setSearchOpen(false)}
          onPick={(p, q, v) => { rememberSearch(q); setSearchOpen(false); openProduct(p, v?.id); }}
          onSubmit={(q) => { rememberSearch(q); setQuery(q); setTag(''); setCategory('all'); setOnlyFav(false); goTo('catalogue'); }}
          onCategory={openCategory}
          onTag={(tg) => { setSearchOpen(false); openTag(tg); }}
          onAdd={(p, el, q) => { rememberSearch(q); add(p, 1, el); }}
        />
      )}

      {detail && (
        <ProductDetail
          p={detail} initialVariant={detailVariant} onPhotos={(id, list) => setPhotos((m) => ({ ...m, [id]: list }))} fav={favs.includes(detail.id)} onFav={toggleFav} onShare={share} wa={wa} catLabel={catLabel} info={info}
          related={relatedTo(detail, products)}
          onOpen={openProduct}
          onClose={() => setDetail(null)}
          onAdd={(p, qty, variant) => { add(p, qty, null, variant); setDetail(null); }}
          onNotify={(prod, variant) => setAlertFor({ product: prod, variant })}
        />
      )}

      {panel && (
        <div className="ps-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && panel !== 'done') setPanel(null); }}>
          <aside className="ps-drawer" role="dialog" aria-modal="true" aria-label={t('shop.cart', 'Panier')}>
            {panel === 'cart' && (
              <CartPanel
                lines={lines} count={count} subtotal={subtotal} deal={deal} info={info} freeFrom={freeFrom} products={products} wa={wa} waText={cartWaText} setQty={setQty}
                onUpsellAdd={(p) => { setQty(cartKey(p.id), (cart[cartKey(p.id)] || 0) + 1); navigator.vibrate?.(12); }}
                onOpen={(p) => { setPanel(null); openProduct(p); }}
                onClose={() => setPanel(null)} onCheckout={() => setPanel('checkout')}
              />
            )}
            {panel === 'checkout' && (
              <CheckoutPanel
                lines={lines} subtotal={subtotal} deal={deal} info={info} freeFrom={freeFrom}
                onBack={() => setPanel('cart')}
                onDone={(o, phone) => { safeWrite(LAST_ORDER_KEY, { reference: o.reference, phone }); setOrder(o); setCart({}); setPanel('done'); loadProducts(); }}
                onStockChanged={loadProducts}
              />
            )}
            {panel === 'done' && order && <DonePanel order={order} info={info} onClose={() => setPanel(null)} onTrack={() => setPanel('track')} />}
            {panel === 'track' && <TrackPanel wa={wa} onClose={() => setPanel(null)} />}
          </aside>
        </div>
      )}
    </div>
  );
}

// Product photos arrive with wide white margins of different sizes; cropping them to the product
// lets every hero product fill its space the same way. Photos a browser may not read (other sites
// without CORS) are kept as they are.
const trimmed = new Map();
function useTrimmedPhoto(src) {
  const [out, setOut] = useState(() => trimmed.get(src) || null);
  useEffect(() => {
    if (!src) return undefined;
    if (trimmed.has(src)) { setOut(trimmed.get(src)); return undefined; }
    let alive = true;
    const done = (value) => { trimmed.set(src, value); if (alive) setOut(value); };
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const k = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * k));
        const h = Math.max(1, Math.round(img.naturalHeight * k));
        const probe = document.createElement('canvas');
        probe.width = w; probe.height = h;
        const ctx = probe.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
        const px = ctx.getImageData(0, 0, w, h).data;
        let top = h; let left = w; let right = -1; let bottom = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (px[i] < 236 || px[i + 1] < 236 || px[i + 2] < 236) {
              if (x < left) left = x; if (x > right) right = x;
              if (y < top) top = y; if (y > bottom) bottom = y;
            }
          }
        }
        if (right <= left || bottom <= top) { done(src); return; }
        const sx = Math.max(0, left / k - 2); const sy = Math.max(0, top / k - 2);
        const sw = Math.min(img.naturalWidth - sx, (right - left + 1) / k + 4);
        const sh = Math.min(img.naturalHeight - sy, (bottom - top + 1) / k + 4);
        const scale = Math.min(1, 900 / Math.max(sw, sh));
        const crop = document.createElement('canvas');
        crop.width = Math.round(sw * scale); crop.height = Math.round(sh * scale);
        const c = crop.getContext('2d');
        c.fillStyle = '#fff'; c.fillRect(0, 0, crop.width, crop.height);
        c.drawImage(img, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
        done(crop.toDataURL('image/jpeg', 0.92));
      } catch {
        done(src);
      }
    };
    img.onerror = () => done(src);
    img.src = src;
    return () => { alive = false; };
  }, [src]);
  return out;
}

function HeroProduct({ p, lead, solo, onOpen }) {
  const photo = useTrimmedPhoto(p.image_url);
  const pct = discount(p);
  return (
    <button className={`ps-hero__prod${lead ? ' is-lead' : ''}`} onClick={() => onOpen(p)} aria-label={p.name}>
      <span className={`ps-hero__prodimg${photo ? ' is-ready' : ''}`}>
        {photo && <img src={photo} alt={p.name} decoding="async" />}
      </span>
      {solo && <span className="ps-hero__prodname">{p.name}</span>}
      <span className="ps-hero__prodprice">
        {pct > 0 && <em>-{pct}%</em>}
        <b>{fmt(unitPrice(p))}</b>
        {pct > 0 && <s>{fmt(p.price)}</s>}
      </span>
    </button>
  );
}

// Hero: one real product (up to three if asked) standing straight on the white page, no panel, no disc.
// It opens its product page.
function HeroProducts({ items, onOpen }) {
  const { t } = useTranslation();
  // Middle slot for the lead product: [2nd, 1st, 3rd].
  const placed = items.length === 3 ? [items[1], items[0], items[2]] : items;
  return (
    <div className={`ps-hero__products is-${items.length}`} aria-label={t('shop.featured', 'Produits à la une')}>
      {placed.map((p) => <HeroProduct key={p.id} p={p} lead={p === items[0]} solo={items.length === 1} onOpen={onOpen} />)}
    </div>
  );
}

// Hero: "Charge ta barre." and a real lime plate. Turning the plate (drag, swipe, tap, arrows)
// changes the product standing in front of it; it also turns on its own every 8 seconds.
function RackHero({ items, gymName, city, wa, demoted, waiting = false, onOpen, onAdd, onShop }) {
  const { t } = useTranslation();
  const [idx, setIdx] = useState(0);
  const [ready, setReady] = useState(false);
  const state = useRef({ spin: 0, tx: 0, ty: 0 });
  const dial = useRef(null);
  const prodRef = useRef(null);
  const drag = useRef(null);
  const vel = useRef(0);
  const lastAuto = useRef(0);
  const byVisitor = useRef(false); // the last product change came from a drag, tap or key (sounds only then)
  const p = items.length ? items[idx % items.length] : null;
  const go = useCallback((d, auto = false) => {
    if (items.length < 2) return;
    lastAuto.current = performance.now();
    vel.current = 12 * Math.sign(d || 1);
    byVisitor.current = !auto;
    setIdx((i) => (i + d + items.length) % items.length);
    if (!auto) whoosh();
  }, [items.length]);
  useEffect(() => { lastAuto.current = performance.now() + 2500; const id = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(id); }, []);
  // Spin: drag velocity, a slow idle turn and the page scroll.
  useEffect(() => {
    let raf;
    const still = reducedMotion();
    const tick = (now) => {
      if (!drag.current) { vel.current *= 0.95; state.current.spin += (still ? 0 : 0.06) + vel.current; }
      if (!still && items.length > 1 && now - lastAuto.current > 8000 && window.scrollY < 300 && !document.documentElement.style.overflow) go(1, true);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [go, items.length]);
  // The product lands with some chalk, and a clank when the visitor turned the plate (never on its own).
  useEffect(() => {
    if (!p) return undefined;
    const loud = byVisitor.current;
    byVisitor.current = false;
    const id = setTimeout(() => { if (loud) clank(0.8); if (prodRef.current) { const r = prodRef.current.getBoundingClientRect(); puff(r.left + r.width / 2, r.bottom - 6, 40, 1.4); } }, 560);
    return () => clearTimeout(id);
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const angle = (e) => { const r = dial.current.getBoundingClientRect(); return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI; };
  const onDown = (e) => { drag.current = { a: angle(e), moved: 0, last: 0 }; dial.current.setPointerCapture(e.pointerId); };
  const onMove = (e) => {
    if (drag.current) {
      let d = angle(e) - drag.current.a; if (d > 180) d -= 360; if (d < -180) d += 360;
      drag.current.a = angle(e); state.current.spin += d; drag.current.last = d; drag.current.moved += Math.abs(d);
    }
    if (e.pointerType === 'mouse') {
      const r = e.currentTarget.getBoundingClientRect();
      state.current.tx = (e.clientX - (r.left + r.width / 2)) / r.width;
      state.current.ty = (e.clientY - (r.top + r.height / 2)) / r.height;
    }
  };
  const onUp = () => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.moved < 6) go(1); else if (d.moved > 40) go(d.last >= 0 ? 1 : -1);
  };
  const pct = p ? discount(p) : 0;
  const Title = demoted ? 'h2' : 'h1';
  return (
    <section className={`rk-hero${ready ? ' is-ready' : ''}`} onPointerMove={onMove}>
      <span className="rk-hero__spot" aria-hidden="true" />
      {/* The page's h1, an h2 while a product sheet (whose title is then the h1) is open. */}
      <Title className="rk-hero__title">{[t('shop.h1a', 'Charge'), t('shop.h1b', 'ta'), t('shop.h1c', 'barre.')].map((w, i, all) => (w ? <span key={i} className={`w${i === all.length - 1 ? ' is-lime' : ''}`}><span>{w}</span></span> : null))}</Title>
      <p className="rk-hero__lead">{t('shop.heroLead', 'Les compléments choisis par les coachs de {{name}}, {{city}}. Payés à la livraison.', { name: gymName, city })}</p>
      <div
        ref={dial} className="rk-hero__dial" role="slider" tabIndex={0}
        aria-label={t('shop.turnPlate', 'Tourne le disque pour changer de produit')} aria-valuemin={1} aria-valuemax={items.length || 1} aria-valuenow={idx + 1}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); } }}
      >
        <HeroPlate state={state} />
      </div>
      <span className="rk-hero__floor" aria-hidden="true" />
      {p && (
        <button ref={prodRef} key={p.id} className="rk-hero__prod" onClick={() => onOpen(p)} aria-label={p.name}>
          <ProductImage src={p.image_url} alt={p.name} name={p.name} category={p.category} cut priority />
        </button>
      )}
      {/* While the catalogue loads, the price and the hint keep their place (invisible), so nothing
          under them moves when the first product arrives (wide screens, where they are in the flow). */}
      {!p && waiting && (
        <div className="rk-hero__tag is-wait" aria-hidden="true">
          <span className="rk-hero__price"><b>0 DH</b></span>
          <span className="rk-hero__name">&nbsp;</span>
        </div>
      )}
      {p && (
        <div className="rk-hero__tag">
          <span className="rk-hero__price">{pct > 0 && <s>{fmt(p.price)}</s>}<b>{fmt(unitPrice(p))}</b></span>
          <span className="rk-hero__name">{p.name}</span>
        </div>
      )}
      <div className="rk-hero__cta">
        {p
          ? <button className="ps-btn rk-btn" onClick={(e) => onAdd(p, e.currentTarget)}><Plus size={18} strokeWidth={2.75} /> {hasVariants(p) ? t('shop.chooseLoad', 'Choisir') : t('shop.load', 'Charger')}</button>
          : <button className="ps-btn rk-btn" onClick={onShop}>{t('shop.shopNow', 'Découvrir la boutique')}</button>}
        {wa && p && <a className="rk-wa" href={waLink(wa, t('shop.waHero', 'Bonjour, je voudrais : {{name}} ({{price}}). {{link}}', { name: p.name, price: fmt(unitPrice(p)), link: productLink(p) }))} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={22} /></a>}
      </div>
      {!items.length && waiting && <p className="rk-hero__hint is-wait" aria-hidden="true"><RotateCw size={16} /> &nbsp;</p>}
      {items.length > 1 && (
        <p className="rk-hero__hint"><RotateCw size={16} /> {t('shop.turnHint', 'Tourne le disque')} <span>{items.map((x, i) => <i key={x.id} className={i === idx ? 'is-on' : ''} />)}</span></p>
      )}
    </section>
  );
}

// A pack whose products come in flavours or sizes: pick them, then the whole pack goes in.
function PackSheet({ pk, onClose, onLoad }) {
  const { t } = useTranslation();
  useEscape(onClose);
  const [pick, setPick] = useState(() => Object.fromEntries(pk.items.map((x) => [x.id, x.variants?.find((v) => v.in_stock)?.id || null])));
  const ready = pk.items.every((x) => !hasVariants(x) || pick[x.id]);
  return (
    <div className="ps-overlay ps-overlay--center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ps-detail rk-sheet" role="dialog" aria-modal="true" aria-label={pk.name}>
        <button className="ps-detail__close ps-iconbtn" onClick={onClose} aria-label={t('shop.close', 'Fermer')}><X size={22} /></button>
        <h2 className="rk-sheet__title">{pk.name}</h2>
        <p className="ps-muted"><s>{fmt(pk.full)}</s> <b className="rk-sheet__price">{fmt(pk.price)}</b> · −{pk.discount_pct}%</p>
        {pk.items.map((x) => (
          <div key={x.id} className="rk-sheet__item">
            <span className="rk-sheet__img"><ProductImage src={x.image_url} alt="" name="" category={x.category} cut /></span>
            <div>
              <b>{x.name}</b>
              {hasVariants(x) && (
                <div className="ps-flavours__list" role="radiogroup" aria-label={variantText(t, x, 'one')}>
                  {x.variants.map((v) => <button key={v.id} type="button" role="radio" aria-checked={pick[x.id] === v.id} disabled={!v.in_stock} className={`ps-flavour${v.in_stock ? '' : ' is-out'}`} onClick={() => setPick((m) => ({ ...m, [x.id]: v.id }))}>{v.name}</button>)}
                </div>
              )}
            </div>
          </div>
        ))}
        <button className="ps-btn rk-btn ps-btn--block" disabled={!ready} onClick={() => onLoad(pk.items.map((x) => ({ product: x, variant: x.variants?.find((v) => v.id === pick[x.id]) || null })))}>
          <Plus size={18} strokeWidth={2.75} /> {t('shop.loadPack', 'Charger le pack')} · {fmt(pk.price)}
        </button>
      </div>
    </div>
  );
}

// "Tell me when it's back": the customer leaves a WhatsApp number; in-stock alternatives meanwhile.
function AlertSheet({ product, variant, similar, onClose, onOpen }) {
  const { t } = useTranslation();
  useEscape(onClose);
  const [phone, setPhone] = useState(() => safeRead(LAST_ORDER_KEY, null)?.phone || '');
  const [state, setState] = useState('form'); // form | sending | done
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const digits = phone.replace(/[\s\-.()]/g, '');
    if (!/^(?:\+212|00212|0)[5-7]\d{8}$/.test(digits)) { setError(t('shop.errPhone', 'Numéro marocain invalide (ex : 06 12 34 56 78)')); return; }
    setState('sending'); setError('');
    try {
      await createStockAlert({ product_id: product.id, variant_id: variant?.id ?? null, phone });
      setState('done'); clank(0.7); navigator.vibrate?.([15, 30, 15]);
    } catch (err) {
      setState('form');
      setError(err.response?.status === 429 ? t('shop.errTooMany', 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.') : t('shop.errNetworkShort', 'Impossible de joindre la boutique. Vérifiez votre connexion internet et réessayez.'));
    }
  };
  const name = variant ? `${product.name} — ${variant.name}` : product.name;
  return (
    <div className="ps-overlay ps-overlay--center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ps-detail rk-sheet" role="dialog" aria-modal="true" aria-label={t('shop.notifyMe', 'Me prévenir du retour')}>
        <button className="ps-detail__close ps-iconbtn" onClick={onClose} aria-label={t('shop.close', 'Fermer')}><X size={22} /></button>
        {state === 'done' ? (
          <div className="rk-alert__ok">
            <span className="rk-alert__bell"><BellIcon /></span>
            <h2 className="rk-sheet__title">{t('shop.alertOk', 'C’est noté')}</h2>
            <p>{t('shop.alertOkSub', 'On vous écrit sur WhatsApp dès que {{name}} est de retour.', { name })}</p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <div className="rk-alert__top">
              <span className="rk-sheet__img is-out"><ProductImage src={product.image_url} alt="" name="" category={product.category} cut /></span>
              <h2 className="rk-sheet__title">{t('shop.alertTitle', 'Il revient bientôt')}</h2>
            </div>
            <p className="ps-muted">{t('shop.alertSub', '{{name}} est épuisé pour le moment. Laissez votre numéro : on vous prévient sur WhatsApp dès qu’il revient.', { name })}</p>
            <label className="ps-field">
              <span>{t('shop.phoneWa', 'Votre numéro WhatsApp')}</span>
              <input type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => { setPhone(e.target.value); setError(''); }} placeholder="06 12 34 56 78" autoComplete="tel" aria-invalid={!!error} />
              {error && <small className="ps-err">{error}</small>}
            </label>
            <button type="submit" className="ps-btn rk-btn ps-btn--block" disabled={state === 'sending'}><BellIcon /> {state === 'sending' ? t('shop.sending', 'Envoi…') : t('shop.notifyMeShort', 'Me prévenir')}</button>
          </form>
        )}
        {similar.length > 0 && (
          <div className="rk-alert__similar">
            <h3>{t('shop.meanwhile', 'En attendant, en stock')}</h3>
            {similar.map((x) => (
              <button key={x.id} className="rk-alert__item" onClick={() => onOpen(x)}>
                <span className="rk-sheet__img"><ProductImage src={x.image_url} alt="" name="" category={x.category} cut /></span>
                <b>{x.name}</b><span>{fmt(unitPrice(x))}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Search sheet: smart results as you type (typos, synonyms, flavours, Arabic), highlighted matches,
// quick add, filters by category, recent searches, shortcuts by need, and a way out when nothing is found.
function SearchOverlay({ engine, products, catLabel, categories, onSale, recentProducts, searches, onForget, wa, initial, onClose, onPick, onSubmit, onCategory, onTag, onAdd }) {
  const { t } = useTranslation();
  const [q, setQ] = useState(initial || '');
  const [tab, setTab] = useState('all');
  const [added, setAdded] = useState(null);
  const input = useRef(null);
  const list = useRef(null);
  const addedTimer = useRef(null);
  useEscape(onClose);
  useEffect(() => { input.current?.focus(); return () => clearTimeout(addedTimer.current); }, []);
  useEffect(() => { setTab('all'); }, [q]);

  const typed = q.trim();
  const results = useMemo(() => (typed ? engine.search(q, { complete: true }) : []), [engine, typed, q]);
  const suggestion = useMemo(() => (typed && !results.length ? engine.suggest(typed) : null), [engine, typed, results.length]);
  const goals = useMemo(() => SEARCH_GOALS
    .map(([key, label, tag]) => ({ key, label: t(`shop.goals.${key}`, label), tag, count: products.filter((p) => hasTag(p, tag)).length }))
    .filter((g) => g.count > 0), [products, t]);
  const catCounts = useMemo(() => Object.fromEntries(categories.map((c) => [c, products.filter((p) => p.category === c).length])), [categories, products]);

  const resultCats = [...new Set(results.map((r) => r.p.category).filter(Boolean))];
  const promoCount = results.filter((r) => discount(r.p) > 0).length;
  const shown = results.filter((r) => (tab === 'all' ? true : tab === 'promo' ? discount(r.p) > 0 : r.p.category === tab));

  const fill = (value) => { setQ(value); input.current?.focus(); };
  const quickAdd = (p, el) => {
    onAdd(p, el, typed);
    setAdded(p.id);
    clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAdded(null), 1600);
  };
  // Arrow keys walk from the field through the results and back.
  const onKeyDown = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [input.current, ...(list.current?.querySelectorAll('.ps-res__main') || [])];
    const at = items.indexOf(document.activeElement);
    if (at === -1) return;
    e.preventDefault();
    items[Math.max(0, Math.min(items.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  };

  return (
    <div className="ps-overlay ps-overlay--top" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ps-search" role="dialog" aria-modal="true" aria-label={t('shop.search', 'Rechercher')} onKeyDown={onKeyDown}>
        <form className="ps-search__bar" role="search" onSubmit={(e) => { e.preventDefault(); if (typed) onSubmit(typed); }}>
          <span className="ps-search__field">
            <Search size={20} aria-hidden="true" />
            <input
              ref={input} type="search" enterKeyHint="search" autoComplete="off" spellCheck="false" value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('shop.searchHint', 'Whey, créatine, gainer, goût…')}
              aria-label={t('shop.searchPh', 'Rechercher un produit')}
            />
            {q && <button type="button" className="ps-search__clear" onClick={() => fill('')} aria-label={t('shop.clear', 'Effacer')}><X size={16} /></button>}
          </span>
          <button type="button" className="ps-search__close" onClick={onClose}>{t('shop.cancel', 'Annuler')}</button>
        </form>

        {typed && results.length > 0 && (resultCats.length > 1 || promoCount > 0) && (
          <div className="ps-search__tabs" role="group" aria-label={t('shop.filter', 'Filtrer')}>
            <button className={tab === 'all' ? 'is-on' : ''} aria-pressed={tab === 'all'} onClick={() => setTab('all')}>{t('shop.all', 'Tout')} <span>{results.length}</span></button>
            {resultCats.length > 1 && resultCats.map((c) => (
              <button key={c} className={tab === c ? 'is-on' : ''} aria-pressed={tab === c} onClick={() => setTab(c)}>
                {catLabel(c)} <span>{results.filter((r) => r.p.category === c).length}</span>
              </button>
            ))}
            {promoCount > 0 && (
              <button className={`is-promo${tab === 'promo' ? ' is-on' : ''}`} aria-pressed={tab === 'promo'} onClick={() => setTab('promo')}>
                {t('shop.navPromos', 'Promotions')} <span>{promoCount}</span>
              </button>
            )}
          </div>
        )}

        <div className="ps-search__body">
          <p className="ps-sr" aria-live="polite">
            {typed ? t('shop.nResults', '{{count}} produit(s)', { count: results.length }) : ''}
          </p>

          {!typed && (
            <>
              {searches.length > 0 && (
                <section className="ps-search__sec">
                  <div className="ps-search__head">
                    <h3>{t('shop.recentSearches', 'Recherches récentes')}</h3>
                    <button onClick={onForget}>{t('shop.clearHistory', 'Effacer')}</button>
                  </div>
                  <div className="ps-search__chips">
                    {searches.map((s) => <button key={s} className="ps-chip ps-chip--recent" onClick={() => fill(s)}><Clock3 size={15} aria-hidden="true" /> {s}</button>)}
                  </div>
                </section>
              )}

              {goals.length > 0 && (
                <section className="ps-search__sec">
                  <h3>{t('shop.byNeed', 'Recherches par besoin')}</h3>
                  <div className="ps-search__chips">
                    {goals.map((g) => <button key={g.key} className="ps-chip" onClick={() => onTag(g.tag)}>{g.label} <span>{g.count}</span></button>)}
                  </div>
                </section>
              )}

              <section className="ps-search__sec">
                <h3>{t('shop.navCategories', 'Catégories')}</h3>
                <div className="ps-search__cats">
                  {categories.map((c) => {
                    const Icon = CATEGORY_ICONS[c] || Package;
                    return (
                      <button key={c} onClick={() => onCategory(c)}>
                        <span className="ps-search__caticon"><Icon size={22} strokeWidth={1.6} /></span>
                        <b>{catLabel(c)}</b>
                        <small>{t('shop.nProducts', '{{count}} produits', { count: catCounts[c] })}</small>
                      </button>
                    );
                  })}
                </div>
              </section>

              {recentProducts.length > 0 ? (
                <section className="ps-search__sec">
                  <h3>{t('shop.recent', 'Vus récemment')}</h3>
                  <div className="ps-search__rail">
                    {recentProducts.slice(0, 8).map((p) => (
                      <button key={p.id} className="ps-search__mini" onClick={() => onPick(p, '')}>
                        <span className="ps-search__miniimg"><ProductImage src={p.image_url} alt="" name="" category={p.category} /></span>
                        <span className="ps-search__mininame">{p.name}</span>
                        <Price p={p} />
                      </button>
                    ))}
                  </div>
                </section>
              ) : onSale.length > 0 && (
                <section className="ps-search__sec">
                  <h3>{t('shop.navPromos', 'Promotions')}</h3>
                  <ul className="ps-res-list">
                    {onSale.slice(0, 4).map((p) => <SearchRow key={p.id} p={p} q="" catLabel={catLabel} onPick={onPick} onAdd={quickAdd} added={added === p.id} />)}
                  </ul>
                </section>
              )}
            </>
          )}

          {typed && results.length === 0 && (
            <div className="ps-search__empty">
              <span className="ps-search__emptyicon"><SearchX size={28} strokeWidth={1.6} /></span>
              <p className="ps-search__emptytitle">{t('shop.noResultFor', 'Aucun produit pour « {{q}} ».', { q: typed })}</p>
              {suggestion ? (
                <p>{t('shop.didYouMean', 'Vouliez-vous dire')} <button className="ps-search__fix" onClick={() => fill(suggestion)}>{suggestion}</button> ?</p>
              ) : (
                <p>{t('shop.searchTip', "Vérifiez l'orthographe ou essayez un mot plus simple.")}</p>
              )}
              {goals.length > 0 && (
                <div className="ps-search__chips ps-search__chips--center">
                  {goals.slice(0, 6).map((g) => <button key={g.key} className="ps-chip" onClick={() => onTag(g.tag)}>{g.label}</button>)}
                </div>
              )}
              {wa && (
                <a className="ps-btn ps-btn--wa ps-btn--sm" href={waLink(wa, t('shop.waAsk', 'Bonjour, avez-vous « {{q}} » ?', { q: typed }))} target="_blank" rel="noreferrer">
                  <MessageCircle size={17} /> {t('shop.askWa', 'Demandez-le-nous sur WhatsApp')}
                </a>
              )}
            </div>
          )}

          {shown.length > 0 && (
            <ul className="ps-res-list" ref={list}>
              {shown.slice(0, 8).map((r) => (
                <SearchRow key={r.p.id} p={r.p} q={typed} variant={r.variant} catLabel={catLabel} onPick={onPick} onAdd={quickAdd} added={added === r.p.id} />
              ))}
            </ul>
          )}
        </div>

        {results.length > 0 && (
          <div className="ps-search__foot">
            <button className="ps-btn ps-btn--dark ps-btn--block" onClick={() => onSubmit(typed)}>
              {results.length === 1 ? t('shop.seeResult', 'Voir le résultat') : t('shop.seeResults', 'Voir les {{count}} résultats', { count: results.length })} <ArrowRight size={17} className="flip-rtl" />
            </button>
            <span className="ps-search__kbd" aria-hidden="true"><CornerDownLeft size={13} /> {t('shop.enterHint', 'Entrée')}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function SearchRow({ p, q, variant, catLabel, onPick, onAdd, added }) {
  const { t } = useTranslation();
  const pct = discount(p);
  const parts = highlight(p.name, q);
  let meta = catLabel(p.category);
  if (variant) meta = `${variantText(t, p, 'one')} : ${variant.name}`;
  else if (hasVariants(p)) meta = `${meta} · ${variantText(t, p, 'count', { count: p.variants.length })}`;
  return (
    <li className={`ps-res${p.in_stock ? '' : ' is-out'}`}>
      <button className="ps-res__main" onClick={() => onPick(p, q, variant)}>
        <span className="ps-res__img">
          <ProductImage src={p.image_url} alt="" name="" category={p.category} cut />
          {pct > 0 && <span className="ps-res__pct">-{pct}%</span>}
        </span>
        <span className="ps-res__txt">
          <b>{parts.map((part, i) => (part.hit ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>))}</b>
          <small className={variant ? 'is-variant' : ''}>{variant && <Check size={13} aria-hidden="true" />}{meta}</small>
          {!p.in_stock
            ? <small className="ps-res__stock is-out">{t('shop.outOfStock', 'Rupture')}</small>
            : p.low_stock && <small className="ps-res__stock">{t('shop.lowStock', 'Dernières pièces')}</small>}
        </span>
        <Price p={p} />
      </button>
      {p.in_stock && (hasVariants(p) ? (
        <button className="ps-res__add" onClick={() => onPick(p, q, variant)} aria-label={`${variantText(t, p, 'choose')} : ${p.name}`}><ChevronRight size={18} className="flip-rtl" /></button>
      ) : (
        <button className={`ps-res__add${added ? ' is-done' : ''}`} onClick={(e) => onAdd(p, e.currentTarget)} aria-label={`${t('shop.addToCart', 'Ajouter au panier')} : ${p.name}`}>
          {added ? <Check size={18} /> : <Plus size={18} />}
        </button>
      ))}
    </li>
  );
}

function ProductDetail({ p, initialVariant, onPhotos, fav, onFav, onShare, wa, info, catLabel, related, onOpen, onClose, onAdd, onNotify }) {
  const { t } = useTranslation();
  const [qty, setQty] = useState(1);
  const [images, setImages] = useState(p.image_url ? [p.image_url] : []);
  const [current, setCurrent] = useState(0);
  const pct = discount(p);
  const firstInStock = () => p.variants?.find((v) => v.id === initialVariant && v.in_stock) || p.variants?.find((v) => v.in_stock) || null;
  const [variant, setVariant] = useState(firstInStock);
  const canBuy = p.in_stock && (!hasVariants(p) || variant?.in_stock);
  useEscape(onClose);
  const sheet = useRef(null);
  useSwipeDown(sheet, onClose);
  const openedWith = useRef(p.id);
  useDialog(sheet, () => document.querySelector(`.ps-card__img[data-pid="${openedWith.current}"]`));
  const [extra, setExtra] = useState({}); // nutrition and ingredients, when the staff filled them

  useEffect(() => {
    setQty(1); setCurrent(0); setImages(p.image_url ? [p.image_url] : []); setVariant(firstInStock()); setExtra({});
    getShopProduct(p.id).then((d) => {
      if (d.images?.length) { setImages(d.images); onPhotos?.(p.id, d.images); }
      setExtra({ nutrition: d.nutrition, ingredients: d.ingredients });
    }).catch(() => {});
  }, [p.id, p.image_url]);
  // Picking a flavour shows the photo of its packaging, when one is linked to it.
  const photoOf = (v) => (v?.image_index != null ? images[v.image_index] : null);
  useEffect(() => {
    if (variant?.image_index != null && variant.image_index < images.length) setCurrent(variant.image_index);
  }, [variant, images]);
  const flavourPhotos = hasVariants(p) && p.variants.some((v) => photoOf(v));

  const waText = t('shop.waProduct', 'Bonjour, je voudrais commander : {{qty}} × {{name}} ({{price}}). {{link}}', { qty, name: variant ? `${p.name} — ${variant.name}` : p.name, price: fmt(unitPrice(p) * qty), link: productLink(p) });

  return (
    <div className="ps-overlay ps-overlay--center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ps-detail" ref={sheet} role="dialog" aria-modal="true" aria-labelledby="ps-detail-title" tabIndex={-1}>
        <span className="ps-detail__grab" aria-hidden="true" />
        <button className="ps-detail__close ps-iconbtn" onClick={onClose} aria-label={t('shop.close', 'Fermer')}><X size={22} /></button>
        <div className="ps-detail__grid">
          <div className={`ps-detail__gallery${images[current] && !cutUrl(images[current]) ? ' is-photo' : ''}`}>
            <div className="ps-detail__img">
              <span className="rk-disc is-lime" aria-hidden="true" />
              <ProductImage key={images[current]} src={images[current]} alt={images.length > 1 ? `${p.name} — ${t('shop.photoView', 'vue')} ${current + 1}` : p.name} name={p.name} category={p.category} cut w={1080} />
              {pct > 0 && <span className="ps-badge">-{pct}%</span>}
            </div>
            {images.length > 1 && (
              <div className="ps-thumbs">
                {images.map((src, i) => (
                  <button key={i} aria-pressed={i === current} onClick={() => setCurrent(i)} aria-label={`${t('shop.photo', 'Photo')} ${i + 1}`}>
                    <ProductImage src={src} alt={`${p.name} — ${t('shop.photoView', 'vue')} ${i + 1}`} name="" category={p.category} w={320} />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="ps-detail__body">
            {p.category && <span className="ps-card__cat">{catLabel(p.category)}</span>}
            <h1 id="ps-detail-title">{p.name}</h1>
            <Price p={p} large />
            <p className={`ps-stock${p.in_stock ? (p.low_stock ? ' is-low' : '') : ' is-out'}`}>
              <i /> {!p.in_stock ? t('shop.outOfStockLong', 'Rupture de stock pour le moment') : p.low_stock ? t('shop.lowStock', 'Dernières pièces') : t('shop.inStock', 'En stock')}
            </p>
            {p.description && <p className="ps-detail__desc">{p.description}</p>}
            {extra.nutrition && (
              <details className="ps-detail__more" open>
                <summary>{t('shop.nutrition', 'Valeurs nutritionnelles')}</summary>
                <table className="ps-nutri"><tbody>
                  {extra.nutrition.split('\n').map((line) => line.trim()).filter(Boolean).map((line, i) => {
                    const m = line.match(/^([^:|\t]+)[:|\t]\s*(.+)$/);
                    return <tr key={i}>{m ? <><th scope="row">{m[1].trim()}</th><td>{m[2].trim()}</td></> : <td colSpan={2}>{line}</td>}</tr>;
                  })}
                </tbody></table>
              </details>
            )}
            {extra.ingredients && (
              <details className="ps-detail__more">
                <summary>{t('shop.ingredients', 'Ingrédients')}</summary>
                <p>{extra.ingredients}</p>
              </details>
            )}

            {hasVariants(p) && (
              <fieldset className="ps-flavours">
                <legend>{variantText(t, p, 'one')}{variant ? <> : <b>{variant.name}</b></> : ''}</legend>
                <div className="ps-flavours__list" role="radiogroup" aria-label={variantText(t, p, 'one')}>
                  {p.variants.map((v) => (
                    <button
                      key={v.id} type="button" role="radio" aria-checked={variant?.id === v.id} disabled={!v.in_stock}
                      className={`ps-flavour${v.in_stock ? '' : ' is-out'}${flavourPhotos ? ' has-photo' : ''}`} onClick={() => setVariant(v)}
                    >
                      {flavourPhotos && (
                        <span className="ps-flavour__img" aria-hidden="true">
                          <ProductImage src={photoOf(v) || images[0]} alt="" name="" category={p.category} w={320} />
                        </span>
                      )}
                      {v.name}
                      {!v.in_stock && <small>{t('shop.outOfStock', 'Rupture')}</small>}
                      {v.in_stock && v.low_stock && <small className="is-low">{t('shop.fewLeft', 'Plus que quelques-uns')}</small>}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {canBuy && (
              <div className="ps-detail__buy">
                <Stepper value={qty} onChange={setQty} />
                <button className="ps-btn ps-btn--dark ps-btn--grow" onClick={() => onAdd(p, qty, variant)}>
                  <ShoppingBag size={18} /> {t('shop.add', 'Ajouter')} · <span className="ps-nowrap">{fmt(unitPrice(p) * qty)}</span>
                </button>
              </div>
            )}
            {!canBuy && (
              <button className="ps-btn ps-btn--dark ps-btn--block rk-notify" onClick={() => onNotify?.(p, hasVariants(p) ? variant : null)}>
                <BellIcon /> {t('shop.notifyMe', 'Me prévenir du retour')}
              </button>
            )}
            {canBuy && wa && (
              <a className="ps-btn ps-btn--wa ps-btn--block" href={waLink(wa, waText)} target="_blank" rel="noreferrer"><MessageCircle size={18} /> {t('shop.orderWa', 'Commander sur WhatsApp')}</a>
            )}
            <div className="ps-detail__actions">
              <button className={`ps-toggle${fav ? ' is-fav' : ''}`} aria-pressed={fav} onClick={() => onFav(p.id)}><Heart size={16} /> {fav ? t('shop.inFavs', 'Dans vos favoris') : t('shop.fav', 'Ajouter aux favoris')}</button>
              <button className="ps-toggle" onClick={() => onShare(p)}><Share2 size={16} /> {t('shop.share', 'Partager')}</button>
            </div>
            {p.doses > 0 && (
              <div className="rk-tub"><span className="rk-tub__jar" aria-hidden="true"><i /></span><p><b>{t('shop.tubDays', '~{{n}} jours', { n: p.doses })}</b><span>{t('shop.tubSub', '{{n}} doses : à 1 dose par jour, ce pot dure environ {{n}} jours. On peut vous le rappeler avant la fin.', { n: p.doses })}</span></p></div>
            )}
            <ul className="ps-detail__info">
              <li><Wallet size={17} /> {t('shop.cod', 'Paiement à la livraison')}</li>
              {info && <li><Truck size={17} /> {t('shop.feeLine', '{{city}} {{local}} · autres villes {{other}}', { city: placeName(info.local_city), local: fmt(info.fee_local), other: fmt(info.fee_other) })}</li>}
              {freeShippingFrom(info) && (
                <li className="is-hl"><Gift size={17} /> {unitPrice(p) * qty >= freeShippingFrom(info)
                  ? t('shop.freeWithThis', 'Livraison offerte avec ce produit')
                  : t('shop.freeFrom', 'Livraison offerte dès {{amount}}', { amount: fmt(freeShippingFrom(info)) })}</li>
              )}
              <li><Store size={17} /> {t('shop.factPickup', 'Retrait gratuit à la salle')}</li>
            </ul>
          </div>
        </div>
        {related.length > 0 && (
          <div className="ps-detail__related">
            <h3>{t('shop.related', 'Dans la même catégorie')}</h3>
            <div className="ps-rail ps-rail--small">
              {related.map((r) => (
                <a key={r.id} className="ps-mini" href={productPath(r)} onClick={(e) => { if (plainClick(e)) { e.preventDefault(); onOpen(r); } }}>
                  <span className="ps-mini__img"><ProductImage src={r.image_url} alt="" name={r.name} category={r.category} cut /></span>
                  <b>{r.name}</b>
                  <Price p={r} />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DrawerHead({ title, onClose, onBack }) {
  const { t } = useTranslation();
  return (
    <div className="ps-drawer__head">
      {onBack
        ? <button className="ps-iconbtn" onClick={onBack} aria-label={t('shop.back', 'Retour')}><ChevronLeft size={22} className="flip-rtl" /></button>
        : <span className="ps-drawer__spacer" />}
      <h2>{title}</h2>
      {onClose
        ? <button type="button" className="ps-iconbtn" onClick={onClose} aria-label={t('shop.close', 'Fermer')}><X size={22} /></button>
        : <span className="ps-drawer__spacer" />}
    </div>
  );
}

// How far the cart is from free delivery, then a small celebration when it gets there.
function FreeShippingMeter({ subtotal, freeFrom }) {
  const { t } = useTranslation();
  if (!freeFrom) return null;
  const left = Math.max(0, freeFrom - subtotal);
  const pct = Math.min(100, Math.round((subtotal / freeFrom) * 100));
  return (
    <div className={`ps-freeship${left ? '' : ' is-done'}`} role="status">
      <p>
        {left
          ? <><Truck size={17} /><span>{t('shop.freeLeftA', 'Plus que')} <b>{fmt(left)}</b> {t('shop.freeLeftB', 'pour la livraison offerte')}</span></>
          : <><span className="ps-freeship__check"><Check size={14} strokeWidth={3} /></span><span><b>{t('shop.freeDone', 'Livraison offerte !')}</b> {t('shop.freeDoneSub', 'Partout au Maroc')}</span></>}
      </p>
      <div className="ps-freeship__bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

// A powder in the cart and no shaker yet: offer the shakers in stock, cheapest first.
function CartUpsell({ products, lines, left, onAdd, onOpen }) {
  const { t } = useTranslation();
  const use = shakerUse(lines);
  if (!use) return null;
  const picks = products.filter((p) => isShaker(p) && p.in_stock).sort((a, b) => unitPrice(a) - unitPrice(b)).slice(0, 3);
  if (!picks.length) return null;
  return (
    <section className="ps-upsell" aria-labelledby="ps-upsell-title">
      <h3 id="ps-upsell-title">{t('shop.upsellTitle', 'Ajoutez un shaker')}</h3>
      <p>{use === 'protein' ? t('shop.upsellSub', 'Pour mélanger votre protéine sans grumeaux.') : t('shop.upsellSubOther', 'Pour mélanger votre complément sans grumeaux.')}</p>
      <ul className="ps-upsell__list">
        {picks.map((p) => (
          <li key={p.id} className="ps-upsell__item">
            <button className="ps-upsell__img" onClick={() => onOpen(p)} aria-label={`${t('shop.details', 'Détails')} : ${p.name}`}>
              <ProductImage src={p.image_url} alt="" name="" category={p.category} cut />
            </button>
            <span className="ps-upsell__name">{p.name}</span>
            <span className="ps-upsell__price">{fmt(unitPrice(p))}</span>
            {left > 0 && unitPrice(p) >= left && <span className="ps-upsell__tag">{t('shop.upsellUnlock', 'Livraison offerte avec')}</span>}
            <button className="ps-upsell__add" onClick={() => (hasVariants(p) ? onOpen(p) : onAdd(p))} aria-label={`${t('shop.upsellAdd', 'Ajouter')} : ${p.name}`}>
              <Plus size={16} /> {t('shop.upsellAdd', 'Ajouter')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// One plate per item on the cart barbell (four at most), heaviest next to the collar.
const barItems = (lines) => lines
  .flatMap((l) => Array.from({ length: Math.min(l.qty, 4) }, () => ({ price: unitPrice(l.product) })))
  .sort((a, b) => b.price - a.price)
  .slice(0, 4);

function CartPanel({ lines, count, subtotal, deal, info, freeFrom, products, wa, waText, setQty, onUpsellAdd, onOpen, onClose, onCheckout }) {
  const { t } = useTranslation();
  useEscape(onClose);
  // Reaching free delivery lifts the bar. Packs lower what is paid for the goods.
  const goods = subtotal - (deal?.amount || 0);
  const reached = !!freeFrom && goods >= freeFrom;
  return (
    <>
      <DrawerHead title={`${t('shop.cart', 'Panier')}${count ? ` (${count})` : ''}`} onClose={onClose} />
      {lines.length === 0 ? (
        <div className="ps-drawer__empty">
          <ShoppingBag size={44} strokeWidth={1.2} />
          <p>{t('shop.emptyCart', 'Votre panier est vide.')}</p>
          {freeFrom && <p className="ps-hint"><Gift size={15} /> {t('shop.freeFrom', 'Livraison offerte dès {{amount}}', { amount: fmt(freeFrom) })}</p>}
          <button className="ps-btn ps-btn--dark" onClick={onClose}>{t('shop.continue', 'Continuer mes achats')}</button>
        </div>
      ) : (
        <>
          <div className="ps-cart__body">
          <CartBar items={barItems(lines)} lift={reached} />
          <div className="ps-cart__top">
            <FreeShippingMeter subtotal={goods} freeFrom={freeFrom} />
            {!reached && info && <p className="ps-hint"><Truck size={15} /> {t('shop.shippingHint', 'Livraison : {{city}} {{local}}, autres villes {{other}}', { city: placeName(info.local_city), local: fmt(info.fee_local), other: fmt(info.fee_other) })}</p>}
          </div>
          <ul className="ps-lines">
            {lines.map(({ key, product: p, variant, qty, photo }) => (
              <li key={key} className="ps-line">
                <div className="ps-line__img"><ProductImage src={photo} alt="" name="" category={p.category} cut /></div>
                <div className="ps-line__info">
                  <strong>{p.name}</strong>
                  {variant && <span className="ps-line__flavour">{variantText(t, p, 'one')} : {variant.name}</span>}
                  <span>{fmt(unitPrice(p))}</span>
                  <Stepper small value={qty} onChange={(v) => setQty(key, v)} />
                </div>
                <div className="ps-line__end">
                  <strong>{fmt(unitPrice(p) * qty)}</strong>
                  <button className="ps-iconbtn ps-iconbtn--quiet" onClick={() => setQty(key, 0)} aria-label={`${t('shop.remove', 'Retirer')} ${p.name}${variant ? ` ${variant.name}` : ''}`}><Trash2 size={17} /></button>
                </div>
              </li>
            ))}
          </ul>
          <CartUpsell products={products} lines={lines} left={freeFrom ? Math.max(0, freeFrom - subtotal) : 0} onAdd={onUpsellAdd} onOpen={onOpen} />
          </div>
          <div className="ps-drawer__foot">
            {deal?.amount > 0 && <div className="ps-sum"><span>{t('shop.subtotal', 'Sous-total')}</span><span>{fmt(subtotal)}</span></div>}
            {deal?.amount > 0 && <div className="ps-sum rk-deal"><span>{t('shop.packDeal', 'Remise packs')} · {deal.names.join(', ')}</span><span>−{fmt(deal.amount)}</span></div>}
            <div className="ps-sum"><span>{deal?.amount > 0 ? t('shop.afterDeal', 'Après remise') : t('shop.subtotal', 'Sous-total')}</span><strong>{fmt(goods)}</strong></div>
            <div className="ps-cart__cta">
            <button className="ps-btn ps-btn--dark ps-btn--block" onClick={onCheckout}>{t('shop.checkout', 'Commander')} <ArrowRight size={17} className="flip-rtl" /></button>
            {wa && <a className="ps-btn ps-btn--wa-line ps-btn--block" href={waLink(wa, waText())} target="_blank" rel="noreferrer"><MessageCircle size={17} /> <span>{t('shop.orderCartWa', 'Commander via WhatsApp')}</span></a>}
            </div>
          </div>
        </>
      )}
    </>
  );
}

function CheckoutPanel({ lines, subtotal, deal, info, freeFrom, onBack, onDone, onStockChanged }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => ({
    name: '', phone: '', delivery: 'delivery', city: info?.local_city || 'Tanger', otherCity: '', address: '', notes: '', website: '',
  }));
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState('');
  // "Remind me before my tub runs out": offered when a product says how many doses it holds.
  const tubs = lines.filter((l) => l.product.doses > 0).sort((a, b) => a.product.doses * a.qty - b.product.doses * b.qty);
  const [openedAt] = useState(() => new Date());
  // Same rule as the server: every tub of the product that runs out first, minus 5 days; calendar days.
  const remindDays = tubs.length ? Math.max(1, tubs[0].product.doses * tubs[0].qty - 5) : 0;
  const remindDay = tubs.length ? new Date(openedAt.getFullYear(), openedAt.getMonth(), openedAt.getDate() + remindDays) : null;
  const [remind, setRemind] = useState(false);
  useEscape(onBack);

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };
  const city = orderCity(form);
  const isLocal = norm(city) === norm(info?.local_city || 'Tanger');
  const baseFee = form.delivery === 'pickup' ? 0 : (isLocal ? info?.fee_local ?? 20 : info?.fee_other ?? 35);
  // Same rule as the server, which recomputes it when the order arrives.
  const off = deal?.amount || 0;
  const goods = subtotal - off;
  const freeReached = form.delivery === 'delivery' && !!freeFrom && goods >= freeFrom;
  const fee = freeReached ? 0 : baseFee;
  const total = goods + fee;

  // The rules live in shop/checkoutRules.js (tested by `npm test`); here, their messages.
  const MESSAGES = {
    name: () => t('shop.errName', 'Indiquez votre nom complet'),
    phone: () => t('shop.errPhone', 'Numéro marocain invalide (ex : 06 12 34 56 78)'),
    otherCity: () => t('shop.errOtherCity', 'Écrivez le nom de votre ville'),
    city: () => t('shop.errCity', 'Indiquez votre ville'),
    address: () => t('shop.errAddress', 'Indiquez votre adresse de livraison'),
  };
  const validate = () => {
    const { bot, ...problems } = checkoutProblems(form); // eslint-disable-line no-unused-vars
    return Object.fromEntries(Object.entries(problems).map(([field, code]) => [field, MESSAGES[code]()]));
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate();
    if (Object.keys(e).length) {
      setErrors(e);
      // The first field in error gets the focus (its message is read with it) and comes into view.
      requestAnimationFrame(() => {
        const first = document.querySelector('.ps-checkout [aria-invalid="true"]');
        first?.focus({ preventScroll: true });
        first?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
      });
      return;
    }
    if (checkoutProblems(form).bot) { // the hidden field: only robots fill it, the server would refuse
      setSubmitError(t('shop.errGeneric', "La commande n'a pas pu être envoyée. Vérifiez vos informations et réessayez."));
      return;
    }
    setSending(true);
    setSubmitError('');
    try {
      const res = await createShopOrder({
        customer_name: form.name.trim(),
        customer_phone: form.phone,
        delivery: form.delivery,
        city: form.delivery === 'delivery' ? city : null,
        address: form.delivery === 'delivery' ? form.address.trim() : null,
        notes: form.notes.trim() || null,
        utm_source: safeRead(UTM_KEY, null),
        website: form.website,
        items: lines.map((l) => ({ product_id: l.product.id, quantity: l.qty, ...(l.variant ? { variant_id: l.variant.id } : {}) })),
        remind: remind && !!remindDay,
        remind_on: remind && remindDay ? isoDay(remindDay) : null, // the day shown here is the day saved
      });
      onDone(res, form.phone);
    } catch (err) {
      const d = err.response?.data?.detail;
      if (d?.code === 'out_of_stock') {
        setSubmitError(t('shop.errStock', 'Stock insuffisant : {{list}}. Modifiez votre panier.', {
          list: d.products.map((p) => `${p.name} (${p.available} ${t('shop.left', 'dispo')})`).join(', '),
        }));
        onStockChanged();
      } else if (d?.code === 'variant_required') {
        const product = lines.find((l) => l.product.name === d.name)?.product;
        setSubmitError(variantText(t, product, 'required', { name: d.name }));
        onStockChanged();
      } else if (d?.code === 'address_required') {
        setErrors(validate());
        setSubmitError(t('shop.errAddress', 'Indiquez votre adresse de livraison'));
      } else if (!err.response) {
        // No answer at all: the phone is offline or the server is down, the form itself is fine.
        setSubmitError(t('shop.errNetwork', 'Impossible de joindre la boutique. Vérifiez votre connexion internet et réessayez : vos informations sont gardées.'));
      } else if (err.response?.status === 429) {
        setSubmitError(t('shop.errTooMany', 'Trop de commandes en peu de temps. Réessayez dans quelques minutes.'));
      } else {
        setSubmitError(t('shop.errGeneric', "La commande n'a pas pu être envoyée. Vérifiez vos informations et réessayez."));
      }
      setSending(false);
    }
  };

  const err = (k) => errors[k] && <small className="ps-err" id={`err-${k}`}>{errors[k]}</small>;

  return (
    <form onSubmit={submit} className="ps-checkout" noValidate>
      <DrawerHead title={t('shop.yourInfo', 'Vos informations')} onBack={onBack} />

      <div className="ps-checkout__scroll">
      <div className="ps-form">
        <label className="ps-field">
          <span>{t('shop.fullName', 'Nom complet')}</span>
          <input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" autoCapitalize="words" enterKeyHint="next" aria-invalid={!!errors.name} aria-describedby={errors.name ? 'err-name' : undefined} />
          {err('name')}
        </label>
        <label className="ps-field">
          <span>{t('shop.phone', 'Téléphone')}</span>
          <input type="tel" inputMode="tel" dir="ltr" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="06 12 34 56 78" autoComplete="tel" enterKeyHint="next" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'err-phone' : undefined} />
          {err('phone')}
        </label>

        {/* Radio group: Tab reaches the chosen mode, the arrow keys change it (WAI-ARIA radio pattern). */}
        <div className="ps-choice" role="radiogroup" aria-label={t('shop.deliveryMode', 'Mode de réception')}
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
            e.preventDefault();
            const next = form.delivery === 'delivery' ? 'pickup' : 'delivery';
            set('delivery', next);
            e.currentTarget.querySelector(`[data-mode="${next}"]`)?.focus();
          }}>
          {[
            ['delivery', <Truck key="i" size={20} aria-hidden="true" />, t('shop.homeDelivery', 'Livraison à domicile'), t('shop.cod', 'Paiement à la livraison')],
            ['pickup', <Store key="i" size={20} aria-hidden="true" />, t('shop.pickup', 'Retrait à la salle'), t('shop.free', 'Gratuit')],
          ].map(([mode, icon, label, sub]) => (
            <button key={mode} type="button" role="radio" data-mode={mode} aria-checked={form.delivery === mode} tabIndex={form.delivery === mode ? 0 : -1}
              aria-label={`${label}, ${sub}`} onClick={() => set('delivery', mode)}>
              {icon}
              <span aria-hidden="true">{label}<small>{sub}</small></span>
            </button>
          ))}
        </div>

        {form.delivery === 'delivery' && (
          <>
            <label className="ps-field">
              <span>{t('shop.city', 'Ville')}</span>
              <select value={form.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2"
                aria-invalid={!!errors.city && form.city !== '__other'} aria-describedby={errors.city && form.city !== '__other' ? 'err-city' : undefined}>
                {CITIES.map((c) => <option key={c} value={c}>{placeName(c)}</option>)}
                <option value="__other">{t('shop.otherCity', 'Autre ville…')}</option>
              </select>
              {form.city === '__other' && (
                <input value={form.otherCity} onChange={(e) => { set('otherCity', e.target.value); setErrors((er) => ({ ...er, city: '' })); }}
                  placeholder={t('shop.cityName', 'Nom de la ville')} aria-label={t('shop.cityName', 'Nom de la ville')} autoComplete="address-level2"
                  aria-invalid={!!errors.city} aria-describedby={errors.city ? 'err-city' : undefined} />
              )}
              {err('city')}
            </label>
            <label className="ps-field">
              <span>{t('shop.address', 'Adresse')}</span>
              <textarea rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} placeholder={t('shop.addressPh', 'Quartier, rue, n°, repère…')} autoComplete="street-address" aria-invalid={!!errors.address} aria-describedby={errors.address ? 'err-address' : undefined} />
              {err('address')}
            </label>
          </>
        )}
        <label className="ps-field">
          <span>{t('shop.notes', 'Remarque (optionnel)')}</span>
          <input value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={500} placeholder={t('shop.notesPh', 'Ex : appeler avant de passer')} />
        </label>
        {/* Honeypot: hidden from people, filled by bots */}
        <input className="ps-hp" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} aria-hidden="true" />
      </div>

      <section className="ps-recap" aria-labelledby="recap-title">
        <h3 id="recap-title">{t('shop.yourOrder', 'Votre commande')}</h3>
        <ul>
          {lines.map(({ key, product: p, variant, qty, photo }) => (
            <li key={key}>
              <span className="ps-recap__img"><ProductImage src={photo} alt="" name="" category={p.category} cut w={320} /></span>
              <span className="ps-recap__name">{qty} × {p.name}{variant ? ` — ${variant.name}` : ''}</span>
              <b>{fmt(unitPrice(p) * qty)}</b>
            </li>
          ))}
        </ul>
        {remindDay && (
          <button type="button" className={`rk-remind${remind ? ' is-on' : ''}`} onClick={() => setRemind((v) => !v)}
            role="switch" aria-checked={remind} aria-labelledby="remind-title" aria-describedby="remind-sub">
            <span className="rk-remind__cal" aria-hidden="true"><b>{remindDay.getDate()}</b></span>
            <span className="rk-remind__txt"><b id="remind-title">{t('shop.remindTitle', 'Rappel avant la fin de votre pot')}</b><small id="remind-sub">{remindText(t, tubs, remindDay, remindDays)}</small></span>
            <span className="rk-remind__sw" aria-hidden="true" />
          </button>
        )}
        <div className="ps-sum"><span>{t('shop.subtotal', 'Sous-total')}</span><span>{fmt(subtotal)}</span></div>
        {off > 0 && <div className="ps-sum rk-deal"><span>{t('shop.packDeal', 'Remise packs')}</span><span>−{fmt(off)}</span></div>}
        <div className="ps-sum">
          <span>{t('shop.shipping', 'Livraison')}{form.delivery === 'delivery' && city ? ` · ${city}` : ''}</span>
          <span key={`fee-${fee}`} className="is-live">{freeReached
            ? <span className="ps-freetag"><s>{fmt(baseFee)}</s> {t('shop.freeShipping', 'Offerte')}</span>
            : (fee ? fmt(fee) : t('shop.free', 'Gratuit'))}</span>
        </div>
        {form.delivery === 'delivery' && freeFrom && !freeReached && (
          <p className="ps-hint ps-hint--lime"><Gift size={15} /> {t('shop.checkoutLeft', 'Ajoutez {{amount}} au panier pour la livraison offerte.', { amount: fmt(freeFrom - goods) })}</p>
        )}
        <p className="ps-hint"><Phone size={14} /> {t('shop.callHint', 'Nous vous appelons pour confirmer avant l’envoi.')}</p>
      </section>
      </div>

      <div className="ps-drawer__foot">
        <div className="ps-sum ps-sum--total">
          <span>{form.delivery === 'pickup' ? t('shop.totalPickup', 'Total à payer au retrait') : t('shop.totalCod', 'Total à payer à la réception')}</span>
          <strong key={`total-${total}`} className="is-live">{fmt(total)}</strong>
        </div>
        {submitError && <p className="ps-err ps-err--block" role="alert">{submitError}</p>}
        <button type="submit" className="ps-btn ps-btn--dark ps-btn--block" disabled={sending}>
          {sending ? t('shop.sending', 'Envoi…') : t('shop.confirmOrder', 'Confirmer la commande')}
        </button>
        <p className="ps-hint rk-agree">
          {t('shop.agree', 'En commandant, vous acceptez nos')}{' '}
          <a href={legalPath('conditions-de-vente')} target="_blank" rel="noopener">{t('shop.agreeLink', 'conditions de vente')}</a>.
        </p>
      </div>
    </form>
  );
}

function DonePanel({ order, info, onClose, onTrack }) {
  const { t } = useTranslation();
  const wa = waNumber(info?.whatsapp);
  const msg = t('shop.waMsg', 'Bonjour, je viens de passer la commande {{ref}} sur votre boutique.', { ref: order.reference });
  const issued = new Date().toLocaleString(i18next.language === 'ar' ? 'ar-MA' : 'fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  const pickup = order.delivery === 'pickup';
  const [qr, setQr] = useState(null);
  useEffect(() => {
    // Only buyers need this library, so it isn't part of the shop's first download.
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(order.reference, { margin: 1, width: 208, color: { dark: '#0e0f0c', light: '#ffffff' } }))
      .then(setQr)
      .catch(() => setQr(null));
  }, [order.reference]);
  // The bar is lifted and held, then the order number is stamped.
  const stampRef = useRef(null);
  useEffect(() => {
    const a = setTimeout(() => { navigator.vibrate?.([20, 40, 60]); puff(window.innerWidth / 2 - 90, 150, 30, 1.5, true); puff(window.innerWidth / 2 + 90, 150, 30, 1.5, true); }, 1000);
    const b = setTimeout(() => { clank(1.3); puffAt(stampRef.current, 30, 1.2, true); }, 1900);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const plates = order.lines.flatMap((l) => Array.from({ length: Math.min(l.quantity, 4) }, () => ({ price: l.price }))).sort((x, y) => y.price - x.price).slice(0, 4);
  return (
    <div className="ps-done rk-done">
      <DrawerHead title={t('shop.thanks', 'Merci pour votre commande !')} onClose={onClose} />
      <div className="ps-done__scroll">
        <CartBar items={plates} lift hold />
        <p className="rk-done__k">{t('shop.doneKicker', 'Bien joué')}</p>
        <h3 className="rk-done__h">{t('shop.doneTitle', 'Commande validée')}</h3>
        <div className="ps-done__card">
          <div ref={stampRef} className="rk-stamp2" dir="ltr"><small>{t('shop.orderNumber', 'Numéro de commande')}</small><b>{order.reference}</b></div>
          {qr && <img className="ps-done__qr" src={qr} alt={`QR ${order.reference}`} />}
          <ol className="ps-steps">
            <li className="is-done"><span>{t('shop.stampIssued', 'Commande reçue')}</span><small dir="auto">{issued}</small></li>
            <li><span>{t('shop.stampCall', 'Appel de confirmation')}</span><small>{t('shop.stampSoon', 'À venir')}</small></li>
            <li><span>{pickup ? t('shop.stampReady', 'Prête à la salle') : t('shop.stampShipped', 'Expédiée')}</span><small>{t('shop.stampSoon', 'À venir')}</small></li>
          </ol>
          <div className="ps-done__lines">
            {order.lines.map((l, i) => <div key={i} className="ps-sum"><span>{l.quantity} × {l.name}{l.variant ? ` — ${l.variant}` : ''}</span><span>{fmt(l.price * l.quantity)}</span></div>)}
            {order.discount > 0 && <div className="ps-sum rk-deal"><span>{t('shop.packDeal', 'Remise packs')}{order.discount_label ? ` · ${order.discount_label}` : ''}</span><span>−{fmt(order.discount)}</span></div>}
            <div className="ps-sum"><span>{t('shop.shipping', 'Livraison')}</span><span>{order.shipping_fee ? fmt(order.shipping_fee) : (order.delivery === 'delivery' ? t('shop.freeShipping', 'Offerte') : t('shop.free', 'Gratuit'))}</span></div>
            <div className="ps-sum ps-sum--total">
              <span>{pickup ? t('shop.totalPickup', 'Total à payer au retrait') : t('shop.totalCod', 'Total à payer à la réception')}</span>
              <strong>{fmt(order.total)}</strong>
            </div>
          </div>
        </div>
        {order.remind_on && (
          <div className="rk-rdone"><span className="rk-rdone__page" aria-hidden="true"><small>{shopDate(order.remind_on, { month: 'short' })}</small><b>{new Date(`${order.remind_on}T12:00`).getDate()}</b></span>
            <p><b>{t('shop.remindDone', 'Rappel programmé')}</b><span>{t('shop.remindDoneSub', 'On vous écrit sur WhatsApp vers le {{day}}, avant la fin de votre pot.', { day: longDay(new Date(`${order.remind_on}T12:00`)) })}</span></p></div>
        )}
        <p className="ps-hint"><Phone size={15} /> {pickup
          ? t('shop.nextPickup', 'Nous vous appelons dès que votre commande est prête à la salle.')
          : t('shop.nextDelivery', 'Nous vous appelons très vite pour confirmer, puis nous l’expédions.')}</p>
      </div>
      <div className="ps-drawer__foot">
        {wa && <a className="ps-btn ps-btn--wa ps-btn--block" href={waLink(wa, msg)} target="_blank" rel="noreferrer"><MessageCircle size={18} /> {t('shop.waContact', 'Nous écrire sur WhatsApp')}</a>}
        <button className="ps-btn ps-btn--line ps-btn--block" onClick={onTrack}><Package size={18} /> {t('shop.trackTitle', 'Suivre ma commande')}</button>
        <button className="ps-btn ps-btn--line ps-btn--block" onClick={onClose}>{t('shop.continue', 'Continuer mes achats')}</button>
      </div>
    </div>
  );
}

// The steps of an order, as the staff move it forward in OrdersPanel.
const TRACK_STEPS = {
  delivery: [
    ['pending', 'shop.stampIssued', 'Commande reçue'],
    ['confirmed', 'shop.trackConfirmed', 'Commande confirmée'],
    ['shipped', 'shop.stampShipped', 'Expédiée'],
    ['delivered', 'shop.trackDelivered', 'Livrée'],
  ],
  pickup: [
    ['pending', 'shop.stampIssued', 'Commande reçue'],
    ['confirmed', 'shop.trackConfirmed', 'Commande confirmée'],
    ['collected', 'shop.trackCollected', 'Récupérée à la salle'],
  ],
};

function TrackPanel({ wa, onClose }) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState(() => {
    const last = safeRead(LAST_ORDER_KEY, null);
    return { reference: last?.reference || '', phone: last?.phone || '' };
  });
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;
    setError('');
    setOrder(null);
    if (!form.reference.trim() || form.phone.replace(/\D/g, '').length < 9) {
      setError(t('shop.trackMissing', 'Entrez votre numéro de commande et votre téléphone.'));
      return;
    }
    setSending(true);
    try {
      setOrder(await trackShopOrder({ reference: form.reference.trim(), phone: form.phone }));
    } catch (err) {
      if (err.response?.status === 404 || err.response?.status === 422) setError(t('shop.trackNotFound', 'Commande introuvable. Vérifiez le numéro de commande et le téléphone utilisé pour commander.'));
      else if (err.response?.status === 429) setError(t('shop.trackTooMany', 'Trop d’essais. Réessayez dans quelques minutes.'));
      else setError(t('shop.errNetworkShort', 'Impossible de joindre la boutique. Vérifiez votre connexion internet et réessayez.'));
    } finally {
      setSending(false);
    }
  };

  const steps = order ? TRACK_STEPS[order.delivery] : [];
  const reached = order ? steps.findIndex(([status]) => status === order.status) : -1;

  return (
    <form onSubmit={submit} className="ps-checkout" noValidate>
      <DrawerHead title={t('shop.trackTitle', 'Suivre ma commande')} onClose={onClose} />
      <div className="ps-form">
        <label className="ps-field">
          <span>{t('shop.orderNumber', 'Numéro de commande')}</span>
          <input dir="ltr" value={form.reference} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} placeholder="CMD-00012" maxLength={20} autoCapitalize="characters" enterKeyHint="next" />
        </label>
        <label className="ps-field">
          <span>{t('shop.phone', 'Téléphone')}</span>
          <input type="tel" inputMode="tel" dir="ltr" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="06 12 34 56 78" maxLength={30} autoComplete="tel" enterKeyHint="search" />
        </label>
        {error && <p className="ps-err" role="alert">{error}</p>}
        {order && (
          <div className="ps-track" role="status">
            <p className="ps-done__ref" dir="ltr">{order.reference}</p>
            <p className="ps-muted">{new Date(order.created_at).toLocaleDateString(i18n.language === 'ar' ? 'ar-MA' : 'fr-FR', { dateStyle: 'long' })}</p>
            {order.status === 'cancelled'
              ? <p className="ps-track__cancelled">{t('shop.trackCancelled', 'Cette commande a été annulée.')}</p>
              : (
                <ol className="ps-steps">
                  {steps.map(([status, key, fallback], i) => <li key={status} className={i <= reached ? 'is-done' : ''}><span>{t(key, fallback)}</span></li>)}
                </ol>
              )}
            <div className="ps-done__lines">
              {order.lines.map((l, i) => <div key={i} className="ps-sum"><span>{l.quantity} × {l.name}{l.variant ? ` — ${l.variant}` : ''}</span></div>)}
              <div className="ps-sum ps-sum--total"><span>{t('shop.total', 'Total')}</span><strong>{fmt(order.total)}</strong></div>
            </div>
          </div>
        )}
      </div>
      <div className="ps-drawer__foot">
        <button type="submit" className="ps-btn ps-btn--dark ps-btn--block" disabled={sending}>{sending ? t('shop.trackLoading', 'Recherche…') : t('shop.trackAction', 'Voir ma commande')}</button>
        {wa && <a className="ps-btn ps-btn--wa ps-btn--block" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer"><MessageCircle size={18} /> {t('shop.waContact', 'Nous écrire sur WhatsApp')}</a>}
      </div>
    </form>
  );
}
