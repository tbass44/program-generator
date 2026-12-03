import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function requiredEnv(key: string) {
  const value = process.env[key];
  if (!value) throw new Error('Missing server configuration');
  return value;
}

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body.idToken !== 'string' || !body.idToken) {
      return reply({ error: 'idToken is required' }, 400);
    }
    const productId = body.productId;
    if (productId !== undefined && (typeof productId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(productId))) {
      return reply({ error: 'Invalid product id' }, 400);
    }
    const verification = await fetch('https://api.line.me/oauth2/v2.1/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ id_token: body.idToken, client_id: requiredEnv('LINE_CHANNEL_ID') }),
      cache: 'no-store',
    });
    if (!verification.ok) return reply({ error: 'LINE authentication failed' }, 401);
    const profile = await verification.json() as { sub?: string };
    if (!profile.sub) return reply({ error: 'LINE authentication failed' }, 401);

    const db = createClient(requiredEnv('NEXT_PUBLIC_SUPABASE_URL'), requiredEnv('SUPABASE_SERVICE_ROLE_KEY'));
    const { data: patient, error: patientError } = await db.from('patients')
      .select('id').eq('line_user_id', profile.sub).maybeSingle();
    if (patientError) return reply({ error: 'Failed to verify patient' }, 500);
    if (!patient) return reply({ error: 'Patient not linked' }, 403);

    const fields = 'id, name, category, description, thumbnail_url';
    if (productId !== undefined) {
      const { data: product, error } = await db.from('products')
        .select(fields + ', product_url, pdf_url').eq('status', 'active').eq('id', productId).maybeSingle();
      if (error) return reply({ error: 'Failed to fetch product' }, 500);
      if (!product) return reply({ error: 'Product not found' }, 404);
      const { data: documents, error: documentsError } = await db.from('product_pdf_documents')
        .select('id, title, pdf_url').eq('product_id', productId).order('created_at', { ascending: true });
      if (documentsError) return reply({ error: 'Failed to fetch documents' }, 500);
      return reply({ product, documents: documents ?? [] });
    }

    // Read only public-facing fields, in stable batches; never return price, stock or internal templates.
    const products: unknown[] = [];
    const batchSize = 200;
    for (let offset = 0; ; offset += batchSize) {
      const { data, error } = await db.from('products').select(fields)
        .eq('status', 'active').order('name').order('id').range(offset, offset + batchSize - 1);
      if (error) return reply({ error: 'Failed to fetch catalog' }, 500);
      products.push(...(data ?? []));
      if (!data || data.length < batchSize) break;
    }
    return reply({ products });
  } catch (error) {
    console.error('Patient catalog request failed', error instanceof Error ? error.name : 'Unknown');
    return reply({ error: 'Unexpected server error' }, 500);
  }
}
