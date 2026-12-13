import { adminBooking, BookingError, laravel, uuid } from '@/lib/admin-reservations-server';
import { z } from 'zod';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, {params}: {params:{id:string}}) {
  return adminBooking(request, async ({db}) => {
    const id=uuid.parse(params.id);
    const page=z.coerce.number().int().min(1).max(10000).parse(new URL(request.url).searchParams.get('page')??'1');
    const {data,error}=await db.from('patients').select('id').eq('id',id).maybeSingle();
    if(error)throw new BookingError(503,'患者情報を確認できません。');
    if(!data)throw new BookingError(404,'患者が見つかりません。');
    return laravel('/patients/'+id+'/reservations','GET',undefined,{page});
  });
}
