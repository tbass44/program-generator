import { adminBooking, laravel, reservationId } from '@/lib/admin-reservations-server';
export const dynamic = 'force-dynamic';
type Context = { params: { id: string } };
export async function GET(request: Request, { params }: Context) {
  return adminBooking(request, async () => laravel('/reservations/' + reservationId.parse(params.id)));
}
