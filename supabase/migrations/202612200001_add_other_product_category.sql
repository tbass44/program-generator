-- Extend product categories without changing existing records.
ALTER TYPE public.product_category ADD VALUE IF NOT EXISTS 'other';
