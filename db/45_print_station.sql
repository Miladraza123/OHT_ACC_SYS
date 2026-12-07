-- ============================================================
--  45 — Print Station: kisi bhi computer / mobile se, ek hi laptop ke printer par print
--
--  App print ka kaam ek QUEUE (qatar) mein likhti hai (print_jobs). Printer wale laptop par
--  chhota "Print Agent" program hamesha chalta hai, queue se kaam utha kar seedha printer
--  par chhaapta hai. Laptop band ho to kaam queue mein rukte hain aur on hote hi chhap jate
--  hain (ya hadd se purane ho jayen to expire — Settings: print_queue_max_age_min).
--
--  * print_stations : har print laptop ka ek naam + khufia kunji (sirf hash rakha jata hai).
--  * print_jobs     : har print kaam. Kaam ka kaagaz (html) sirf Agent / RPC parhta hai.
--  * Agent anon key + station kunji se sirf neeche wale RPC chalata hai; koi table seedha nahi.
--  Koi purana data nahi badalta. Dobara chalana mehfooz hai.
-- ============================================================

alter table public.app_settings add column if not exists print_queue_max_age_min integer not null default 120;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_settings_print_age_check') then
    alter table public.app_settings add constraint app_settings_print_age_check
      check (print_queue_max_age_min >= 0 and print_queue_max_age_min <= 100000);
  end if;
end $$;

create table if not exists public.print_stations (
  id          uuid        not null default gen_random_uuid() primary key,
  name        text        not null,
  active      boolean     not null default true,
  secret_hash text        not null,
  printers    jsonb       not null default '{}'::jsonb,     -- {"a4":"HP LaserJet","thermal":"POS-80"} (agent batata hai)
  last_seen   timestamptz,
  created_at  timestamptz not null default now(),
  created_by  uuid        default auth.uid()
);
create unique index if not exists print_stations_name_uniq on public.print_stations (lower(name));

create table if not exists public.print_jobs (
  id          uuid        not null default gen_random_uuid() primary key,
  station_id  uuid        not null,
  kind        text        not null default 'doc',
  title       text        not null default '',
  format      text        not null check (format in ('a4', '80mm')),
  copies      integer     not null default 1 check (copies between 1 and 5),
  html        text,
  status      text        not null default 'queued'
                check (status in ('queued', 'printing', 'done', 'failed', 'cancelled', 'expired')),
  error       text,
  attempts    integer     not null default 0,
  created_by  uuid        default auth.uid(),
  created_at  timestamptz not null default now(),
  started_at  timestamptz,
  done_at     timestamptz
);
create index if not exists print_jobs_station_status_idx on public.print_jobs (station_id, status, created_at);
create index if not exists print_jobs_created_idx on public.print_jobs (created_at desc);

alter table public.print_stations enable row level security;
alter table public.print_jobs     enable row level security;

drop policy if exists "print_stations select" on public.print_stations;
drop policy if exists "print_jobs select"     on public.print_jobs;
drop policy if exists "active user only"     on public.print_stations;
drop policy if exists "active user only"     on public.print_jobs;

create policy "print_stations select" on public.print_stations for select
  using (auth.role() = 'authenticated');
create policy "print_jobs select" on public.print_jobs for select
  using (auth.role() = 'authenticated');
create policy "active user only" on public.print_stations as restrictive for all to authenticated
  using ((select is_active_app_user())) with check ((select is_active_app_user()));
create policy "active user only" on public.print_jobs as restrictive for all to authenticated
  using ((select is_active_app_user())) with check ((select is_active_app_user()));

-- seedha likhna band; sirf neeche ke RPC. Kunji ka hash aur kaagaz (html) clients ko nahi dikhta.
revoke all on public.print_stations from anon, public;
revoke all on public.print_jobs     from anon, public;
revoke all on public.print_stations from authenticated;
revoke all on public.print_jobs     from authenticated;
grant select (id, name, active, printers, last_seen, created_at) on public.print_stations to authenticated;
grant select (id, station_id, kind, title, format, copies, status, error, attempts, created_by, created_at, started_at, done_at)
  on public.print_jobs to authenticated;
grant all on public.print_stations to service_role;
grant all on public.print_jobs     to service_role;

-- ---------- admin: station banana / kunji badalna / naam, active ----------
create or replace function public.print_station_create(p_name text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_secret text; v_id uuid; v_name text := trim(coalesce(p_name, ''));
begin
  if not is_app_admin() then raise exception 'Sirf admin print station bana sakta hai'; end if;
  if v_name = '' then raise exception 'Station ka naam likhein'; end if;
  if exists (select 1 from print_stations where lower(name) = lower(v_name)) then
    raise exception 'Is naam ka station pehle se hai';
  end if;
  v_secret := encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text || random()::text, 'UTF8')), 'hex');
  insert into print_stations (name, secret_hash)
    values (v_name, encode(sha256(convert_to(v_secret, 'UTF8')), 'hex')) returning id into v_id;
  return jsonb_build_object('id', v_id, 'name', v_name, 'secret', v_secret);
end;
$function$;

create or replace function public.print_station_rotate(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_secret text;
begin
  if not is_app_admin() then raise exception 'Sirf admin kunji badal sakta hai'; end if;
  v_secret := encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text || random()::text, 'UTF8')), 'hex');
  update print_stations set secret_hash = encode(sha256(convert_to(v_secret, 'UTF8')), 'hex') where id = p_id;
  if not found then raise exception 'Station nahi mila'; end if;
  return jsonb_build_object('id', p_id, 'secret', v_secret);
end;
$function$;

create or replace function public.print_station_update(p_id uuid, p_name text, p_active boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not is_app_admin() then raise exception 'Sirf admin station badal sakta hai'; end if;
  if trim(coalesce(p_name, '')) = '' then raise exception 'Station ka naam likhein'; end if;
  update print_stations set name = trim(p_name), active = coalesce(p_active, active) where id = p_id;
  if not found then raise exception 'Station nahi mila'; end if;
end;
$function$;

-- ---------- app: kaam bhejna / cancel / dobara ----------
create or replace function public.print_job_create(
  p_station uuid, p_kind text, p_title text, p_format text, p_html text, p_copies integer default 1
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if not is_active_app_user() then raise exception 'Login zaroori hai'; end if;
  if p_format not in ('a4', '80mm') then raise exception 'Format ghalat'; end if;
  if p_html is null or length(p_html) < 20 then raise exception 'Kaagaz khali hai'; end if;
  if length(p_html) > 3000000 then raise exception 'Kaagaz bohat bara hai (3 MB se zyada)'; end if;
  if not exists (select 1 from print_stations where id = p_station and active) then
    raise exception 'Print station nahi mila ya band hai';
  end if;
  insert into print_jobs (station_id, kind, title, format, html, copies)
    values (p_station, left(coalesce(p_kind, 'doc'), 40), left(coalesce(p_title, ''), 200), p_format,
            p_html, greatest(1, least(coalesce(p_copies, 1), 5)))
    returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.print_job_cancel(p_job uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not is_active_app_user() then raise exception 'Login zaroori hai'; end if;
  update print_jobs set status = 'cancelled', done_at = now()
   where id = p_job and status in ('queued', 'failed')
     and (created_by = auth.uid() or is_app_admin());
  if not found then raise exception 'Yeh kaam cancel nahi ho sakta'; end if;
end;
$function$;

create or replace function public.print_job_retry(p_job uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not is_active_app_user() then raise exception 'Login zaroori hai'; end if;
  update print_jobs set status = 'queued', error = null, created_at = now(), started_at = null, done_at = null
   where id = p_job and status in ('failed', 'expired', 'cancelled') and html is not null
     and (created_by = auth.uid() or is_app_admin());
  if not found then raise exception 'Yeh kaam dobara nahi bheja ja sakta (kaagaz ab mojood nahi)'; end if;
end;
$function$;

-- ---------- agent (anon key + station kunji) ----------
create or replace function public._print_agent_check(p_station uuid, p_secret text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not exists (select 1 from print_stations
                  where id = p_station and active
                    and secret_hash = encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex')) then
    raise exception 'Station ya kunji ghalat hai';
  end if;
end;
$function$;

create or replace function public.print_agent_heartbeat(p_station uuid, p_secret text, p_printers jsonb default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  perform _print_agent_check(p_station, p_secret);
  update print_stations set last_seen = now(), printers = coalesce(p_printers, printers) where id = p_station;
end;
$function$;

create or replace function public.print_agent_claim(p_station uuid, p_secret text, p_limit integer default 2)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_age integer; v_rows jsonb;
begin
  perform _print_agent_check(p_station, p_secret);
  update print_stations set last_seen = now() where id = p_station;

  select coalesce(print_queue_max_age_min, 120) into v_age from app_settings where id = 1;
  -- hadd se purane queued kaam expire (0 = koi hadd nahi)
  if coalesce(v_age, 0) > 0 then
    update print_jobs set status = 'expired', error = 'Station band tha — kaam purana ho gaya (hadd ' || v_age || ' min)', done_at = now()
     where station_id = p_station and status = 'queued' and created_at < now() - make_interval(mins => v_age);
  end if;
  -- agent beech mein ruk gaya: "printing" mein 3 minute se zyada atka kaam fail (khud dobara nahi chhaapta — duplicate se bachne ke liye)
  update print_jobs set status = 'failed', error = 'Agent beech mein ruk gaya — dobara bhejein', done_at = now()
   where station_id = p_station and status = 'printing' and started_at < now() - interval '3 minutes';
  -- bohat purana record saaf
  delete from print_jobs where created_at < now() - interval '30 days' and status in ('done', 'failed', 'cancelled', 'expired');
  update print_jobs set html = null where status in ('done', 'cancelled') and html is not null and done_at < now() - interval '1 hour';

  with c as (
    select id from print_jobs
     where station_id = p_station and status = 'queued' and html is not null
     order by created_at
     limit greatest(1, least(coalesce(p_limit, 2), 5))
     for update skip locked
  ), u as (
    update print_jobs j set status = 'printing', started_at = now(), attempts = j.attempts + 1
      from c where j.id = c.id
    returning j.id, j.kind, j.title, j.format, j.copies, j.html, j.created_at
  )
  select coalesce(jsonb_agg(to_jsonb(u) order by u.created_at), '[]'::jsonb) into v_rows from u;
  return v_rows;
end;
$function$;

create or replace function public.print_agent_finish(p_station uuid, p_secret text, p_job uuid, p_ok boolean, p_error text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  perform _print_agent_check(p_station, p_secret);
  update print_jobs
     set status = case when p_ok then 'done' else 'failed' end,
         error = case when p_ok then null else left(coalesce(p_error, 'Print nahi hua'), 500) end,
         done_at = now(),
         html = case when p_ok then null else html end
   where id = p_job and station_id = p_station and status = 'printing';
end;
$function$;

revoke all on function public.print_station_create(text) from public, anon;
revoke all on function public.print_station_rotate(uuid) from public, anon;
revoke all on function public.print_station_update(uuid, text, boolean) from public, anon;
revoke all on function public.print_job_create(uuid, text, text, text, text, integer) from public, anon;
revoke all on function public.print_job_cancel(uuid) from public, anon;
revoke all on function public.print_job_retry(uuid) from public, anon;
revoke all on function public._print_agent_check(uuid, text) from public, anon, authenticated;
grant execute on function public.print_station_create(text) to authenticated;
grant execute on function public.print_station_rotate(uuid) to authenticated;
grant execute on function public.print_station_update(uuid, text, boolean) to authenticated;
grant execute on function public.print_job_create(uuid, text, text, text, text, integer) to authenticated;
grant execute on function public.print_job_cancel(uuid) to authenticated;
grant execute on function public.print_job_retry(uuid) to authenticated;
revoke all on function public.print_agent_heartbeat(uuid, text, jsonb) from public;
revoke all on function public.print_agent_claim(uuid, text, integer) from public;
revoke all on function public.print_agent_finish(uuid, text, uuid, boolean, text) from public;
grant execute on function public.print_agent_heartbeat(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.print_agent_claim(uuid, text, integer) to anon, authenticated;
grant execute on function public.print_agent_finish(uuid, text, uuid, boolean, text) to anon, authenticated;

-- ============================================================
--  Jaanch (sirf parhne wali)
--  select to_regclass('public.print_stations') is not null as stations_ok,
--         to_regclass('public.print_jobs')     is not null as jobs_ok,
--         to_regprocedure('public.print_agent_claim(uuid,text,integer)') is not null as agent_ok;   -- true, true, true
-- ============================================================
