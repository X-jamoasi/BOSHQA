'use client';

import { useEffect, useState } from 'react';

const days = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const dayOrder = [1, 2, 3, 4, 5, 6, 0];

function HoursForm({ schedule, save, busy }) {
  const [mode, setMode] = useState(schedule?.mode ?? 'weekly');
  const weekly = schedule?.weekly ?? {};

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const updated = {};
    for (const day of dayOrder) {
      const starts = form.getAll('start-' + day);
      const ends = form.getAll('end-' + day);
      updated[day] = starts.map((start, index) => [start, ends[index]]).filter(([start, end]) => start || end);
    }
    save('save_hours', { mode, weekly: mode === 'weekly' ? updated : weekly });
  }

  return <form onSubmit={submit}>
    <label>Ish vaqti tartibi
      <select value={mode} onChange={event => setMode(event.target.value)}>
        <option value="always">24/7 · Doim ochiq</option>
        <option value="weekly">Haftalik jadval</option>
        <option value="odd">Toq kunlari 24 soat</option>
        <option value="even">Juft kunlari 24 soat</option>
      </select>
    </label>
    {mode === 'weekly' && <fieldset>
      <legend>Haftalik jadval · Toshkent vaqti</legend>
      <p>Yopiq kunlarni bo‘sh qoldiring. Yarim tungacha ishlasangiz, yopilish vaqtiga 24:00 kiriting.</p>
      {dayOrder.map(day => <div className="nearby-shift" key={day}>
        <strong>{days[day]}</strong>
        {[...(weekly[day] ?? []), ...((weekly[day]?.length ?? 0) < 12 ? [['', '']] : [])].map(([start, end], index) =>
          <div key={index}>
            <label>Ochilish <input name={'start-' + day} aria-label={days[day] + ' ochilish vaqti ' + (index + 1)}
              type="time" defaultValue={start} /></label>
            <label>Yopilish <input name={'end-' + day} aria-label={days[day] + ' yopilish vaqti ' + (index + 1)}
              placeholder="HH:MM" maxLength={5} pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00" defaultValue={end} /></label>
          </div>
        )}
      </div>)}
    </fieldset>}
    <button disabled={busy}>Ish vaqtini saqlash</button>
  </form>;
}

function DeliveryForm({ data, save, busy }) {
  const [mode, setMode] = useState(data.delivery_mode);
  return <form onSubmit={event => {
    event.preventDefault();
    save('save_delivery', { mode, fee: new FormData(event.currentTarget).get('fee') });
  }}>
    <label>Yetkazish turi
      <select value={mode} onChange={event => setMode(event.target.value)}>
        <option value="unconfigured">Sozlanmagan</option>
        <option value="pickup">Do‘kondan olib ketish</option>
        <option value="free">Bepul yetkazish</option>
        <option value="flat">Belgilangan narxda yetkazish</option>
      </select>
    </label>
    {mode === 'flat' && <label>Yetkazish narxi (so‘m)
      <input type="number" name="fee" min="0" max="999999999" defaultValue={data.delivery_fee_uzs} required />
    </label>}
    <button disabled={busy}>Yetkazish sozlamalarini saqlash</button>
  </form>;
}

export default function NearbyShopOperations({ request }) {
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    request('read_operations', null, controller.signal).then(result => {
      if (!result.data) throw new Error('Do‘kon ulanishini tekshiring.');
      setData(result.data);
    }).catch(error => {
      if (!controller.signal.aborted) setNotice(error.message);
    });
    return () => controller.abort();
  }, [request]);

  async function save(operation, values) {
    setBusy(true);
    setNotice('');
    try {
      const result = await request(operation, values);
      if (!result.data?.ok) throw new Error('Do‘kon ulanishini tekshiring.');
      setData((await request('read_operations')).data);
      setVersion(current => current + 1);
      setNotice('Sozlamalar saqlandi.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  const paused = data?.schedule?.temporarilyClosed === true;
  return <section className="nearby-shop-operations" aria-busy={busy}>
    <h3>Ish vaqti va yetkazish</h3>
    {notice && <p role="status">{notice}</p>}
    {!data && !notice && <p role="status">Sozlamalar yuklanmoqda…</p>}
    {data && <>
      <details>
        <summary>Ish vaqti{data.schedule?.mode === 'always' ? ' · 24/7' : ''}</summary>
        <HoursForm key={version} schedule={data.schedule} save={save} busy={busy} />
      </details>
      <p>{paused ? 'Do‘kon vaqtincha yopiq.' : 'Buyurtma olish ish jadvali va platforma ruxsatiga bog‘liq.'}</p>
      <button type="button" disabled={busy} onClick={() => save('toggle_pause', { paused: !paused })}>
        {paused ? 'Pauzani bekor qilish' : 'Vaqtincha yopish'}
      </button>
      <details>
        <summary>Yetkazish sozlamalari</summary>
        <p>Bu tarif do‘kon profilida saqlanadi. Savatcha jami hozircha mahsulot narxidan hisoblanadi.</p>
        <DeliveryForm key={version} data={data} save={save} busy={busy} />
      </details>
    </>}
  </section>;
}
