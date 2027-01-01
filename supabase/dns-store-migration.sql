-- BLOXIMAX DNS service management: apply after the base schema in supabase/schema.sql.
create table if not exists public.dns_services (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  order_id text references public.orders(id) on delete set null,
  plan_name text not null default 'DNS اختصاصی',
  primary_dns text not null,
  secondary_dns text not null default '',
  status text not null default 'active'
    check (status in ('pending','active','suspended','expired')),
  expires_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dns_services_customer_created_idx
  on public.dns_services(customer_id, created_at desc);

create table if not exists public.dns_ip_registrations (
  customer_id uuid primary key references auth.users(id) on delete cascade,
  ip_address text not null,
  updated_at timestamptz not null default now()
);

alter table public.dns_services enable row level security;
alter table public.dns_ip_registrations enable row level security;

drop policy if exists "dns services customer read" on public.dns_services;
create policy "dns services customer read"
  on public.dns_services for select to authenticated
  using (customer_id = (select auth.uid()) or private.is_owner());

drop policy if exists "dns services owner manage" on public.dns_services;
create policy "dns services owner manage"
  on public.dns_services for all to authenticated
  using (private.is_owner()) with check (private.is_owner());

drop policy if exists "dns ip customer manage own" on public.dns_ip_registrations;
create policy "dns ip customer manage own"
  on public.dns_ip_registrations for all to authenticated
  using (customer_id = (select auth.uid()))
  with check (customer_id = (select auth.uid()));

drop policy if exists "dns ip owner manage" on public.dns_ip_registrations;
create policy "dns ip owner manage"
  on public.dns_ip_registrations for all to authenticated
  using (private.is_owner()) with check (private.is_owner());

grant select, insert, update, delete on public.dns_services to authenticated;
grant select, insert, update, delete on public.dns_ip_registrations to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.dns_services;
exception when duplicate_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.dns_ip_registrations;
exception when duplicate_object then null;
end $$;

-- DNS-only plans and Premium plans shown on the reference page.
with plans(name, description, category, price) as (
  values
    ('DNS اختصاصی یک‌ماهه', 'اعتبار ۳۰ روز · یک کاربر · مناسب PS5، PS4، Xbox، مودم و تلویزیون هوشمند', 'سرویس DNS', 180000::bigint),
    ('DNS اختصاصی دوماهه', 'اعتبار ۶۰ روز · ۱۰٪ تخفیف · معادل ۱۶۲٬۰۰۰ تومان در ماه · یک کاربر', 'سرویس DNS', 324000::bigint),
    ('DNS اختصاصی سه‌ماهه', 'اعتبار ۹۰ روز · ۲۰٪ تخفیف · معادل ۱۴۴٬۰۰۰ تومان در ماه · یک کاربر', 'سرویس DNS', 432000::bigint),
    ('پریمیوم یک‌ماهه', 'اعتبار ۳۰ روز · یک کاربر · DNS اختصاصی همراه اشتراک پریمیوم', 'اشتراک پریمیوم', 280000::bigint),
    ('پریمیوم سه‌ماهه', 'اعتبار ۹۰ روز · ۱۲٪ تخفیف · معادل ۲۴۶٬۴۰۰ تومان در ماه · DNS اختصاصی همراه اشتراک پریمیوم', 'اشتراک پریمیوم', 739200::bigint),
    ('پریمیوم یک‌ساله', 'اعتبار ۳۶۵ روز · ۲۰٪ تخفیف · معادل ۲۲۴٬۰۰۰ تومان در ماه · DNS اختصاصی همراه اشتراک پریمیوم', 'اشتراک پریمیوم', 2688000::bigint)
), updated as (
  update public.products p
  set description = plans.description, price = plans.price, active = true, available = true
  from plans
  where p.name = plans.name and p.category = plans.category
  returning p.id
)
insert into public.products(name, description, category, price, active, available)
select plans.name, plans.description, plans.category, plans.price, true, true
from plans
where not exists (
  select 1 from public.products p
  where p.name = plans.name and p.category = plans.category
);

update public.store_settings
set store_name = 'BLOXIMAX', updated_at = now()
where id = 1 and store_name = 'BLOXYMAX';
