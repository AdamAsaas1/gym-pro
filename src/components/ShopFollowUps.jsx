// "À relancer": customers to message on WhatsApp. Sold-out products that came back (the customer
// left their number), and end-of-tub reminders that are due. One tap opens WhatsApp with the
// message written; "Fait" removes the line.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, CalendarClock, Check, MessageCircle, RefreshCw } from 'lucide-react';
import { getAdminAlerts, getAdminReminders, markAlertDone, markReminderDone } from '../api/client';
import './ShopExtras.css';

const SHOP_URL = 'https://asaaspro.com/shop';
const wa = (phone, text) => {
  const d = (phone || '').replace(/\D/g, '');
  const intl = d.startsWith('0') && d.length === 10 ? `212${d.slice(1)}` : d;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
};
const day = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

export default function ShopFollowUps({ onCount }) {
  const { t } = useTranslation();
  const [alerts, setAlerts] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAll = () => Promise.all([getAdminAlerts(), getAdminReminders()])
    .then(([a, r]) => { setAlerts(a); setReminders(r); })
    .catch(() => setError(t('shopx.loadError', 'Impossible de charger la liste. Réessayez.')))
    .finally(() => setLoading(false));
  useEffect(() => { fetchAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const load = () => { setLoading(true); setError(''); fetchAll(); };

  const backNow = alerts.filter((a) => a.back_in_stock);
  const waiting = alerts.filter((a) => !a.back_in_stock);
  const due = reminders.filter((r) => r.due);
  const later = reminders.filter((r) => !r.due);
  useEffect(() => { onCount?.(backNow.length + due.length); }, [backNow.length, due.length, onCount]);

  const doneAlert = async (id) => { await markAlertDone(id); setAlerts((l) => l.filter((a) => a.id !== id)); };
  const doneReminder = async (id) => { await markReminderDone(id); setReminders((l) => l.filter((r) => r.order_id !== id)); };

  const alertText = (a) => t('shopx.alertMsg', 'Bonjour ! Bonne nouvelle : {{name}} est de retour en stock chez ASAASpro. Vous pouvez le commander ici : {{url}}', { name: a.variant ? `${a.product_name} (${a.variant})` : a.product_name, url: SHOP_URL });
  const reminderText = (r) => t('shopx.reminderMsg', 'Bonjour {{name}} ! Votre {{product}} arrive bientôt à la fin. Voulez-vous en recommander ? Livraison 24 h à Tanger, paiement à la livraison : {{url}}', { name: r.customer_name || '', product: r.products[0] || '', url: SHOP_URL });

  if (loading) return <p className="sx-empty">{t('shopx.loading', 'Chargement…')}</p>;
  return (
    <div className="sx">
      <div className="sx-head">
        <p>{t('shopx.intro', 'Les clients à prévenir sur WhatsApp. Touchez « WhatsApp » : le message est déjà écrit. Puis « Fait ».')}</p>
        <button className="btn btn--ghost" onClick={load}><RefreshCw size={15} /> {t('shopx.refresh', 'Actualiser')}</button>
      </div>
      {error && <div className="form-error form-error--block">{error}</div>}

      <section className="sx-block">
        <h3><BellRing size={18} /> {t('shopx.alertsTitle', 'Produits de retour en stock')} <span className="sx-count">{backNow.length}</span></h3>
        {backNow.length === 0 && <p className="sx-empty">{t('shopx.noAlerts', 'Personne à prévenir pour le moment.')}</p>}
        {backNow.map((a) => (
          <div key={a.id} className="sx-row is-hot">
            <div><b>{a.product_name}{a.variant ? ` · ${a.variant}` : ''}</b><span dir="ltr">{a.phone}</span></div>
            <a className="btn btn--wa" href={wa(a.phone, alertText(a))} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a>
            <button className="btn btn--ghost" onClick={() => doneAlert(a.id)}><Check size={16} /> {t('shopx.done', 'Fait')}</button>
          </div>
        ))}
        {waiting.length > 0 && (
          <details className="sx-more">
            <summary>{t('shopx.waiting', '{{count}} client(s) attendent un produit encore épuisé', { count: waiting.length })}</summary>
            {waiting.map((a) => <div key={a.id} className="sx-row is-quiet"><div><b>{a.product_name}{a.variant ? ` · ${a.variant}` : ''}</b><span dir="ltr">{a.phone}</span></div></div>)}
          </details>
        )}
      </section>

      <section className="sx-block">
        <h3><CalendarClock size={18} /> {t('shopx.remindersTitle', 'Rappels de fin de pot')} <span className="sx-count">{due.length}</span></h3>
        {due.length === 0 && <p className="sx-empty">{t('shopx.noReminders', 'Aucun rappel à envoyer aujourd’hui.')}</p>}
        {due.map((r) => (
          <div key={r.order_id} className="sx-row is-hot">
            <div><b>{r.customer_name || r.reference} · {r.products[0]}</b><span><span dir="ltr">{r.phone}</span> · {r.reference} · {t('shopx.since', 'prévu le {{day}}', { day: day(r.remind_on) })}</span></div>
            <a className="btn btn--wa" href={wa(r.phone, reminderText(r))} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a>
            <button className="btn btn--ghost" onClick={() => doneReminder(r.order_id)}><Check size={16} /> {t('shopx.done', 'Fait')}</button>
          </div>
        ))}
        {later.length > 0 && (
          <details className="sx-more">
            <summary>{t('shopx.later', '{{count}} rappel(s) prévu(s) plus tard', { count: later.length })}</summary>
            {later.map((r) => <div key={r.order_id} className="sx-row is-quiet"><div><b>{r.customer_name || r.reference} · {r.products[0]}</b><span>{day(r.remind_on)}</span></div></div>)}
          </details>
        )}
      </section>
    </div>
  );
}
