import 'server-only';
import { auth } from '@clerk/nextjs/server';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const uuid = z.string().uuid();
export const reservationId = z.string().regex(/^[1-9][0-9]{0,19}$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const duration = z.union([z.literal(30), z.literal(60), z.literal(90), z.literal(120)]);
const fields = z.object({
  menu: z.string().trim().min(1).max(255),
  price: z.number().int().min(0).max(1000000),
  start_at: z.string().datetime({ offset: true }).regex(/T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/),
  duration_minutes: duration,
  booking_note: z.string().max(1000).nullable(),
  admin_note: z.string().max(3000).nullable(),
});
export const createSchema = fields.extend({ patient_id: uuid, idempotency_key: uuid }).strict();
const revision = z.number().int().min(0).max(4294967294);
export const updateSchema = fields.extend({ expected_revision: revision, reason: z.string().max(1000).nullable().optional() }).strict();
export const cancelSchema = z.object({ expected_revision: revision, reason: z.string().max(1000).nullable().optional() }).strict();
export const listSchema = z.object({ from: date, to: date, patient_id: uuid.optional(), page: z.coerce.number().int().min(1).max(10000).optional() }).strict();
export const availabilitySchema = z.object({ date, duration_minutes: z.coerce.number().int().refine(n => [30,60,90,120].includes(n)), reservation_id: reservationId.optional() }).strict();

export function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
export class BookingError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
function required(name: string) {
  const value = process.env[name];
  if (!value) throw new BookingError(503, '予約連携の設定が未完了です。');
  return value;
}
async function requireAdmin() {
  const { userId } = auth();
  if (!userId) throw new BookingError(401, 'ログインが必要です。');
  const db = createClient(required('NEXT_PUBLIC_SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'));
  const { data, error } = await db.from('profiles').select('id, role').eq('clerk_user_id', userId).maybeSingle();
  if (error) throw new BookingError(503, '管理者権限を確認できません。');
  if (!data || data.role !== 'admin') throw new BookingError(403, '管理者権限が必要です。');
  return { db, adminId: userId };
}
export async function adminBooking(request: Request, handler: (admin: Awaited<ReturnType<typeof requireAdmin>>) => Promise<Response>) {
  try {
    const admin = await requireAdmin();
    if (request.method !== 'GET') {
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) throw new BookingError(403, '不正な送信元です。');
      if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new BookingError(415, 'JSON形式が必要です。');
    }
    return await handler(admin);
  } catch (error) {
    if (error instanceof BookingError) return reply({ error: error.message }, error.status);
    if (error instanceof z.ZodError || error instanceof SyntaxError) return reply({ error: '入力内容を確認してください。' }, 400);
    return reply({ error: '予約システムに接続できません。登録・変更の場合は再読み込みして結果を確認してください。' }, 503);
  }
}
export async function laravel(path: string, method = 'GET', body?: object, query?: object) {
  const origin = new URL(required('MYCARE_LARAVEL_INTERNAL_BASE_URL'));
  const secret = required('MYCARE_ADMIN_BOOKING_TOKEN');
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.search || origin.hash
      || secret.length < 32 || secret === process.env.MYCARE_BOOKING_HANDOFF_TOKEN) {
    throw new BookingError(503, '予約連携の設定が未完了です。');
  }
  const url = new URL('/api/internal/mycare/admin' + path, origin.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  const res = await fetch(url, {
    method, headers: { Authorization: 'Bearer ' + secret, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    if (res.status === 409) return reply({ error: '予約枠の競合または予約情報の変更がありました。最新情報を確認してください。' }, 409);
    if (res.status === 404) return reply({ error: '予約が見つかりません。' }, 404);
    if (res.status === 422) return reply({ error: '予約条件または入力内容を確認してください。' }, 422);
    if (res.status === 429) return reply({ error: '時間をおいて再試行してください。' }, 429);
    throw new BookingError(503, '予約システムに接続できません。登録・変更の場合は結果を確認してください。');
  }
  const data = await res.json();
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new BookingError(503, '予約システムの応答が不正です。');
  return reply(data, res.status);
}
