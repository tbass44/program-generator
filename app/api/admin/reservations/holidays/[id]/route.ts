import { adminBooking, laravel, reservationId } from '@/lib/admin-reservations-server';
export const dynamic = 'force-dynamic';
export async function DELETE(request: Request, {params}: {params:{id:string}}) {
  return adminBooking(request, async({adminId})=>laravel('/holidays/'+reservationId.parse(params.id),'DELETE',{admin_id:adminId}));
}
