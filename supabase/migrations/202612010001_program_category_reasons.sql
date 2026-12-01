alter table public.programs add column if not exists product_category_reasons jsonb not null default '{}'::jsonb;
