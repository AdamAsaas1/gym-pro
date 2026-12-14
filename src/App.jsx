import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import i18n from './i18n/i18n.js';
import { prefetchShopProducts } from './api/client';
import { isPublicHost, langFromPath } from './pages/shopUrls';

// Two separate downloads: the public shop (visitors on a phone) and the staff app.
const Shop = lazy(() => import('./pages/Shop'));
const StaffApp = lazy(() => import('./StaffApp'));

// On a shop page the catalogue request starts now, in parallel with the shop's code (faster first price on phones).
// The Arabic shop (/ar/shop…, or Arabic chosen before) starts in Arabic, without a French flash.
// On asaaspro.com every address is the shop (an unknown one shows the shop's 404).
const PUBLIC = isPublicHost();
if (PUBLIC || /^\/(ar\/)?shop(\/|$)/.test(window.location.pathname)) {
  prefetchShopProducts();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('asaas_shop_lang_v1')); } catch { /* private mode */ }
  if (langFromPath(window.location.pathname) === 'ar' || saved === 'ar') i18n.changeLanguage('ar');
}

// The shop's pages arrive from the server with their content already in #root (for Google and
// link previews). It stays on screen while the shop's code downloads, instead of a blank page.
const serverContent = document.getElementById('root')?.innerHTML.trim() || '';
const ShopLoading = () => (serverContent ? <div dangerouslySetInnerHTML={{ __html: serverContent }} /> : null);
const shopPage = (
  <Suspense fallback={<ShopLoading />}>
    <Shop />
  </Suspense>
);

export default function App() {
  const { i18n } = useTranslation();

  useEffect(() => {
    document.documentElement.dir = i18n.dir();
    document.documentElement.lang = i18n.language;
  }, [i18n, i18n.language]);

  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          {/* Public online shop (linked from Instagram): no login required */}
          {/* One route for /shop and the product pages /shop/p/<id>-<slug>: the shop stays mounted. */}
          <Route path="/shop/*" element={shopPage} />
          <Route path="/ar/shop/*" element={shopPage} />
          <Route path="*" element={PUBLIC ? shopPage : <StaffApp />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
