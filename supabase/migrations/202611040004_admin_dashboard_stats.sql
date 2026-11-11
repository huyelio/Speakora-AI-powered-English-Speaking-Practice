-- Admin dashboard numbers. Days are calendar days in Vietnam time, like the weekly leaderboard.
-- Learners are onboarded profiles (admins are learners too and are counted). Sessions count every
-- session kind by created_at, guest IELTS sessions included. Failed jobs are processing_jobs in FAILED.
begin;

create function public.admin_dashboard_stats(p_days integer)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') - make_interval(days => least(greatest(p_days, 1), 365) - 1))
             at time zone 'Asia/Ho_Chi_Minh' as starts
  ),
  sessions as (
    select 'PRACTICE'::text as kind, s.user_id, s.created_at from practice_sessions s, bounds b where s.created_at >= b.starts
    union all
    select 'PRONUNCIATION', s.user_id, s.created_at from pronunciation_sessions s, bounds b where s.created_at >= b.starts
    union all
    select 'VOCABULARY', s.user_id, s.created_at from vocabulary_sessions s, bounds b where s.created_at >= b.starts
    union all
    select 'CONVERSATION', s.user_id, s.created_at from conversation_sessions s, bounds b where s.created_at >= b.starts
  ),
  per_day as (
    select (created_at at time zone 'Asia/Ho_Chi_Minh')::date as day, kind, count(*)::integer as sessions
    from sessions
    group by 1, 2
  )
  select jsonb_build_object(
    'from', ((select starts from bounds) at time zone 'Asia/Ho_Chi_Minh')::date,
    'days', least(greatest(p_days, 1), 365),
    'learners_total', (select count(*) from profiles where onboarding_completed_at is not null),
    'learners_new', (select count(*) from profiles p, bounds b where p.onboarding_completed_at is not null and p.created_at >= b.starts),
    'active_learners', (select count(distinct user_id) from sessions where user_id is not null),
    'sessions_per_day', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'sessions', sessions) order by day, kind) from per_day), '[]'::jsonb),
    'failed_jobs_total', (select count(*) from processing_jobs where status = 'FAILED'),
    'failed_jobs_window', (select count(*) from processing_jobs j, bounds b where j.status = 'FAILED' and j.updated_at >= b.starts)
  );
$$;

revoke all on function public.admin_dashboard_stats(integer) from public, anon, authenticated;
grant execute on function public.admin_dashboard_stats(integer) to service_role;

commit;
