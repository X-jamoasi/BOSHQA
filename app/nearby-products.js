'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDownUp, Box, ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useNearbyRequest } from './nearby-sales';
import { formatMoney } from './sales';
import './nearby-products.css';

async function productImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error('8 MB gacha JPG, PNG yoki WebP rasm tanlang.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = canvas.toDataURL('image/webp', .78);
    if (image.length > 350000) throw new Error('Rasm hajmi katta. Kichikroq rasm tanlang.');
    return image;
  } finally {
    bitmap.close();
  }
}

function ProductDialog({ dialog, groups, busy, save, remove, dismiss, children }) {
  const modal = useRef(null);
  const item = dialog.item;
  const deleting = dialog.type === 'delete';
  const [removeImage, setRemoveImage] = useState(false);
  useEffect(() => { modal.current.showModal(); }, []);

  const knownGroup = groups.find(group => group.name === item?.category);
  const legacyGroup = item?.category && !knownGroup;
  return <dialog className="product-drawer" ref={modal}
    onCancel={event => { event.preventDefault(); if (!busy) dismiss(); }}>
    <header>
      <h2>{deleting ? 'Mahsulotni o‘chirish' : item ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot'}</h2>
      <button type="button" className="secondary product-icon" aria-label="Yopish" disabled={busy} onClick={dismiss}><X size={18} /></button>
    </header>
    {children && <div className="product-notice">{children}</div>}
    {deleting ? <div className="product-drawer-body">
      <p><strong>{item.name}</strong> katalogdan butunlay o‘chiriladi.</p>
      <button type="button" className="danger" disabled={busy} onClick={() => remove(item)}>O‘chirish</button>
    </div> : <form className="product-drawer-body" onSubmit={event => {
      event.preventDefault();
      save(new FormData(event.currentTarget), item, removeImage);
    }}>
      <label>Mahsulot nomi<input name="name" defaultValue={item?.name} required maxLength={120} /></label>
      <label>Katalog<select name="group" defaultValue={knownGroup?.id ?? (legacyGroup ? 'keep' : '')}>
        <option value="">Katalogsiz</option>
        {legacyGroup && <option value="keep">{item.category}</option>}
        {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
      </select></label>
      <label>Tavsif<textarea name="description" defaultValue={item?.description ?? ''} maxLength={1500} rows={3} /></label>
      <label>Mahsulot rasmi<input name="image" type="file" accept="image/jpeg,image/png,image/webp" /></label>
      {item?.image_data && <label className="product-check">
        <input type="checkbox" checked={removeImage} onChange={event => setRemoveImage(event.target.checked)} /> Eski rasmni olib tashlash
      </label>}
      <div className="product-field-grid">
        <label>Narx (so‘m)<input type="number" name="price" min="0" max="999999999" defaultValue={item?.price_uzs} required /></label>
        <label>Qoldiq<input type="number" name="stock" min="0" max="999999999" defaultValue={item?.stock_quantity ?? ''}
          required={!item || item.stock_quantity !== null} /></label>
        <label>Birlik<input name="unit" defaultValue={item?.unit ?? 'dona'} required maxLength={20} /></label>
      </div>
      <label className="product-check"><input type="checkbox" name="available" defaultChecked={item?.available ?? true} /> Katalogda ko‘rsatish</label>
      <button disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Mahsulotni saqlash'}</button>
    </form>}
  </dialog>;
}

export default function NearbyProducts({ token }) {
  const request = useNearbyRequest(token);
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState({ field: 'name', descending: false });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  useEffect(() => {
    const controller = new AbortController();
    request('product_list', null, controller.signal).then(result => {
      if (!result.data) throw new Error('Nearby do‘kon ulanishini tekshiring.');
      setData(result.data);
    }).catch(error => { if (!controller.signal.aborted) setNotice(error.message); });
    return () => controller.abort();
  }, [request]);

  async function change(operation, payload, close = false) {
    setBusy(true);
    setNotice('');
    try {
      const fields = typeof payload === 'function' ? await payload() : payload;
      const result = await request(operation, fields);
      if (!result.data?.ok) throw new Error('Amal saqlanmadi.');
      if (close) setDialog(null);
      const next = await request('product_list');
      setData(next.data);
      setNotice('O‘zgarish saqlandi.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function sortBy(field) {
    setSort(current => ({ field, descending: current.field === field && !current.descending }));
    setPage(1);
  }

  if (!data) return <p role="status">{notice || 'Mahsulotlar yuklanmoqda…'}</p>;
  const categories = [...new Set([...data.groups.map(group => group.name), ...data.products.map(product => product.category)].filter(Boolean))].sort();
  const rows = data.products.filter(product =>
    product.name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!category || product.category === category) &&
    (!status || product.available === (status === 'active'))
  ).sort((a, b) => (sort.descending ? -1 : 1) * (sort.field === 'name'
    ? a.name.localeCompare(b.name, 'uz') : a.price_uzs - b.price_uzs));
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const shownPage = Math.min(page, pageCount);
  const start = (shownPage - 1) * pageSize;
  return <section className="product-manager">
    <div className="product-toolbar">
      <label className="product-search"><Search size={16} /><input type="search" placeholder="Mahsulot nomi bo‘yicha qidirish"
        aria-label="Mahsulot qidirish" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} /></label>
      <select aria-label="Katalog" value={category} onChange={event => { setCategory(event.target.value); setPage(1); }}>
        <option value="">Barcha kataloglar</option>
        {categories.map(name => <option key={name}>{name}</option>)}
      </select>
      <select aria-label="Holat" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
        <option value="">Barcha holatlar</option><option value="active">Faol</option><option value="inactive">Yashirilgan</option>
      </select>
      <button type="button" className="product-add" onClick={() => { setNotice(''); setDialog({ type: 'edit' }); }}>
        <Plus size={17} /> Mahsulot qo‘shish
      </button>
    </div>
    {!dialog && notice && <p role="status" className="product-notice">{notice}</p>}
    <div className="product-table-wrap">
      <table className="product-table">
        <thead><tr>
          <th aria-sort={sort.field === 'name' ? (sort.descending ? 'descending' : 'ascending') : undefined}>
            <button type="button" className="text-button" onClick={() => sortBy('name')}>Mahsulot <ArrowDownUp size={13} /></button>
          </th><th>Katalog</th>
          <th aria-sort={sort.field === 'price' ? (sort.descending ? 'descending' : 'ascending') : undefined}>
            <button type="button" className="text-button" onClick={() => sortBy('price')}>Narx <ArrowDownUp size={13} /></button>
          </th><th>Holat</th><th>Amallar</th>
        </tr></thead>
        <tbody>
          {!rows.length && <tr><td colSpan={5}>Mahsulot topilmadi.</td></tr>}
          {rows.slice(start, start + pageSize).map(item => <tr key={item.id}>
            <td><div className="product-identity">
              <span className="product-thumb">{item.image_data ? <img src={item.image_data} alt="" /> : <Box size={17} />}</span>
              <span><strong>{item.name}</strong><small>{item.stock_quantity == null ? 'Qoldiq kiritilmagan' : item.stock_quantity + ' ' + item.unit + ' qoldi'}</small></span>
            </div></td>
            <td>{item.category || '—'}</td>
            <td>{formatMoney(item.price_uzs)}</td>
            <td><button type="button" role="switch" aria-checked={item.available} aria-label={item.name + ' ko‘rinishi'}
              className="product-switch" disabled={busy}
              onClick={() => change('product_status', { id: item.id, available: !item.available })}>
              <span />{item.available ? 'Faol' : 'Yashirilgan'}
            </button></td>
            <td><div className="product-actions">
              <button type="button" className="secondary product-icon" aria-label={item.name + 'ni tahrirlash'}
                disabled={busy} onClick={() => { setNotice(''); setDialog({ type: 'edit', item }); }}><Pencil size={15} /></button>
              <button type="button" className="secondary product-icon product-remove" aria-label={item.name + 'ni o‘chirish'}
                disabled={busy} onClick={() => { setNotice(''); setDialog({ type: 'delete', item }); }}><Trash2 size={15} /></button>
            </div></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <footer className="product-footer">
      <label>Sahifada <select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
        <option>10</option><option>25</option><option>50</option>
      </select></label>
      <span>{rows.length ? start + 1 : 0}–{Math.min(start + pageSize, rows.length)} / {rows.length}</span>
      <div className="product-actions">
        <button type="button" className="secondary product-icon" aria-label="Oldingi sahifa" disabled={shownPage <= 1}
          onClick={() => setPage(shownPage - 1)}><ChevronLeft size={16} /></button>
        <button type="button" className="secondary product-icon" aria-label="Keyingi sahifa" disabled={shownPage >= pageCount}
          onClick={() => setPage(shownPage + 1)}><ChevronRight size={16} /></button>
      </div>
    </footer>
    {dialog && <ProductDialog dialog={dialog} groups={data.groups} busy={busy} dismiss={() => setDialog(null)}
      remove={item => change('product_delete', { id: item.id }, true)}
      save={(form, item, removeImage) => change('product_save', async () => {
        const { image, ...fields } = Object.fromEntries(form);
        const resized = image?.size ? await productImage(image) : removeImage ? '' : undefined;
        return { ...fields, id: item?.id, previousStock: item?.stock_quantity,
          available: fields.available === 'on', image: resized };
      }, true)}>
      {notice && <p role="alert">{notice}</p>}
    </ProductDialog>}
  </section>;
}
