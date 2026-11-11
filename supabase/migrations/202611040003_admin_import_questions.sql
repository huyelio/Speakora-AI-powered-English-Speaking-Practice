-- Admin CSV import, all or nothing. The server validates and previews the file first; this RPC only
-- writes. Unlike `npm run questions:import`, it never re-activates or renames an existing topic, never
-- changes an existing group, and never changes the status of an existing question. An existing
-- question is overwritten only when the admin ticked its code (p_overwrite_codes); otherwise it is skipped.
--
-- p_rows: [{ code, mode, type, topic, topic_name, prompt, bullets: [text], item_type, difficulty, status,
--            instruction, context, group_code, group_title, group_type, sequence, prep_seconds,
--            answer_seconds, replay_limit, source_name, source_url, license, source_file, source_row }]
begin;

create function public.admin_import_questions(
  p_actor uuid,
  p_rows jsonb,
  p_overwrite_codes text[],
  p_metadata jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb;
  v_mode_id uuid;
  v_type_id uuid;
  v_topic_id uuid;
  v_group_id uuid;
  v_group_code text;
  v_question_id uuid;
  v_before jsonb;
  v_config jsonb;
  v_inserted text[] := '{}';
  v_updated text[] := '{}';
  v_skipped text[] := '{}';
  v_topics_created integer := 0;
  v_count integer;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'INVALID_INPUT';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    select id into v_mode_id from practice_modes where code = v_row->>'mode';
    select id into v_type_id from question_types where mode_id = v_mode_id and code = v_row->>'type';
    if v_mode_id is null or v_type_id is null then
      raise exception 'INVALID_REFERENCE';
    end if;

    -- Topics: create when missing; an existing topic keeps its name and visibility.
    insert into topics(mode_id, slug, name, is_active)
    values (v_mode_id, v_row->>'topic', coalesce(nullif(v_row->>'topic_name', ''), v_row->>'topic'), true)
    on conflict (mode_id, slug) do nothing;
    get diagnostics v_count = row_count;
    v_topics_created := v_topics_created + v_count;
    select id into v_topic_id from topics where mode_id = v_mode_id and slug = v_row->>'topic';

    -- Groups: create when missing; an existing group is left unchanged.
    v_group_code := coalesce(
      nullif(v_row->>'group_code', ''),
      case when coalesce(v_row->>'context', '') <> '' then (v_row->>'code') || '_GROUP' end
    );
    v_group_id := null;
    if v_group_code is not null then
      insert into question_groups(mode_id, topic_id, code, group_type, title, shared_context, difficulty_level, status, metadata)
      values (
        v_mode_id, v_topic_id, v_group_code, v_row->>'group_type',
        coalesce(nullif(v_row->>'group_title', ''), v_row->>'prompt'),
        nullif(v_row->>'context', ''), v_row->>'difficulty',
        case when v_row->>'status' = 'ARCHIVED' then 'ARCHIVED' else 'ACTIVE' end,
        jsonb_build_object('imported', true, 'source_name', v_row->>'source_name',
          'source_url', v_row->>'source_url', 'license', v_row->>'license')
      )
      on conflict (code) do nothing;
      select id into v_group_id from question_groups where code = v_group_code;
    end if;

    v_config := jsonb_build_object(
      'imported', true,
      'source_file', v_row->>'source_file',
      'source_row', (v_row->>'source_row')::integer,
      'source_name', v_row->>'source_name',
      'source_url', v_row->>'source_url',
      'license', v_row->>'license'
    );

    select id into v_question_id from questions where code = v_row->>'code' for update;

    if v_question_id is null then
      insert into questions(
        mode_id, question_type_id, group_id, topic_id, code, sequence_in_group, prompt_text, instruction_text,
        prep_seconds, answer_seconds, replay_limit, difficulty_level, status, version, config
      )
      values (
        v_mode_id, v_type_id, v_group_id, v_topic_id, v_row->>'code', (v_row->>'sequence')::smallint,
        v_row->>'prompt', nullif(v_row->>'instruction', ''),
        (v_row->>'prep_seconds')::smallint, (v_row->>'answer_seconds')::smallint, (v_row->>'replay_limit')::smallint,
        v_row->>'difficulty', v_row->>'status', 1, v_config
      )
      returning id into v_question_id;

      perform admin_replace_prompt_items(
        v_question_id,
        (select coalesce(jsonb_agg(jsonb_build_object('item_type', v_row->>'item_type', 'content', b.value)), '[]'::jsonb)
         from jsonb_array_elements_text(coalesce(v_row->'bullets', '[]'::jsonb)) as b(value))
      );
      v_inserted := v_inserted || (v_row->>'code');
    elsif (v_row->>'code') = any(coalesce(p_overwrite_codes, '{}')) then
      v_before := admin_question_state(v_question_id);

      -- status is deliberately not updated: hiding a question stays an explicit admin action.
      update questions
      set mode_id = v_mode_id,
          question_type_id = v_type_id,
          group_id = v_group_id,
          topic_id = v_topic_id,
          sequence_in_group = (v_row->>'sequence')::smallint,
          prompt_text = v_row->>'prompt',
          instruction_text = nullif(v_row->>'instruction', ''),
          prep_seconds = (v_row->>'prep_seconds')::smallint,
          answer_seconds = (v_row->>'answer_seconds')::smallint,
          replay_limit = (v_row->>'replay_limit')::smallint,
          difficulty_level = v_row->>'difficulty',
          version = version + 1,
          config = config || v_config,
          updated_at = now()
      where id = v_question_id;

      perform admin_replace_prompt_items(
        v_question_id,
        (select coalesce(jsonb_agg(jsonb_build_object('item_type', v_row->>'item_type', 'content', b.value)), '[]'::jsonb)
         from jsonb_array_elements_text(coalesce(v_row->'bullets', '[]'::jsonb)) as b(value))
      );
      perform write_admin_audit(p_actor, 'QUESTION_UPDATE', 'question', v_question_id::text, v_before,
        admin_question_state(v_question_id), jsonb_build_object('via', 'import'));
      v_updated := v_updated || (v_row->>'code');
    else
      v_skipped := v_skipped || (v_row->>'code');
    end if;
  end loop;

  perform write_admin_audit(
    p_actor, 'QUESTION_IMPORT', 'question_import', null, null,
    jsonb_build_object('inserted', to_jsonb(v_inserted), 'updated', to_jsonb(v_updated)),
    coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object(
      'inserted', cardinality(v_inserted), 'updated', cardinality(v_updated),
      'skipped', cardinality(v_skipped), 'topics_created', v_topics_created
    )
  );

  return jsonb_build_object(
    'inserted', cardinality(v_inserted),
    'updated', cardinality(v_updated),
    'skipped', cardinality(v_skipped),
    'topics_created', v_topics_created
  );
end;
$$;

revoke all on function public.admin_import_questions(uuid, jsonb, text[], jsonb) from public, anon, authenticated;
grant execute on function public.admin_import_questions(uuid, jsonb, text[], jsonb) to service_role;

commit;
