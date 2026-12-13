import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The API builds the Arabic shop pages (/ar/shop…) for Google with the same Arabic product names
// as the web app: they are copied next to index.html as shop-i18n/products-ar.json.
const shopArabicNames = () => ({
  name: 'shop-arabic-names',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'shop-i18n/products-ar.json', source: readFileSync('src/pages/shop/products-ar.json', 'utf8') })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), shopArabicNames()],
})
