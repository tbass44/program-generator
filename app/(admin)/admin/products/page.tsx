'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Images, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  PageHeader,
  SectionCard,
  productCategories,
  productStatusColors,
  productStatusOptions,
} from '@/components/admin';
import type { ProductMaster } from '@/components/admin';

const PAGE_SIZE = 20;

type ProductsResponse = {
  products?: ProductMaster[];
  error?: string;
  detail?: unknown;
};

function formatApiError(status: number, data: ProductsResponse) {
  const detail = typeof data.detail === 'string' ? ` / detail: ${data.detail}` : '';
  return `商品一覧を取得できませんでした（HTTP ${status} / error: ${data.error ?? 'unknown'}${detail}）`;
}

function InventoryEditor({ product, onSaved }: { product: ProductMaster; onSaved: (id: string, count: number) => void }) {
  const [draft, setDraft] = useState(String(product.inventoryCount));
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const count = Number(draft);
  const valid = /^\d+$/.test(draft) && Number.isInteger(count) && count <= 2147483647;
  async function save() {
    if (!valid || count === product.inventoryCount || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const response = await fetch('/api/admin/products/' + encodeURIComponent(product.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inventoryCount: count, expectedInventoryCount: product.inventoryCount }),
      });
      const data = await response.json();
      if (response.status === 409) {
        toast.error('在庫数が変更されています。ページを再読み込みしてください。');
        return;
      }
      if (!response.ok || data.inventoryCount !== count) throw new Error('Inventory update failed');
      onSaved(product.id, count);
      setDraft(String(count));
      toast.success(product.name + 'の在庫数を更新しました');
    } catch {
      toast.error('在庫数を更新できませんでした。再読み込みして確認してください。');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return <div className="flex items-center gap-2 min-w-[140px]">
    <Input aria-label={product.name + 'の在庫数'} type="number" min={0} max={2147483647} step={1}
      className="w-20" value={draft} disabled={saving} onChange={e => setDraft(e.target.value)} />
    <Button type="button" size="sm" variant="outline" disabled={saving || !valid || count === product.inventoryCount}
      onClick={() => void save()}>{saving ? '保存中' : '保存'}</Button>
  </div>;
}

export default function AdminProductsPage() {
  const [categoryFilter, setCategoryFilter] = useState('すべて');
  const [statusFilter, setStatusFilter] = useState('すべて');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [products, setProducts] = useState<ProductMaster[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setIsLoading(true);
        setErrorMessage(null);

        /**
         * 商品マスタ一覧をAPIから取得する。
         * MVPでは検索条件をAPIへ渡さず、画面側でカテゴリ・ステータスを絞り込む。
         */
        const response = await fetch('/api/admin/products');
        const data = (await response.json()) as ProductsResponse;

        if (!response.ok || !data.products) {
          setErrorMessage(formatApiError(response.status, data));
          setProducts([]);
          return;
        }

        setProducts(data.products);
      } catch (error) {
        console.error(error);
        setErrorMessage('商品一覧の取得中にエラーが発生しました。');
        setProducts([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchProducts();
  }, []);

  const filteredProducts = products.filter((product) => {
    if (categoryFilter !== 'すべて' && product.category !== categoryFilter) return false;
    if (statusFilter !== 'すべて' && product.status !== statusFilter) return false;
    return true;
  });

  const collator = new Intl.Collator('ja-JP', { numeric: true, sensitivity: 'base' });
  const categoryOrder: readonly string[] = productCategories;
  const rank = (category: string) => {
    const index = categoryOrder.indexOf(category);
    return index < 0 ? categoryOrder.length : index;
  };
  const sortedProducts = [...filteredProducts].sort((a, b) =>
    rank(a.category) - rank(b.category) ||
    collator.compare(a.category, b.category) ||
    collator.compare(a.name.normalize('NFKC'), b.name.normalize('NFKC')) ||
    String(a.id).localeCompare(String(b.id))
  );
  const visibleProducts = sortedProducts.slice(0, visibleCount);
  const hasMoreProducts = visibleCount < filteredProducts.length;

  return (
    <div>
      <PageHeader
        title="商品管理"
        description="商品マスタの登録・編集を行います"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/admin/product-images">
                <Images className="h-4 w-4 mr-2" />
                サムネイル一覧
              </Link>
            </Button>
            <Link href="/admin/products/catalog-import">
              <Button variant="outline">PDF一括登録</Button>
            </Link>
            <Link href="/admin/products/new">
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                新規商品登録
              </Button>
            </Link>
          </div>
        }
      />

      {errorMessage && (
        <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {errorMessage}
        </div>
      )}

      <SectionCard title="フィルター" className="mb-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">カテゴリ</p>
            <Select value={categoryFilter} onValueChange={(value) => {
              setCategoryFilter(value);
              setVisibleCount(PAGE_SIZE);
            }}>
              <SelectTrigger className="w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="すべて">すべて</SelectItem>
                {productCategories.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">ステータス</p>
            <Select value={statusFilter} onValueChange={(value) => {
              setStatusFilter(value);
              setVisibleCount(PAGE_SIZE);
            }}>
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="すべて">すべて</SelectItem>
                {productStatusOptions.map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </SectionCard>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>商品名</TableHead>
              <TableHead>カテゴリ</TableHead>
              <TableHead>説明</TableHead>
              <TableHead>対象の悩み</TableHead>
              <TableHead>価格</TableHead>
              <TableHead>在庫数</TableHead>
              <TableHead>商品URL</TableHead>
              <TableHead>ステータス</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={9} className="py-8 text-center text-sm text-muted-foreground">
                  商品一覧を読み込み中です...
                </TableCell>
              </TableRow>
            )}

            {!isLoading && filteredProducts.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="py-8 text-center text-sm text-muted-foreground">
                  商品が登録されていません。
                </TableCell>
              </TableRow>
            )}

            {!isLoading && visibleProducts.map((product, index) => (
              <Fragment key={product.id}>
              {(index === 0 || visibleProducts[index - 1].category !== product.category) && (
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableCell colSpan={9} className="font-semibold">
                    {product.category || '未分類'}（{sortedProducts.filter(p => p.category === product.category).length}件）
                  </TableCell>
                </TableRow>
              )}
              <TableRow>
                <TableCell className="font-medium">{product.name}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{product.category}</Badge>
                </TableCell>
                <TableCell className="max-w-[220px] truncate">{product.description || '-'}</TableCell>
                <TableCell className="max-w-[180px] truncate">{product.concerns || '-'}</TableCell>
                <TableCell>¥{product.price.toLocaleString()}</TableCell>
                <TableCell><InventoryEditor product={product} onSaved={(id, count) =>
                  setProducts(current => current.map(item => item.id === id ? { ...item, inventoryCount: count } : item))
                } /></TableCell>
                <TableCell>
                  {product.url ? (
                    <a
                      href={product.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline text-sm"
                    >
                      商品リンク
                    </a>
                  ) : (
                    <span className="text-sm text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={productStatusColors[product.status]}>
                    {product.status}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Link href={`/admin/products/${product.id}/edit`}>
                    <Button variant="outline" size="sm">
                      編集
                    </Button>
                  </Link>
                </TableCell>
              </TableRow>
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>

      {!isLoading && !errorMessage && filteredProducts.length > 0 && (
        <div className="mt-4 flex flex-col items-center gap-3">
          <p className="text-sm text-muted-foreground">
            {visibleProducts.length}件 / 全{filteredProducts.length}件を表示中
          </p>
          {hasMoreProducts && (
            <Button
              variant="outline"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              もっと見る
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
