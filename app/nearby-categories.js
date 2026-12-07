'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Folder, ImagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { prepareCatalogImage } from '../lib/catalog-image';
import { useNearbyRequest } from './nearby-sales';
import './nearby-products.css';

const date = new Intl.DateTimeFormat('uz-UZ', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Tashkent',
});

function CategoryForm({ item, rows, onSave, onCancel, busy, notice }) {
  const [nested, setNested] = useState(Boolean(item?.parent_id));
  const [file, setFile] = useState(null);
  const [clearImage, setClearImage] = useState(false);
  return <form className="category-editor" onSubmit={event => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    onSave(fields, file, clearImage);
  }}>
    <div className="category-form-actions">
      <button className="secondary" type="button" disabled={busy} onClick={onCancel}>Bekor qilish</button>
      <button disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
    </div>
    {notice && <p role="alert">{notice}</p>}
    <section>
      <label>Kategoriya nomi
        <input name="name" autoFocus required maxLength={60} defaultValue={item?.name} placeholder="Masalan, Ichimliklar" />
      </label>
    </section>
    <section>
      <h2>Kategoriya turi</h2>
      <label><input type="radio" checked={!nested} onChange={() => setNested(false)} /> Asosiy kategoriya</label>
      <label><input type="radio" checked={nested} onChange={() => setNested(true)} /> Ichki kategoriya</label>
      {nested && <label>Asosiy kategoriya
        <select name="parent" required defaultValue={item?.parent_id ?? ''}>
          <option value="">Tanlang</option>
          {rows.filter(row => !row.parent_id && row.id !== item?.id).map(row =>
            <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      </label>}
    </section>
    <section>
      <h2>Kategoriya rasmi</h2>
      <label className="category-drop"
        onDragOver={event => event.preventDefault()}
        onDrop={event => { event.preventDefault(); setFile(event.dataTransfer.files[0] ?? null); }}>
        <ImagePlus size={23} /> {file?.name || 'Rasmni yuklang yoki shu yerga tashlang'}
        <small>JPG, PNG yoki WebP · 4 MB gacha</small>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setFile(event.target.files[0] ?? null)} />
      </label>
      {item?.image_data && <label><input type="checkbox" checked={clearImage}
        onChange={event => setClearImage(event.target.checked)} /> Joriy rasmni olib tashlash</label>}
    </section>
    <section>
      <h2>Mahsulotlar joylashuvi</h2>
      <label>Ko‘rinish<select name="layout" defaultValue={item?.layout ?? 'grid'}>
        <option value="grid">Kartalar</option><option value="list">Vertikal ro‘yxat</option>
      </select></label>
      <label><input type="checkbox" name="banner" defaultChecked={item?.show_banner} />
        Kategoriya rasmini bannerda ko‘rsatish
      </label>
    </section>
    <button disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Kategoriyani saqlash'}</button>
  </form>;
}

function DeleteCategory({ item, busy, notice, cancel, remove }) {
  const modal = useRef(null);
  useEffect(() => { modal.current.showModal(); }, []);
  return <dialog ref={modal} className="product-drawer" aria-label="Kategoriyani o‘chirish"
    onCancel={event => { event.preventDefault(); if (!busy) cancel(); }}>
    <header><h2>Kategoriyani o‘chirish</h2></header>
    <div className="product-drawer-body">
      <p><strong>{item.name}</strong> kategoriyasini o‘chirasizmi?</p>
      {notice && <p role="alert">{notice}</p>}
      <button type="button" className="secondary" onClick={cancel} disabled={busy}>Bekor qilish</button>
      <button type="button" onClick={remove} disabled={busy}>O‘chirish</button>
    </div>
  </dialog>;
}

export default function NearbyCategories({ token }) {
  const request = useNearbyRequest(token);
  const [rows, setRows] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    const controller = new AbortController();
    request('category_list', null, controller.signal).then(result => {
      if (!result.data) throw new Error('Nearby do‘kon ulanishini tekshiring.');
      setRows(result.data);
    }).catch(error => { if (!controller.signal.aborted) setNotice(error.message); });
    return () => controller.abort();
  }, [request]);

  async function change(operation, payload) {
    setBusy(true);
    setNotice('');
    try {
      const result = await request(operation, await payload());
      if (!result.data?.ok) throw new Error('Amal saqlanmadi.');
      setEditor(null);
      setDeleting(null);
      setRows((await request('category_list')).data);
      setNotice('O‘zgarish saqlandi.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function close() { setNotice(''); setEditor(null); setDeleting(null); }
  if (!rows) return <p role="status">{notice || 'Kategoriyalar yuklanmoqda…'}</p>;
  if (editor) return <CategoryForm item={editor.item} rows={rows} onCancel={close} notice={notice} busy={busy}
    onSave={(fields, file, clearImage) => change('category_save', async () => ({
      ...fields, id: editor.item?.id, banner: fields.banner === 'on',
      image: file ? await prepareCatalogImage(file, 4) : clearImage ? '' : undefined,
    }))} />;

  const filtered = rows.filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase()));
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const offset = (visiblePage - 1) * pageSize;
  return <section className="product-manager">
    <div className="product-toolbar">
      <label className="product-search"><Search size={16} /><input type="search" aria-label="Kategoriya qidirish"
        placeholder="Kategoriya nomi bo‘yicha qidirish" value={query}
        onChange={event => { setQuery(event.target.value); setPage(1); }} /></label>
      <button type="button" className="product-add" onClick={() => { setNotice(''); setEditor({}); }}>
        <Plus size={16} /> Kategoriya qo‘shish
      </button>
    </div>
    {!deleting && notice && <p role="status" className="product-notice">{notice}</p>}
    <div className="product-table-wrap">
      <table className="product-table">
        <thead><tr><th>Kategoriya</th><th>Ichki kategoriyalar</th><th>Mahsulotlar</th><th>Manba</th><th>Yaratilgan</th><th>Amallar</th></tr></thead>
        <tbody>
          {!filtered.length && <tr><td colSpan={6}>Kategoriya topilmadi.</td></tr>}
          {filtered.slice(offset, offset + pageSize).map(row => <tr key={row.id}>
            <td><div className="product-identity">
              <span className="product-thumb">{row.image_data ? <img src={row.image_data} alt="" /> : <Folder size={17} />}</span>
              <span><strong>{row.name}</strong>{row.parent_id && <small>{rows.find(parent => parent.id === row.parent_id)?.name}</small>}</span>
            </div></td>
            <td>{row.children}</td><td>{row.products}</td><td>Qo‘lda kiritilgan</td>
            <td>{row.created_at ? date.format(new Date(row.created_at)) : '—'}</td>
            <td><div className="product-actions">
              <button type="button" className="secondary product-icon" aria-label={row.name + 'ni tahrirlash'}
                onClick={() => { setNotice(''); setEditor({ item: row }); }}><Pencil size={15} /></button>
              <button type="button" className="secondary product-icon product-remove" aria-label={row.name + 'ni o‘chirish'}
                onClick={() => { setNotice(''); setDeleting(row); }}><Trash2 size={15} /></button>
            </div></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <footer className="product-footer">
      <label>Sahifada <select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
        <option>10</option><option>25</option><option>50</option>
      </select></label>
      <span>{filtered.length ? offset + 1 : 0}–{Math.min(offset + pageSize, filtered.length)} / {filtered.length}</span>
      <div className="product-actions">
        <button type="button" className="secondary product-icon" aria-label="Oldingi sahifa" disabled={visiblePage <= 1}
          onClick={() => setPage(visiblePage - 1)}><ChevronLeft size={16} /></button>
        <button type="button" className="secondary product-icon" aria-label="Keyingi sahifa" disabled={offset + pageSize >= filtered.length}
          onClick={() => setPage(visiblePage + 1)}><ChevronRight size={16} /></button>
      </div>
    </footer>
    {deleting && <DeleteCategory item={deleting} busy={busy} notice={notice} cancel={close}
      remove={() => change('category_delete', () => ({ id: deleting.id }))} />}
  </section>;
}
