import { adminBooking, laravel } from '@/lib/admin-reservations-server';
import { z } from 'zod';
export const dynamic = 'force-dynamic';
const schema = z.object({date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),memo:z.string().trim().max(1000).nullable()}).strict();
export async function GET(request: Request) {
  return adminBooking(request, async()=>laravel('/holidays'));
}
export async function POST(request: Request) {
  return adminBooking(request, async({adminId})=>laravel('/holidays','POST',{...schema.parse(await request.json()),admin_id:adminId}));
}
