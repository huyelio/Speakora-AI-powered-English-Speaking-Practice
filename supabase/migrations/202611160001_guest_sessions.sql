-- Guest sessions (UC-08, UC-09, Bảng 53, NFR-06). A guest is identified by an HttpOnly cookie holding a random
-- token; only its SHA-256 is stored here. A guest session lasts 24 hours from creation (not sliding), owns at most
-- three practice sessions, and may take the Quick Check and the IELTS test only. Expired guest data is purged by the
-- worker (audio first, then rows; see src/worker/guest-cleanup.ts). Per-session guest tokens
-- (practice_sessions.guest_token_hash) are no longer issued; old rows stay until that cleanup removes them.
begin;

create table public.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'EXPIRED', 'PURGING')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (expires_at > created_at)
);

create index guest_sessions_expiry on public.guest_sessions(expires_at) where status <> 'PURGING';
alter table public.guest_sessions enable row level security;
revoke all on public.guest_sessions from anon, authenticated;

alter table public.practice_sessions
  add column guest_session_id uuid null references public.guest_sessions(id) on delete cascade;
create index practice_sessions_guest_session on public.practice_sessions(guest_session_id) where guest_session_id is not null;

alter table public.practice_sessions
  drop constraint practice_sessions_owner_check,
  add constraint practice_sessions_owner_check check (num_nonnulls(user_id, guest_token_hash, guest_session_id) = 1);

-- Locks the guest session, refuses it once expired or being purged (GUEST_EXPIRED), and enforces the three-session
-- cap (GUEST_LIMIT). Called inside the session-creating functions, so the count and the insert are one transaction.
create function public.claim_guest_session_slot(p_guest_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guest guest_sessions%rowtype;
begin
  select * into v_guest from guest_sessions where id = p_guest_session_id for update;
  if not found or v_guest.status <> 'ACTIVE' or v_guest.expires_at <= now() then
    raise exception 'GUEST_EXPIRED';
  end if;
  if (select count(*) from practice_sessions where guest_session_id = p_guest_session_id) >= 3 then
    raise exception 'GUEST_LIMIT';
  end if;
end;
$$;

-- Marks expired guest sessions PURGING (at most p_limit per call) and returns every PURGING id, oldest first,
-- so a pass that failed on Storage is retried. Rows are deleted only after their audio is gone.
create function public.begin_guest_purge(p_limit integer default 20)
returns table(guest_session_id uuid)
language plpgsql
security definer
set search_path = public
as $$
begin
  update guest_sessions set status = 'PURGING'
  where id in (
    select id from guest_sessions
    where status <> 'PURGING' and expires_at <= now()
    order by expires_at
    limit p_limit
    for update skip locked
  );
  return query select g.id from guest_sessions g where g.status = 'PURGING' order by g.expires_at limit p_limit;
end;
$$;

drop function public.create_general_practice_session(uuid, uuid, uuid[], text);
drop function public.create_ielts_practice_session(text, uuid[], uuid);

create or replace function public.create_general_practice_session(
  p_user_id uuid,
  p_topic_id uuid,
  p_question_ids uuid[],
  p_session_kind text default null,
  p_guest_session_id uuid default null
)
returns table(session_id uuid, session_question_id uuid, sequence_no smallint, prompt_snapshot jsonb)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id uuid;
  v_general_mode_id uuid;
  v_question_count integer;
  v_topic_difficulty text;
begin
  if (p_user_id is null) = (p_guest_session_id is null) then
    raise exception 'exactly one session owner is required';
  end if;
  if p_user_id is not null and not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'Practice user does not exist';
  end if;
  -- Guests may only take the Quick Check; the slot check also refuses an expired guest session.
  if p_guest_session_id is not null then
    if p_session_kind is distinct from 'QUICK_CHECK' then
      raise exception 'GUEST_NOT_ALLOWED';
    end if;
    perform public.claim_guest_session_slot(p_guest_session_id);
  end if;

  select id
  into v_general_mode_id
  from public.practice_modes
  where code = 'GENERAL' and is_active;
  if v_general_mode_id is null then
    raise exception 'General practice mode is unavailable';
  end if;

  v_question_count := array_length(p_question_ids, 1);
  if v_question_count is null
    or v_question_count < 1
    or v_question_count > 20
    or (select count(distinct question_id) from unnest(p_question_ids) as selected(question_id)) <> v_question_count then
    raise exception 'question_ids must contain between one and twenty unique questions';
  end if;

  if p_session_kind is not null and p_session_kind <> 'QUICK_CHECK' then
    raise exception 'Unsupported practice session kind';
  end if;
  if p_session_kind = 'QUICK_CHECK' and v_question_count <> 3 then
    raise exception 'Quick check requires exactly three questions';
  end if;

  perform q.id
  from public.questions q
  join public.practice_modes pm on pm.id = q.mode_id
  join public.topics t on t.id = q.topic_id
  join public.question_types qt on qt.id = q.question_type_id
  where q.id = any(p_question_ids)
  for update of q, pm, t, qt;

  if not exists (
    select 1
    from public.topics t
    where t.id = p_topic_id
      and t.mode_id = v_general_mode_id
      and t.is_active
  ) then
    raise exception 'General topic is unavailable';
  end if;

  select t.difficulty_level
  into v_topic_difficulty
  from public.topics t
  where t.id = p_topic_id;

  if exists (
    select 1
    from unnest(p_question_ids) as selected(question_id)
    left join public.questions q
      on q.id = selected.question_id
      and q.topic_id = p_topic_id
      and q.status = 'ACTIVE'
    left join public.practice_modes pm
      on pm.id = q.mode_id
      and pm.id = v_general_mode_id
      and pm.code = 'GENERAL' and pm.is_active
    left join public.topics t
      on t.id = q.topic_id
      and t.id = p_topic_id
      and t.mode_id = v_general_mode_id
      and t.is_active
    left join public.question_types qt
      on qt.id = q.question_type_id
      and qt.is_active
    where q.id is null or pm.id is null or t.id is null or qt.id is null
  ) then
    raise exception 'questions must be active General questions for the requested topic';
  end if;

  if p_session_kind = 'QUICK_CHECK' and exists (
    select 1
    from unnest(p_question_ids) with ordinality as selected(question_id, position)
    join public.questions q on q.id = selected.question_id
    where q.code !~ ('^GENERAL_[A-Z_]+_' || case selected.position when 1 then 'B_001' when 2 then 'I_001' else 'I_00[35]' end || '$')
      or q.difficulty_level <> case selected.position when 1 then 'BEGINNER' else 'INTERMEDIATE' end
  ) then
    raise exception 'Quick check questions must follow warmup, topic, opinion order';
  end if;

  insert into public.practice_sessions(user_id, guest_session_id, topic_id, mode, difficulty_level, question_count, session_kind)
  values (p_user_id, p_guest_session_id, p_topic_id, 'GENERAL', v_topic_difficulty, v_question_count, p_session_kind)
  returning id into v_session_id;

  insert into public.session_questions(session_id, question_id, question_version, sequence_no, prompt_snapshot)
  select
    v_session_id,
    q.id,
    q.version,
    selected.sequence_no::smallint,
    jsonb_build_object(
      'id', q.id,
      'code', q.code,
      'prompt_text', q.prompt_text,
      'instruction_text', q.instruction_text,
      'prep_seconds', coalesce(q.prep_seconds, qt.default_prep_seconds),
      'answer_seconds', coalesce(q.answer_seconds, qt.default_answer_seconds),
      'question_type', qt.code,
      'topic', jsonb_build_object('slug', t.slug, 'name', t.name),
      'prompt_items', coalesce(
        (
          select jsonb_agg(
            jsonb_build_object('content', i.content, 'sequence_no', i.sequence_no)
            order by i.sequence_no
          )
          from public.question_prompt_items i
          where i.question_id = q.id
        ),
        '[]'::jsonb
      )
    )
  from unnest(p_question_ids) with ordinality as selected(question_id, sequence_no)
  join public.questions q on q.id = selected.question_id
  join public.question_types qt on qt.id = q.question_type_id
  join public.topics t on t.id = q.topic_id;

  return query
  select sq.session_id, sq.id, sq.sequence_no, sq.prompt_snapshot
  from public.session_questions sq
  where sq.session_id = v_session_id
  order by sq.sequence_no;
end;
$$;

create or replace function public.create_ielts_practice_session(
  p_token_hash text,
  p_question_ids uuid[],
  p_user_id uuid default null,
  p_guest_session_id uuid default null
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

  insert into practice_sessions(mode,user_id,guest_session_id,question_count)
  values('IELTS',p_user_id,p_guest_session_id,5)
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

revoke all on function public.claim_guest_session_slot(uuid) from public, anon, authenticated;
revoke all on function public.begin_guest_purge(integer) from public, anon, authenticated;
revoke all on function public.create_general_practice_session(uuid, uuid, uuid[], text, uuid) from public, anon, authenticated;
revoke all on function public.create_ielts_practice_session(text, uuid[], uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_guest_session_slot(uuid) to service_role;
grant execute on function public.begin_guest_purge(integer) to service_role;
grant execute on function public.create_general_practice_session(uuid, uuid, uuid[], text, uuid) to service_role;
grant execute on function public.create_ielts_practice_session(text, uuid[], uuid, uuid) to service_role;

commit;
