-- Roadmap rewards. A finished roadmap task gives ROADMAP_ACTIVITY (+10 XP) and the task that finishes a step also gives
-- ROADMAP_STEP (+30 XP). XP is granted only by the call that records the completion, so completions saved before this
-- migration are never rewarded afterwards, and replays add nothing (idempotency keys below). Roadmap XP does not count
-- towards the daily goal or the streak, which stay answer-based. See docs/plans/2026-11-19-step-page-tasks-and-rewards.md.
begin;

-- Same lookup as 202610280001: the amount rule is replaced as a whole.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.xp_events'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%amount%'
  loop
    execute format('alter table public.xp_events drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.xp_events
  add column roadmap_step_id uuid references public.learner_roadmap_steps(id) on delete set null,
  drop constraint xp_events_event_type_check,
  add constraint xp_events_event_type_check
    check (event_type in ('ANSWER', 'SESSION', 'DAILY_GOAL', 'FIRST_TOPIC', 'CONVERSATION', 'ROADMAP_ACTIVITY', 'ROADMAP_STEP')),
  add constraint xp_events_amount_check check (
    (event_type = 'ANSWER' and amount = 10)
    or (event_type = 'SESSION' and amount = 25)
    or (event_type = 'DAILY_GOAL' and amount = 30)
    or (event_type = 'FIRST_TOPIC' and amount = 20)
    or (event_type = 'CONVERSATION' and amount = 25)
    or (event_type = 'ROADMAP_ACTIVITY' and amount = 10)
    or (event_type = 'ROADMAP_STEP' and amount = 30)
  );

-- Internal: rewards for one activity completion that was just recorded. Grants the activity XP, and the step XP when
-- every required tracked activity of the step's snapshot is now done. Both inserts are idempotent.
create function public.award_roadmap_rewards(p_user_id uuid, p_step_id uuid, p_activity_id text, p_activity_version integer)
returns table(activity_xp integer, step_xp integer, step_completed boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_activity_xp integer := 0;
  v_step_xp integer := 0;
  v_complete boolean;
begin
  insert into xp_events(user_id, event_type, amount, roadmap_step_id, idempotency_key)
  values (p_user_id, 'ROADMAP_ACTIVITY', 10, p_step_id, 'ROADMAP_ACTIVITY:' || p_user_id || ':' || p_activity_id || ':' || p_activity_version)
  on conflict (idempotency_key) do nothing;
  if found then v_activity_xp := 10; end if;

  select not exists (
    select 1
    from learner_roadmap_steps s, jsonb_array_elements(s.snapshot -> 'activities') a
    where s.id = p_step_id
      and coalesce((a ->> 'required')::boolean, false)
      and a ->> 'type' in ('VOCAB', 'GRAMMAR_TIP', 'SPEAKING')
      and not exists (
        select 1 from roadmap_activity_progress p
        where p.user_id = p_user_id and p.activity_id = a ->> 'id' and p.activity_version = (a ->> 'version')::integer
      )
  ) into v_complete;

  if v_complete then
    insert into xp_events(user_id, event_type, amount, roadmap_step_id, idempotency_key)
    values (p_user_id, 'ROADMAP_STEP', 30, p_step_id, 'ROADMAP_STEP:' || p_user_id || ':' || p_step_id)
    on conflict (idempotency_key) do nothing;
    if found then v_step_xp := 30; end if;
  end if;

  return query select v_activity_xp, v_step_xp, v_step_xp > 0;
end;
$$;

-- The learner's XP total and level, as rules.ts levelFromXp computes it.
create function public.roadmap_xp_totals(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('total_xp', t.total, 'level', floor(t.total / 250) + 1)
  from (select coalesce(sum(amount), 0)::bigint as total from xp_events where user_id = p_user_id) t;
$$;

-- "Đã học" for VOCAB / GRAMMAR_TIP of the learner's ACTIVE roadmap: records the completion and its rewards in one
-- transaction. The caller has already checked the vocabulary practice. A replay records nothing and awards 0 XP.
create function public.complete_roadmap_activity(p_user_id uuid, p_step_id uuid, p_activity_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_activity jsonb;
  v_reward record;
begin
  select r.status into v_status
  from learner_roadmap_steps s join learner_roadmaps r on r.id = s.roadmap_id
  where s.id = p_step_id and r.user_id = p_user_id;
  if v_status is null then raise exception 'NOT_FOUND'; end if;

  select a into v_activity
  from learner_roadmap_steps s, jsonb_array_elements(s.snapshot -> 'activities') a
  where s.id = p_step_id and a ->> 'id' = p_activity_id;
  if v_activity is null then raise exception 'NOT_FOUND'; end if;
  if v_activity ->> 'type' not in ('VOCAB', 'GRAMMAR_TIP') then raise exception 'INVALID_ACTIVITY_TYPE'; end if;
  if v_status <> 'ACTIVE' then raise exception 'ROADMAP_NOT_ACTIVE'; end if;

  insert into roadmap_activity_progress(user_id, activity_id, activity_version, activity_type, completion_source)
  values (p_user_id, p_activity_id, (v_activity ->> 'version')::integer, v_activity ->> 'type', 'ACKNOWLEDGED')
  on conflict do nothing;
  if found then
    select * into v_reward from award_roadmap_rewards(p_user_id, p_step_id, p_activity_id, (v_activity ->> 'version')::integer);
  else
    select 0 as activity_xp, 0 as step_xp, false as step_completed into v_reward;
  end if;

  return roadmap_xp_totals(p_user_id) || jsonb_build_object(
    'activity_xp', v_reward.activity_xp, 'step_xp', v_reward.step_xp, 'step_completed', v_reward.step_completed);
end;
$$;

-- Same completion rules as 202611050001; now also rewards each SPEAKING completion it records, against the step of
-- the launch that produced it, and reports those rewards.
drop function public.sync_roadmap_completions(uuid);
create function public.sync_roadmap_completions(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_reward record;
  v_count integer := 0;
  v_rewards jsonb := '[]'::jsonb;
begin
  for v_row in
    with inserted as (
      insert into roadmap_activity_progress(user_id, activity_id, activity_version, activity_type, completion_source, source_kind, source_session_id, completed_at)
      select distinct on (l.activity_id, l.activity_version)
        l.user_id, l.activity_id, l.activity_version, 'SPEAKING', 'SOURCE_SESSION', 'GENERAL_PRACTICE', s.id, coalesce(s.completed_at, now())
      from roadmap_launches l
      join practice_sessions s on s.id = l.practice_session_id
      where l.user_id = p_user_id
        and s.user_id = p_user_id
        and s.mode = 'GENERAL'
        and s.session_kind is null
        and s.status = 'COMPLETED'
        and exists (select 1 from session_assessments a where a.session_id = s.id and a.assessment_mode = 'GENERAL')
        and (select array_agg(sq.prompt_snapshot ->> 'code' order by sq.sequence_no) from session_questions sq where sq.session_id = s.id) = l.question_codes
        and not exists (
          select 1
          from session_questions sq
          left join user_answers ua on ua.session_question_id = sq.id and ua.status = 'TRANSCRIBED'
          left join transcripts tr on tr.answer_id = ua.id
          where sq.session_id = s.id and tr.id is null
        )
      order by l.activity_id, l.activity_version, s.completed_at, l.id
      on conflict do nothing
      returning activity_id, activity_version, source_session_id
    )
    select i.activity_id, i.activity_version, l.step_id
    from inserted i join roadmap_launches l on l.practice_session_id = i.source_session_id
  loop
    v_count := v_count + 1;
    select * into v_reward from award_roadmap_rewards(p_user_id, v_row.step_id, v_row.activity_id, v_row.activity_version);
    v_rewards := v_rewards || jsonb_build_object(
      'step_id', v_row.step_id, 'activity_id', v_row.activity_id,
      'activity_xp', v_reward.activity_xp, 'step_xp', v_reward.step_xp, 'step_completed', v_reward.step_completed);
  end loop;
  return roadmap_xp_totals(p_user_id) || jsonb_build_object('updated', v_count, 'rewards', v_rewards);
end;
$$;

revoke all on function public.award_roadmap_rewards(uuid, uuid, text, integer) from public, anon, authenticated;
revoke all on function public.roadmap_xp_totals(uuid) from public, anon, authenticated;
revoke all on function public.complete_roadmap_activity(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.sync_roadmap_completions(uuid) from public, anon, authenticated;
grant execute on function public.award_roadmap_rewards(uuid, uuid, text, integer) to service_role;
grant execute on function public.roadmap_xp_totals(uuid) to service_role;
grant execute on function public.complete_roadmap_activity(uuid, uuid, text) to service_role;
grant execute on function public.sync_roadmap_completions(uuid) to service_role;

commit;
