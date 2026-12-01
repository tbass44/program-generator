import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

const BUCKET = 'product-images';
const MAX_BYTES = 3 * 1024 * 1024;

export async function readProductBody(request: Request) {
  if (!(request.headers.get('content-type') || '').includes('multipart/form-data')) {
    return { body: await request.json(), file: null };
  }
  const form = await request.formData();
  const raw = form.get('values');
  if (typeof raw !== 'string') throw new Error('Invalid product form');
  const file = form.get('thumbnail');
  return { body: JSON.parse(raw), file: file instanceof File ? file : null };
}

export async function uploadProductThumbnail(db: SupabaseClient, file: File | null) {
  if (!file) return { url: null, path: null, error: null, status: 200 };
  const invalid = { url: null, path: null, error: 'JPEG・PNG・WebPの3MB以下の画像を選択してください', status: 400 };
  if (!file.size || file.size > MAX_BYTES) return invalid;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ascii = (start: number, end: number) => String.fromCharCode(...Array.from(bytes.subarray(start, end)));
  let ext: string;
  if (file.type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ext = 'jpg';
  else if (file.type === 'image/png' && [137,80,78,71,13,10,26,10].every((b,i) => bytes[i] === b)) ext = 'png';
  else if (file.type === 'image/webp' && ascii(0,4) === 'RIFF' && ascii(8,12) === 'WEBP') ext = 'webp';
  else return invalid;
  const path = `${randomUUID()}.${ext}`;
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, {
    contentType: file.type, cacheControl: '3600', upsert: false,
  });
  if (error) {
    console.error('Thumbnail upload failed', error.message);
    return { url: null, path: null, error: '画像をアップロードできませんでした', status: 500 };
  }
  return { url: db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, path, error: null, status: 200 };
}

export async function discardProductThumbnail(db: SupabaseClient, path: string | null) {
  if (!path) return;
  const { error } = await db.storage.from(BUCKET).remove([path]);
  if (error) console.error('Thumbnail cleanup failed', error.message);
}
