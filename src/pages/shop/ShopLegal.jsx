// Conditions de vente, retours, confidentialité: the text comes from the API (the same source as
// the page the server sends to Google, PFA-BACKEND/app/services/shop_legal.py).
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { LEGAL_SLUGS, legalLabel, legalPath } from '../shopUrls';

// The phone number inside a sentence stays left to right and on one line ("+212 6 65 08 81 99" in Arabic).
const withPhone = (text, phone) => (phone && text.includes(phone)
  ? text.split(phone).flatMap((part, i) => (i ? [<bdi key={i} dir="ltr" style={{ whiteSpace: 'nowrap' }}>{phone}</bdi>, part] : [part]))
  : text);

export default function ShopLegal({ slug, doc, failed, onShop, onOpen }) {
  const { t, i18n } = useTranslation();
  const title = useRef(null);
  useEffect(() => { if (doc) title.current?.focus({ preventScroll: true }); }, [doc]);
  const updated = doc?.updated && new Date(`${doc.updated}T12:00:00`).toLocaleDateString(i18n.language === 'ar' ? 'ar-MA' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <article className="rk-legal" aria-labelledby="rk-legal-title" aria-busy={!doc && !failed}>
      <button type="button" className="rk-legal__back" onClick={onShop}>
        <ArrowLeft size={17} className="flip-rtl" aria-hidden="true" /> {t('shop.legalBack', 'Retour à la boutique')}
      </button>
      <h1 id="rk-legal-title" ref={title} tabIndex={-1}>{doc?.title || legalLabel(t, slug)}</h1>
      {updated && <p className="rk-legal__date">{t('shop.legalUpdated', 'Mise à jour : {{day}}', { day: updated })}</p>}
      {failed && <p className="ps-err ps-err--block" role="alert">{t('shop.legalError', 'Impossible de charger cette page. Vérifiez votre connexion et réessayez.')}</p>}
      {!doc && !failed && <div className="rk-legal__wait" aria-hidden="true"><i /><i /><i /></div>}
      {doc?.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          {s.p.map((p) => <p key={p}>{withPhone(p, doc.phone)}</p>)}
          {s.li.length > 0 && <ul>{s.li.map((li) => <li key={li}>{withPhone(li, doc.phone)}</li>)}</ul>}
        </section>
      ))}
      <nav className="rk-legal__more" aria-label={t('shop.legalTitle', 'Informations')}>
        {LEGAL_SLUGS.filter((s) => s !== slug).map((s) => (
          <a key={s} href={legalPath(s)} onClick={(e) => onOpen(e, s)}>{legalLabel(t, s)}</a>
        ))}
      </nav>
    </article>
  );
}
