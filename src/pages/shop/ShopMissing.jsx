// The shop's 404: an address that does not exist (/shop/xyz) or a product that is no longer online.
// The server already answered with status 404 and noindex; this tells the visitor and offers a way on.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, MessageCircle, Search } from 'lucide-react';

export default function ShopMissing({ kind, onShop, onSearch, wa }) {
  const { t } = useTranslation();
  const title = useRef(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, [kind]);
  const product = kind === 'product';
  return (
    <section className="rk-404" aria-labelledby="rk-404-title">
      <div className="rk-404__code" aria-hidden="true">
        <span>4</span><i className="rk-404__plate"><b /></i><span>4</span>
      </div>
      <p className="rk-404__eyebrow">{t('shop.nfEyebrow', 'Erreur 404')}</p>
      <h1 id="rk-404-title" ref={title} tabIndex={-1}>
        {product ? t('shop.nfProduct', 'Ce produit n’est plus en ligne') : t('shop.nfPage', 'Page introuvable')}
      </h1>
      <p className="rk-404__text">
        {product
          ? t('shop.nfProductText', 'Il a peut-être été retiré ou renommé. Cherche-le, ou regarde le reste de la boutique juste en dessous.')
          : t('shop.nfPageText', 'Cette adresse n’existe pas ou plus : le lien est peut-être ancien ou mal copié.')}
      </p>
      <div className="rk-404__actions">
        <button type="button" className="ps-btn rk-btn" onClick={onShop}>
          {t('shop.nfShop', 'Voir la boutique')} <ArrowRight size={18} className="flip-rtl" aria-hidden="true" />
        </button>
        <button type="button" className="ps-btn ps-btn--line" onClick={onSearch}>
          <Search size={18} aria-hidden="true" /> {t('shop.searchPh', 'Rechercher un produit')}
        </button>
        {wa && (
          <a className="ps-btn ps-btn--line rk-404__wa" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
            <MessageCircle size={18} aria-hidden="true" /> {t('shop.nfWhatsapp', 'Nous écrire sur WhatsApp')}
          </a>
        )}
      </div>
    </section>
  );
}
