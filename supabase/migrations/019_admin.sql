-- ============================================================================
-- Spendli Database Migration 019: Super Admin
-- Run after 018. Safe to run again.
--
-- BEFORE running this: Supabase > Authentication > Users > Add user, with the
-- email admin@spendli.com and a password. Tick "Auto Confirm User".
-- If the user is added later, run this file once more.
--
-- The admin gets no rights on any table. Everything the admin can see comes
-- from the admin_... functions below, and none of them gives out amounts,
-- notes, budgets, bills, lists, photos or phone numbers.
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 1. Who is an admin. By account, not by email, so nobody can become one by
-- signing up or changing their email.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

insert into public.admins (user_id)
select id from auth.users
where lower(email) = 'admin@spendli.com' and email_confirmed_at is not null
on conflict do nothing;

-- 2. Screen time. Only when and which page, never what was typed or opened.
create table if not exists public.app_visits (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  seconds int not null default 0,
  country text,
  device text,
  system text,
  browser text,
  installed boolean not null default false
);
create index if not exists app_visits_user_idx
  on public.app_visits (user_id, started_at desc);
create index if not exists app_visits_started_idx
  on public.app_visits (started_at);

create table if not exists public.app_page_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  page text not null,
  seconds int not null default 0,
  opens int not null default 0,
  primary key (user_id, day, page)
);
create index if not exists app_page_days_day_idx on public.app_page_days (day);

-- 3. App health: errors without personal details, and daily counts
create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  at timestamptz not null default now(),
  page text,
  message text not null
);
create index if not exists app_errors_at_idx on public.app_errors (at desc);

create table if not exists public.app_counts (
  day date not null,
  what text not null,
  total int not null default 0,
  primary key (day, what)
);

-- 4. Messages to everyone, and the record of what admins did
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null check (char_length(btrim(body)) between 1 and 400),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users(id) on delete set null,
  admin_email text not null,
  at timestamptz not null default now(),
  action text not null,
  detail text
);

-- Nobody reads or writes these directly, not even an admin
do $$
declare
  t text;
begin
  foreach t in array array['admins', 'app_visits', 'app_page_days', 'app_errors',
                           'app_counts', 'announcements', 'admin_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Except messages that are running now
grant select on public.announcements to authenticated;
drop policy if exists "announcements_running" on public.announcements;
create policy "announcements_running"
  on public.announcements for select to authenticated
  using (now() >= starts_at and now() < ends_at);

create or replace function public.day_in_india(p_at timestamptz default now())
returns date
language sql
stable
set search_path = public
as $$
  select (p_at at time zone 'Asia/Kolkata')::date
$$;

-- ------------------------------------------------------------- From the app

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- Adds a little screen time. Everyone can only add to their own.
create or replace function public.track_usage(
  p_visit uuid,
  p_pages jsonb,
  p_country text default null,
  p_device text default null,
  p_system text default null,
  p_browser text default null,
  p_installed boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_page text;
  v_row jsonb;
  v_seconds int;
  v_total int := 0;
begin
  if v_me is null or public.is_admin()
     or not exists (select 1 from public.profiles where id = v_me)
     or jsonb_typeof(p_pages) is distinct from 'object' then
    return;
  end if;

  for v_page, v_row in select key, value from jsonb_each(p_pages) limit 15 loop
    continue when v_page !~ '^[a-z]{2,12}$' or jsonb_typeof(v_row) <> 'object';
    v_seconds := least(greatest(coalesce((v_row ->> 's')::numeric, 0), 0), 300);
    v_total := v_total + v_seconds;
    insert into public.app_page_days as d (user_id, day, page, seconds, opens)
    values (
      v_me, public.day_in_india(), v_page, v_seconds,
      least(greatest(coalesce((v_row ->> 'o')::numeric, 0), 0), 50)
    )
    on conflict (user_id, day, page) do update
      set seconds = least(d.seconds + excluded.seconds, 86400),
          opens = least(d.opens + excluded.opens, 100000);
  end loop;

  insert into public.app_visits as v
    (id, user_id, seconds, country, device, system, browser, installed)
  values (
    p_visit, v_me, least(v_total, 300),
    case when p_country ~ '^[A-Z]{2}$' then p_country end,
    case when p_device in ('phone', 'tablet', 'computer') then p_device end,
    left(p_system, 20), left(p_browser, 20), coalesce(p_installed, false)
  )
  on conflict (id) do update
    set seconds = least(v.seconds + excluded.seconds, 86400), last_at = now()
    where v.user_id = v_me;
end;
$$;

-- An error in the app. Names in quotes, numbers and emails are taken out first.
create or replace function public.report_error(
  p_message text,
  p_page text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_text text := left(coalesce(p_message, ''), 600);
begin
  if auth.uid() is null or btrim(v_text) = '' then
    return;
  end if;
  -- One broken phone cannot fill the list
  if (
    select count(*) from public.app_errors
    where user_id = auth.uid() and at > now() - interval '1 day'
  ) >= 20 then
    return;
  end if;
  v_text := regexp_replace(v_text, '\S+@\S+', '(email)', 'g');
  v_text := regexp_replace(v_text, 'https?://\S+', '(link)', 'g');
  v_text := regexp_replace(v_text, '"[^"]*"|''[^'']*''|`[^`]*`|“[^”]*”', '(text)', 'g');
  v_text := regexp_replace(v_text, '\d[\d,.]*', '#', 'g');
  insert into public.app_errors (user_id, page, message)
  select p.id, case when p_page ~ '^[a-z]{2,12}$' then p_page end, left(v_text, 200)
  from public.profiles p
  where p.id = auth.uid();
end;
$$;

create or replace function public.count_event(p_what text, p_count int default 1)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.app_counts as c (day, what, total)
  select public.day_in_india(), p_what, least(p_count, 1000)
  where p_count > 0 and p_what in (
    'bill_photo', 'bill_photo_failed', 'list_photo', 'list_photo_failed',
    'ask', 'ask_failed', 'alert', 'alert_failed'
  )
  on conflict (day, what) do update set total = c.total + excluded.total;
$$;

-- --------------------------------------------------------------- For admins

create or replace function private.check_admin()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
end;
$$;

create or replace function private.note_admin(p_action text, p_detail text default null)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.admin_log (admin_id, admin_email, action, detail)
  select u.id, coalesce(u.email, ''), p_action, p_detail
  from auth.users u
  where u.id = auth.uid();
$$;

-- The only facts about a person that admins can see. Admins are not counted.
create or replace view private.people as
select
  p.id,
  p.full_name as name,
  u.email::text as email,
  p.household_id,
  h.name as family,
  p.created_at as joined,
  greatest(u.last_sign_in_at, v.last_at) as last_active,
  coalesce(u.banned_until > now(), false) as blocked,
  coalesce(v.seconds, 0)::int as seconds,
  coalesce(v.visits, 0)::int as visits,
  v.device,
  v.system,
  v.browser,
  v.country,
  coalesce(v.installed, false) as installed,
  exists (
    select 1 from public.push_subscriptions s where s.user_id = p.id
  ) as alerts,
  -- Only yes or no
  exists (select 1 from public.expenses e where e.user_id = p.id) as has_spend
from public.profiles p
join auth.users u on u.id = p.id
left join public.households h on h.id = p.household_id
left join lateral (
  select
    max(a.last_at) as last_at,
    sum(a.seconds) filter (where a.started_at > now() - interval '30 days') as seconds,
    count(*) filter (where a.started_at > now() - interval '30 days') as visits,
    (array_agg(a.device order by a.last_at desc))[1] as device,
    (array_agg(a.system order by a.last_at desc))[1] as system,
    (array_agg(a.browser order by a.last_at desc))[1] as browser,
    (array_agg(a.country order by a.last_at desc))[1] as country,
    bool_or(a.installed) as installed
  from public.app_visits a
  where a.user_id = p.id
) v on true
where not exists (select 1 from public.admins x where x.user_id = p.id);

revoke all on private.people from public, anon, authenticated;

create or replace function private.days(p_days int)
returns int
language sql
immutable
as $$
  select least(greatest(coalesce(p_days, 30), 1), 365)
$$;

-- Opening the admin area, written down at most every 30 minutes
create or replace function public.admin_open()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform private.check_admin();
  if not exists (
    select 1 from public.admin_log
    where admin_id = auth.uid() and action = 'open'
      and at > now() - interval '30 minutes'
  ) then
    perform private.note_admin('open');
  end if;
end;
$$;

create or replace function public.admin_overview(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  n int := private.days(p_days);
  today date := public.day_in_india();
begin
  perform private.check_admin();
  return (
    with people as materialized (
      select * from private.people
    ), use as materialized (
      select distinct d.user_id, d.day
      from public.app_page_days d
      where d.day > today - greatest(n, 30)
        and d.user_id not in (select user_id from public.admins)
    )
    select jsonb_build_object(
      'users', (select count(*) from people),
      'families', (select count(distinct household_id) from people),
      'shared_families', (
        select count(*) from (
          select 1 from people where household_id is not null
          group by household_id having count(*) > 1
        ) x
      ),
      'new_users', (
        select count(*) from people where public.day_in_india(joined) > today - n
      ),
      'new_before', (
        select count(*) from people
        where public.day_in_india(joined) > today - 2 * n
          and public.day_in_india(joined) <= today - n
      ),
      'active_today', (select count(distinct user_id) from use where day = today),
      'active_week', (select count(distinct user_id) from use where day > today - 7),
      'active_month', (select count(distinct user_id) from use where day > today - 30),
      'installed', (select count(*) from people where installed),
      'alerts', (select count(*) from people where alerts),
      'blocked', (select count(*) from people where blocked),
      'counting_since', (select min(started_at) from public.app_visits),
      'days', (
        select jsonb_agg(jsonb_build_object(
          'day', d::date,
          'new', (select count(*) from people where public.day_in_india(joined) = d::date),
          'active', (select count(*) from use where day = d::date)
        ) order by d)
        from generate_series(today - n + 1, today, interval '1 day') d
      )
    )
  );
end;
$$;

-- p_filter: all, active, quiet, no_family, no_spend, installed, blocked
create or replace function public.admin_users(
  p_search text default '',
  p_filter text default 'all',
  p_sort text default 'joined',
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_find text := lower(btrim(coalesce(p_search, '')));
begin
  perform private.check_admin();
  return (
    with found as materialized (
      select * from private.people
      where (
        v_find = ''
        or strpos(lower(name), v_find) > 0
        or strpos(lower(email), v_find) > 0
        or strpos(lower(coalesce(family, '')), v_find) > 0
      )
      and case p_filter
        when 'active' then last_active > now() - interval '7 days'
        when 'quiet' then
          last_active is null or last_active < now() - interval '30 days'
        when 'no_family' then household_id is null
        when 'no_spend' then not has_spend
        when 'installed' then installed
        when 'blocked' then blocked
        else true
      end
    )
    select jsonb_build_object(
      'total', (select count(*) from found),
      'rows', coalesce((
        select jsonb_agg(to_jsonb(r) - 'place' - 'household_id' order by r.place)
        from (
          select *, row_number() over (order by
            case when p_sort = 'name' then lower(name) end,
            case when p_sort = 'active' then last_active end desc nulls last,
            case when p_sort = 'time' then seconds end desc,
            joined desc, id) as place
          from found
          order by place
          limit least(greatest(p_limit, 1), 200)
          offset greatest(p_offset, 0)
        ) r
      ), '[]')
    )
  );
end;
$$;

-- The whole list as a file. This is written down.
create or replace function public.admin_download_users()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows jsonb;
begin
  perform private.check_admin();
  select coalesce(jsonb_agg(to_jsonb(p) - 'household_id' order by p.joined desc), '[]')
    into v_rows
    from private.people p;
  perform private.note_admin('download', jsonb_array_length(v_rows) || ' users');
  return v_rows;
end;
$$;

-- p_filter: all, active, quiet, alone
create or replace function public.admin_families(
  p_search text default '',
  p_filter text default 'all',
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_find text := lower(btrim(coalesce(p_search, '')));
begin
  perform private.check_admin();
  return (
    with found as (
      select
        h.id,
        h.name,
        h.created_at as created,
        count(p.id)::int as members,
        max(p.last_active) as last_active,
        coalesce(sum(p.seconds), 0)::int as seconds,
        coalesce(bool_or(p.has_spend), false) as has_spend
      from public.households h
      join private.people p on p.household_id = h.id
      where v_find = '' or strpos(lower(h.name), v_find) > 0
      group by h.id
    ), chosen as materialized (
      select * from found
      where case p_filter
        when 'active' then last_active > now() - interval '7 days'
        when 'quiet' then
          last_active is null or last_active < now() - interval '30 days'
        when 'alone' then members = 1
        else true
      end
    )
    select jsonb_build_object(
      'total', (select count(*) from chosen),
      'rows', coalesce((
        select jsonb_agg(to_jsonb(r) order by r.created desc, r.id)
        from (
          select * from chosen
          order by created desc, id
          limit least(greatest(p_limit, 1), 200)
          offset greatest(p_offset, 0)
        ) r
      ), '[]')
    )
  );
end;
$$;

create or replace function private.top_visits(p_column text, p_days int)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.visits desc, x.name), '[]')
  from (
    select coalesce(to_jsonb(v) ->> p_column, '') as name, count(*)::int as visits
    from public.app_visits v
    where public.day_in_india(started_at) > public.day_in_india() - p_days
      and user_id not in (select user_id from public.admins)
    group by 1
    order by 2 desc
    limit 12
  ) x;
$$;

-- Screen time, feature use and what people use Spendli on
create or replace function public.admin_usage(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  n int := private.days(p_days);
  today date := public.day_in_india();
begin
  perform private.check_admin();
  return (
    with use as materialized (
      select * from public.app_page_days
      where day > today - n
        and user_id not in (select user_id from public.admins)
    ), visits as materialized (
      select
        public.day_in_india(started_at) as day,
        extract(hour from started_at at time zone 'Asia/Kolkata') as hour,
        installed
      from public.app_visits
      where public.day_in_india(started_at) > today - n
        and user_id not in (select user_id from public.admins)
    )
    select jsonb_build_object(
      'seconds', (select coalesce(sum(seconds), 0) from use),
      'people', (select count(distinct user_id) from use),
      'visits', (select count(*) from visits),
      'installed', (select count(*) from visits where installed),
      'days', (
        select jsonb_agg(jsonb_build_object(
          'day', d::date,
          'seconds', (select coalesce(sum(seconds), 0) from use where day = d::date),
          'visits', (select count(*) from visits where day = d::date)
        ) order by d)
        from generate_series(today - n + 1, today, interval '1 day') d
      ),
      'hours', (
        select jsonb_agg(jsonb_build_object(
          'hour', h,
          'visits', (select count(*) from visits where hour = h)
        ) order by h)
        from generate_series(0, 23) h
      ),
      'pages', coalesce((
        select jsonb_agg(to_jsonb(x) order by x.people desc, x.opens desc)
        from (
          select
            page,
            count(distinct user_id)::int as people,
            sum(opens)::int as opens,
            sum(seconds)::int as seconds
          from use
          group by page
        ) x
      ), '[]'),
      'countries', private.top_visits('country', n),
      'devices', private.top_visits('device', n),
      'systems', private.top_visits('system', n),
      'browsers', private.top_visits('browser', n)
    )
  );
end;
$$;

-- What became of the people who signed up in these days
create or replace function public.admin_growth(p_days int default 90)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  n int := private.days(p_days);
  today date := public.day_in_india();
begin
  perform private.check_admin();
  return (
    with newest as materialized (
      select
        p.household_id,
        p.has_spend,
        public.day_in_india(p.joined) as start_day,
        (
          select max(d.day) from public.app_page_days d where d.user_id = p.id
        ) as last_day
      from private.people p
      where public.day_in_india(p.joined) > today - n
    )
    select jsonb_build_object(
      'signed_up', count(*),
      'in_family', count(*) filter (where household_id is not null),
      'has_spend', count(*) filter (where has_spend),
      'old_7', count(*) filter (where start_day <= today - 7),
      'back_7', count(*) filter (where last_day >= start_day + 7),
      'old_30', count(*) filter (where start_day <= today - 30),
      'back_30', count(*) filter (where last_day >= start_day + 30)
    )
    from newest
  );
end;
$$;

create or replace function public.admin_health(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  n int := private.days(p_days);
  today date := public.day_in_india();
begin
  perform private.check_admin();
  return jsonb_build_object(
    'counts', (
      select coalesce(jsonb_object_agg(what, total), '{}')
      from (
        select what, sum(total) as total from public.app_counts
        where day > today - n group by what
      ) x
    ),
    'days', (
      select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'errors', (
          select count(*) from public.app_errors
          where public.day_in_india(at) = d::date
        )
      ) order by d)
      from generate_series(today - n + 1, today, interval '1 day') d
    ),
    'errors', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.last_at desc)
      from (
        select
          message,
          page,
          count(*)::int as times,
          count(distinct user_id)::int as people,
          max(at) as last_at
        from public.app_errors
        where public.day_in_india(at) > today - n
        group by message, page
        order by max(at) desc
        limit 50
      ) x
    ), '[]')
  );
end;
$$;

create or replace function public.admin_announcements()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform private.check_admin();
  return coalesce((
    select jsonb_agg(to_jsonb(a) order by a.created_at desc)
    from (
      select * from public.announcements order by created_at desc limit 50
    ) a
  ), '[]');
end;
$$;

create or replace function public.admin_announce(p_title text, p_body text, p_days int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform private.check_admin();
  insert into public.announcements (title, body, ends_at)
  values (
    btrim(p_title),
    btrim(p_body),
    now() + make_interval(days => least(greatest(p_days, 1), 90))
  );
  perform private.note_admin('announce', btrim(p_title));
end;
$$;

create or replace function public.admin_stop_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
begin
  perform private.check_admin();
  update public.announcements set ends_at = now()
    where id = p_id and ends_at > now()
    returning title into v_title;
  if v_title is not null then
    perform private.note_admin('announce_stop', v_title);
  end if;
end;
$$;

-- A blocked person is logged out and cannot log in. Nothing is deleted.
create or replace function public.admin_block(p_user_id uuid, p_block boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  perform private.check_admin();
  select email into v_email from private.people where id = p_user_id;
  if v_email is null then
    raise exception 'USER_NOT_FOUND';
  end if;
  update auth.users
    set banned_until = case when p_block then now() + interval '100 years' end
    where id = p_user_id;
  if p_block then
    delete from auth.sessions where user_id = p_user_id;
    -- No more family alerts on their phones
    delete from public.push_subscriptions where user_id = p_user_id;
  end if;
  perform private.note_admin(case when p_block then 'block' else 'unblock' end, v_email);
end;
$$;

-- Written down before the email is sent. Returns where to send it.
create or replace function public.admin_password_email(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  perform private.check_admin();
  select email into v_email from private.people where id = p_user_id;
  if v_email is null then
    raise exception 'USER_NOT_FOUND';
  end if;
  perform private.note_admin('password_email', v_email);
  return v_email;
end;
$$;

create or replace function public.admin_record(p_limit int default 50, p_offset int default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform private.check_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.admin_log),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(l) - 'admin_id' order by l.id desc)
      from (
        select * from public.admin_log
        order by id desc
        limit least(greatest(p_limit, 1), 200)
        offset greatest(p_offset, 0)
      ) l
    ), '[]')
  );
end;
$$;

-- 5. Only people who are logged in can call these. The admin ones check again.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as name, n.nspname as place
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' or (
      n.nspname = 'public' and (
        p.proname like 'admin\_%'
        or p.proname in ('is_admin', 'track_usage', 'report_error', 'count_event')
      )
    )
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.name);
    if f.place = 'public' then
      execute format('grant execute on function %s to authenticated', f.name);
    end if;
  end loop;
end $$;

-- The morning reminders run without a person
grant execute on function public.count_event(text, int) to service_role;

notify pgrst, 'reload schema';
