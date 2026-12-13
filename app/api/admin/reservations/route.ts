import { adminBooking, BookingError, createSchema, laravel, listSchema } from '@/lib/admin-reservations-server';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return adminBooking(request, async () => {
    const query = listSchema.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    return laravel('/reservations', 'GET', undefined, query);
  });
}
export async function POST(request: Request) {
  return adminBooking(request, async ({ db, adminId }) => {
    const body = createSchema.parse(await request.json());
    const { data: patient, error } = await db.from('patients').select('id, name, kana, phone, line_user_id').eq('id', body.patient_id).maybeSingle();
    if (error) throw new BookingError(503, '患者情報を確認できません。');
    if (!patient) throw new BookingError(404, '患者が見つかりません。');
    if (body.notify?.line && !/^U[0-9a-fA-F]{32}$/.test(patient.line_user_id || '')) throw new BookingError(422, 'LINE連携済みの患者のみ通知できます。');
    return laravel('/reservations', 'POST', {
      ...body, patient_id: patient.id, name: patient.name, kana: patient.kana,
      phone: patient.phone, admin_id: adminId, patient_line_user_id: body.notify?.line ? patient.line_user_id : null,
    });
  });
}
