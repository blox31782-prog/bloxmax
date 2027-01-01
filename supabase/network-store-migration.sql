-- BLOXIMAX network-services store conversion.
-- Safe to run on the existing Supabase project. Historical orders are preserved.
-- Existing Blox Fruits catalog rows are disabled, not deleted.
alter table public.orders
  alter column roblox_username drop not null;

alter table public.orders
  add column if not exists delivery_details text not null default '';

alter table public.products
  alter column category set default 'کانفیگ V2Ray';

update public.products
set active = false, available = false
where category in ('معمولی', 'نادر', 'افسانه‌ای', 'خدمات');
