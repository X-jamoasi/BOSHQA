'use client';

import { useCallback, useEffect, useState } from 'react';
import NearbyShopOperations from './nearby-shop-operations';

const labels = { pending: 'Yangi', accepted: 'Qabul qilingan', fulfilled: 'Yakunlangan', cancelled: 'Bekor qilingan' };

function ProductForm({ product, submit, busy }) {
  function save(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    submit(product ? 'edit_product' : 'add_product', {
      id: product?.id,
      previousStock: product?.stock_quantity,
      name: fields.get('name'),
      unit: fields.get('unit'),
      price: fields.get('price'),
      stock: fields.get('stock'),
      available: fields.get('available') === 'on',
    });
  }

  return <form onSubmit={save}>
    <label>Mahsulot nomi <input name="name" defaultValue={product?.name} required maxLength={120} /></label>
    <label>Birlik <input name="unit" defaultValue={product?.unit ?? 'dona'} required maxLength={20} /></label>
    <label>Narx (so‘m) <input name="price" type="number" required min="0" max="999999999" defaultValue={product?.price_uzs} /></label>
    <label>Qoldiq <input name="stock" type="number" required min="0" max="999999999" defaultValue={product?.stock_quantity ?? 0} /></label>
    <label><input name="available" type="checkbox" defaultChecked={product?.available} /> Katalogda ko‘rsatish</label>
    <button disabled={busy}>{product ? 'Saqlash' : 'Mahsulot qo‘shish'}</button>
  </form>;
}

export function useNearbyRequest(token) {
  return useCallback(async (operation, payload, signal) => {
    const response = await fetch('/api/nearby-sales', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation, payload }), signal,
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error);
    return body;
  }, [token]);
}

export function NearbySettings({ token }) {
  const request = useNearbyRequest(token);
  return <NearbyShopOperations request={request} />;
}

export default function NearbySales({ token }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [version, setVersion] = useState(0);

  const request = useNearbyRequest(token);

  useEffect(() => {
    const controller = new AbortController();
    request('read', null, controller.signal).then(value => {
      setResult(value);
      setVersion(previous => previous + 1);
    }).catch(error => {
      if (!controller.signal.aborted) setNotice(error.message);
    });
    return () => controller.abort();
  }, [request]);

  async function refresh() {
    setResult(await request('read'));
    setVersion(value => value + 1);
  }

  async function run(task) {
    setBusy(true);
    setNotice('');
    try {
      await task();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(operation, payload) {
    return run(async () => {
      const updated = await request(operation, payload);
      if (!updated.data?.ok) throw new Error('Do‘kon ulanishi mavjud emas.');
      setNotice('O‘zgarish saqlandi.');
      await refresh();
    });
  }

  return <section className="nearby-sales">
    <h2>Nearby savdosi</h2>
    {notice && <p role="status">{notice}</p>}
    {!result && !notice && <p>Yuklanmoqda…</p>}
    {result && <>
      <p>BOSHQA do‘kon ID <code>{result.storeId}</code></p>
      {!result.configured ? <p>Nearby bazasi hali ulanmagan.</p>
        : !result.data ? <p>Bu do‘konni Nearby superadmin panelida yuqoridagi ID orqali ulang.</p>
        : <>
          <h3>{result.data.shop.name}</h3>
          <button disabled={busy} onClick={() => run(refresh)}>Yangilash</button>
          <details><summary>Mahsulot qo‘shish</summary><ProductForm key={version} submit={submit} busy={busy} /></details>
          <h3>Mahsulotlar</h3>
          {!result.data.products.length && <p>Mahsulot yo‘q.</p>}
          {result.data.products.map(product => <details key={product.id}>
            <summary>{product.name} · {product.stock_quantity ?? 0} {product.unit} · {product.price_uzs} so‘m</summary>
            <ProductForm key={version} product={product} submit={submit} busy={busy} />
          </details>)}
          <h3>Buyurtmalar</h3>
          {!result.data.orders.length && <p>Buyurtmalar yo‘q.</p>}
          {result.data.orders.map(order => <article key={order.id}>
            <p>#{order.id} · {order.product_name} × {order.quantity} · {labels[order.status]}</p>
            {order.total_uzs != null && <p>{order.total_uzs.toLocaleString('uz-UZ')} so‘m
              {order.discount_uzs > 0 && <> · {order.promo_code} −{order.discount_uzs.toLocaleString('uz-UZ')} so‘m</>}
            </p>}
            {(order.status === 'pending' || order.status === 'accepted') && <>
              <button disabled={busy} onClick={() => submit('order_status', {
                id: order.id, status: order.status === 'pending' ? 'accepted' : 'fulfilled',
              })}>{order.status === 'pending' ? 'Qabul qilish' : 'Yakunlash'}</button>
              <button disabled={busy} onClick={() => submit('order_status', { id: order.id, status: 'cancelled' })}>Bekor qilish</button>
            </>}
          </article>)}
        </>}
    </>}
  </section>;
}
