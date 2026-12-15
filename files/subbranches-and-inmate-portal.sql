-- ============================================================================
-- Sai Rama Men's PG Management
-- Sub-branches + inmate login + room delete fixes
--
-- Run this ONCE in Supabase > SQL Editor, after branches-update.sql.
-- It is safe to run again. It does not delete any data.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Sub-branches: a branch can sit under another branch
-- ---------------------------------------------------------------------------
alter table public.branches add column if not exists parent_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'branches_parent_id_fkey'
       and conrelid = 'public.branches'::regclass
  ) then
    alter table public.branches
      add constraint branches_parent_id_fkey
      foreign key (parent_id) references public.branches(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'branches_parent_not_self'
       and conrelid = 'public.branches'::regclass
  ) then
    alter table public.branches
      add constraint branches_parent_not_self check (parent_id is null or parent_id <> id);
  end if;
end $$;

create index if not exists idx_branches_parent on public.branches(parent_id);

-- Owner and manager can add, edit or remove branches and sub-branches.
drop policy if exists "branches write" on public.branches;
create policy "branches write" on public.branches
  for all using (public.has_role(array['owner','manager']))
  with check (public.has_role(array['owner','manager']));

-- ---------------------------------------------------------------------------
-- 2. Inmate login: 6-digit PIN made by owner or manager on the inmate page
-- ---------------------------------------------------------------------------
alter table public.inmates add column if not exists portal_pin text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'inmates_portal_pin_check'
       and conrelid = 'public.inmates'::regclass
  ) then
    alter table public.inmates
      add constraint inmates_portal_pin_check
      check (portal_pin is null or portal_pin ~ '^[0-9]{6}$');
  end if;
end $$;

-- Login sessions for inmates. Only the functions below can read or write it.
create table if not exists public.inmate_portal_sessions (
  token       uuid primary key default gen_random_uuid(),
  inmate_id   uuid not null references public.inmates(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days'
);

create index if not exists idx_portal_sessions_inmate on public.inmate_portal_sessions(inmate_id);
alter table public.inmate_portal_sessions enable row level security;

-- Inmate signs in with mobile number + PIN.
create or replace function public.inmate_portal_login(p_mobile text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mobile text;
  v_inmate uuid;
  v_token  uuid;
  v_expires timestamptz := now() + interval '30 days';
begin
  v_mobile := right(regexp_replace(coalesce(p_mobile, ''), '[^0-9]', '', 'g'), 10);

  if length(v_mobile) <> 10 or coalesce(p_pin, '') !~ '^[0-9]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'Enter your 10-digit mobile number and 6-digit PIN.');
  end if;

  select i.id into v_inmate
    from public.inmates i
   where right(regexp_replace(i.mobile, '[^0-9]', '', 'g'), 10) = v_mobile
     and i.portal_pin = p_pin
     and i.status = 'active'
   order by i.created_at desc
   limit 1;

  if v_inmate is null then
    return jsonb_build_object('ok', false, 'error', 'Mobile number or PIN is wrong. Ask the office for your login PIN.');
  end if;

  delete from public.inmate_portal_sessions where expires_at < now();

  insert into public.inmate_portal_sessions (token, inmate_id, expires_at)
  values (gen_random_uuid(), v_inmate, v_expires)
  returning token into v_token;

  return jsonb_build_object('ok', true, 'token', v_token, 'expires_at', v_expires);
end $$;

-- Inmate's own details, rent bills and payments (receipts).
create or replace function public.inmate_portal_data(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inmate uuid;
  v_out jsonb;
begin
  select s.inmate_id into v_inmate
    from public.inmate_portal_sessions s
   where s.token = p_token
     and s.expires_at > now();

  if v_inmate is null then
    return jsonb_build_object('ok', false);
  end if;

  select jsonb_build_object(
    'ok', true,
    'inmate', (
      select jsonb_build_object(
        'id', i.id,
        'code', i.code,
        'full_name', i.full_name,
        'mobile', i.mobile,
        'monthly_rent', i.monthly_rent,
        'advance_paid', i.advance_paid,
        'join_date', i.join_date,
        'status', i.status,
        'due_day', i.due_day,
        'sharing_capacity', i.sharing_capacity,
        'room_number', r.room_number,
        'floor', r.floor,
        'branch_name', b.name,
        'branch_address', b.address,
        'hostel_name', coalesce(st.value->>'name', 'Sai Rama Men''s PG'),
        'hostel_address', coalesce(st.value->>'address', ''),
        'hostel_phone', coalesce(st.value->>'phone', '')
      )
      from public.inmates i
      left join public.rooms r on r.id = i.room_id
      left join public.branches b on b.id = i.branch_id
      left join public.settings st on st.key = 'business'
      where i.id = v_inmate
    ),
    'invoices', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.period_month desc)
      from (
        select id, period_month, due_date, rent_amount, carry_forward, amount_paid,
               balance, pending_amount, status
          from public.v_invoice_balance
         where inmate_id = v_inmate
      ) x
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(to_jsonb(y) order by y.paid_on desc, y.receipt_no desc)
      from (
        select pay.id, pay.receipt_no, pay.amount, pay.method, pay.paid_on, pay.reference,
               inv.period_month, inv.rent_amount, inv.carry_forward, inv.amount_paid,
               inv.balance, inv.due_date,
               prof.full_name as received_by
          from public.payments pay
          left join public.v_invoice_balance inv on inv.id = pay.invoice_id
          left join public.profiles prof on prof.id = pay.received_by
         where pay.inmate_id = v_inmate
      ) y
    ), '[]'::jsonb)
  ) into v_out;

  return v_out;
end $$;

-- Inmate signs out.
create or replace function public.inmate_portal_logout(p_token uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.inmate_portal_sessions where token = p_token;
end $$;

revoke all on function public.inmate_portal_login(text, text) from public;
revoke all on function public.inmate_portal_data(uuid) from public;
revoke all on function public.inmate_portal_logout(uuid) from public;
grant execute on function public.inmate_portal_login(text, text) to anon, authenticated;
grant execute on function public.inmate_portal_data(uuid) to anon, authenticated;
grant execute on function public.inmate_portal_logout(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Room and floor delete
--    Old bills, complaints and vacated inmate records stay. Only the link to
--    the deleted room is cleared, so a room can be deleted even after use.
-- ---------------------------------------------------------------------------
do $$
declare
  c record;
begin
  for c in
    select conname, conrelid::regclass as tbl
      from pg_constraint
     where contype = 'f'
       and confrelid = 'public.rooms'::regclass
       and conrelid in ('public.inmates'::regclass,
                        'public.rent_invoices'::regclass,
                        'public.complaints'::regclass)
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;

  for c in
    select conname, conrelid::regclass as tbl
      from pg_constraint
     where contype = 'f'
       and confrelid = 'public.beds'::regclass
       and conrelid = 'public.inmates'::regclass
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.inmates
  add constraint inmates_room_id_fkey foreign key (room_id) references public.rooms(id) on delete set null;
alter table public.inmates
  add constraint inmates_bed_id_fkey foreign key (bed_id) references public.beds(id) on delete set null;
alter table public.rent_invoices
  add constraint rent_invoices_room_id_fkey foreign key (room_id) references public.rooms(id) on delete set null;
alter table public.complaints
  add constraint complaints_room_id_fkey foreign key (room_id) references public.rooms(id) on delete set null;

-- ---------------------------------------------------------------------------
-- 4. Check the result
-- ---------------------------------------------------------------------------
do $$
declare
  n_branches int;
  n_sub int;
  n_pin int;
begin
  select count(*) into n_branches from public.branches;
  select count(*) into n_sub from public.branches where parent_id is not null;
  select count(*) into n_pin from public.inmates where portal_pin is not null;
  raise notice 'Branches: %, sub-branches: %, inmate PINs set: %', n_branches, n_sub, n_pin;
end $$;
