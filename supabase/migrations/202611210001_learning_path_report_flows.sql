-- Learning path flows of the graduation report (docs/plans/2026-11-21-learning-path-report-flows.md):
-- goals for every profile learning need, error-based review with its own completion, and the stored daily plan.

-- 1. Goals: one per profile learning need except IELTS and TOEIC. Steps are generated from the banks in the app.
alter table public.learner_roadmaps drop constraint learner_roadmaps_goal_code_check;
alter table public.learner_roadmaps add constraint learner_roadmaps_goal_code_check check (goal_code in (
  'DAILY_COMMUNICATION','SOCIAL','TRAVEL','WORK','INTERVIEW','STUDY','STUDY_ABROAD','PRESENTATION','SELF_DEVELOPMENT'));

-- 2. Review. A speaking review is a new session launched for a suggestion: purpose REVIEW, with the graded session
-- that raised it and its skill tag. No foreign key on the source, so the history survives a deleted session.
alter table public.roadmap_launches drop constraint roadmap_launches_purpose_check;
alter table public.roadmap_launches add column review_source_session_id uuid null;
alter table public.roadmap_launches add column review_tag text null;
alter table public.roadmap_launches add constraint roadmap_launches_purpose_check check (
  (purpose in ('INITIAL','REPEAT') and review_source_session_id is null and review_tag is null)
  or (purpose = 'REVIEW' and review_source_session_id is not null and review_tag in ('VOCABULARY','GRAMMAR','FLUENCY','COHERENCE')));

-- A review done for one suggestion: the graded session that raised it and the activity it pointed to. Knowledge is
-- acknowledged; speaking needs a new graded REVIEW session. It never touches the original completion.
create table public.roadmap_review_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  roadmap_id uuid not null references public.learner_roadmaps(id) on delete cascade,
  step_id uuid not null references public.learner_roadmap_steps(id) on delete cascade,
  target_activity_id text not null,
  target_activity_version integer not null check (target_activity_version >= 1),
  target_type text not null check (target_type in ('VOCAB','GRAMMAR_TIP','SPEAKING')),
  tag text not null check (tag in ('VOCABULARY','GRAMMAR','FLUENCY','COHERENCE')),
  source_session_id uuid not null,
  completion_source text not null check (completion_source in ('ACKNOWLEDGED','SOURCE_SESSION')),
  review_session_id uuid null references public.practice_sessions(id) on delete set null,
  completed_at timestamptz not null default now(),
  unique (user_id, source_session_id, target_activity_id),
  constraint roadmap_review_completions_source_check check (
    (completion_source = 'ACKNOWLEDGED' and target_type in ('VOCAB','GRAMMAR_TIP'))
    or (completion_source = 'SOURCE_SESSION' and target_type = 'SPEAKING'))
);
alter table public.roadmap_review_completions enable row level security;
revoke all on public.roadmap_review_completions from anon, authenticated;

-- "Mình đã ôn xong" for a knowledge review of the learner's ACTIVE roadmap. The caller has checked that the
-- suggestion is shown now (and the vocabulary practice); this checks ownership, the activity and that the source is a
-- graded session launched from the same step. A replay records nothing. No XP: the report gives reviews none.
create function public.complete_roadmap_review(
  p_user_id uuid, p_step_id uuid, p_target_activity_id text, p_tag text, p_source_session_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_roadmap_id uuid;
  v_activity jsonb;
begin
  select r.status, r.id into v_status, v_roadmap_id
  from learner_roadmap_steps s join learner_roadmaps r on r.id = s.roadmap_id
  where s.id = p_step_id and r.user_id = p_user_id;
  if v_status is null then raise exception 'NOT_FOUND'; end if;

  select a into v_activity
  from learner_roadmap_steps s, jsonb_array_elements(s.snapshot -> 'activities') a
  where s.id = p_step_id and a ->> 'id' = p_target_activity_id;
  if v_activity is null then raise exception 'NOT_FOUND'; end if;
  if v_activity ->> 'type' not in ('VOCAB', 'GRAMMAR_TIP') then raise exception 'INVALID_ACTIVITY_TYPE'; end if;
  if v_status <> 'ACTIVE' then raise exception 'ROADMAP_NOT_ACTIVE'; end if;

  if not exists (
    select 1 from roadmap_launches l
    join practice_sessions ps on ps.id = l.practice_session_id
    where l.user_id = p_user_id and l.step_id = p_step_id and l.practice_session_id = p_source_session_id
      and ps.status = 'COMPLETED'
      and exists (select 1 from session_assessments a where a.session_id = ps.id and a.assessment_mode = 'GENERAL')
  ) then
    raise exception 'NOT_FOUND';
  end if;

  insert into roadmap_review_completions(user_id, roadmap_id, step_id, target_activity_id, target_activity_version, target_type,
    tag, source_session_id, completion_source)
  values (p_user_id, v_roadmap_id, p_step_id, p_target_activity_id, (v_activity ->> 'version')::integer, v_activity ->> 'type',
    p_tag, p_source_session_id, 'ACKNOWLEDGED')
  on conflict do nothing;
  return jsonb_build_object('recorded', found);
end;
$$;

-- Same as 202611050001, plus speaking reviews: with p_review_source_session_id the launch is a REVIEW of that graded
-- session (it must be a launch of the same activity in this roadmap) and always gets a new session, except that an
-- in-progress review of the same suggestion is resumed. Ordinary launches never resume a review session.
drop function public.create_roadmap_practice_session(uuid, uuid, uuid, text, uuid, text, boolean);
create function public.create_roadmap_practice_session(
  p_user_id uuid, p_roadmap_id uuid, p_step_id uuid, p_activity_id text,
  p_request_id uuid, p_request_hash text, p_repeat boolean default false,
  p_review_source_session_id uuid default null, p_review_tag text default null
)
returns table(launch_id uuid, session_id uuid, replayed boolean, resumed boolean)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_status text;
  v_launch roadmap_launches%rowtype;
  v_activity jsonb;
  v_codes text[];
  v_topic_id uuid;
  v_question_ids uuid[];
  v_session_id uuid;
  v_launch_id uuid;
  v_review boolean := p_review_source_session_id is not null;
begin
  -- Serialises launches of one roadmap, so a double click cannot create two sessions.
  select r.status into v_status from learner_roadmaps r where r.id = p_roadmap_id and r.user_id = p_user_id for update;
  if v_status is null then
    raise exception 'NOT_FOUND';
  end if;

  select * into v_launch from roadmap_launches l where l.user_id = p_user_id and l.request_id = p_request_id;
  if found then
    if v_launch.request_hash <> p_request_hash then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return query select v_launch.id, v_launch.practice_session_id, true, false;
    return;
  end if;

  if v_status <> 'ACTIVE' then
    raise exception 'ROADMAP_NOT_ACTIVE';
  end if;

  select a into v_activity
  from learner_roadmap_steps s, jsonb_array_elements(s.snapshot -> 'activities') a
  where s.id = p_step_id and s.roadmap_id = p_roadmap_id and a ->> 'id' = p_activity_id;
  if v_activity is null then
    raise exception 'NOT_FOUND';
  end if;
  if v_activity ->> 'type' <> 'SPEAKING' then
    raise exception 'INVALID_ACTIVITY_TYPE';
  end if;

  if v_review then
    if p_review_tag is null or p_review_tag not in ('VOCABULARY','GRAMMAR','FLUENCY','COHERENCE') then
      raise exception 'INVALID_INPUT';
    end if;
    if not exists (
      select 1 from roadmap_launches l
      where l.user_id = p_user_id and l.roadmap_id = p_roadmap_id and l.activity_id = p_activity_id
        and l.practice_session_id = p_review_source_session_id
    ) then
      raise exception 'NOT_FOUND';
    end if;
    select l.* into v_launch
    from roadmap_launches l
    join practice_sessions ps on ps.id = l.practice_session_id
    where l.roadmap_id = p_roadmap_id and l.activity_id = p_activity_id and l.purpose = 'REVIEW'
      and l.review_source_session_id = p_review_source_session_id and ps.status = 'IN_PROGRESS'
    order by l.created_at desc, l.id desc
    limit 1;
    if found then
      return query select v_launch.id, v_launch.practice_session_id, false, true;
      return;
    end if;
  elsif not p_repeat then
    select l.* into v_launch
    from roadmap_launches l
    join practice_sessions ps on ps.id = l.practice_session_id
    where l.roadmap_id = p_roadmap_id and l.activity_id = p_activity_id and l.purpose <> 'REVIEW'
      and l.activity_version = (v_activity ->> 'version')::integer and ps.status = 'IN_PROGRESS'
    order by l.created_at desc, l.id desc
    limit 1;
    if found then
      return query select v_launch.id, v_launch.practice_session_id, false, true;
      return;
    end if;
  end if;

  select array_agg(code order by ord) into v_codes
  from jsonb_array_elements_text(v_activity -> 'source' -> 'questionCodes') with ordinality c(code, ord);

  select t.id into v_topic_id
  from topics t join practice_modes pm on pm.id = t.mode_id
  where t.slug = v_activity -> 'source' ->> 'topicSlug' and pm.code = 'GENERAL' and t.is_active;

  select array_agg(q.id order by c.ord) into v_question_ids
  from unnest(v_codes) with ordinality c(code, ord)
  join questions q on q.code = c.code and q.topic_id = v_topic_id and q.status = 'ACTIVE';

  if v_topic_id is null or v_codes is null or coalesce(cardinality(v_question_ids), 0) <> cardinality(v_codes) then
    raise exception 'SOURCE_UNAVAILABLE';
  end if;

  select g.session_id into v_session_id
  from create_general_practice_session(p_user_id, v_topic_id, v_question_ids) g
  limit 1;

  insert into roadmap_launches(user_id, roadmap_id, step_id, activity_id, activity_version, purpose, practice_session_id, question_codes,
    request_id, request_hash, review_source_session_id, review_tag)
  values (p_user_id, p_roadmap_id, p_step_id, p_activity_id, (v_activity ->> 'version')::integer,
          case when v_review then 'REVIEW' when p_repeat then 'REPEAT' else 'INITIAL' end, v_session_id, v_codes, p_request_id, p_request_hash,
          p_review_source_session_id, case when v_review then p_review_tag end)
  returning id into v_launch_id;

  return query select v_launch_id, v_session_id, false, false;
end;
$$;

-- Same completion and reward rules as 202611190001, plus: a graded REVIEW session that meets the same conditions
-- records its speaking review (a new session, never an old result). Reviews count in `updated` but earn no XP.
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
  v_reviews integer := 0;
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

  insert into roadmap_review_completions(user_id, roadmap_id, step_id, target_activity_id, target_activity_version, target_type,
    tag, source_session_id, completion_source, review_session_id, completed_at)
  select distinct on (l.review_source_session_id, l.activity_id)
    l.user_id, l.roadmap_id, l.step_id, l.activity_id, l.activity_version, 'SPEAKING',
    l.review_tag, l.review_source_session_id, 'SOURCE_SESSION', s.id, coalesce(s.completed_at, now())
  from roadmap_launches l
  join practice_sessions s on s.id = l.practice_session_id
  where l.user_id = p_user_id
    and l.purpose = 'REVIEW'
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
  order by l.review_source_session_id, l.activity_id, s.completed_at, l.id
  on conflict do nothing;
  get diagnostics v_reviews = row_count;

  return roadmap_xp_totals(p_user_id) || jsonb_build_object('updated', v_count + v_reviews, 'rewards', v_rewards);
end;
$$;

-- Launch states now say which launches are reviews, so a review in progress or being graded can be shown.
drop function public.list_roadmap_launch_states(uuid);
create function public.list_roadmap_launch_states(p_user_id uuid)
returns table(
  launch_id uuid, roadmap_id uuid, step_id uuid, activity_id text, activity_version integer, session_id uuid,
  session_status text, has_assessment boolean, recommendation_tags jsonb, created_at timestamptz,
  purpose text, review_source_session_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.roadmap_id, l.step_id, l.activity_id, l.activity_version, s.id, s.status::text,
         a.id is not null, coalesce(a.raw_output -> 'recommendation_tags', '[]'::jsonb), l.created_at,
         l.purpose, l.review_source_session_id
  from roadmap_launches l
  join practice_sessions s on s.id = l.practice_session_id and s.user_id = p_user_id
  left join session_assessments a on a.session_id = s.id and a.assessment_mode = 'GENERAL'
  where l.user_id = p_user_id
  order by l.created_at desc, l.id desc;
$$;

-- 3. Daily plan: what "Hôm nay học gì?" planned for one local day, so it stays put during the day. Items keep their
-- state (PLANNED, DONE, CANCELLED); replaced items are cancelled, not deleted. The app chooses the items.
create table public.roadmap_daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  timezone_snapshot text not null,
  roadmap_id uuid not null references public.learner_roadmaps(id) on delete cascade,
  roadmap_revision integer not null check (roadmap_revision >= 1),
  minutes_per_day integer not null check (minutes_per_day in (5, 10, 15, 20, 30)),
  revision integer not null default 1 check (revision >= 1),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, local_date)
);
alter table public.roadmap_daily_plans enable row level security;
revoke all on public.roadmap_daily_plans from anon, authenticated;

-- Saves today's plan: inserts the day's row when p_expected_revision is null, otherwise updates it only at that
-- revision (CONFLICT_REVISION if another request saved first). Checks the roadmap is the learner's ACTIVE one and
-- the report's limits: at most four active items and one active review.
create function public.save_roadmap_daily_plan(
  p_user_id uuid, p_local_date date, p_timezone text, p_roadmap_id uuid, p_roadmap_revision integer,
  p_minutes integer, p_expected_revision integer, p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_revision integer;
begin
  if not exists (select 1 from learner_roadmaps r where r.id = p_roadmap_id and r.user_id = p_user_id and r.status = 'ACTIVE') then
    raise exception 'ROADMAP_NOT_ACTIVE';
  end if;
  if jsonb_typeof(p_items) <> 'array'
    or (select count(*) from jsonb_array_elements(p_items) i where i ->> 'state' <> 'CANCELLED') > 4
    or (select count(*) from jsonb_array_elements(p_items) i where i ->> 'state' <> 'CANCELLED' and i ->> 'kind' = 'REVIEW') > 1 then
    raise exception 'INVALID_INPUT';
  end if;

  if p_expected_revision is null then
    begin
      insert into roadmap_daily_plans(user_id, local_date, timezone_snapshot, roadmap_id, roadmap_revision, minutes_per_day, items)
      values (p_user_id, p_local_date, p_timezone, p_roadmap_id, p_roadmap_revision, p_minutes, p_items)
      returning revision into v_revision;
    exception when unique_violation then
      raise exception 'CONFLICT_REVISION';
    end;
  else
    update roadmap_daily_plans
    set roadmap_id = p_roadmap_id, roadmap_revision = p_roadmap_revision, minutes_per_day = p_minutes, items = p_items,
        revision = revision + 1, updated_at = now()
    where user_id = p_user_id and local_date = p_local_date and revision = p_expected_revision
    returning revision into v_revision;
    if v_revision is null then
      raise exception 'CONFLICT_REVISION';
    end if;
  end if;
  return jsonb_build_object('revision', v_revision);
end;
$$;

revoke all on function public.complete_roadmap_review(uuid, uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function public.create_roadmap_practice_session(uuid, uuid, uuid, text, uuid, text, boolean, uuid, text) from public, anon, authenticated;
revoke all on function public.sync_roadmap_completions(uuid) from public, anon, authenticated;
revoke all on function public.list_roadmap_launch_states(uuid) from public, anon, authenticated;
revoke all on function public.save_roadmap_daily_plan(uuid, date, text, uuid, integer, integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.complete_roadmap_review(uuid, uuid, text, text, uuid) to service_role;
grant execute on function public.create_roadmap_practice_session(uuid, uuid, uuid, text, uuid, text, boolean, uuid, text) to service_role;
grant execute on function public.sync_roadmap_completions(uuid) to service_role;
grant execute on function public.list_roadmap_launch_states(uuid) to service_role;
grant execute on function public.save_roadmap_daily_plan(uuid, date, text, uuid, integer, integer, integer, jsonb) to service_role;
