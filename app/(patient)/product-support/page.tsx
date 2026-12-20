'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import PatientProductCatalog from './catalog';
import liff from '@line/liff';
import { redirectToLineEntry, retryLineLogin } from '@/lib/patient-line-navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SectionHeader } from '@/components/patient';
import {
  Apple,
  ChevronRight,
  Dumbbell,
  Moon,
  ShoppingBag,
  RefreshCw,
  Sparkles,
  Star,
} from 'lucide-react';

type Tab = 'recommended' | 'purchase_requested' | 'all' | 'catalog';

type ProductSupportProduct = {
  id: string;
  name: string;
  category: string;
  description: string | null;
  price: number | null;
  inventory_count: number | null;
  product_url: string | null;
  thumbnail_url: string | null;
  thumbnail_pdf_url: string | null;
  status: string;
};

type ProductSupportProgram = {
  id: string;
  summary: string | null;
  created_at: string;
};

type ProductSupportItem = {
  id: string;
  patient_id: string;
  program_id: string | null;
  product_id: string | null;
  category: string | null;
  reason: string | null;
  usage_guidance: string | null;
  status: string;
  purchase_request_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  product: ProductSupportProduct | null;
  program: ProductSupportProgram | null;
};

type ProductSupportResponse = {
  patient?: {
    id: string;
    name: string;
  };
  productSupport?: ProductSupportItem[];
  categoryOrder?: CategoryKey[];
  categoryReasons?: Record<string, string>;
  debug?: {
    patientId?: string;
    patientName?: string;
    recommendationsCount?: number;
    recommendedCount?: number;
    purchaseRequestedCount?: number;
  };
  error?: string;
  detail?: unknown;
};

type CategoryKey = 'physical_sleep' | 'nutrition' | 'exercise' | 'skincare' | 'other';
const defaultCategoryOrder: CategoryKey[] = ['physical_sleep', 'exercise', 'nutrition', 'skincare', 'other'];

const categoryMeta: Record<
  CategoryKey,
  {
    label: string;
    icon: typeof Moon;
    iconClassName: string;
    iconWrapClassName: string;
  }
> = {
  physical_sleep: {
    label: '物理療法（睡眠）',
    icon: Moon,
    iconClassName: 'text-blue-700',
    iconWrapClassName: 'bg-blue-100',
  },
  nutrition: {
    label: '栄養療法',
    icon: Apple,
    iconClassName: 'text-green-700',
    iconWrapClassName: 'bg-green-100',
  },
  exercise: {
    label: '運動療法',
    icon: Dumbbell,
    iconClassName: 'text-amber-700',
    iconWrapClassName: 'bg-amber-100',
  },
  skincare: {
    label: 'スキンケア',
    icon: Sparkles,
    iconClassName: 'text-pink-700',
    iconWrapClassName: 'bg-pink-100',
  },
  other: {
    label: 'その他',
    icon: ShoppingBag,
    iconClassName: 'text-gray-700',
    iconWrapClassName: 'bg-gray-100',
  },
};





function getCategoryMeta(value: string | null | undefined) {
  if (value && value in categoryMeta) {
    return categoryMeta[value as CategoryKey];
  }

  return {
    label: '商品サポート',
    icon: Sparkles,
    iconClassName: 'text-gray-700',
    iconWrapClassName: 'bg-gray-100',
  };
}

function getStatusLabel(status: string) {
  const labels: Record<string, string> = {
    recommended: '提案中',
    purchase_requested: '購入希望',
  };

  return labels[status] ?? status;
}

function getStatusClassName(status: string) {
  switch (status) {
    case 'purchase_requested':
      return 'bg-teal-600';
    case 'recommended':
      return 'bg-amber-600';
    default:
      return 'bg-gray-500';
  }
}

function formatDate(value: string | null | undefined) {
  if (!value) {
    return '未設定';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString('ja-JP');
}

function formatPrice(value: number | null | undefined) {
  if (typeof value !== 'number') {
    return '価格未設定';
  }

  return `${value.toLocaleString('ja-JP')}円`;
}

function formatDetail(detail: unknown) {
  if (!detail) {
    return '';
  }

  if (typeof detail === 'string') {
    return detail;
  }

  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}

function shouldRetryLineLogin(message: string) {
  const lower = message.toLowerCase();

  return (
    lower.includes('access token revoked') ||
    lower.includes('failed to verify line id token') ||
    lower.includes('invalid token') ||
    lower.includes('expired')
  );
}



function ProductSupportCard({
  item,
  onPurchaseRequest,
  onCancelPurchaseRequest,
  isRequestingPurchase,
  isAnyPurchasePending,
  purchaseError,
  categoryReason,
}: {
  item: ProductSupportItem;
  onPurchaseRequest: (item: ProductSupportItem) => void;
  onCancelPurchaseRequest: (item: ProductSupportItem) => void;
  isRequestingPurchase: boolean;
  isAnyPurchasePending: boolean;
  purchaseError: string | null;
  categoryReason?: string;
}) {
  const category = item.product?.category ?? item.category;
  const meta = getCategoryMeta(category);
  const Icon = meta.icon;
  const thumbImage = item.product?.thumbnail_url;
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = thumbImage && /^https:\/\//i.test(thumbImage)
    ? thumbImage
    : item.product?.id ? `/product-thumbnails/${item.product.id}.webp` : null;
  const productName = item.product?.name ?? '商品名未設定';
  const reason = categoryReason ? (item.product?.description || '') : (item.reason || item.product?.description || '');

  return (
    <Card className="border-gray-200 hover:shadow-sm transition-shadow">
      <CardContent className="p-4">
        <Link href={`/product-support/${item.id}`} className="block">
          <div className="flex items-start gap-3">
            <div className="h-20 w-16 shrink-0 overflow-hidden rounded-md border bg-gray-50">
              {imageUrl && !imageFailed ? (
                <img src={imageUrl} alt={productName} loading="lazy"
                  onError={() => setImageFailed(true)}
                  className="h-full w-full object-contain" />
              ) : (
                <div className={`flex h-full w-full items-center justify-center ${meta.iconWrapClassName}`}>
                  <Icon className={`h-6 w-6 ${meta.iconClassName}`} />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-start justify-between gap-3">
                <p className="text-xs text-gray-500">{meta.label}</p>
                <Badge className={`text-xs ${getStatusClassName(item.status)}`}>
                  {getStatusLabel(item.status)}
                </Badge>
              </div>
              <p className="font-medium text-gray-900">{productName}</p>
              {reason && <p className="mt-1 line-clamp-2 text-xs text-gray-600">{reason}</p>}
              {item.usage_guidance && (
                <p className="mt-2 text-xs font-medium text-teal-700">数量・期間の目安：{item.usage_guidance}</p>
              )}

              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-gray-500">
                <span>{formatDate(item.updated_at)}</span>
                <span className="font-medium text-gray-700">
                  {formatPrice(item.product?.price)}
                </span>
              </div>

              <div className="mt-3 flex justify-end text-xs font-medium text-teal-600">
                <span className="inline-flex items-center gap-0.5">
                  詳細を見る
                  <ChevronRight className="h-3 w-3" />
                </span>
              </div>
            </div>
          </div>
        </Link>
        {item.status === 'recommended' && item.product && (
          <div className="mt-3 border-t border-gray-100 pt-3">
            <Button type="button" size="sm" className="w-full"
              disabled={isAnyPurchasePending}
              onClick={() => onPurchaseRequest(item)}>
              <ShoppingBag className="mr-2 h-4 w-4" />
              {isRequestingPurchase ? '送信中...' : '購入を希望する'}
            </Button>
            {purchaseError && <p className="mt-2 text-xs text-red-600" role="alert">{purchaseError}</p>}
          </div>
        )}
        {item.status === 'purchase_requested' && (
          <div className="mt-3 space-y-2 border-t border-gray-100 pt-3">
            <p className="text-xs font-medium text-teal-700">購入希望を受付済み（決済・注文確定ではありません）</p>
            {item.purchase_request_reviewed_at ? (
              <p className="text-xs text-teal-800">
                院で購入希望を確認しました（{formatDate(item.purchase_request_reviewed_at)}）。
                注文や商品の確保が完了した意味ではありません。
              </p>
            ) : (
              <p className="text-xs text-gray-600">現在、院での確認待ちです。</p>
            )}
            <Button type="button" size="sm" variant="outline" className="w-full"
              disabled={isAnyPurchasePending}
              onClick={() => onCancelPurchaseRequest(item)}>
              {isRequestingPurchase ? '取り消し中...' : '購入希望を取り消す'}
            </Button>
            {purchaseError && <p className="text-xs text-red-600" role="alert">{purchaseError}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ProductSupportPage() {
  const [activeTab, setActiveTab] = useState<Tab>('recommended');
  const [patientName, setPatientName] = useState<string | null>(null);
  const [items, setItems] = useState<ProductSupportItem[]>([]);
  const [categoryOrder, setCategoryOrder] = useState<CategoryKey[]>(defaultCategoryOrder);
  const [categoryReasons, setCategoryReasons] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState('LINE認証を確認しています...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requestingPurchaseId, setRequestingPurchaseId] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<{ id: string; message: string } | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const handlePurchaseRequest = async (item: ProductSupportItem) => {
    if (item.status !== 'recommended' || !item.product || requestingPurchaseId !== null) return;
    if (!window.confirm('この商品の購入を希望しますか？\n※決済や注文確定は行われません。')) return;

    try {
      setRequestingPurchaseId(item.id);
      setPurchaseError(null);
      const idToken = liff.getIDToken();
      if (!idToken) {
        retryLineLogin();
        return;
      }

      const response = await fetch(`/api/patient/product-support/${item.id}/purchase-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        cache: 'no-store',
      });
      const data = (await response.json()) as {
        requested?: boolean;
        item?: { status: string; updated_at: string };
        error?: string;
      };
      if (!response.ok || !data.requested || !data.item) {
        setPurchaseError({ id: item.id, message: '購入希望を送信できませんでした。もう一度お試しください。' });
        return;
      }

      setItems((current) => current.map((entry) => entry.id === item.id
        ? { ...entry, status: data.item!.status, purchase_request_reviewed_at: null, updated_at: data.item!.updated_at }
        : entry));
    } catch (error) {
      console.error(error);
      setPurchaseError({ id: item.id, message: '通信エラーが発生しました。再度お試しください。' });
    } finally {
      setRequestingPurchaseId(null);
    }
  };

  const handleCancelPurchaseRequest = async (item: ProductSupportItem) => {
    if (item.status !== 'purchase_requested' || requestingPurchaseId !== null) return;
    if (!window.confirm('この商品の購入希望を取り消しますか？')) return;

    try {
      setRequestingPurchaseId(item.id);
      setPurchaseError(null);
      const idToken = liff.getIDToken();
      if (!idToken) {
        retryLineLogin();
        return;
      }
      const response = await fetch(`/api/patient/product-support/${item.id}/purchase-request/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        cache: 'no-store',
      });
      const data = (await response.json()) as {
        cancelled?: boolean;
        item?: { status: string; updated_at: string };
        error?: string;
      };
      if (!response.ok || !data.cancelled || !data.item) {
        setPurchaseError({ id: item.id, message: response.status === 409
          ? '現在の状態では取り消せません。院へお問い合わせください。'
          : '購入希望を取り消せませんでした。もう一度お試しください。' });
        return;
      }
      setItems((current) => current.map((entry) => entry.id === item.id
        ? { ...entry, status: data.item!.status, purchase_request_reviewed_at: null, updated_at: data.item!.updated_at }
        : entry));
    } catch (error) {
      console.error(error);
      setPurchaseError({ id: item.id, message: '通信エラーが発生しました。再度お試しください。' });
    } finally {
      setRequestingPurchaseId(null);
    }
  };

  const recommendedItems = useMemo(
    () => items.filter((item) => item.status === 'recommended'),
    [items]
  );
  const purchaseRequestedItems = useMemo(
    () => items.filter((item) => item.status === 'purchase_requested'),
    [items]
  );

  const visibleItems = useMemo(() => {
    if (activeTab === 'recommended') {
      return recommendedItems;
    }

    if (activeTab === 'purchase_requested') {
      return purchaseRequestedItems;
    }

    if (activeTab === 'catalog') return [];
    return items;
  }, [activeTab, items, purchaseRequestedItems, recommendedItems]);

  const categorizedItems = useMemo(() => categoryOrder.map((category) => ({
    category,
    items: visibleItems.filter((item) => (item.product?.category ?? item.category) === category),
  })).filter((section) => section.items.length > 0), [visibleItems, categoryOrder]);

  const tabs: { key: Tab; label: string; icon: typeof ShoppingBag; count?: number }[] = [
    { key: 'recommended', label: '提案中', icon: Star, count: recommendedItems.length },
    {
      key: 'purchase_requested',
      label: '購入希望',
      icon: ShoppingBag,
      count: purchaseRequestedItems.length,
    },
    { key: 'all', label: '全提案', icon: Sparkles, count: items.length },
    { key: 'catalog', label: '全商品', icon: ShoppingBag },
  ];

  useEffect(() => {
    const fetchProductSupport = async () => {
      try {
        setIsLoading(true);
        setErrorMessage(null);
        setStatusMessage('LINE認証を確認しています...');

        const liffId = process.env.NEXT_PUBLIC_LIFF_ID;

        if (!liffId) {
          setErrorMessage('NEXT_PUBLIC_LIFF_ID が設定されていません。');
          return;
        }

        await liff.init({ liffId });

        if (!liff.isLoggedIn()) {
          redirectToLineEntry();
          return;
        }

        const idToken = liff.getIDToken();

        if (!idToken) {
          retryLineLogin();
          return;
        }

        setStatusMessage('商品サポート情報を取得しています...');

        const response = await fetch('/api/patient/product-support', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ idToken }),
          cache: 'no-store',
        });

        const data = (await response.json()) as ProductSupportResponse;

        if (!response.ok) {
          const detail = formatDetail(data.detail);

          if (shouldRetryLineLogin(`${data.error ?? ''} ${detail}`)) {
            retryLineLogin();
            return;
          }

          if (data.error === 'Patient not linked') {
            setErrorMessage('このLINEアカウントはまだ患者データと連携されていません。');
          } else {
            setErrorMessage(
              `商品サポート情報を取得できませんでした。${detail ? ` ${detail}` : ''}`
            );
          }

          return;
        }

        setPatientName(data.patient?.name ?? data.debug?.patientName ?? null);
        setItems(data.productSupport ?? []);
        setCategoryReasons(data.categoryReasons ?? {});
        const savedOrder = (data.categoryOrder ?? []).filter(key => defaultCategoryOrder.includes(key));
        setCategoryOrder(Array.from(new Set([...savedOrder, ...defaultCategoryOrder])));
        setStatusMessage('商品サポート情報を取得しました。');
      } catch (error) {
        console.error(error);
        const message = error instanceof Error ? error.message : String(error);

        if (shouldRetryLineLogin(message)) {
          retryLineLogin();
          return;
        }

        setErrorMessage(
          `商品サポート情報の取得中にエラーが発生しました。${message ? ` ${message}` : ''}`
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchProductSupport();
  }, [refreshVersion]);

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <header className="mb-6">
        <Link href="/dashboard" className="mb-3 inline-block text-sm text-teal-600">
          ダッシュボードへ戻る
        </Link>
        <h1 className="text-xl font-bold text-gray-900">商品サポート</h1>
        <p className="text-sm text-gray-500">
          {patientName ? `${patientName}さんへの商品提案` : 'あなたに合った商品とサポート'}
        </p>
        <Button type="button" size="sm" variant="outline" className="mt-3"
          disabled={isLoading || requestingPurchaseId !== null}
          onClick={() => { setPurchaseError(null); setRefreshVersion((current) => current + 1); }}>
          <RefreshCw className="mr-2 h-4 w-4" />
          {isLoading ? '確認中...' : '最新の状況を確認'}
        </Button>
        {isLoading && <p className="mt-2 text-xs text-gray-400">{statusMessage}</p>}
        {errorMessage && <p className="mt-2 text-xs text-red-500">{errorMessage}</p>}
      </header>

      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              activeTab === tab.key ? 'bg-teal-600 text-white' : 'bg-gray-100 text-gray-600'
            }`}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
            {tab.count !== undefined && <span className="text-xs opacity-80">{tab.count}</span>}
          </button>
        ))}
      </div>

      {activeTab === 'catalog' && !isLoading && !errorMessage && <PatientProductCatalog refreshVersion={refreshVersion} />}

      {activeTab !== 'catalog' && !isLoading && !errorMessage && items.length === 0 && (
        <div className="rounded-lg border bg-white p-4 text-sm text-gray-500">
          現在表示できる商品提案はありません。
        </div>
      )}

      {activeTab !== 'catalog' && !isLoading && !errorMessage && items.length > 0 && visibleItems.length === 0 && (
        <div className="rounded-lg border bg-white p-4 text-sm text-gray-500">
          この分類の商品提案はまだありません。
        </div>
      )}

      {activeTab !== 'catalog' && visibleItems.length > 0 && (
        <div className="space-y-3">
          <SectionHeader
            title={
              activeTab === 'recommended'
                ? '提案中の商品'
                : activeTab === 'purchase_requested'
                  ? '購入希望の商品'
                  : 'すべての商品提案'
            }
          />
          {categorizedItems.map(({ category, items: categoryItems }) => {
            const meta = categoryMeta[category];
            const CategoryIcon = meta.icon;
            return (
              <section key={category} className="space-y-2" aria-label={meta.label}>
                <div className="flex items-center gap-2 border-b pb-2 pt-3">
                  <div className={`rounded-lg p-2 ${meta.iconWrapClassName}`}>
                    <CategoryIcon className={`h-4 w-4 ${meta.iconClassName}`} />
                  </div>
                  <h2 className="font-semibold text-gray-900">{meta.label}</h2>
                  <span className="ml-auto text-xs text-gray-500">{categoryItems.length}商品</span>
                </div>
                {categoryReasons[category] && <p className="whitespace-pre-wrap rounded-lg bg-teal-50 p-3 text-sm text-gray-700">{categoryReasons[category]}</p>}
                {categoryItems.map((item) => (
                  <ProductSupportCard
                    key={item.id}
                    item={item}
                    categoryReason={categoryReasons[category]}
                    onPurchaseRequest={handlePurchaseRequest}
                    onCancelPurchaseRequest={handleCancelPurchaseRequest}
                    isRequestingPurchase={requestingPurchaseId === item.id}
                    isAnyPurchasePending={requestingPurchaseId !== null}
                    purchaseError={purchaseError?.id === item.id ? purchaseError.message : null}
                  />
                ))}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
