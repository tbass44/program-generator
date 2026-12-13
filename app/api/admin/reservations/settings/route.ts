import { adminBooking, laravel } from '@/lib/admin-reservations-server';
import { z } from 'zod';
export const dynamic = 'force-dynamic';
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const settings = z.object({
  opening_time: time, last_start_time: time, closing_time: time,
  interval_minutes: z.union([z.literal(15),z.literal(30),z.literal(60)]),
  duration_minutes: z.union([z.literal(30),z.literal(60),z.literal(90),z.literal(120)]),
  advance_days: z.number().int().min(1).max(365), lead_minutes: z.number().int().min(0).max(1440),
  price: z.number().int().min(0).max(1000000),
  open_weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).refine(a=>new Set(a).size===a.length),
}).strict();
export async function GET(request: Request) {
  return adminBooking(request, async()=>laravel('/settings'));
}
export async function PATCH(request: Request) {
  return adminBooking(request, async({adminId})=>laravel('/settings','PATCH',{...settings.parse(await request.json()),admin_id:adminId}));
}
