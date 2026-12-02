-- ============================================================
--  43 — Material Return (bina kata maal wapas) ka bill
--
--  Party ko bina kata coil wapas dein aur charge (loading, uthai, kiraya...) lena ho to
--  Service Invoice mein "+ Material Return" chun kar bill banta hai.
--    * ek Material Return sirf ek ZINDA invoice par bill ho sakta hai (job ki tarah),
--    * invoice cancel ho to wo return dobara bill ho sakta hai,
--    * charge na lena ho to return "bina bill ke band" ho sakta hai (bill_closed),
--    * bill ho chuke return ko cancel nahi kar sakte (pehle invoice cancel karein).
--  Koi purana data nahi badalta. Dobara chalana mehfooz hai.
--  Jaanboojh kar FOREIGN KEY nahi — wipe / restore ki tarteeb na bigre; jaanch trigger karte hain.
-- ============================================================

alter table public.material_returns add column if not exists bill_closed boolean not null default false;

create table if not exists public.service_invoice_returns (
  id          uuid        not null default gen_random_uuid() primary key,
  invoice_id  uuid        not null,
  return_id   uuid        not null,
  created_at  timestamptz not null default now(),
  unique (invoice_id, return_id)
);
create index if not exists service_invoice_returns_return_idx on public.service_invoice_returns (return_id);

alter table public.service_invoice_returns enable row level security;

drop policy if exists "service_invoice_returns select" on public.service_invoice_returns;
drop policy if exists "service_invoice_returns write"  on public.service_invoice_returns;
drop policy if exists "active user only"               on public.service_invoice_returns;

create policy "service_invoice_returns select" on public.service_invoice_returns for select
  using (is_app_admin() or has_perm('service_invoice_view') or has_perm('cutting_return_view'));
create policy "service_invoice_returns write" on public.service_invoice_returns for all
  using (is_app_admin() or has_perm('service_invoice_create') or has_perm('service_invoice_edit'))
  with check (is_app_admin() or has_perm('service_invoice_create') or has_perm('service_invoice_edit'));
create policy "active user only" on public.service_invoice_returns as restrictive for all to authenticated
  using ((select is_active_app_user()))
  with check ((select is_active_app_user()));

revoke all on public.service_invoice_returns from anon;
revoke all on public.service_invoice_returns from public;
grant select, insert, update, delete on public.service_invoice_returns to authenticated;
grant all on public.service_invoice_returns to service_role;

-- Kis ZINDA invoice par yeh return bill hai (cancel / delete invoice ki link sirf tareekh hai)
create or replace function public.cutting_return_invoice_no(p_return_id uuid, p_except_invoice uuid default null)
returns text
language sql
stable
security definer
set search_path to 'public'
as $function$
  select si.sino
    from service_invoice_returns l
    join service_invoices si on si.id = l.invoice_id
   where l.return_id = p_return_id
     and si.deleted_at is null and si.status <> 'cancelled'
     and (p_except_invoice is null or si.id <> p_except_invoice)
   limit 1;
$function$;

create or replace function public.check_return_billable(p_invoice_id uuid, p_return_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare inv record; r record; other text;
begin
  select * into inv from service_invoices where id = p_invoice_id;
  if not found then return; end if;
  if inv.deleted_at is not null or inv.status = 'cancelled' then return; end if;

  select * into r from material_returns where id = p_return_id for update;   -- do invoice ek saath ek hi return na uthayen
  if not found then raise exception 'Material Return nahi mila'; end if;

  if r.deleted_at is not null or r.status = 'cancelled' then
    raise exception 'Material Return % cancel ho chuka hai — bill nahi ho sakta', coalesce(r.rno, '');
  end if;
  if r.party_id is distinct from inv.party_id then
    raise exception 'Material Return % kisi aur party ka hai — is invoice par bill nahi ho sakta', coalesce(r.rno, '');
  end if;
  if r.bill_closed then
    raise exception 'Material Return % "bina bill ke band" hai — pehle dobara kholein', coalesce(r.rno, '');
  end if;
  other := cutting_return_invoice_no(p_return_id, p_invoice_id);
  if other is not null then
    raise exception 'Material Return % pehle hi invoice % par bill ho chuka hai', coalesce(r.rno, ''), other;
  end if;
end;
$function$;

create or replace function public.trg_check_return_not_billed()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  perform check_return_billable(NEW.invoice_id, NEW.return_id);
  return NEW;
end;
$function$;

drop trigger if exists trg_return_not_billed on public.service_invoice_returns;
create trigger trg_return_not_billed before insert or update on public.service_invoice_returns
  for each row execute function trg_check_return_not_billed();

-- Bill ho chuka return cancel / delete / party tabdeel nahi; "band" tab hi jab bill na ho
create or replace function public.trg_return_billed_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare inv text;
begin
  if coalesce(current_setting('app.system_write', true), '') = 'true' then return NEW; end if;
  inv := cutting_return_invoice_no(OLD.id);
  if inv is not null and (
       ((OLD.status <> 'cancelled') and NEW.status = 'cancelled')
    or (OLD.deleted_at is null and NEW.deleted_at is not null)
    or NEW.party_id is distinct from OLD.party_id) then
    raise exception 'Material Return % invoice % par bill ho chuka hai — pehle wo invoice cancel karein', coalesce(OLD.rno, ''), inv;
  end if;
  if NEW.bill_closed and not OLD.bill_closed and inv is not null then
    raise exception 'Material Return % invoice % par bill ho chuka hai — "bina bill ke band" nahi ho sakta', coalesce(OLD.rno, ''), inv;
  end if;
  return NEW;
end;
$function$;

drop trigger if exists trg_return_billed_guard on public.material_returns;
create trigger trg_return_billed_guard before update on public.material_returns
  for each row execute function trg_return_billed_guard();

-- Invoice wapas zinda ho to uske returns dobara jaancho
create or replace function public.trg_invoice_returns_revive()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare rid uuid;
begin
  if coalesce(current_setting('app.system_write', true), '') = 'true' then return NEW; end if;
  if NEW.status = 'cancelled' or NEW.deleted_at is not null then return NEW; end if;
  if OLD.status = 'cancelled' or OLD.deleted_at is not null or NEW.party_id is distinct from OLD.party_id then
    for rid in select return_id from service_invoice_returns where invoice_id = NEW.id loop
      if exists (select 1 from material_returns where id = rid and party_id is distinct from NEW.party_id) then
        raise exception 'Is invoice ka ek Material Return kisi aur party ka hai — party nahi badal sakti';
      end if;
      if cutting_return_invoice_no(rid, NEW.id) is not null then
        raise exception 'Is invoice ka Material Return ab invoice % par bill ho chuka hai', cutting_return_invoice_no(rid, NEW.id);
      end if;
    end loop;
  end if;
  return NEW;
end;
$function$;

drop trigger if exists trg_invoice_returns_revive on public.service_invoices;
create trigger trg_invoice_returns_revive before update on public.service_invoices
  for each row execute function trg_invoice_returns_revive();

-- ============================================================
--  Jaanch (sirf parhne wali)
--  select to_regclass('public.service_invoice_returns') is not null as table_ok,
--         exists (select 1 from information_schema.columns
--                  where table_name = 'material_returns' and column_name = 'bill_closed') as column_ok;   -- true, true
-- ============================================================
