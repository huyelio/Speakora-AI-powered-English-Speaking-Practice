-- Pronunciation reviews in the learning path (docs/plans/2026-11-29-weakness-profile.md). A recurring pronunciation
-- weakness suggests practising the weak words of the step's latest graded speaking session. The review is recorded
-- once the learner completes a new word pronunciation session, created after that session, holding every suggested
-- word the app could match to the word bank. Existing rows satisfy the wider checks below.

alter table public.roadmap_review_completions
  drop constraint roadmap_review_completions_target_type_check,
  drop constraint roadmap_review_completions_tag_check,
  drop constraint roadmap_review_completions_completion_source_check,
  drop constraint roadmap_review_completions_source_check;

alter table public.roadmap_review_completions
  add column review_pronunciation_session_id uuid null references public.pronunciation_sessions(id) on delete set null;

alter table public.roadmap_review_completions
  add constraint roadmap_review_completions_target_type_check check (target_type in ('VOCAB','GRAMMAR_TIP','SPEAKING','PRONUNCIATION')),
  add constraint roadmap_review_completions_tag_check check (tag in ('VOCABULARY','GRAMMAR','FLUENCY','COHERENCE','PRONUNCIATION')),
  add constraint roadmap_review_completions_completion_source_check check (completion_source in ('ACKNOWLEDGED','SOURCE_SESSION','PRONUNCIATION_SESSION')),
  add constraint roadmap_review_completions_source_check check (
    (completion_source = 'ACKNOWLEDGED' and target_type in ('VOCAB','GRAMMAR_TIP'))
    or (completion_source = 'SOURCE_SESSION' and target_type = 'SPEAKING')
    or (completion_source = 'PRONUNCIATION_SESSION' and target_type = 'PRONUNCIATION' and tag = 'PRONUNCIATION'
        and review_pronunciation_session_id is not null));

-- One pronunciation session closes at most one review.
create unique index roadmap_review_completions_one_pronunciation_session
  on public.roadmap_review_completions(review_pronunciation_session_id) where review_pronunciation_session_id is not null;

-- Records a pronunciation review. Checks, like complete_roadmap_review: the learner's step of an ACTIVE roadmap, a
-- PRONUNCIATION activity in its snapshot, and a graded launch of that step as the source. Then the pronunciation
-- session: the learner's, COMPLETED, created after the source session was completed, holding every given item.
-- A replay records nothing. No XP.
create function public.complete_roadmap_pronunciation_review(
  p_user_id uuid, p_step_id uuid, p_target_activity_id text, p_source_session_id uuid,
  p_pronunciation_session_id uuid, p_item_ids uuid[]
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
  v_source_completed_at timestamptz;
begin
  select r.status, r.id into v_status, v_roadmap_id
  from learner_roadmap_steps s join learner_roadmaps r on r.id = s.roadmap_id
  where s.id = p_step_id and r.user_id = p_user_id;
  if v_status is null then raise exception 'NOT_FOUND'; end if;

  select a into v_activity
  from learner_roadmap_steps s, jsonb_array_elements(s.snapshot -> 'activities') a
  where s.id = p_step_id and a ->> 'id' = p_target_activity_id;
  if v_activity is null then raise exception 'NOT_FOUND'; end if;
  if v_activity ->> 'type' <> 'PRONUNCIATION' then raise exception 'INVALID_ACTIVITY_TYPE'; end if;
  if v_status <> 'ACTIVE' then raise exception 'ROADMAP_NOT_ACTIVE'; end if;

  select ps.completed_at into v_source_completed_at
  from roadmap_launches l
  join practice_sessions ps on ps.id = l.practice_session_id
  where l.user_id = p_user_id and l.step_id = p_step_id and l.practice_session_id = p_source_session_id
    and ps.status = 'COMPLETED'
    and exists (select 1 from session_assessments a where a.session_id = ps.id and a.assessment_mode = 'GENERAL');
  if v_source_completed_at is null then raise exception 'NOT_FOUND'; end if;

  if coalesce(array_length(p_item_ids, 1), 0) = 0 then raise exception 'INVALID_INPUT'; end if;
  if not exists (
    select 1 from pronunciation_sessions p
    where p.id = p_pronunciation_session_id and p.user_id = p_user_id
      and p.status = 'COMPLETED' and p.created_at > v_source_completed_at
  ) or exists (
    select 1 from unnest(p_item_ids) wanted(item_id)
    where not exists (
      select 1 from pronunciation_session_items i
      where i.session_id = p_pronunciation_session_id and i.vocabulary_item_id = wanted.item_id
    )
  ) then
    raise exception 'NOT_FOUND';
  end if;

  insert into roadmap_review_completions(user_id, roadmap_id, step_id, target_activity_id, target_activity_version, target_type,
    tag, source_session_id, completion_source, review_pronunciation_session_id)
  values (p_user_id, v_roadmap_id, p_step_id, p_target_activity_id, (v_activity ->> 'version')::integer, 'PRONUNCIATION',
    'PRONUNCIATION', p_source_session_id, 'PRONUNCIATION_SESSION', p_pronunciation_session_id)
  on conflict do nothing;
  return jsonb_build_object('recorded', found);
end;
$$;

revoke all on function public.complete_roadmap_pronunciation_review(uuid, uuid, text, uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.complete_roadmap_pronunciation_review(uuid, uuid, text, uuid, uuid, uuid[]) to service_role;
