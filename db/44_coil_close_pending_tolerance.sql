-- ============================================================
--  44 — Coil band karna: "tayyar maal" ki chhoot (variance) ki hadd
--
--  MASLA  Delivery ke waqt wazan mein thora farq (variation) aa jata hai aur challan
--         final delivered wazan par banta hai. Coil par jo thora sa "tayyar maal"
--         (pending_delivery) reh jata hai wo asal maal nahi hota — magar close_coil usay
--         1 KG par bhi rok deta tha ("pehle challan banayein").
--  HAL    Cutting Settings mein ek nayi hadd coil_close_pending_kg (default 25 KG).
--         Tayyar maal is hadd ya us se kam ho to coil band ho jati hai aur wo thora sa
--         wazan variance ke tor par closing adjustment mein jata hai (remarks mein likha
--         jata hai). Hadd se zyada ho to purani rok: pehle challan. Hadd 0 = pehle jaisa sakht.
--         Band coil ka bacha hua tayyar maal ab Party Material report ke "Ready" mein nahi ginta.
--  Dobara chalana mehfooz hai. Koi purana data nahi badalta.
-- ============================================================

alter table public.cutting_settings add column if not exists coil_close_pending_kg numeric not null default 25;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cutting_settings_close_pending_check') then
    alter table public.cutting_settings add constraint cutting_settings_close_pending_check
      check (coil_close_pending_kg >= 0 and coil_close_pending_kg <= 100000);
  end if;
end $$;

create or replace function public.close_coil(
  p_coil_id uuid,
  p_reason  text default 'other',
  p_remarks text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c         record;
  threshold numeric;
  tol       numeric;
  leftover  numeric;
  pend_off  numeric;
  rem       text;
begin
  if not (is_app_admin() or has_perm('cutting_coil_close')) then
    raise exception 'Permission denied: cutting_coil_close zaroori hai';
  end if;

  select coalesce(coil_finish_threshold_kg, 200), greatest(coalesce(coil_close_pending_kg, 0), 0)
    into threshold, tol from cutting_settings where id = 1;
  tol := coalesce(tol, 0);

  -- FOR UPDATE — do users ek saath band na kar saken
  select * into c from coils where id = p_coil_id for update;
  if not found then raise exception 'Coil mojood nahi'; end if;
  if c.status = 'closed' then
    return jsonb_build_object('status', 'already_closed', 'coil_serial', c.coil_serial);
  end if;
  if c.deleted_at is not null then raise exception 'Coil delete ho chuki hai'; end if;

  if c.pending_delivery > tol then
    raise exception 'Coil % par % KG maal abhi delivery ke liye para hai — pehle challan banayein',
      c.coil_serial, c.pending_delivery;
  end if;

  pend_off := greatest(c.pending_delivery, 0);     -- hadd ke andar ka chhota tayyar maal = variance
  leftover := greatest(c.physical_balance, 0);

  rem := p_remarks;
  if pend_off > 0 then
    rem := trim(both ' ' from coalesce(p_remarks, '') || ' [Tayyar maal ' || pend_off || ' KG delivery se pehle variance maana gaya]');
  end if;

  perform set_config('app.system_write', 'true', true);
  update coils
     set closing_adjust_weight = closing_adjust_weight + leftover,
         status          = 'closed',
         closed_at       = now(),
         closed_by       = auth.uid(),
         closing_reason  = coalesce(p_reason, 'other'),
         closing_remarks = rem
   where id = p_coil_id;
  perform set_config('app.system_write', 'false', true);

  perform log_manual_audit('coils', p_coil_id, c.coil_serial, 'coil_closed',
    jsonb_build_object('closing_adjustment_kg', leftover,
                       'pending_written_off_kg', pend_off,
                       'reason', coalesce(p_reason, 'other'),
                       'remarks', rem));

  return jsonb_build_object(
    'status', 'closed',
    'coil_serial', c.coil_serial,
    'closing_adjustment_kg', leftover,
    'pending_written_off_kg', pend_off,
    'threshold_kg', threshold,
    'was_above_threshold', leftover > threshold
  );
end;
$function$;

-- Party Material report: band coil ka bacha hua "tayyar" maal ab Ready mein nahi ginta
-- (db/37 wali definition, sirf finished_pending_delivery ka hisaab badla; baqi columns jyun ke tyun)
create or replace view public.party_material_ledger_v as
select c.party_id,
       p.name                                as party_name,
       count(*)                              as coil_count,
       count(*) filter (where c.status = 'active') as active_coils,
       sum(c.received_weight)                as received_weight,
       sum(c.raw_balance)                    as raw_balance,
       sum(c.consumed_weight)                as processed_weight,
       sum(case when c.status = 'closed' then 0 else c.pending_delivery end) as finished_pending_delivery,
       sum(c.delivered_weight)               as delivered_weight,
       sum(c.returned_weight)                as returned_weight,
       sum(c.closing_adjust_weight)          as variance_weight,
       sum(c.physical_balance)               as physical_balance,
       sum(c.transferred_out_weight)         as transferred_out_weight
  from coils c
  join parties p on p.id = c.party_id
 where c.deleted_at is null and c.ownership = 'party' and c.status <> 'cancelled'
 group by c.party_id, p.name;

-- create or replace view security_invoker mita deta hai — dobara lagayein (db/37 ka sabaq)
alter view public.party_material_ledger_v set (security_invoker = on);

-- ============================================================
--  Jaanch (sirf parhne wali)
--  select coil_close_pending_kg from cutting_settings where id = 1;                                  -- 25
--  select pg_get_functiondef('public.close_coil(uuid,text,text)'::regprocedure) like '%pend_off%';   -- true
-- ============================================================
