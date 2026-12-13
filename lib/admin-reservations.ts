export type Reservation = {
  id: number; event_id: number; patient_id: string | null; patient_name: string | null;
  patient_phone?: string | null; user_id: number | null; booking_source: string | null; booking_note: string | null;
  admin_note: string | null; booking_revision: number; canceled_date: string | null;
  menu: string; start_at: string; end_at: string; price: number; number_of_people: number;
  status: 'upcoming' | 'past' | 'canceled';
};
export type Block = { id: number; name: string; start_date: string; end_date: string };
export type ReservationPage = { reservations: Reservation[]; blocks: Block[]; closed_dates?: string[]; page: number; last_page: number; total: number };
export const statusLabels = { upcoming: '予約済み', past: '経過', canceled: 'キャンセル' };
export const sourceLabels: Record<string,string> = { website: '公式サイト', mycare_patient: 'MyCare患者', mycare_admin: 'MyCare管理者', laravel_admin: '既存管理画面' };
export function tokyoDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  return ['year','month','day'].map(key => parts.find(p => p.type === key)?.value).join('-');
}
export function dateKey(value: string) { return tokyoDate(new Date(value.includes('T') ? value : value.replace(' ', 'T') + '+09:00')); }
export function timeLabel(value: string) {
  return new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value.includes('T') ? value : value.replace(' ', 'T') + '+09:00'));
}
export class BookingRequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function bookingFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch('/api/admin/reservations' + path, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', ...init?.headers } });
  const data = await response.json();
  if (!response.ok) throw new BookingRequestError(response.status, data.error || '予約情報を取得できませんでした。');
  return data as T;
}

export type BookingSlot = { start_at: string; end_at: string; available: boolean };
export type Availability = { date: string; closed: boolean; slots: BookingSlot[] };
export type BookingFields = { menu: string; price: number | null; start_at: string; duration_minutes: number; booking_note: string | null; admin_note: string | null };
