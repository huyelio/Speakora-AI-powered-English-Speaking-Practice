-- IELTS test sets. A session is drawn from one published set instead of from the whole bank
-- (docs/plans/2026-12-02-ielts-test-sets.md, docs/architecture/ielts-test-sets.md).
-- A cluster is a question_groups row of the IELTS mode: TOPIC_SET holds the Part 1 questions of one small topic,
-- CUE_CARD_SET holds one cue card and its Part 3 questions. A set links one or more Part 1 clusters and exactly one
-- Part 2+3 cluster. A Part 2+3 cluster belongs to one set only; Part 1 clusters may be shared (the admin RPC caps it).
begin;

create table public.ielts_test_sets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^IELTS_[A-Z0-9_]{1,60}$'),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  version integer not null default 1 check (version >= 1),
  created_by uuid null references auth.users(id) on delete set null,
  updated_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ielts_test_set_groups (
  test_set_id uuid not null references public.ielts_test_sets(id) on delete cascade,
  group_id uuid not null references public.question_groups(id) on delete restrict,
  part text not null check (part in ('PART_1', 'PART_2_3')),
  sequence_no smallint not null check (sequence_no >= 1),
  primary key (test_set_id, group_id)
);

-- One cue card per set, and a cue card cluster in one set only.
create unique index ielts_test_set_groups_one_cue_card on public.ielts_test_set_groups(test_set_id) where part = 'PART_2_3';
create unique index ielts_test_set_groups_cue_card_owner on public.ielts_test_set_groups(group_id) where part = 'PART_2_3';
create index ielts_test_set_groups_group on public.ielts_test_set_groups(group_id);

alter table public.practice_sessions
  add column test_set_id uuid null references public.ielts_test_sets(id) on delete restrict;
create index practice_sessions_test_set on public.practice_sessions(test_set_id) where test_set_id is not null;

alter table public.ielts_test_sets enable row level security;
alter table public.ielts_test_set_groups enable row level security;
revoke all on public.ielts_test_sets, public.ielts_test_set_groups from anon, authenticated;

-- Publish rule: a Part 1 cluster with at least two Part 1 questions, and one Part 2+3 cluster with exactly one cue
-- card and at least two Part 3 questions. Archived questions do not count.
create function public.ielts_test_set_publishable(p_set_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
      select 1
      from ielts_test_set_groups g
      join questions q on q.group_id = g.group_id and q.status <> 'ARCHIVED'
      join question_types qt on qt.id = q.question_type_id and qt.code = 'IELTS_PART_1'
      where g.test_set_id = p_set_id and g.part = 'PART_1'
      group by g.group_id
      having count(*) >= 2
    )
    and (select count(*) from ielts_test_set_groups where test_set_id = p_set_id and part = 'PART_2_3') = 1
    and (
      select count(*)
      from ielts_test_set_groups g
      join questions q on q.group_id = g.group_id and q.status <> 'ARCHIVED'
      join question_types qt on qt.id = q.question_type_id and qt.code = 'IELTS_PART_2_CUE_CARD'
      where g.test_set_id = p_set_id and g.part = 'PART_2_3'
    ) = 1
    and (
      select count(*)
      from ielts_test_set_groups g
      join questions q on q.group_id = g.group_id and q.status <> 'ARCHIVED'
      join question_types qt on qt.id = q.question_type_id and qt.code = 'IELTS_PART_3'
      where g.test_set_id = p_set_id and g.part = 'PART_2_3'
    ) >= 2;
$$;

-- Seed sets T01-T05 from the imported bank (codes IELTS_Tnn_P{1,2,3}_nnn, raw_data/IELTS Test.csv). Part 1 questions
-- are clustered per set and topic, Part 2 and 3 per set. A question already in another group is left alone. On a
-- database without these questions nothing is created.
do $$
declare
  v_mode_id uuid;
begin
  select id into v_mode_id from practice_modes where code = 'IELTS';
  if v_mode_id is null then
    return;
  end if;

  create temporary table ielts_seed on commit drop as
  select s.*,
    case when s.type_code = 'IELTS_PART_1'
      then 'IELTS_' || s.set_no || '_P1_' || upper(replace(s.topic_slug, '-', '_'))
      else 'IELTS_' || s.set_no || '_P23'
    end as group_code
  from (
    select q.id as question_id, q.code, substring(q.code from '^IELTS_(T[0-9]+)_') as set_no, qt.code as type_code,
      q.topic_id, t.slug as topic_slug, t.name as topic_name, q.difficulty_level, q.prompt_text
    from questions q
    join question_types qt on qt.id = q.question_type_id
    join topics t on t.id = q.topic_id
    where q.mode_id = v_mode_id
      and q.code ~ '^IELTS_T[0-9]+_P[123]_[0-9]+$'
      and qt.code in ('IELTS_PART_1', 'IELTS_PART_2_CUE_CARD', 'IELTS_PART_3')
  ) s;

  -- A Part 2+3 cluster takes the cue card's topic and prompt as its title.
  insert into question_groups(mode_id, topic_id, code, group_type, title, shared_context, difficulty_level, status, metadata)
  select distinct on (group_code)
    v_mode_id, topic_id, group_code,
    case when type_code = 'IELTS_PART_1' then 'TOPIC_SET' else 'CUE_CARD_SET' end,
    case when type_code = 'IELTS_PART_1' then topic_name else prompt_text end,
    null, difficulty_level, 'ACTIVE',
    jsonb_build_object('seeded', '202612020001_ielts_test_sets')
  from ielts_seed
  order by group_code, (type_code = 'IELTS_PART_2_CUE_CARD') desc, code
  on conflict (code) do nothing;

  update questions q
  set group_id = g.id, sequence_in_group = s.seq
  from (
    select question_id, group_code, row_number() over (partition by group_code order by code) as seq
    from ielts_seed
  ) s
  join question_groups g on g.code = s.group_code
  where q.id = s.question_id and (q.group_id is null or q.group_id = g.id);

  insert into ielts_test_sets(code, title, status)
  select distinct on (set_no) 'IELTS_' || set_no, set_no || ' · ' || topic_name, 'DRAFT'
  from ielts_seed
  where type_code = 'IELTS_PART_2_CUE_CARD'
  order by set_no, code
  on conflict (code) do nothing;

  insert into ielts_test_set_groups(test_set_id, group_id, part, sequence_no)
  select ts.id, g.id, c.part, row_number() over (partition by ts.id order by c.part, c.first_code)
  from (
    select set_no, group_code, min(code) as first_code,
      case when bool_or(type_code = 'IELTS_PART_1') then 'PART_1' else 'PART_2_3' end as part
    from ielts_seed
    group by set_no, group_code
  ) c
  join ielts_test_sets ts on ts.code = 'IELTS_' || c.set_no
  join question_groups g on g.code = c.group_code
  on conflict do nothing;

  update ielts_test_sets
  set status = 'PUBLISHED', updated_at = now()
  where code ~ '^IELTS_T[0-9]+$' and status = 'DRAFT' and ielts_test_set_publishable(id);
end $$;

-- Sessions now come from one published set: q1 and q2 are Part 1 questions of one of its Part 1 clusters, q3 is its
-- cue card and q4, q5 are Part 3 questions of the same cluster. Ownership and guest checks are unchanged from
-- 202611160001_guest_sessions.sql. p_test_set_id has a default only because it follows defaulted parameters.
drop function public.create_ielts_practice_session(text, uuid[], uuid, uuid);

create function public.create_ielts_practice_session(
  p_token_hash text,
  p_question_ids uuid[],
  p_user_id uuid default null,
  p_guest_session_id uuid default null,
  p_test_set_id uuid default null
)
returns table(session_id uuid, session_question_id uuid, sequence_no smallint, prompt_snapshot jsonb)
language plpgsql security definer set search_path=public as $$
declare v_session_id uuid;
begin
  -- p_token_hash is kept in the signature for old callers only; per-session guest tokens are no longer issued.
  if p_token_hash is not null or (p_user_id is null) = (p_guest_session_id is null) then
    raise exception 'exactly one session owner is required';
  end if;
  if p_guest_session_id is not null then
    perform public.claim_guest_session_slot(p_guest_session_id);
  end if;
  if p_user_id is not null and not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'user not found';
  end if;
  perform 1 from ielts_test_sets where id = p_test_set_id and status = 'PUBLISHED' for share;
  if not found then
    raise exception 'IELTS_TEST_SET_UNAVAILABLE';
  end if;
  if array_length(p_question_ids, 1) <> 5 or (select count(distinct question_id) from unnest(p_question_ids) as selected(question_id)) <> 5 then
    raise exception 'question_ids must contain five unique questions';
  end if;
  perform q.id
  from questions q
  join practice_modes pm on pm.id=q.mode_id
  join question_types qt on qt.id=q.question_type_id
  where q.id=any(p_question_ids)
  for update of q,pm,qt;
  if exists (
    select 1 from unnest(p_question_ids) with ordinality selected(question_id, sequence_no)
    left join questions q on q.id=selected.question_id and q.status='ACTIVE'
    left join practice_modes pm on pm.id=q.mode_id and pm.code='IELTS' and pm.is_active
    left join question_types qt on qt.id=q.question_type_id
    where q.id is null or pm.id is null or qt.code<>(array['IELTS_PART_1','IELTS_PART_1','IELTS_PART_2_CUE_CARD','IELTS_PART_3','IELTS_PART_3'])[selected.sequence_no::integer]
  ) then raise exception 'questions must be active IELTS questions in 2/1/2 order'; end if;
  if exists (
    select 1 from unnest(p_question_ids) with ordinality selected(question_id, sequence_no)
    join questions q on q.id = selected.question_id
    left join ielts_test_set_groups g on g.group_id = q.group_id and g.test_set_id = p_test_set_id
      and g.part = case when selected.sequence_no <= 2 then 'PART_1' else 'PART_2_3' end
    where g.group_id is null
  ) or (select count(distinct q.group_id) from questions q where q.id in (p_question_ids[1], p_question_ids[2])) <> 1 then
    raise exception 'questions must come from the test set: two Part 1 questions of one cluster, then its cue card cluster';
  end if;

  insert into practice_sessions(mode,user_id,guest_session_id,question_count,test_set_id)
  values('IELTS',p_user_id,p_guest_session_id,5,p_test_set_id)
  returning id into v_session_id;
  insert into session_questions(session_id,question_id,question_version,sequence_no,prompt_snapshot)
  select v_session_id,q.id,q.version,selected.sequence_no::smallint,
    jsonb_build_object('id',q.id,'code',q.code,'prompt_text',q.prompt_text,'instruction_text',q.instruction_text,
      'prep_seconds',coalesce(q.prep_seconds,qt.default_prep_seconds),'answer_seconds',coalesce(q.answer_seconds,qt.default_answer_seconds),
      'question_type',qt.code,'topic',case when t.id is null then null else jsonb_build_object('slug',t.slug,'name',t.name) end,
      'prompt_items',coalesce((select jsonb_agg(jsonb_build_object('content',i.content,'sequence_no',i.sequence_no) order by i.sequence_no) from question_prompt_items i where i.question_id=q.id),'[]'::jsonb))
  from unnest(p_question_ids) with ordinality selected(question_id,sequence_no)
  join questions q on q.id=selected.question_id join question_types qt on qt.id=q.question_type_id left join topics t on t.id=q.topic_id;
  return query select sq.session_id,sq.id,sq.sequence_no,sq.prompt_snapshot from session_questions sq where sq.session_id=v_session_id order by sq.sequence_no;
end $$;

revoke all on function public.ielts_test_set_publishable(uuid) from public, anon, authenticated;
revoke all on function public.create_ielts_practice_session(text, uuid[], uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.ielts_test_set_publishable(uuid) to service_role;
grant execute on function public.create_ielts_practice_session(text, uuid[], uuid, uuid, uuid) to service_role;

commit;
