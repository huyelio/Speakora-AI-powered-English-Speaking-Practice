-- Admin learners and account locking (phase 2.4). A lock blocks new requests at once: the server's
-- getRequestUser() treats a locked user as signed out, and sign-in refuses them. Jobs already queued finish.
-- Admins can lock neither themselves nor another admin. Locked learners leave the weekly leaderboard.
begin;

create table public.user_account_locks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  locked_by uuid null,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  locked_at timestamptz not null default now()
);

alter table public.user_account_locks enable row level security;
revoke all on public.user_account_locks from anon, authenticated;

-- Per-user subqueries run over every account before paging; fine at this app's size (hundreds of users).
create function public.admin_list_learners(p_q text, p_status text, p_limit integer, p_offset integer)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with base as (
    select u.id, u.email::text as email, u.created_at, u.last_sign_in_at,
           p.display_name, p.onboarding_completed_at is not null as onboarded,
           exists (select 1 from user_roles r where r.user_id = u.id) as is_admin,
           l.locked_at, l.reason as lock_reason,
           coalesce((select sum(e.amount) from xp_events e where e.user_id = u.id), 0)::integer as xp,
           greatest(
             (select max(s.created_at) from practice_sessions s where s.user_id = u.id),
             (select max(s.created_at) from pronunciation_sessions s where s.user_id = u.id),
             (select max(s.created_at) from vocabulary_sessions s where s.user_id = u.id),
             (select max(s.created_at) from conversation_sessions s where s.user_id = u.id)
           ) as last_active_at
    from auth.users u
    left join profiles p on p.user_id = u.id
    left join user_account_locks l on l.user_id = u.id
    where p_q is null or u.email ilike '%' || p_q || '%' or p.display_name ilike '%' || p_q || '%'
  ),
  filtered as (
    select * from base
    where p_status is null
       or (p_status = 'LOCKED' and locked_at is not null)
       or (p_status = 'ADMIN' and is_admin)
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id)
      from (
        select * from filtered
        order by created_at desc, id
        limit least(greatest(coalesce(p_limit, 25), 1), 100)
        offset greatest(coalesce(p_offset, 0), 0)
      ) x
    ), '[]'::jsonb)
  );
$$;

create function public.admin_get_learner(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'created_at', u.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'display_name', p.display_name,
    'level', p.level,
    'onboarded', p.onboarding_completed_at is not null,
    'is_admin', exists (select 1 from user_roles r where r.user_id = u.id),
    'lock', (select jsonb_build_object('reason', l.reason, 'locked_at', l.locked_at, 'locked_by', l.locked_by)
             from user_account_locks l where l.user_id = u.id),
    'xp', coalesce((select sum(e.amount) from xp_events e where e.user_id = u.id), 0),
    'current_streak', coalesce((select s.current_streak from user_streaks s where s.user_id = u.id), 0),
    'longest_streak', coalesce((select s.longest_streak from user_streaks s where s.user_id = u.id), 0),
    'sessions', jsonb_build_object(
      'PRACTICE', (select count(*) from practice_sessions s where s.user_id = u.id),
      'PRONUNCIATION', (select count(*) from pronunciation_sessions s where s.user_id = u.id),
      'VOCABULARY', (select count(*) from vocabulary_sessions s where s.user_id = u.id),
      'CONVERSATION', (select count(*) from conversation_sessions s where s.user_id = u.id)
    ),
    'recent', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from (
        select * from (
          select 'PRACTICE'::text as kind, s.id, s.status::text as status, s.created_at, t.name as topic
          from practice_sessions s left join topics t on t.id = s.topic_id where s.user_id = u.id
          union all
          select 'PRONUNCIATION', s.id, s.status, s.created_at, t.name
          from pronunciation_sessions s left join topics t on t.id = s.topic_id where s.user_id = u.id
          union all
          select 'VOCABULARY', s.id, s.status, s.created_at, t.name
          from vocabulary_sessions s left join topics t on t.id = s.topic_id where s.user_id = u.id
          union all
          select 'CONVERSATION', s.id, s.status, s.created_at, null
          from conversation_sessions s where s.user_id = u.id
        ) all_sessions
        order by created_at desc
        limit 10
      ) r
    ), '[]'::jsonb)
  )
  into v_result
  from auth.users u
  left join profiles p on p.user_id = u.id
  where u.id = p_user_id;

  if v_result is null then
    raise exception 'NOT_FOUND';
  end if;
  return v_result;
end;
$$;

create function public.admin_lock_user(p_actor uuid, p_user_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if p_actor = p_user_id then
    raise exception 'CANNOT_LOCK_SELF';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'NOT_FOUND';
  end if;
  if exists (select 1 from user_roles where user_id = p_user_id) then
    raise exception 'CANNOT_LOCK_ADMIN';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 then
    raise exception 'INVALID_INPUT';
  end if;

  insert into user_account_locks(user_id, locked_by, reason)
  values (p_user_id, p_actor, btrim(p_reason))
  on conflict (user_id) do nothing;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'ALREADY_LOCKED';
  end if;

  perform write_admin_audit(p_actor, 'USER_LOCK', 'user', p_user_id::text, null, jsonb_build_object('reason', btrim(p_reason)));
  return jsonb_build_object('locked', true);
end;
$$;

create function public.admin_unlock_user(p_actor uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lock user_account_locks%rowtype;
begin
  delete from user_account_locks where user_id = p_user_id returning * into v_lock;
  if not found then
    raise exception 'NOT_LOCKED';
  end if;
  perform write_admin_audit(
    p_actor, 'USER_UNLOCK', 'user', p_user_id::text,
    jsonb_build_object('reason', v_lock.reason, 'locked_at', v_lock.locked_at, 'locked_by', v_lock.locked_by), null
  );
  return jsonb_build_object('locked', false);
end;
$$;

-- Same signature, return shape and body as 202610280002, plus: locked learners are not ranked.
create or replace function public.get_weekly_leaderboard(p_user_id uuid, p_weeks_ago integer default 0)
returns table (
  "position" integer,
  list_index integer,
  display_name text,
  weekly_xp integer,
  is_viewer boolean,
  participants integer,
  week_start timestamptz,
  week_end timestamptz
)
language sql stable security definer set search_path = public as $$
  with bounds as (
    select (date_trunc('week', now() at time zone 'Asia/Ho_Chi_Minh') - make_interval(weeks => greatest(p_weeks_ago, 0)))
             at time zone 'Asia/Ho_Chi_Minh' as starts
  ),
  totals as (
    select e.user_id, sum(e.amount)::integer as xp, max(e.created_at) as reached_at
    from xp_events e, bounds b
    where e.created_at >= b.starts and e.created_at < b.starts + interval '7 days'
    group by e.user_id
  ),
  ranked as (
    select t.user_id, p.display_name, t.xp,
      rank() over (order by t.xp desc)::integer as pos,
      row_number() over (order by t.xp desc, t.reached_at asc)::integer as ord,
      count(*) over ()::integer as total
    from totals t
    join profiles p on p.user_id = t.user_id
    where p.show_on_leaderboard and t.xp > 0
      and not exists (select 1 from user_account_locks l where l.user_id = t.user_id)
  ),
  viewer as (select ord from ranked where user_id = p_user_id)
  select r.pos, r.ord, r.display_name, r.xp, r.user_id = p_user_id, r.total, b.starts, b.starts + interval '7 days'
  from ranked r, bounds b
  where r.ord <= 10 or r.ord between (select ord from viewer) - 1 and (select ord from viewer) + 1
  order by r.ord;
$$;

revoke all on function public.get_weekly_leaderboard(uuid, integer) from public, anon, authenticated;
grant execute on function public.get_weekly_leaderboard(uuid, integer) to service_role;
revoke all on function public.admin_list_learners(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_get_learner(uuid) from public, anon, authenticated;
revoke all on function public.admin_lock_user(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.admin_unlock_user(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_list_learners(text, text, integer, integer) to service_role;
grant execute on function public.admin_get_learner(uuid) to service_role;
grant execute on function public.admin_lock_user(uuid, uuid, text) to service_role;
grant execute on function public.admin_unlock_user(uuid, uuid) to service_role;

commit;
