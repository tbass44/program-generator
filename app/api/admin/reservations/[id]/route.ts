import { adminBooking, laravel, reservationId, updateSchema } from '@/lib/admin-reservations-server';
export const dynamic = 'force-dynamic';
type Context = { params: { id: string } };
export async function GET(request: Request, { params }: Context) {
  return adminBooking(request, async () => laravel('/reservations/' + reservationId.parse(params.id)));
}
export async function PATCH(request: Request, { params }: Context) {
  return adminBooking(request, async ({ adminId }) => {
    const id = reservationId.parse(params.id);
    const body = updateSchema.parse(await request.json());
    return laravel('/reservations/' + id, 'PATCH', { ...body, admin_id: adminId });
  });
}
