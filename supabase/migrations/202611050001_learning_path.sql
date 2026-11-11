-- Learning path (Lộ trình học) MVP. A roadmap orders catalog units (kept in the repo, snapshotted into each step) and
-- tracks progress. Only DONE completions are stored; other states are derived on read. A roadmap speaking session is
-- created through create_roadmap_practice_session, which binds it to a launch in the same transaction; free practice
-- is never counted. See docs/plans/2026-11-05-learning-path.md and docs/specs/learning-path-mvp-v1.1.md.
begin;

create table public.learner_roadmaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_code text not null check (goal_code in ('DAILY_COMMUNICATION')),
  content_level text not null check (content_level in ('A1','A2','B1','B2','C1','C2')),
  minutes_per_day integer not null check (minutes_per_day in (5, 10, 15, 20, 30)),
  catalog_version text not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE','ARCHIVED')),
  revision integer not null default 1 check (revision >= 1),
  request_id uuid not null,
  request_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz null,
  constraint learner_roadmaps_archived_check check ((status = 'ACTIVE') = (archived_at is null)),
  unique (user_id, request_id)
);
-- At most one ACTIVE roadmap per learner, enforced by the database.
create unique index learner_roadmaps_one_active on public.learner_roadmaps(user_id) where status = 'ACTIVE';

create table public.learner_roadmap_steps (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.learner_roadmaps(id) on delete cascade,
  unit_id text not null,
  unit_version integer not null check (unit_version >= 1),
  order_index integer not null check (order_index >= 1),
  selection_reason text not null check (selection_reason in ('GOAL_MATCH','CORE_FOUNDATION')),
  snapshot jsonb not null check (jsonb_typeof(snapshot -> 'activities') = 'array'),
  created_at timestamptz not null default now(),
  unique (roadmap_id, unit_id),
  unique (roadmap_id, order_index)
);

create table public.roadmap_launches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  roadmap_id uuid not null references public.learner_roadmaps(id) on delete cascade,
  step_id uuid not null references public.learner_roadmap_steps(id) on delete cascade,
  activity_id text not null,
  activity_version integer not null check (activity_version >= 1),
  purpose text not null check (purpose in ('INITIAL','REPEAT')),
  source_kind text not null default 'GENERAL_PRACTICE' check (source_kind = 'GENERAL_PRACTICE'),
  practice_session_id uuid not null unique references public.practice_sessions(id) on delete cascade,
  question_codes text[] not null check (cardinality(question_codes) between 1 and 20),
  request_id uuid not null,
  request_hash text not null,
  created_at timestamptz not null default now(),
  unique (user_id, request_id)
);
create index roadmap_launches_activity on public.roadmap_launches(user_id, activity_id, activity_version, created_at desc);

create table public.roadmap_activity_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id text not null,
  activity_version integer not null check (activity_version >= 1),
  activity_type text not null check (activity_type in ('VOCAB','GRAMMAR_TIP','SPEAKING')),
  completion_source text not null check (completion_source in ('ACKNOWLEDGED','SOURCE_SESSION')),
  source_kind text null check (source_kind = 'GENERAL_PRACTICE'),
  source_session_id uuid null references public.practice_sessions(id) on delete set null,
  completed_at timestamptz not null default now(),
  unique (user_id, activity_id, activity_version),
  -- Only light knowledge may be self-acknowledged; speaking needs a source session (kept as history if it is deleted later).
  constraint roadmap_activity_progress_source_check check (
    (completion_source = 'ACKNOWLEDGED' and activity_type in ('VOCAB','GRAMMAR_TIP') and source_kind is null and source_session_id is null)
    or (completion_source = 'SOURCE_SESSION' and activity_type = 'SPEAKING' and source_kind = 'GENERAL_PRACTICE')
  )
);
-- One source session completes at most one activity.
create unique index roadmap_activity_progress_one_session
  on public.roadmap_activity_progress(source_kind, source_session_id) where source_session_id is not null;

alter table public.learner_roadmaps enable row level security;
alter table public.learner_roadmap_steps enable row level security;
alter table public.roadmap_launches enable row level security;
alter table public.roadmap_activity_progress enable row level security;
revoke all on public.learner_roadmaps, public.learner_roadmap_steps, public.roadmap_launches, public.roadmap_activity_progress from anon, authenticated;

-- Saves a confirmed roadmap. A replayed request id returns the roadmap it created; replacing an ACTIVE roadmap needs
-- its current revision and archives it in the same transaction. Steps arrive already selected from the catalog.
create function public.confirm_learner_roadmap(
  p_user_id uuid, p_request_id uuid, p_request_hash text, p_goal_code text, p_content_level text,
  p_minutes integer, p_catalog_version text, p_steps jsonb, p_expected_revision integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing learner_roadmaps%rowtype;
  v_active learner_roadmaps%rowtype;
  v_roadmap_id uuid;
begin
  select * into v_existing from learner_roadmaps where user_id = p_user_id and request_id = p_request_id;
  if found then
    if v_existing.request_hash <> p_request_hash then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return jsonb_build_object('roadmap_id', v_existing.id, 'revision', v_existing.revision, 'replayed', true);
  end if;

  if jsonb_typeof(p_steps) <> 'array' or jsonb_array_length(p_steps) < 3 then
    raise exception 'NO_CONTENT';
  end if;

  select * into v_active from learner_roadmaps where user_id = p_user_id and status = 'ACTIVE' for update;
  if found then
    if p_expected_revision is null or p_expected_revision <> v_active.revision then
      raise exception 'CONFLICT_REVISION';
    end if;
    update learner_roadmaps set status = 'ARCHIVED', archived_at = now(), updated_at = now() where id = v_active.id;
  elsif p_expected_revision is not null then
    raise exception 'CONFLICT_REVISION';
  end if;

  begin
    insert into learner_roadmaps(user_id, goal_code, content_level, minutes_per_day, catalog_version, request_id, request_hash)
    values (p_user_id, p_goal_code, p_content_level, p_minutes, p_catalog_version, p_request_id, p_request_hash)
    returning id into v_roadmap_id;
  exception when unique_violation then
    -- A concurrent confirm won: the same request replays it, anything else is a conflict.
    select * into v_existing from learner_roadmaps where user_id = p_user_id and request_id = p_request_id;
    if found and v_existing.request_hash = p_request_hash then
      return jsonb_build_object('roadmap_id', v_existing.id, 'revision', v_existing.revision, 'replayed', true);
    end if;
    raise exception 'CONFLICT_REVISION';
  end;

  insert into learner_roadmap_steps(roadmap_id, unit_id, unit_version, order_index, selection_reason, snapshot)
  select v_roadmap_id, s ->> 'unit_id', (s ->> 'unit_version')::integer, (s ->> 'order_index')::integer, s ->> 'selection_reason', s -> 'snapshot'
  from jsonb_array_elements(p_steps) s;

  return jsonb_build_object('roadmap_id', v_roadmap_id, 'revision', 1, 'replayed', false);
end;
$$;

-- Changing only the daily minutes keeps the roadmap and its steps (spec §7.7).
create function public.update_roadmap_minutes(p_user_id uuid, p_roadmap_id uuid, p_minutes integer, p_expected_revision integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_revision integer;
begin
  update learner_roadmaps
  set minutes_per_day = p_minutes, revision = revision + 1, updated_at = now()
  where id = p_roadmap_id and user_id = p_user_id and status = 'ACTIVE' and revision = p_expected_revision
  returning revision into v_revision;
  if v_revision is null then
    if exists (select 1 from learner_roadmaps where id = p_roadmap_id and user_id = p_user_id and status = 'ACTIVE') then
      raise exception 'CONFLICT_REVISION';
    end if;
    raise exception 'NOT_FOUND';
  end if;
  return jsonb_build_object('revision', v_revision);
end;
$$;

-- Creates (or resumes) the practice session for a roadmap SPEAKING activity. The question set comes from the step
-- snapshot, never from the client; the session, its question snapshot and the launch are written in one transaction.
create function public.create_roadmap_practice_session(
  p_user_id uuid, p_roadmap_id uuid, p_step_id uuid, p_activity_id text,
  p_request_id uuid, p_request_hash text, p_repeat boolean default false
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

  if not p_repeat then
    select l.* into v_launch
    from roadmap_launches l
    join practice_sessions ps on ps.id = l.practice_session_id
    where l.roadmap_id = p_roadmap_id and l.activity_id = p_activity_id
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

  insert into roadmap_launches(user_id, roadmap_id, step_id, activity_id, activity_version, purpose, practice_session_id, question_codes, request_id, request_hash)
  values (p_user_id, p_roadmap_id, p_step_id, p_activity_id, (v_activity ->> 'version')::integer,
          case when p_repeat then 'REPEAT' else 'INITIAL' end, v_session_id, v_codes, p_request_id, p_request_hash)
  returning id into v_launch_id;

  return query select v_launch_id, v_session_id, false, false;
end;
$$;

-- Records SPEAKING completions for the learner's launched sessions that meet spec §7.5: owned General practice
-- (not Quick Check), COMPLETED, a GENERAL assessment saved, every question transcribed, and exactly the assigned
-- question codes in order. Idempotent: replays, retries and a second device insert nothing new.
create function public.sync_roadmap_completions(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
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
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Read-only: the learner's launches with the state of each bound session, for status, assessment and review display.
create function public.list_roadmap_launch_states(p_user_id uuid)
returns table(
  launch_id uuid, roadmap_id uuid, step_id uuid, activity_id text, activity_version integer, session_id uuid,
  session_status text, has_assessment boolean, recommendation_tags jsonb, created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.roadmap_id, l.step_id, l.activity_id, l.activity_version, s.id, s.status::text,
         a.id is not null, coalesce(a.raw_output -> 'recommendation_tags', '[]'::jsonb), l.created_at
  from roadmap_launches l
  join practice_sessions s on s.id = l.practice_session_id and s.user_id = p_user_id
  left join session_assessments a on a.session_id = s.id and a.assessment_mode = 'GENERAL'
  where l.user_id = p_user_id
  order by l.created_at desc, l.id desc;
$$;

revoke all on function public.confirm_learner_roadmap(uuid, uuid, text, text, text, integer, text, jsonb, integer) from public, anon, authenticated;
revoke all on function public.update_roadmap_minutes(uuid, uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.create_roadmap_practice_session(uuid, uuid, uuid, text, uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.sync_roadmap_completions(uuid) from public, anon, authenticated;
revoke all on function public.list_roadmap_launch_states(uuid) from public, anon, authenticated;
grant execute on function public.confirm_learner_roadmap(uuid, uuid, text, text, text, integer, text, jsonb, integer) to service_role;
grant execute on function public.update_roadmap_minutes(uuid, uuid, integer, integer) to service_role;
grant execute on function public.create_roadmap_practice_session(uuid, uuid, uuid, text, uuid, text, boolean) to service_role;
grant execute on function public.sync_roadmap_completions(uuid) to service_role;
grant execute on function public.list_roadmap_launch_states(uuid) to service_role;

commit;
