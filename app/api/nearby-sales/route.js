import { createClient } from '@supabase/supabase-js';
import { makeSupabase } from '../../../lib/supabase';

const categoryOperations = ['category_list', 'category_save', 'category_delete'];
const productOperations = ['product_list', 'product_save', 'product_status', 'product_delete'];
const catalogOperations = ['read_catalog', 'add_group', 'assign_group', 'create_item', 'add_promo', 'toggle_promo'];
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
  if (!['read', 'add_product', 'edit_product', 'order_status', ...shopOperations, ...catalogOperations, ...productOperations, ...categoryOperations].includes(input?.operation)) {
    return reply({ error: 'Amal yaroqsiz.' }, 400);
  }

  const { data: workspace, error: accessError } = await db.rpc('store_workspace');
  const storeId = workspace?.profile?.id;
  if (accessError || !storeId) return reply({ error: 'Faol do‘kon egasi hisobi kerak.' }, 403);

  const { NEARBY_SUPABASE_URL, NEARBY_SUPABASE_SECRET_KEY } = process.env;
  if (!NEARBY_SUPABASE_URL || !NEARBY_SUPABASE_SECRET_KEY) return reply({ storeCode: workspace.profile.code, configured: false });
  const nearby = createClient(NEARBY_SUPABASE_URL, NEARBY_SUPABASE_SECRET_KEY, { auth: options });
  const functionName = categoryOperations.includes(input.operation) ? 'boshqa_category_manager'
    : productOperations.includes(input.operation) ? 'boshqa_product_manager'
    : catalogOperations.includes(input.operation) ? 'boshqa_store_catalog'
    : shopOperations.includes(input.operation) ? 'boshqa_store_operations' : 'boshqa_store_sales';
  const scopedOperation = functionName !== 'boshqa_store_sales';
  const result = input.operation === 'read'
    ? await nearby.rpc('boshqa_store_sales_totals', { external_store: storeId }).abortSignal(AbortSignal.timeout(8000))
    : null;
  const { data, error } = result && result.error?.code !== 'PGRST202' ? result
    : await nearby.rpc(functionName, {
      external_store: storeId, operation: input.operation, payload: input.payload ?? {},
    }).abortSignal(AbortSignal.timeout(8000));

  if (error) {
    if (scopedOperation && error.code === 'PGRST202') return reply({ error: 'Sozlamalar uchun Nearby Supabase migratsiyasi kerak.' }, 503);
    if (error.message === 'category_in_use') {
      return reply({ error: 'Avval mahsulotlar yoki ichki kategoriyalarni boshqa kategoriyaga o‘tkazing.' }, 409);
    }
    if (functionName === 'boshqa_category_manager' && ['23502', '23514', '22023', '22P02'].includes(error.code)) {
      return reply({ error: 'Kategoriya nomi, rasmi yoki asosiy kategoriyani tekshiring.' }, 400);
    }
    if (error.message === 'product_has_orders') {
      return reply({ error: 'Bu mahsulot buyurtmalarga bog‘langan. Katalogdan yashirishingiz mumkin.' }, 409);
    }
    if (functionName === 'boshqa_product_manager' && ['23502', '23514', '22023', '22P02'].includes(error.code)) {
      return reply({ error: 'Mahsulot ma’lumotlarini tekshiring.' }, 400);
    }
    if (error.code === '23505') return reply({ error: 'Bu nom yoki promokod shu do‘konda mavjud.' }, 409);
    if (functionName === 'boshqa_store_catalog' && ['23502', '23514', '22023', '22P02'].includes(error.code)) {
      return reply({ error: 'Kiritilgan ma’lumotlarni tekshiring.' }, 400);
    }
    if (scopedOperation && ['22023', '22P02'].includes(error.code)) return reply({ error: 'Ish vaqti yoki yetkazish qiymatlarini tekshiring.' }, 400);
    if (error.code === '40001') return reply({ error: 'Qoldiq o‘zgargan. Ro‘yxatni yangilang.' }, 409);
    return reply({ error: 'Nearby amalini bajarib bo‘lmadi.' }, 502);
  }
  return reply({ storeCode: workspace.profile.code, configured: true, data });
}
