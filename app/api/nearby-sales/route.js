import { createClient } from '@supabase/supabase-js';
import { makeSupabase } from '../../../lib/supabase';

const shopOperations = ['read_operations', 'save_hours', 'toggle_pause', 'save_delivery'];
const options = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

function reply(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return reply({ error: 'Hisobga kiring.' }, 401);
  const db = makeSupabase({ auth: options, global: { headers: { Authorization: authorization } } });
  if (!db) return reply({ error: 'BOSHQA bazasi sozlanmagan.' }, 503);
  const input = await request.json().catch(() => null);
  if (!['read', 'add_product', 'edit_product', 'order_status', ...shopOperations].includes(input?.operation)) {
    return reply({ error: 'Amal yaroqsiz.' }, 400);
  }

  const { data: workspace, error: accessError } = await db.rpc('store_workspace');
  const storeId = workspace?.profile?.id;
  if (accessError || !storeId) return reply({ error: 'Faol do‘kon egasi hisobi kerak.' }, 403);

  const { NEARBY_SUPABASE_URL, NEARBY_SUPABASE_SECRET_KEY } = process.env;
  if (!NEARBY_SUPABASE_URL || !NEARBY_SUPABASE_SECRET_KEY) return reply({ storeId, configured: false });
  const nearby = createClient(NEARBY_SUPABASE_URL, NEARBY_SUPABASE_SECRET_KEY, { auth: options });
  const scopedOperation = shopOperations.includes(input.operation);
  const { data, error } = await nearby.rpc(scopedOperation ? 'boshqa_store_operations' : 'boshqa_store_sales', {
    external_store: storeId,
    operation: input.operation,
    payload: input.payload ?? {},
  }).abortSignal(AbortSignal.timeout(8000));

  if (error) {
    if (scopedOperation && error.code === 'PGRST202') return reply({ error: 'Sozlamalar uchun Nearby Supabase migratsiyasi kerak.' }, 503);
    if (scopedOperation && ['22023', '22P02'].includes(error.code)) return reply({ error: 'Ish vaqti yoki yetkazish qiymatlarini tekshiring.' }, 400);
    if (error.code === '40001') return reply({ error: 'Qoldiq o‘zgargan. Ro‘yxatni yangilang.' }, 409);
    return reply({ error: 'Nearby amalini bajarib bo‘lmadi.' }, 502);
  }
  return reply({ storeId, configured: true, data });
}
