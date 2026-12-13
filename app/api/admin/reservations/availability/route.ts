import { adminBooking, availabilitySchema, laravel } from '@/lib/admin-reservations-server';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return adminBooking(request, async () => {
    const query = availabilitySchema.parse(Object.fromEntries(new URL(request.url).searchParams.entries()));
    return laravel('/availability', 'GET', undefined, query);
  });
}
