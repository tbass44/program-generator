import { adminBooking, BookingError, laravel, reservationId, uuid } from '@/lib/admin-reservations-server';
import { z } from 'zod';
export const dynamic = 'force-dynamic';
const schema = z.object({patient_id:uuid,identity_confirmed:z.literal(true)}).strict();
export async function POST(request:Request,{params}:{params:{id:string}}){
  return adminBooking(request,async ({db,adminId})=>{
    const id=reservationId.parse(params.id);
    const body=schema.parse(await request.json());
    const {data,error}=await db.from('patients').select('id').eq('id',body.patient_id).maybeSingle();
    if(error)throw new BookingError(503,'患者情報を確認できません。');
    if(!data)throw new BookingError(404,'患者が見つかりません。');
    return laravel('/reservations/'+id+'/link-patient','POST',{...body,patient_id:data.id,admin_id:adminId});
  });
}
