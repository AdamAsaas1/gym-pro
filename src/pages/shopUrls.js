// Public addresses of the shop: /shop and one page per product, /shop/p/<id>-<slug>;
// the Arabic shop lives at /ar/shop and /ar/shop/p/<id>-<slug> (same slug, from the French name).
import i18next from 'i18next';
// The API builds the same slug (PFA-BACKEND/app/services/shop_urls.py) and serves these pages
// with their title, description and link preview; keep the two in step.

export const SHOP_ORIGIN = 'https://asaaspro.com';
const SLUG_MAX = 60;

// 'Dymatize ISO100 – 1,37 kg' -> 'dymatize-iso100-1-37-kg': no accents, lower case, dashes.
export const slugify = (name) => {
  let slug = (name || '')
    .normalize('NFKD')
    .replace(/[^\x00-\x7f]/g, '') // eslint-disable-line no-control-regex
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length > SLUG_MAX) {
    slug = slug.slice(0, SLUG_MAX);
    if (slug.includes('-')) slug = slug.slice(0, slug.lastIndexOf('-'));
  }
  return slug;
};

// Without a language given, the one the shop is shown in.
export const shopBase = (lang = i18next.language) => (lang === 'ar' ? '/ar/shop' : '/shop');
// Any address under /ar (the Arabic shop, or an unknown Arabic address shown as a 404) is in Arabic.
export const langFromPath = (pathname) => (/^\/ar(\/|$)/.test(pathname) ? 'ar' : 'fr');
// The site's public host shows the shop for every address (unknown ones as a 404); admin.* is the staff app.
export const isPublicHost = (hostname = window.location.hostname) => /^(www\.)?asaaspro\.com$/.test(hostname);

// The product's page; the slug always comes from the French name (p.frName when the name shown is translated).
export const productPath = (p, lang) => {
  const slug = slugify(p.frName || p.name);
  return `${shopBase(lang)}/p/${slug ? `${p.id}-${slug}` : p.id}`;
};

// The shop's own domain, so a link shared from the staff app still opens the public shop.
export const productLink = (p, lang) => `${SHOP_ORIGIN}${productPath(p, lang)}`;

// The product asked for by the address: /shop/p/12-whey, /ar/shop/p/12-whey or /shop?p=12 (old links).
export const linkedProductId = (location) => {
  const match = location.pathname.match(/^\/(?:ar\/)?shop\/p\/(\d+)/);
  if (match) return Number(match[1]);
  const old = new URLSearchParams(location.search).get('p');
  return old && /^\d+$/.test(old) ? Number(old) : null;
};

// The legal pages, /shop/conditions-de-vente … (server-rendered too, see shop_pages.py).
export const LEGAL_SLUGS = ['conditions-de-vente', 'retours', 'confidentialite'];
export const legalSlug = (pathname) => {
  const m = pathname.match(/^\/(?:ar\/)?shop\/([a-z-]+)\/?$/);
  return m && LEGAL_SLUGS.includes(m[1]) ? m[1] : null;
};
export const legalPath = (slug, lang) => `${shopBase(lang)}/${slug}`;
export const legalLabel = (t, slug) => ({
  'conditions-de-vente': t('shop.legalTerms', 'Conditions de vente'),
  retours: t('shop.legalReturns', 'Retours et échanges'),
  confidentialite: t('shop.legalPrivacy', 'Confidentialité'),
}[slug]);

// An address under the shop that is neither the shop, a product page nor a legal page (/shop/xyz): a 404.
export const unknownShopPath = (pathname) => {
  const rest = pathname.replace(/^\/(?:ar\/)?shop/, '');
  return !(rest === '' || rest === '/' || /^\/p\/\d+[^/]*\/?$/.test(rest) || legalSlug(pathname));
};

// The address's query without the old ?p=, e.g. to keep ?utm_source=facebook.
export const queryWithoutProduct = (search) => {
  const params = new URLSearchParams(search);
  params.delete('p');
  const rest = params.toString();
  return rest ? `?${rest}` : '';
};
