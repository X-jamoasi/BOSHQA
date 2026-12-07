'use client';

import { useEffect, useState } from 'react';
import { useNearbyRequest } from './nearby-sales';
import { formatMoney } from './sales';

function GroupSelect({ groups, selected }) {
  return <select name="group" defaultValue={selected ?? ''}>
    <option value="">Katalogsiz</option>
    {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
  </select>;
}

function ProductFields({ groups }) {
  return <>
    <label>Mahsulot nomi<input name="name" required maxLength={120} /></label>
    <label>Birlik<input name="unit" defaultValue="dona" required maxLength={20} /></label>
    <label>Narx (so‘m)<input name="price" type="number" min="0" max="999999999" required /></label>
    <label>Qoldiq<input name="stock" type="number" min="0" max="999999999" required /></label>
    <label>Katalog<GroupSelect groups={groups} /></label>
    <label><input name="available" type="checkbox" /> Katalogda ko‘rsatish</label>
  </>;
}

function PromoForm({ products, save, busy }) {
  const [kind, setKind] = useState('percent');
  return <form className="nearby-shop-operations" onSubmit={event => save(event, 'add_promo')}>
    <label>Promokod<input name="code" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_\-]+" placeholder="YANGI10" /></label>
    <label>Mahsulot<select name="product">
      <option value="">Barcha mahsulotlar</option>
      {products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}
    </select></label>
    <label>Chegirma turi<select name="kind" value={kind} onChange={event => setKind(event.target.value)}>
      <option value="percent">Foiz</option><option value="fixed">Belgilangan summa</option>
    </select></label>
    <label>{kind === 'percent' ? 'Chegirma (%)' : 'Chegirma (so‘m)'}
      <input name="amount" required type="number" min="1" max={kind === 'percent' ? 100 : 999999999} />
    </label>
    <label>Minimal savatcha summasi (so‘m)
      <input name="minimum" required type="number" min="0" max="999999999" defaultValue="0" />
    </label>
    <button disabled={busy}>Promokod yaratish</button>
  </form>;
}

export default function NearbyCatalog({ token, view }) {
  const request = useNearbyRequest(token);
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    request('read_catalog', null, controller.signal).then(result => {
      if (!result.data) throw new Error('Nearby do‘kon ulanishini tekshiring.');
      setData(result.data);
    }).catch(error => {
      if (!controller.signal.aborted) setNotice(error.message);
    });
    return () => controller.abort();
  }, [request]);

  async function mutate(operation, payload, form) {
    setBusy(true);
    setNotice('');
    try {
      const result = await request(operation, payload);
      if (!result.data?.ok) throw new Error('Amal saqlanmadi.');
      form?.reset();
      setData((await request('read_catalog')).data);
      setNotice('O‘zgarish saqlandi.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function save(event, operation, additional = {}) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    mutate(operation, { ...fields, ...additional, available: fields.available === 'on' },
      operation === 'assign_group' ? null : form);
  }

  return <>
    {notice && <p role="status">{notice}</p>}
    {!data && !notice && <p role="status">Yuklanmoqda…</p>}
    {data && <div className="dashboard-grid">
      {view === 'nearby-add' && <section>
        <h2>Yangi mahsulot</h2>
        <form className="nearby-shop-operations" onSubmit={event => save(event, 'create_item')}>
          <ProductFields groups={data.groups} />
          <button disabled={busy}>Mahsulotni saqlash</button>
        </form>
      </section>}
      {view === 'nearby-catalog' && <>
        <section>
          <h2>Katalog yaratish</h2>
          <form className="nearby-shop-operations" onSubmit={event => save(event, 'add_group')}>
            <label>Katalog nomi<input name="name" required maxLength={60} placeholder="Masalan, Ichimliklar" /></label>
            <button disabled={busy}>Katalog qo‘shish</button>
          </form>
          <ul>{data.groups.map(group => <li key={group.id}>{group.name}</li>)}</ul>
        </section>
        <section>
          <h2>Mahsulotni katalogga joylash</h2>
          {!data.products.length && <p>Hali mahsulot yo‘q.</p>}
          {data.products.map(product => <form key={product.id} className="nearby-shop-operations"
            onSubmit={event => save(event, 'assign_group', { id: product.id })}>
            <label>{product.name}<GroupSelect groups={data.groups}
              selected={data.groups.find(group => group.name === product.category)?.id} /></label>
            <button disabled={busy}>Saqlash</button>
          </form>)}
        </section>
      </>}
      {view === 'nearby-promos' && <>
        <section><h2>Promokod yaratish</h2><PromoForm products={data.products} save={save} busy={busy} /></section>
        <section>
          <h2>Promokodlar</h2>
          {!data.promos.length && <p>Hali promokod yo‘q.</p>}
          {data.promos.map(promo => <article key={promo.id}>
            <h3>{promo.code} · {promo.kind === 'percent' ? promo.amount + '%' : formatMoney(promo.amount)}</h3>
            <p>{promo.product_id ? data.products.find(product => product.id === promo.product_id)?.name : 'Barcha mahsulotlar'}</p>
            <p>Minimal summa {formatMoney(promo.minimum_uzs)} · {promo.enabled ? 'Faol' : 'O‘chirilgan'}</p>
            <button className="secondary" disabled={busy} type="button"
              onClick={() => mutate('toggle_promo', { id: promo.id, enabled: !promo.enabled })}>
              {promo.enabled ? 'O‘chirish' : 'Faollashtirish'}
            </button>
          </article>)}
        </section>
      </>}
    </div>}
  </>;
}
