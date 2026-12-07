import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import { supabaseUrl } from '../../../lib/supabase';
import { loginEmail } from '../../../lib/accounts';

function authorized(request, secret) {
  const expected = Buffer.from('Bearer ' + secret);
  const received = Buffer.from(request.headers.get('authorization') ?? '');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function POST(request) {
  const secret = process.env.BOSHQA_NEARBY_BRIDGE_SECRET;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!secret || !key || !supabaseUrl) return new Response(null, { status: 503 });
  if (!authorized(request, secret)) return new Response(null, { status: 403 });
  const input = await request.json().catch(() => null);
  if (!input || !/^BQ-\d{6,20}$/.test(input.code ?? '') ||
      !['sync', 'entry'].includes(input.operation)) return new Response(null, { status: 400 });

  const admin = createClient(supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const email = loginEmail('nearby-' + input.code.slice(3));
  const lookup = await admin.rpc('nearby_workspace_owner', { p_code: input.code });
  if (lookup.error) return new Response(null, { status: 502 });
  let owner = lookup.data;

  if (input.operation === 'entry') {
    if (!owner) return new Response(null, { status: 404 });
    const identity = await admin.auth.admin.getUserById(owner);
    if (identity.error || !identity.data.user?.email) return new Response(null, { status: 502 });
    const entry = await admin.auth.admin.generateLink({ type: 'magiclink', email: identity.data.user.email });
    if (entry.error || !entry.data.properties?.hashed_token) return new Response(null, { status: 502 });
    return Response.json({ token: entry.data.properties.hashed_token }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (typeof input.name !== 'string' || input.name.length < 2 || input.name.length > 100 ||
      typeof input.address !== 'string' || input.address.length < 5 || input.address.length > 250 ||
      typeof input.district !== 'string') return new Response(null, { status: 400 });

  if (!owner) {
    const result = await admin.auth.admin.createUser({
      email, email_confirm: true,
      app_metadata: { boshqa_kind: 'store', store_name: input.name, nearby_shop_code: input.code },
    });
    if (result.error) {
      const retry = await admin.rpc('nearby_workspace_owner', { p_code: input.code });
      if (retry.error || !retry.data) return new Response(null, { status: 502 });
      owner = retry.data;
    } else owner = result.data.user.id;
  }
  const result = await admin.rpc('sync_nearby_store', {
    p_owner: owner, p_code: input.code, p_name: input.name, p_address: input.address,
    p_district: input.district, p_latitude: input.latitude ?? null, p_longitude: input.longitude ?? null,
  });
  if (result.error || !result.data) return new Response(null, { status: 502 });
  return Response.json({ store: result.data }, { headers: { 'Cache-Control': 'no-store' } });
}
