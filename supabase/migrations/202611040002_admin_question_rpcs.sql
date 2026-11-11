-- Admin question editing. Edits change the row in place and bump version; existing sessions keep
-- their prompt_snapshot and question_version, so they are never affected. Questions are hidden
-- with status ARCHIVED, never deleted (session_questions references them ON DELETE RESTRICT).
-- Errors are raised with a bare code as the message (NOT_FOUND, VERSION_CONFLICT, DUPLICATE_CODE,
-- INVALID_REFERENCE, INVALID_INPUT) so the server can map them to HTTP statuses.
begin;

-- The question with its prompt items, as stored in the audit log's before/after.
create function public.admin_question_state(p_question_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(q) || jsonb_build_object(
    'prompt_items',
    coalesce((
      select jsonb_agg(jsonb_build_object('item_type', i.item_type, 'content', i.content, 'sequence_no', i.sequence_no) order by i.sequence_no)
      from question_prompt_items i
      where i.question_id = q.id
    ), '[]'::jsonb)
  )
  from questions q
  where q.id = p_question_id;
$$;

-- p_prompt_items: [{ "item_type": "BULLET", "content": "..." }, ...] in display order.
create function public.admin_replace_prompt_items(p_question_id uuid, p_prompt_items jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_typeof(coalesce(p_prompt_items, '[]'::jsonb)) <> 'array' then
    raise exception 'INVALID_INPUT';
  end if;

  delete from question_prompt_items where question_id = p_question_id;

  -- Blank items are dropped and the rest are numbered 1..n without gaps.
  insert into question_prompt_items(question_id, item_type, content, sequence_no, is_required)
  select p_question_id, items.item_type, items.content, row_number() over (order by items.ordinality), true
  from (
    select coalesce(nullif(upper(btrim(item.value->>'item_type')), ''), 'BULLET') as item_type,
           btrim(coalesce(item.value->>'content', '')) as content,
           item.ordinality
    from jsonb_array_elements(coalesce(p_prompt_items, '[]'::jsonb)) with ordinality as item(value, ordinality)
  ) items
  where items.content <> '';
end;
$$;

-- Creates (p_question_id null) or updates a question. The code cannot change on update, because
-- imports and snapshots identify questions by code. Status changes go through admin_set_question_status.
create function public.admin_save_question(
  p_actor uuid,
  p_question_id uuid,
  p_expected_version integer,
  p_fields jsonb,
  p_prompt_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
  v_current questions%rowtype;
  v_mode_id uuid;
  v_type_id uuid := nullif(p_fields->>'question_type_id', '')::uuid;
  v_topic_id uuid := nullif(p_fields->>'topic_id', '')::uuid;
  v_status text := upper(coalesce(nullif(p_fields->>'status', ''), 'DRAFT'));
  v_difficulty text := upper(coalesce(nullif(p_fields->>'difficulty_level', ''), 'INTERMEDIATE'));
  v_id uuid;
begin
  if coalesce(btrim(p_fields->>'prompt_text'), '') = ''
    or v_difficulty not in ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')
    or v_status not in ('ACTIVE', 'DRAFT', 'REVIEW', 'ARCHIVED') then
    raise exception 'INVALID_INPUT';
  end if;

  if p_question_id is null then
    v_mode_id := nullif(p_fields->>'mode_id', '')::uuid;
  else
    select * into v_current from questions where id = p_question_id for update;
    if not found then
      raise exception 'NOT_FOUND';
    end if;
    if v_current.version <> p_expected_version then
      raise exception 'VERSION_CONFLICT';
    end if;
    v_mode_id := v_current.mode_id;
  end if;

  -- The type and topic must belong to the question's mode.
  if not exists (select 1 from question_types where id = v_type_id and mode_id = v_mode_id)
    or (v_topic_id is not null and not exists (select 1 from topics where id = v_topic_id and mode_id = v_mode_id)) then
    raise exception 'INVALID_REFERENCE';
  end if;

  if p_question_id is null then
    if coalesce(p_fields->>'code', '') !~ '^[A-Z][A-Z0-9_]{1,79}$' then
      raise exception 'INVALID_INPUT';
    end if;
    if exists (select 1 from questions where code = p_fields->>'code') then
      raise exception 'DUPLICATE_CODE';
    end if;

    insert into questions(
      mode_id, question_type_id, topic_id, code, prompt_text, instruction_text,
      prep_seconds, answer_seconds, replay_limit, difficulty_level, status, version, config
    )
    values (
      v_mode_id, v_type_id, v_topic_id, p_fields->>'code', btrim(p_fields->>'prompt_text'),
      nullif(btrim(p_fields->>'instruction_text'), ''),
      (p_fields->>'prep_seconds')::smallint, (p_fields->>'answer_seconds')::smallint,
      (p_fields->>'replay_limit')::smallint, v_difficulty, v_status, 1,
      jsonb_build_object('source_name', 'admin-ui', 'license', 'ORIGINAL')
    )
    returning id into v_id;

    perform admin_replace_prompt_items(v_id, p_prompt_items);
    perform write_admin_audit(p_actor, 'QUESTION_CREATE', 'question', v_id::text, null, admin_question_state(v_id));
  else
    v_id := p_question_id;
    v_before := admin_question_state(v_id);

    update questions
    set question_type_id = v_type_id,
        topic_id = v_topic_id,
        prompt_text = btrim(p_fields->>'prompt_text'),
        instruction_text = nullif(btrim(p_fields->>'instruction_text'), ''),
        prep_seconds = (p_fields->>'prep_seconds')::smallint,
        answer_seconds = (p_fields->>'answer_seconds')::smallint,
        replay_limit = (p_fields->>'replay_limit')::smallint,
        difficulty_level = v_difficulty,
        version = version + 1,
        updated_at = now()
    where id = v_id;

    perform admin_replace_prompt_items(v_id, p_prompt_items);
    perform write_admin_audit(p_actor, 'QUESTION_UPDATE', 'question', v_id::text, v_before, admin_question_state(v_id));
  end if;

  return admin_question_state(v_id);
end;
$$;

-- Hides (ARCHIVED) or restores a question. Status is not content, so version is unchanged.
create function public.admin_set_question_status(p_actor uuid, p_question_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
  v_status text := upper(coalesce(p_status, ''));
begin
  if v_status not in ('ACTIVE', 'DRAFT', 'REVIEW', 'ARCHIVED') then
    raise exception 'INVALID_INPUT';
  end if;

  perform 1 from questions where id = p_question_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  v_before := admin_question_state(p_question_id);
  if v_before->>'status' = v_status then
    return v_before;
  end if;

  update questions set status = v_status, updated_at = now() where id = p_question_id;
  perform write_admin_audit(
    p_actor, 'QUESTION_STATUS', 'question', p_question_id::text,
    jsonb_build_object('status', v_before->>'status'), jsonb_build_object('status', v_status),
    jsonb_build_object('code', v_before->>'code')
  );
  return admin_question_state(p_question_id);
end;
$$;

revoke all on function public.admin_question_state(uuid) from public, anon, authenticated;
revoke all on function public.admin_replace_prompt_items(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.admin_save_question(uuid, uuid, integer, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.admin_set_question_status(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_question_state(uuid) to service_role;
grant execute on function public.admin_save_question(uuid, uuid, integer, jsonb, jsonb) to service_role;
grant execute on function public.admin_set_question_status(uuid, uuid, text) to service_role;

commit;
