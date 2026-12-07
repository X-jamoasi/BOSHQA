'use client';

import { useEffect, useRef, useState } from 'react';
import StoreWorkspace from '../store-workspace';
import { makeSupabase } from '../../lib/supabase';

const nearbyOrigin = 'https://nearby-marketplace-nine.vercel.app';

export default function NearbyEntry() {
  const started = useRef(false);
  const [workspace, setWorkspace] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('entry');
    window.history.replaceState(null, '', window.location.pathname);
    const db = makeSupabase({
      auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
    });
    if (!db || !token) {
      setFailed(true);
      return;
    }
    db.auth.verifyOtp({ type: 'magiclink', token_hash: token }).then(({ data, error }) => {
      if (error || data.session?.user.app_metadata?.boshqa_kind !== 'store') setFailed(true);
      else setWorkspace({ db, session: data.session });
    }).catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!workspace?.db) return;
    const { data } = workspace.db.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && session) setWorkspace(previous => ({ ...previous, session }));
    });
    return () => data.subscription.unsubscribe();
  }, [workspace?.db]);

  async function signOut() {
    await workspace.db.auth.signOut({ scope: 'local' });
    setWorkspace(null);
    window.parent.postMessage({ type: 'boshqa-store-sign-out' }, nearbyOrigin);
  }

  if (workspace) return <StoreWorkspace db={workspace.db} session={workspace.session} onSignOut={signOut} />;
  return <p role="status">{failed ? 'Panel ochilmadi. Nearby sahifasini yangilab qayta urinib ko‘ring.'
    : 'Do‘kon paneli yuklanmoqda…'}</p>;
}
