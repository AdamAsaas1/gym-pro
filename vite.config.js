import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { SHOP_TAGS, tagHeading } from './src/pages/shop/shopTags.js'

// The API builds the Arabic shop pages (/ar/shop…) for Google with the same Arabic product names
// as the web app: they are copied next to index.html as shop-i18n/products-ar.json.
const shopArabicNames = () => ({
  name: 'shop-arabic-names',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'shop-i18n/products-ar.json', source: readFileSync('src/pages/shop/products-ar.json', 'utf8') })
    // And one page per tag (/shop?tag=creatine) named as the web app names it.
    const tags = Object.fromEntries(SHOP_TAGS.map((t) => [t.slug, { fr: tagHeading(t.slug, 'fr'), ar: tagHeading(t.slug, 'ar') }]))
    this.emitFile({ type: 'asset', fileName: 'shop-i18n/tags.json', source: JSON.stringify(tags) })
  },
})

// The API also preloads, in the head of /shop, the hero's first photo (its cut-out, from this list)
// and the shop's code, so they download alongside the main bundle (mobile LCP): shop-i18n/preload.json.
const shopPreload = () => ({
  name: 'shop-preload',
  generateBundle(_, bundle) {
    const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
    const isShop = (id) => /\/src\/pages\/Shop\.jsx$/.test(id.replace(/\\/g, '/'));
    const shop = chunks.find((c) => c.isDynamicEntry && c.moduleIds.some(isShop));
    if (!shop) this.error('shop-preload: the Shop chunk was not found');
    const js = [shop.fileName, ...shop.imports.filter((f) => !bundle[f]?.isEntry)]; // the entry is already in index.html
    const css = [...new Set(js.flatMap((f) => [...(bundle[f]?.viteMetadata?.importedCss || [])]))];
    this.emitFile({
      type: 'asset', fileName: 'shop-i18n/preload.json',
      source: JSON.stringify({
        js: js.map((f) => `/${f}`),
        css: css.map((f) => `/${f}`),
        // The shop's own fonts (src/fonts.css), so the first layout already has them: no second one
        // when they arrive. Arabic pages need the Kufi letters too.
        fonts: {
          fr: ['/fonts/big-shoulders-display-700-900-latin.woff2', '/fonts/onest-400-700-latin.woff2'],
          ar: ['/fonts/big-shoulders-display-700-900-latin.woff2', '/fonts/noto-kufi-arabic-400-700-arabic.woff2'],
        },
        cutouts: JSON.parse(readFileSync('src/pages/shop/cutouts.json', 'utf8')),
      }),
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), shopArabicNames(), shopPreload()],
})
