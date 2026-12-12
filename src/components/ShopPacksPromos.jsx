// Packs (2 to 4 products sold together with a discount the owner sets) and promo stories (shown
// first in the shop's stories). Superadmin only; the server checks it too.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Package, Megaphone, Plus, Trash2, Save, X } from 'lucide-react';
import { deleteAdminPack, deleteAdminPromo, getAdminPacks, getAdminPromos, saveAdminPack, saveAdminPromo } from '../api/client';
import './ShopExtras.css';

const unit = (p) => (p.promo > 0 && p.promo < p.price ? p.promo : p.price);
const errText = (err, fallback) => {
  const d = err?.response?.data?.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg).join(' · ');
  if (d?.code === 'product_not_found') return 'Un des produits n’existe plus.';
  return typeof d === 'string' ? d : fallback;
};

function PackForm({ initial, products, onSaved, onCancel }) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name || '');
  const [ids, setIds] = useState(initial?.product_ids || ['', '']);
  const [pct, setPct] = useState(initial?.discount_pct ?? 5);
  const [active, setActive] = useState(initial?.active ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const chosen = ids.map(Number).filter(Boolean);
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const sum = chosen.reduce((s, id) => s + (byId[id] ? unit(byId[id]) : 0), 0);
  const price = Math.round(sum * (1 - Number(pct || 0) / 100));
  const submit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) { setError(t('shopx.errPackName', 'Donnez un nom au pack.')); return; }
    if (chosen.length < 2 || new Set(chosen).size !== chosen.length) { setError(t('shopx.errPackProducts', 'Choisissez 2 à 4 produits différents.')); return; }
    if (!(Number(pct) > 0 && Number(pct) <= 50)) { setError(t('shopx.errPackPct', 'La remise doit être entre 1 et 50 %.')); return; }
    setSaving(true); setError('');
    try { onSaved(await saveAdminPack({ id: initial?.id, name: name.trim(), product_ids: chosen, discount_pct: Number(pct), active, position: initial?.position || 0 })); }
    catch (err) { setError(errText(err, t('shopx.errSave', 'Enregistrement impossible.'))); setSaving(false); }
  };
  return (
    <form className="sx-form" onSubmit={submit}>
      <div className="form-group"><label>{t('shopx.packName', 'Nom du pack')}</label><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Pack Masse" /></div>
      {ids.map((v, i) => (
        <div className="form-group sx-line" key={i}>
          <label>{t('shopx.product', 'Produit')} {i + 1}</label>
          <div className="sx-pick">
            <select value={v} onChange={(e) => setIds(ids.map((x, k) => (k === i ? e.target.value : x)))}>
              <option value="">{t('shopx.choose', 'Choisir…')}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {unit(p)} DH</option>)}
            </select>
            {ids.length > 2 && <button type="button" className="btn btn--ghost" onClick={() => setIds(ids.filter((_, k) => k !== i))} aria-label={t('shopx.remove', 'Retirer')}><X size={16} /></button>}
          </div>
        </div>
      ))}
      {ids.length < 4 && <button type="button" className="btn btn--ghost" onClick={() => setIds([...ids, ''])}><Plus size={15} /> {t('shopx.addProduct', 'Ajouter un produit')}</button>}
      <div className="form-row form-row--3">
        <div className="form-group"><label>{t('shopx.discount', 'Remise (%)')}</label><input type="number" min="1" max="50" step="1" value={pct} onChange={(e) => setPct(e.target.value)} /></div>
        <div className="form-group"><label>{t('shopx.packPrice', 'Prix du pack')}</label><div className="sx-price">{chosen.length >= 2 ? <><s>{sum} DH</s> <b>{price} DH</b></> : '—'}</div></div>
        <label className="sx-check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> {t('shopx.visible', 'Visible dans la boutique')}</label>
      </div>
      <span className="form-hint">{t('shopx.packHint', 'Le client a la remise dès que sa commande contient tous les produits du pack (le serveur la calcule lui-même).')}</span>
      {error && <div className="form-error form-error--block">{error}</div>}
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('settings.modal.cancelBtn', 'Annuler')}</button>
        <button type="submit" className="btn btn--primary" disabled={saving}><Save size={16} /> {t('settings.modal.saveBtn', 'Enregistrer')}</button>
      </div>
    </form>
  );
}

function PromoForm({ products, onSaved, onCancel }) {
  const { t } = useTranslation();
  const [f, setF] = useState({ title: '', text: '', product_id: '', bg: 'lime', ends_on: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const today = new Date().toISOString().slice(0, 10);
  const submit = async (e) => {
    e.preventDefault();
    if (f.title.trim().length < 2) { setError(t('shopx.errPromoTitle', 'Écrivez un titre.')); return; }
    setSaving(true); setError('');
    try { onSaved(await saveAdminPromo({ title: f.title.trim(), text: f.text.trim() || null, product_id: f.product_id ? Number(f.product_id) : null, bg: f.bg, ends_on: f.ends_on || null, active: true })); }
    catch (err) { setError(errText(err, t('shopx.errSave', 'Enregistrement impossible.'))); setSaving(false); }
  };
  return (
    <form className="sx-form" onSubmit={submit}>
      <div className="form-group"><label>{t('shopx.promoTitle', 'Titre')} <span className="sx-n">{f.title.length}/40</span></label><input value={f.title} maxLength={40} onChange={(e) => set('title', e.target.value)} placeholder="Pack prise de masse" /></div>
      <div className="form-group"><label>{t('shopx.promoText', 'Texte')} <span className="sx-n">{f.text.length}/140</span></label><textarea rows={2} value={f.text} maxLength={140} onChange={(e) => set('text', e.target.value)} placeholder={t('shopx.promoTextPh', 'Ex : le gainer + un shaker cette semaine')} /></div>
      <div className="form-group"><label>{t('shopx.promoProduct', 'Produit lié (facultatif)')}</label>
        <select value={f.product_id} onChange={(e) => set('product_id', e.target.value)}>
          <option value="">{t('shopx.noProduct', 'Aucun')}</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {unit(p)} DH</option>)}
        </select>
      </div>
      <div className="form-row">
        <div className="form-group"><label>{t('shopx.promoBg', 'Fond')}</label>
          <div className="sx-seg">
            <button type="button" className={f.bg === 'lime' ? 'is-on is-lime' : 'is-lime'} onClick={() => set('bg', 'lime')}>{t('shopx.lime', 'Vert citron')}</button>
            <button type="button" className={f.bg === 'dark' ? 'is-on is-dark' : 'is-dark'} onClick={() => set('bg', 'dark')}>{t('shopx.dark', 'Noir')}</button>
          </div>
        </div>
        <div className="form-group"><label>{t('shopx.promoEnd', 'Dernier jour (facultatif)')}</label><input type="date" min={today} value={f.ends_on} onChange={(e) => set('ends_on', e.target.value)} /></div>
      </div>
      {error && <div className="form-error form-error--block">{error}</div>}
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('settings.modal.cancelBtn', 'Annuler')}</button>
        <button type="submit" className="btn btn--primary" disabled={saving}><Megaphone size={16} /> {t('shopx.publish', 'Publier la story')}</button>
      </div>
    </form>
  );
}

export default function ShopPacksPromos({ products }) {
  const { t } = useTranslation();
  const [packs, setPacks] = useState([]);
  const [promos, setPromos] = useState([]);
  const [editing, setEditing] = useState(null); // 'new' | pack
  const [addingPromo, setAddingPromo] = useState(false);
  const [error, setError] = useState('');
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  useEffect(() => {
    Promise.all([getAdminPacks(), getAdminPromos()]).then(([a, b]) => { setPacks(a); setPromos(b); })
      .catch(() => setError(t('shopx.loadError', 'Impossible de charger la liste. Réessayez.')));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const removePack = async (p) => { if (!window.confirm(t('shopx.confirmPack', 'Supprimer le pack « {{name}} » ?', { name: p.name }))) return; await deleteAdminPack(p.id); setPacks((l) => l.filter((x) => x.id !== p.id)); };
  const removePromo = async (p) => { if (!window.confirm(t('shopx.confirmPromo', 'Supprimer la story « {{name}} » ?', { name: p.title }))) return; await deleteAdminPromo(p.id); setPromos((l) => l.filter((x) => x.id !== p.id)); };

  return (
    <div className="sx">
      {error && <div className="form-error form-error--block">{error}</div>}
      <section className="sx-block">
        <h3><Package size={18} /> {t('shopx.packsTitle', 'Packs')} <span className="sx-count">{packs.length}</span>
          {!editing && <button className="btn btn--primary sx-h-btn" onClick={() => setEditing('new')}><Plus size={15} /> {t('shopx.newPack', 'Nouveau pack')}</button>}
        </h3>
        {editing && <PackForm initial={editing === 'new' ? null : editing} products={products} onCancel={() => setEditing(null)} onSaved={(p) => { setPacks((l) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [...l, p])); setEditing(null); }} />}
        {!editing && packs.length === 0 && <p className="sx-empty">{t('shopx.noPacks', 'Aucun pack. Créez-en un : 2 à 4 produits et une remise.')}</p>}
        {!editing && packs.map((p) => {
          const items = p.product_ids.map((id) => byId[id]).filter(Boolean);
          const sum = items.reduce((s, x) => s + unit(x), 0);
          return (
            <div key={p.id} className={`sx-row${p.active ? '' : ' is-quiet'}`}>
              <div><b>{p.name} · −{p.discount_pct}%{p.active ? '' : ` · ${t('shopx.hidden', 'caché')}`}</b><span>{items.map((x) => x.name).join(' + ')} · <s>{sum} DH</s> {Math.round(sum * (1 - p.discount_pct / 100))} DH</span></div>
              <button className="btn btn--ghost" onClick={() => setEditing(p)}>{t('shopx.edit', 'Modifier')}</button>
              <button className="btn btn--ghost" onClick={() => removePack(p)} aria-label={t('shopx.delete', 'Supprimer')}><Trash2 size={16} /></button>
            </div>
          );
        })}
      </section>

      <section className="sx-block">
        <h3><Megaphone size={18} /> {t('shopx.promosTitle', 'Stories promo')} <span className="sx-count">{promos.filter((p) => !p.expired && p.active).length}</span>
          {!addingPromo && <button className="btn btn--primary sx-h-btn" onClick={() => setAddingPromo(true)}><Plus size={15} /> {t('shopx.newPromo', 'Nouvelle story')}</button>}
        </h3>
        <p className="form-hint">{t('shopx.promosHint', 'Elles s’affichent en premier dans les stories de la boutique, et disparaissent seules après leur dernier jour.')}</p>
        {addingPromo && <PromoForm products={products} onCancel={() => setAddingPromo(false)} onSaved={(p) => { setPromos((l) => [p, ...l]); setAddingPromo(false); }} />}
        {!addingPromo && promos.length === 0 && <p className="sx-empty">{t('shopx.noPromos', 'Aucune story promo.')}</p>}
        {!addingPromo && promos.map((p) => (
          <div key={p.id} className={`sx-row${p.expired || !p.active ? ' is-quiet' : ''}`}>
            <span className={`sx-dot is-${p.bg}`}>%</span>
            <div><b>{p.title}</b><span>{p.product_id && byId[p.product_id] ? `${byId[p.product_id].name} · ` : ''}{p.ends_on ? t('shopx.until', 'jusqu’au {{day}}', { day: new Date(`${p.ends_on}T12:00`).toLocaleDateString('fr-FR') }) : t('shopx.noEnd', 'sans date de fin')}{p.expired ? ` · ${t('shopx.expired', 'terminée')}` : ''}</span></div>
            <button className="btn btn--ghost" onClick={() => removePromo(p)} aria-label={t('shopx.delete', 'Supprimer')}><Trash2 size={16} /></button>
          </div>
        ))}
      </section>
    </div>
  );
}
