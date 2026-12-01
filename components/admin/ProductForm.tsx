'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { productCategories, productStatusOptions } from './products';
import type { ProductCategory, ProductMasterStatus } from './products';

export interface ProductFormValues {
  name: string;
  category: ProductCategory;
  description: string;
  concerns: string;
  reasonTemplate: string;
  price: string;
  inventoryCount: string;
  url: string;
  pdfUrl?: string;
  thumbnailUrl?: string;
  status: ProductMasterStatus;
}

interface ProductFormProps {
  values: ProductFormValues;
  onChange: (field: keyof ProductFormValues, value: string) => void;
  thumbnailFile?: File | null;
  onThumbnailFileChange?: (file: File | null) => void;
  fallbackThumbnail?: string;
  disabled?: boolean;
}

export function ProductForm({ values, onChange, thumbnailFile, onThumbnailFileChange, fallbackThumbnail, disabled }: ProductFormProps) {
  const [preview, setPreview] = useState('');
  const [imageError, setImageError] = useState('');
  useEffect(() => {
    if (!thumbnailFile) { setPreview(''); return; }
    const url = URL.createObjectURL(thumbnailFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnailFile]);
  const imageSrc = preview || values.thumbnailUrl || fallbackThumbnail;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">商品名</Label>
        <Input id="name" value={values.name} onChange={(e) => onChange('name', e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="category">カテゴリ</Label>
        <Select value={values.category} onValueChange={(value) => onChange('category', value)}>
          <SelectTrigger id="category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {productCategories.map((category) => (
              <SelectItem key={category} value={category}>
                {category}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">説明</Label>
        <Textarea
          id="description"
          className="min-h-[80px]"
          value={values.description}
          onChange={(e) => onChange('description', e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="concerns">対象の悩み</Label>
        <Input
          id="concerns"
          value={values.concerns}
          onChange={(e) => onChange('concerns', e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="reasonTemplate">提案理由テンプレート</Label>
        <Textarea
          id="reasonTemplate"
          className="min-h-[100px]"
          value={values.reasonTemplate}
          onChange={(e) => onChange('reasonTemplate', e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="price">価格</Label>
          <Input
            id="price"
            type="number"
            min="0"
            value={values.price}
            onChange={(e) => onChange('price', e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="inventoryCount">在庫数</Label>
          <Input
            id="inventoryCount"
            type="number"
            min="0"
            value={values.inventoryCount}
            onChange={(e) => onChange('inventoryCount', e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="status">ステータス</Label>
          <Select value={values.status} onValueChange={(value) => onChange('status', value)}>
            <SelectTrigger id="status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {productStatusOptions.map((status) => (
                <SelectItem key={status} value={status}>
                  {status}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="thumbnailUrl">商品サムネイル画像URL（任意）</Label>
        <Input id="thumbnailUrl" type="url" placeholder="https://.../product.jpg"
          value={values.thumbnailUrl ?? ''} onChange={(e) => onChange('thumbnailUrl', e.target.value)} />
        {onThumbnailFileChange && (
          <>
            <Label htmlFor="thumbnailFile">画像ファイルをアップロード</Label>
            <Input id="thumbnailFile" type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (!['image/jpeg','image/png','image/webp'].includes(file.type) || !file.size || file.size > 3 * 1024 * 1024) {
                  setImageError('JPEG・PNG・WebPの3MB以下の画像を選択してください');
                  return;
                }
                setImageError('');
                onThumbnailFileChange(file);
              }} />
            {imageError && <p role="alert" className="text-sm text-destructive">{imageError}</p>}
            {thumbnailFile && <div className="flex items-center gap-3 text-sm">
              <span>{thumbnailFile.name}</span>
              <button type="button" disabled={disabled} className="underline" onClick={() => onThumbnailFileChange(null)}>選択を取り消す</button>
            </div>}
            <p className="text-xs text-muted-foreground">JPEG・PNG・WebP、3MB以下。商品を保存すると画像も登録されます。ファイルを選択した場合はURLより優先されます。</p>
          </>
        )}
        {imageSrc && <img key={imageSrc} src={imageSrc} alt="商品サムネイルのプレビュー" className="h-40 w-40 rounded-md border object-contain" onError={event => { event.currentTarget.style.display = 'none'; }} />}
        <p className="text-xs text-muted-foreground">画像未登録時は既存のカタログ画像等を表示します。</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="url">商品URL</Label>
        <Input id="url" value={values.url} onChange={(e) => onChange('url', e.target.value)} />
      </div>
    </div>
  );
}
