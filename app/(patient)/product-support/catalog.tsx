'use client';

import { useEffect, useMemo, useState } from 'react';
import liff from '@line/liff';
import { retryLineLogin } from '@/lib/patient-line-navigation';
import { Button } from '@/components/ui/button';
import { ChevronRight, Package, Search, FileText } from 'lucide-react';

type Product = { id: string; name: string; category: string; description: string | null; thumbnail_url: string | null };
type Detail = Product & { product_url: string | null; pdf_url: string | null };
type Document = { id: string; title: string | null; pdf_url: string };
const categories = [
  { key: 'physical_sleep', label: '睡眠' },
  { key: 'nutrition', label: '栄養' },
  { key: 'exercise', label: '運動' },
  { key: 'skincare', label: 'スキンケア' },
  { key: 'other', label: 'その他' },
];
const label = (key: string) => categories.find(c => c.key === key)?.label ?? 'その他';
const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase('ja-JP').trim();
function safeUrl(value: string | null | undefined) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; }
  catch { return null; }
}

function ProductImage({ product, large = false }: { product: Product; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = safeUrl(product.thumbnail_url) ?? '/product-thumbnails/' + encodeURIComponent(product.id) + '.webp';
  return (
    <div className={large ? 'flex h-48 items-center justify-center rounded-lg bg-gray-50' : 'flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-50'}>
      {failed ? <Package className="h-7 w-7 text-gray-400" /> :
        <img src={src} alt={product.name} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-contain" />}
    </div>
  );
}

async function requestCatalog(signal: AbortSignal, productId?: string) {
  const idToken = liff.getIDToken();
  if (!idToken) { retryLineLogin(); throw new Error('LINEで再ログインしてください。'); }
  const response = await fetch('/api/patient/product-catalog', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken, productId }), cache: 'no-store', signal,
  });
  if (response.status === 401) { retryLineLogin(); throw new Error('LINEで再ログインしてください。'); }
  if (response.status === 403) throw new Error('患者情報とのLINE連携が必要です。');
  if (!response.ok) throw new Error('商品情報を取得できませんでした。再試行してください。');
  return response.json();
}

export default function PatientProductCatalog({ refreshVersion }: { refreshVersion: number }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(24);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setDetail(null); setDocuments([]);
    requestCatalog(controller.signal, selected ?? undefined).then(data => {
      if (controller.signal.aborted) return;
      if (selected) { setDetail(data.product); setDocuments(data.documents ?? []); }
      else setProducts(data.products ?? []);
    }).catch(e => {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : '商品情報を取得できませんでした。');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selected, refreshVersion, retry]);
  const visible = useMemo(() => products.filter(p =>
    (!category || p.category === category) && normalize(p.name).includes(normalize(search))
  ), [products, category, search]);

  return (
    <section className="space-y-4" aria-label="全商品カタログ">
      {selected && <Button variant="outline" size="sm" onClick={() => setSelected(null)}>全商品一覧へ戻る</Button>}
      {loading && <p role="status" className="text-sm text-gray-500">商品情報を取得しています...</p>}
      {error && <div role="alert" className="rounded-lg border bg-white p-4 text-sm text-red-600">{error}
        <Button variant="outline" size="sm" className="ml-2" onClick={() => setRetry(n => n + 1)}>再試行</Button>
      </div>}
      {!loading && !error && (selected ? detail && (
        <div className="space-y-4 rounded-lg border bg-white p-4">
          <ProductImage key={detail.id} product={detail} large />
          <p className="text-sm text-teal-700">{label(detail.category)}</p>
          <h2 className="text-lg font-bold">{detail.name}</h2>
          <p className="whitespace-pre-wrap text-sm text-gray-700">{detail.description || '詳しくは院へお問い合わせください。'}</p>
          <h3 className="font-semibold">商品資料</h3>
          {documents.length ? documents.map((doc, index) => {
            const url = safeUrl(doc.pdf_url);
            return url && <a key={doc.id} href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-md border p-3 text-sm text-teal-700"><FileText className="h-4 w-4 shrink-0" />{doc.title || '商品資料 ' + (index + 1)}（PDF）</a>;
          }) : safeUrl(detail.pdf_url) ? <a href={safeUrl(detail.pdf_url)!} target="_blank" rel="noopener noreferrer" className="block rounded-md border p-3 text-sm text-teal-700">商品資料（PDF）</a> : <p className="text-sm text-gray-500">登録されている資料はありません。</p>}
          {safeUrl(detail.product_url) && <a href={safeUrl(detail.product_url)!} target="_blank" rel="noopener noreferrer" className="block text-sm text-teal-700 underline">商品情報サイトを見る</a>}
          <p className="rounded-md bg-teal-50 p-3 text-sm text-gray-700">気になる商品がございましたら、施術時にお気軽にご相談ください。</p>
        </div>
      ) : (
        <>
          <h2 className="font-semibold text-gray-900">全商品カタログ</h2>
          <p className="text-sm text-gray-600">当院で取り扱う商品をご覧いただけます。個別のおすすめ商品とは異なります。</p>
          <label className="flex items-center gap-2 rounded-lg border bg-white p-3">
            <Search className="h-4 w-4 text-gray-500" />
            <input aria-label="商品名で検索" placeholder="商品名で検索" value={search} onChange={e => { setSearch(e.target.value); setLimit(24); }} className="w-full bg-transparent text-sm outline-none" />
          </label>
          <div className="flex flex-wrap gap-2">
            {[{key:'',label:'すべて'}, ...categories].map(c => <button key={c.key} type="button" aria-pressed={category === c.key} onClick={() => { setCategory(c.key); setLimit(24); }} className={'rounded-full px-3 py-2 text-sm ' + (category === c.key ? 'bg-teal-600 text-white' : 'border bg-white text-gray-700')}>{c.label}</button>)}
          </div>
          <p role="status" className="text-xs text-gray-500">{visible.length}商品</p>
          {visible.length === 0 && <p className="rounded-lg border bg-white p-4 text-sm text-gray-500">該当する商品はありません。</p>}
          <div className="space-y-2">
            {visible.slice(0, limit).map(product => <button type="button" key={product.id} onClick={() => { setSelected(product.id); window.scrollTo(0, 0); }} className="flex w-full items-center gap-3 rounded-lg border bg-white p-3 text-left">
              <ProductImage product={product} />
              <span className="min-w-0 flex-1"><span className="block text-xs text-teal-700">{label(product.category)}</span><span className="block font-medium text-gray-900">{product.name}</span>{product.description && <span className="mt-1 block line-clamp-2 text-xs text-gray-600">{product.description}</span>}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
            </button>)}
          </div>
          {visible.length > limit && <Button variant="outline" className="w-full" onClick={() => setLimit(n => n + 24)}>さらに表示（残り{visible.length - limit}件）</Button>}
        </>
      ))}
    </section>
  );
}
