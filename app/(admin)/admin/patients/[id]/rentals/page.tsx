'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { ChevronLeft, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader, SectionCard } from '@/components/admin';

type PatientDetail = {
  id: string;
  name: string;
};

type RentalItem = {
  id: string;
  patientId: string;
  programId: string | null;
  productId: string | null;
  productName: string;
  productUrl: string;
  category: string;
  reason: string;
  status: 'レンタル希望' | 'レンタル中' | 'レンタル終了' | string;
  programSummary: string;
  programCreatedAt: string | null;
  rentalStartedAt: string;
  rentalDueAt: string | null;
  rentalReturnedAt: string | null;
  rentalUpdatedAt: string;
  createdAt: string;
  updatedAt: string;
};

type ProductMaster = {
  id: string;
  name: string;
  category: string;
  status: string;
};

type ProductsResponse = {
  products?: ProductMaster[];
  error?: string;
  detail?: unknown;
};

type RentalsResponse = {
  patient?: PatientDetail;
  rentals?: RentalItem[];
  error?: string;
  detail?: unknown;
};

type CreateRentalResponse = RentalsResponse;

type UpdateRentalResponse = {
  rental?: {
    id: string;
    patientId: string;
    status: string;
    reason: string;
    rentalStartedAt: string | null;
    rentalDueAt: string | null;
    rentalReturnedAt: string | null;
    updatedAt: string;
  };
  error?: string;
  detail?: unknown;
};

type DeleteRentalResponse = {
  deleted?: boolean;
  id?: string;
  error?: string;
  detail?: unknown;
};

type RentalEditForm = {
  productId: string;
  status: string;
  reason: string;
  rentalStartedAt: string;
  rentalDueAt: string;
  rentalReturnedAt: string;
};

type RentalCreateForm = RentalEditForm;

const rentalPageSize = 5;
const rentalStatuses = ['レンタル希望', 'レンタル中', 'レンタル終了'];

function buildApiErrorMessage(prefix: string, status: number, data: { error?: string; detail?: unknown }) {
  const detailText = data.detail ? ` / detail: ${String(data.detail)}` : '';
  const errorText = data.error ? ` / error: ${data.error}` : '';

  return `${prefix}（HTTP ${status}${errorText}${detailText}）`;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function getPatientIdFromParams(idParam: string | string[] | undefined, pathname: string) {
  const paramValue = Array.isArray(idParam) ? idParam[0] : idParam;

  if (paramValue && isUuid(paramValue)) {
    return paramValue;
  }

  const pathMatch = pathname.match(/\/admin\/patients\/([0-9a-f-]{36})\/rentals/i);
  const pathValue = pathMatch?.[1];

  if (pathValue && isUuid(pathValue)) {
    return pathValue;
  }

  return '';
}

function formatDate(value: string | null | undefined) {
  if (!value) return '未設定';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '未設定';
  return date.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' });
}

// データベースのUTC日時も、日付入力欄では日本時間の暦日に変換する。
function formatDateInputValue(date: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const getPart = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
}

function toDateInputValue(value: string | null | undefined) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return formatDateInputValue(date);
}

function getTodayDateInputValue() {
  return formatDateInputValue(new Date());
}

// 翌月に同日がなければ月末に合わせる（1/31 → 2/28または2/29）。
function addOneMonthToDateInputValue(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const original = new Date(Date.UTC(year, month - 1, day));
  if (
    original.getUTCFullYear() !== year ||
    original.getUTCMonth() + 1 !== month ||
    original.getUTCDate() !== day
  ) {
    return '';
  }
  const next = new Date(Date.UTC(year, month, 1));
  const nextYear = next.getUTCFullYear();
  const nextMonth = next.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

function withStatus<T extends RentalEditForm>(form: T, status: string): T {
  return {
    ...form,
    status,
    rentalReturnedAt: status === 'レンタル終了'
      ? form.rentalReturnedAt || getTodayDateInputValue()
      : '',
  };
}

function getInitialCreateForm(products: ProductMaster[]): RentalCreateForm {
  const rentalStartedAt = getTodayDateInputValue();

  return {
    productId: products[0]?.id ?? '',
    status: 'レンタル中',
    reason: '',
    rentalStartedAt,
    rentalDueAt: addOneMonthToDateInputValue(rentalStartedAt),
    rentalReturnedAt: '',
  };
}

function getStatusBadgeClass(status: string) {
  switch (status) {
    case 'レンタル希望':
      return 'bg-amber-600 text-white';
    case 'レンタル中':
      return 'bg-blue-600 text-white';
    case 'レンタル終了':
      return 'bg-slate-600 text-white';
    default:
      return 'bg-muted text-muted-foreground';
  }
}

export default function AdminPatientRentalsPage() {
  const params = useParams();
  const pathname = usePathname();
  const patientId = getPatientIdFromParams(params.id, pathname);

  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [rentals, setRentals] = useState<RentalItem[]>([]);
  const [products, setProducts] = useState<ProductMaster[]>([]);
  const [rentalPage, setRentalPage] = useState(1);
  const [editingRentalId, setEditingRentalId] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState<RentalCreateForm>(getInitialCreateForm([]));
  const [editForm, setEditForm] = useState<RentalEditForm>({
    productId: '',
    status: 'レンタル中',
    reason: '',
    rentalStartedAt: getTodayDateInputValue(),
    rentalDueAt: addOneMonthToDateInputValue(getTodayDateInputValue()),
    rentalReturnedAt: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingRentalId, setDeletingRentalId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const activeProducts = useMemo(
    () => products.filter((product) => product.status === '有効'),
    [products]
  );

  const rentalTotalPages = Math.max(1, Math.ceil(rentals.length / rentalPageSize));

  const currentRentals = useMemo(() => {
    const start = (rentalPage - 1) * rentalPageSize;
    return rentals.slice(start, start + rentalPageSize);
  }, [rentals, rentalPage]);

  useEffect(() => {
    if (rentalPage > rentalTotalPages) {
      setRentalPage(rentalTotalPages);
    }
  }, [rentalPage, rentalTotalPages]);

  useEffect(() => {
    if (!createForm.productId && activeProducts.length > 0) {
      setCreateForm((current) => ({ ...current, productId: activeProducts[0].id }));
    }
  }, [activeProducts, createForm.productId]);

  const refreshRentals = async () => {
    if (!patientId) {
      setErrorMessage('患者IDを取得できませんでした。患者詳細画面から開き直してください。');
      return false;
    }

    const response = await fetch(`/api/admin/patients/${patientId}/rentals`, {
      cache: 'no-store',
    });
    const data = (await response.json()) as RentalsResponse;

    if (!response.ok || !data.rentals || !data.patient) {
      setErrorMessage(buildApiErrorMessage('レンタル履歴を取得できませんでした', response.status, data));
      return false;
    }

    setPatient(data.patient);
    setRentals(data.rentals);
    return true;
  };

  const fetchProducts = async () => {
    const response = await fetch('/api/admin/products', { cache: 'no-store' });
    const data = (await response.json()) as ProductsResponse;

    if (!response.ok || !data.products) {
      setErrorMessage(buildApiErrorMessage('商品マスタを取得できませんでした', response.status, data));
      setProducts([]);
      return false;
    }

    setProducts(data.products);
    setCreateForm((current) => ({
      ...current,
      productId: current.productId || data.products?.find((product) => product.status === '有効')?.id || '',
    }));
    return true;
  };

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setIsLoading(true);
        setErrorMessage(null);
        await Promise.all([refreshRentals(), fetchProducts()]);
      } catch (error) {
        console.error(error);
        setErrorMessage(`レンタル履歴の取得中にエラーが発生しました。${String(error)}`);
      } finally {
        setIsLoading(false);
      }
    };

    fetchInitialData();
  }, [patientId]);

  const handleCreateRentalStartedAtChange = (value: string) => {
    setCreateForm((current) => ({
      ...current,
      rentalStartedAt: value,
      rentalDueAt: addOneMonthToDateInputValue(value),
    }));
  };

  const handleCreateRental = async () => {
    if (!patientId) {
      setErrorMessage('患者IDを取得できませんでした。患者詳細画面から開き直してください。');
      return;
    }

    if (!createForm.productId) {
      setErrorMessage('レンタル商品を選択してください。');
      return;
    }

    try {
      setIsCreating(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      const response = await fetch(`/api/admin/patients/${patientId}/rentals`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(createForm),
      });

      const data = (await response.json()) as CreateRentalResponse;

      if (!response.ok || !data.rentals || !data.patient) {
        setErrorMessage(buildApiErrorMessage('レンタル履歴を追加できませんでした', response.status, data));
        return;
      }

      setPatient(data.patient);
      setRentals(data.rentals);
      setRentalPage(1);
      setCreateForm(getInitialCreateForm(activeProducts));
      setSuccessMessage('レンタル履歴を追加しました。');
    } catch (error) {
      console.error(error);
      setErrorMessage(`レンタル履歴の追加中にエラーが発生しました。${String(error)}`);
    } finally {
      setIsCreating(false);
    }
  };

  const handleEditRental = (rental: RentalItem) => {
    setEditingRentalId(rental.id);
    setEditForm({
      productId: rental.productId ?? '',
      status: rental.status || 'レンタル中',
      reason: rental.reason || '',
      rentalStartedAt: toDateInputValue(rental.rentalStartedAt) || getTodayDateInputValue(),
      rentalDueAt: toDateInputValue(rental.rentalDueAt),
      rentalReturnedAt: toDateInputValue(rental.rentalReturnedAt),
    });
    setErrorMessage(null);
    setSuccessMessage('レンタル履歴を編集中です。内容を修正して「保存」を押してください。');
  };

  const handleCancelEdit = () => {
    const rentalStartedAt = getTodayDateInputValue();
    setEditingRentalId(null);
    setEditForm({
      productId: '',
      status: 'レンタル中',
      reason: '',
      rentalStartedAt,
      rentalDueAt: addOneMonthToDateInputValue(rentalStartedAt),
      rentalReturnedAt: '',
    });
    setSuccessMessage(null);
  };

  const handleUpdateRental = async (rental: RentalItem) => {
    if (!patientId) {
      setErrorMessage('患者IDを取得できませんでした。患者詳細画面から開き直してください。');
      return;
    }

    try {
      setIsSaving(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      const response = await fetch(`/api/admin/patients/${patientId}/rentals/${rental.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...(editForm.productId !== (rental.productId ?? '') ? { productId: editForm.productId } : {}),
          status: editForm.status,
          reason: editForm.reason,
          rentalStartedAt: editForm.rentalStartedAt,
          rentalDueAt: editForm.rentalDueAt,
          rentalReturnedAt: editForm.rentalReturnedAt,
        }),
      });

      const data = (await response.json()) as UpdateRentalResponse;

      if (!response.ok || !data.rental) {
        setErrorMessage(buildApiErrorMessage('レンタル履歴を更新できませんでした', response.status, data));
        return;
      }

      const refreshed = await refreshRentals();
      if (!refreshed) {
        return;
      }

      setEditingRentalId(null);
      setSuccessMessage('レンタル履歴を更新しました。');
    } catch (error) {
      console.error(error);
      setErrorMessage(`レンタル履歴の更新中にエラーが発生しました。${String(error)}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteRental = async (rental: RentalItem) => {
    if (!patientId) {
      setErrorMessage('患者IDを取得できませんでした。患者詳細画面から開き直してください。');
      return;
    }

    const confirmed = window.confirm(
      `レンタル履歴「${rental.productName}」を削除します。\nこの操作は元に戻せません。削除してもよろしいですか？`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingRentalId(rental.id);
      setErrorMessage(null);
      setSuccessMessage(null);

      const response = await fetch(`/api/admin/patients/${patientId}/rentals/${rental.id}`, {
        method: 'DELETE',
      });

      const data = (await response.json()) as DeleteRentalResponse;

      if (!response.ok || !data.deleted) {
        setErrorMessage(buildApiErrorMessage('レンタル履歴を削除できませんでした', response.status, data));
        return;
      }

      setRentals((current) => current.filter((item) => item.id !== rental.id));
      if (editingRentalId === rental.id) {
        handleCancelEdit();
      }
      setSuccessMessage('レンタル履歴を削除しました。');
    } catch (error) {
      console.error(error);
      setErrorMessage(`レンタル履歴の削除中にエラーが発生しました。${String(error)}`);
    } finally {
      setDeletingRentalId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="レンタル履歴管理"
        description={patient ? `${patient.name}さんのレンタル履歴を確認・更新します` : 'レンタル履歴を確認・更新します'}
        backHref={patientId ? `/admin/patients/${patientId}` : '/admin/patients'}
      />

      {errorMessage && (
        <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive whitespace-pre-wrap">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {successMessage}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
          読み込み中です...
        </div>
      ) : (
        <div className="space-y-6">
          <SectionCard
            title="レンタル記録を追加"
            description="商品マスタから選択して、患者さんのレンタル履歴を追加します"
          >
            {activeProducts.length === 0 ? (
              <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
                有効な商品マスタがありません。先に商品マスタでレンタル対象の商品を有効にしてください。
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-4">
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-sm font-medium" htmlFor="create-rental-product">
                      レンタル商品
                    </label>
                    <select
                      id="create-rental-product"
                      value={createForm.productId}
                      onChange={(event) =>
                        setCreateForm((current) => ({ ...current, productId: event.target.value }))
                      }
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      {activeProducts.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name} / {product.category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="create-rental-status">
                      ステータス
                    </label>
                    <select
                      id="create-rental-status"
                      value={createForm.status}
                      onChange={(event) =>
                        setCreateForm((current) => withStatus(current, event.target.value))
                      }
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      {rentalStatuses.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="create-rental-started-at">
                      レンタル開始日
                    </label>
                    <input
                      id="create-rental-started-at"
                      type="date"
                      value={createForm.rentalStartedAt}
                      onChange={(event) => handleCreateRentalStartedAtChange(event.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium" htmlFor="create-rental-due-at">返却予定日</label>
                    <input
                      id="create-rental-due-at"
                      type="date"
                      value={createForm.rentalDueAt}
                      onChange={(event) => setCreateForm((current) => ({ ...current, rentalDueAt: event.target.value }))}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                      初期値は開始日の1カ月後です。実際の返却日は別に登録します。
                    </p>
                  </div>

                  {createForm.status === 'レンタル終了' && (
                    <div className="space-y-2">
                      <label className="text-sm font-medium" htmlFor="create-rental-returned-at">実返却日</label>
                      <input
                        id="create-rental-returned-at"
                        type="date"
                        value={createForm.rentalReturnedAt}
                        onChange={(event) => setCreateForm((current) => ({ ...current, rentalReturnedAt: event.target.value }))}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      />
                    </div>
                  )}

                  <div className="space-y-2 md:col-span-3">
                    <label className="text-sm font-medium" htmlFor="create-rental-reason">
                      メモ
                    </label>
                    <textarea
                      id="create-rental-reason"
                      value={createForm.reason}
                      onChange={(event) =>
                        setCreateForm((current) => ({ ...current, reason: event.target.value }))
                      }
                      className="flex min-h-[88px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      placeholder="例：ヘルスウェーブを2週間レンタル、次回来院時に使用感を確認"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="button" disabled={isCreating} onClick={handleCreateRental}>
                    <Plus className="mr-2 h-4 w-4" />
                    {isCreating ? '追加中...' : 'レンタル履歴を追加'}
                  </Button>
                </div>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="レンタル履歴"
            description={`登録済みのレンタル履歴：${rentals.length}件`}
          >
            {rentals.length === 0 ? (
              <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
                レンタル履歴はまだありません。
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-3">
                  {currentRentals.map((rental) => {
                    const isEditing = editingRentalId === rental.id;

                    return (
                      <div key={rental.id} className="rounded-lg border p-4">
                        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium">{rental.productName}</p>
                              <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                {rental.category}
                              </span>
                              <span className={`rounded-full px-2 py-0.5 text-xs ${getStatusBadgeClass(rental.status)}`}>
                                {rental.status}
                              </span>
                              {isEditing && (
                                <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs text-white">
                                  編集中
                                </span>
                              )}
                            </div>

                            <p className="mt-2 text-sm text-muted-foreground">
                              開始日: {formatDate(rental.rentalStartedAt)} / 返却予定日: {formatDate(rental.rentalDueAt)} / 実返却日: {rental.status === 'レンタル終了' ? formatDate(rental.rentalReturnedAt) : '未返却'} / 最終更新: {formatDate(rental.rentalUpdatedAt)}
                            </p>

                            {rental.programSummary && (
                              <p className="mt-2 text-sm text-muted-foreground">
                                関連プログラム: {rental.programSummary}
                              </p>
                            )}

                            {isEditing ? (
                              <div className="mt-4 space-y-4">
                                <div className="space-y-2">
                                  <label className="text-sm font-medium" htmlFor={`edit-rental-product-${rental.id}`}>レンタル商品</label>
                                  <select id={`edit-rental-product-${rental.id}`} value={editForm.productId} disabled={isSaving}
                                    onChange={(event) => setEditForm((current) => ({ ...current, productId: event.target.value }))}
                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                                    <option value="" disabled>商品を選択してください</option>
                                    {rental.productId && !activeProducts.some((product) => product.id === rental.productId) && (
                                      <option value={rental.productId}>{rental.productName}（現在の商品）</option>
                                    )}
                                    {activeProducts.map((product) => (
                                      <option key={product.id} value={product.id}>{product.name} / {product.category}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="grid gap-4 md:grid-cols-3">
                                  <div className="space-y-2">
                                    <label className="text-sm font-medium" htmlFor={`rental-status-${rental.id}`}>
                                      ステータス
                                    </label>
                                    <select
                                      id={`rental-status-${rental.id}`}
                                      value={editForm.status}
                                      onChange={(event) =>
                                        setEditForm((current) => withStatus(current, event.target.value))
                                      }
                                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    >
                                      {rentalStatuses.map((status) => (
                                        <option key={status} value={status}>
                                          {status}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-sm font-medium" htmlFor={`rental-started-at-${rental.id}`}>
                                      レンタル開始日
                                    </label>
                                    <input
                                      id={`rental-started-at-${rental.id}`}
                                      type="date"
                                      value={editForm.rentalStartedAt}
                                      onChange={(event) =>
                                        setEditForm((current) => ({
                                          ...current,
                                          rentalStartedAt: event.target.value,
                                        }))
                                      }
                                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-sm font-medium" htmlFor="edit-rental-due-at">返却予定日</label>
                                    <input
                                      id="edit-rental-due-at"
                                      type="date"
                                      value={editForm.rentalDueAt}
                                      onChange={(event) => setEditForm((current) => ({ ...current, rentalDueAt: event.target.value }))}
                                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    />
                                  </div>

                                  {editForm.status === 'レンタル終了' && (
                                    <div className="space-y-2">
                                      <label className="text-sm font-medium" htmlFor="edit-rental-returned-at">実返却日</label>
                                      <input
                                        id="edit-rental-returned-at"
                                        type="date"
                                        value={editForm.rentalReturnedAt}
                                        onChange={(event) => setEditForm((current) => ({ ...current, rentalReturnedAt: event.target.value }))}
                                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                      />
                                    </div>
                                  )}
                                </div>

                                <div className="space-y-2">
                                  <label className="text-sm font-medium" htmlFor={`rental-reason-${rental.id}`}>
                                    メモ・提案理由
                                  </label>
                                  <textarea
                                    id={`rental-reason-${rental.id}`}
                                    value={editForm.reason}
                                    onChange={(event) =>
                                      setEditForm((current) => ({ ...current, reason: event.target.value }))
                                    }
                                    className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    placeholder="例：次回来院時に返却予定、使用感を確認"
                                  />
                                </div>
                              </div>
                            ) : (
                              rental.reason && (
                                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                                  {rental.reason}
                                </p>
                              )
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2 md:justify-end">
                            {isEditing ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isSaving}
                                  onClick={() => handleUpdateRental(rental)}
                                >
                                  <Save className="mr-2 h-4 w-4" />
                                  {isSaving ? '保存中...' : '保存'}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isSaving}
                                  onClick={handleCancelEdit}
                                >
                                  <X className="mr-2 h-4 w-4" />
                                  キャンセル
                                </Button>
                              </>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isSaving || deletingRentalId === rental.id}
                                onClick={() => handleEditRental(rental)}
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                編集
                              </Button>
                            )}

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isSaving || deletingRentalId === rental.id}
                              onClick={() => handleDeleteRental(rental)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              {deletingRentalId === rental.id ? '削除中...' : '削除'}
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-3 border-t pt-4 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
                  <p>
                    {rentalPage} / {rentalTotalPages} ページ
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={rentalPage <= 1}
                      onClick={() => setRentalPage((current) => Math.max(1, current - 1))}
                    >
                      前へ
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={rentalPage >= rentalTotalPages}
                      onClick={() =>
                        setRentalPage((current) => Math.min(rentalTotalPages, current + 1))
                      }
                    >
                      次へ
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      <div className="mt-6">
        <Link href={patientId ? `/admin/patients/${patientId}` : '/admin/patients'}>
          <Button type="button" variant="outline">
            <ChevronLeft className="mr-2 h-4 w-4" />
            患者詳細へ戻る
          </Button>
        </Link>
      </div>
    </div>
  );
}
