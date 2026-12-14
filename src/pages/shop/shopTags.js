// Sub-categories ("tags") a product can carry, shared by the shop and the staff back-office.
// The slug is what the database stores; the shop's shortcuts and search filter on it.
export const SHOP_TAGS = [
  { slug: 'proteine', label: 'Protéine', ar: 'بروتين', page: 'Protéines', pageAr: 'بروتينات', category: 'supplements' },
  { slug: 'creatine', label: 'Créatine', ar: 'كرياتين', category: 'supplements' },
  { slug: 'gainer', label: 'Prise de masse', ar: 'زيادة الوزن', category: 'supplements' },
  { slug: 'pre-workout', label: 'Pré-workout', ar: 'ما قبل التمرين', category: 'supplements' },
  { slug: 'acides-amines', label: 'Acides aminés', ar: 'أحماض أمينية', page: 'BCAA & acides aminés', pageAr: 'BCAA وأحماض أمينية', category: 'supplements' },
  { slug: 'vitamines-mineraux', label: 'Vitamines & minéraux', ar: 'فيتامينات ومعادن', category: 'supplements' },
  { slug: 'omega-3', label: 'Oméga-3', ar: 'أوميغا 3', category: 'supplements' },
  { slug: 'collagene', label: 'Collagène', ar: 'كولاجين', category: 'supplements' },
  { slug: 'bruleur', label: 'Brûle-graisse', ar: 'حارق الدهون', category: 'supplements' },
  { slug: 'glucides', label: 'Glucides', ar: 'كربوهيدرات', category: 'supplements' },
  { slug: 'bien-etre', label: 'Bien-être', ar: 'صحة وعافية', category: 'supplements' },
  { slug: 'shaker', label: 'Shaker', ar: 'شيكر', category: 'accessories' },
  { slug: 'gants', label: 'Gants', ar: 'قفازات', category: 'accessories' },
  { slug: 'ceinture', label: 'Ceinture', ar: 'حزام', category: 'accessories' },
  { slug: 'bandes-poignet', label: 'Bandes de poignet', ar: 'رباط المعصم', category: 'accessories' },
  { slug: 'protections', label: 'Protections', ar: 'واقيات', category: 'accessories' },
  { slug: 'chaussettes', label: 'Chaussettes', ar: 'جوارب', category: 'accessories' },
  { slug: 'materiel', label: 'Matériel', ar: 'معدات', category: 'accessories' },
  { slug: 'survetement', label: 'Survêtement', ar: 'بدلة رياضية', category: 'clothing' },
  { slug: 'compression', label: 'Compression', ar: 'ملابس ضاغطة', category: 'clothing' },
  { slug: 'kimono', label: 'Kimono', ar: 'كيمونو', category: 'clothing' },
  { slug: 't-shirt', label: 'T-shirt', ar: 'تيشيرت', category: 'clothing' },
];

export const TAG_BY_SLUG = Object.fromEntries(SHOP_TAGS.map((t) => [t.slug, t]));

export const tagLabel = (slug, lang) => {
  const tag = TAG_BY_SLUG[slug];
  if (!tag) return slug;
  return lang === 'ar' ? tag.ar : tag.label;
};

// The heading of a tag's page (/shop?tag=creatine): its h1, title and description. The web build
// writes the same names to shop-i18n/tags.json for the server's copy of the page (shop_pages.py).
export const tagHeading = (slug, lang) => {
  const tag = TAG_BY_SLUG[slug];
  if (!tag) return slug;
  return lang === 'ar' ? (tag.pageAr || tag.ar) : (tag.page || tag.label);
};
export const tagPageTitle = (slug, lang, shopName) => (lang === 'ar'
  ? `${tagHeading(slug, lang)} في طنجة – الدفع عند الاستلام | ${shopName}`
  : `${tagHeading(slug, lang)} à Tanger – paiement à la livraison | ${shopName}`);
