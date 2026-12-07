'use client';

import { useEffect, useRef, useState } from 'react';
import { makeSupabase } from '../../lib/supabase';

export default function NearbyEntry() {
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('entry');
    window.history.replaceState(null, '', window.location.pathname);
    const db = makeSupabase();
    if (!db || !token) {
      setFailed(true);
      return;
    }
    db.auth.verifyOtp({ type: 'magiclink', token_hash: token }).then(({ error }) => {
      if (error) setFailed(true);
      else window.location.replace('/');
    }).catch(() => setFailed(true));
  }, []);
  return <main><p role="status">{failed
    ? 'Kirish amalga oshmadi. Nearby panelidan qayta oching.'
    : 'Do‘kon paneli ochilmoqda…'}</p></main>;
}
