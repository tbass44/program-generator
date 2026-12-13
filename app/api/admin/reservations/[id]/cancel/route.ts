import { adminBooking, cancelSchema, laravel, reservationId } from '@/lib/admin-reservations-server';
export const dynamic = 'force-dynamic';
export async function POST(request: Request, { params }: { params: { id: string } }) {
  return adminBooking(request, async ({ adminId }) => {
    const id = reservationId.parse(params.id);
    const body = cancelSchema.parse(await request.json());
    return laravel('/reservations/' + id + '/cancel', 'POST', { ...body, admin_id: adminId });
  });
}
