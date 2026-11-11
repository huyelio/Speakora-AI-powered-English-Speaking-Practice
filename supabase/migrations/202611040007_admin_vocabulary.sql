-- Admin vocabulary (phase 2.3). Words hang off General topics. Sessions snapshot each word, but review
-- history is keyed by the item id, so editing a word's text reattaches that history; the UI warns with
-- admin_vocabulary_usage. Like the question import, the admin import never re-activates hidden words.
begin;

-- Mirrors the vocabulary_items CEFR check: a label must sit inside its selection level.
create function public.admin_cefr_matches(p_level text, p_cefr text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_cefr is null
    or (p_level = 'BEGINNER' and p_cefr in ('A1', 'A2'))
    or (p_level = 'INTERMEDIATE' and p_cefr in ('B1', 'B2'))
    or (p_level = 'ADVANCED' and p_cefr in ('C1', 'C2'));
$$;

create function public.admin_vocabulary_usage(p_item_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'learners', count(distinct s.user_id),
    'sessions', count(distinct s.id)
  )
  from vocabulary_session_items i
  join vocabulary_sessions s on s.id = i.session_id
  where i.vocabulary_item_id = p_item_id;
$$;

-- Creates (p_item_id null) or updates a word. Updates check updated_at (the table has no version column).
create function public.admin_save_vocabulary_item(p_actor uuid, p_item_id uuid, p_expected_updated_at timestamptz, p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
  v_current vocabulary_items%rowtype;
  v_id uuid;
  v_topic_id uuid := nullif(p_fields->>'topic_id', '')::uuid;
  v_level text := upper(coalesce(p_fields->>'level', ''));
  v_cefr text := nullif(upper(btrim(coalesce(p_fields->>'cefr_level', ''))), '');
  v_status text := upper(coalesce(nullif(p_fields->>'status', ''), 'DRAFT'));
begin
  if btrim(coalesce(p_fields->>'word', '')) = '' or btrim(coalesce(p_fields->>'meaning_vi', '')) = ''
    or btrim(coalesce(p_fields->>'example_sentence', '')) = ''
    or v_level not in ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')
    or (v_cefr is not null and v_cefr not in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2'))
    or not admin_cefr_matches(v_level, v_cefr)
    or v_status not in ('DRAFT', 'ACTIVE', 'ARCHIVED') then
    raise exception 'INVALID_INPUT';
  end if;
  if not exists (
    select 1 from topics t join practice_modes m on m.id = t.mode_id
    where t.id = v_topic_id and m.code = 'GENERAL'
  ) then
    raise exception 'INVALID_REFERENCE';
  end if;

  if p_item_id is null then
    v_id := gen_random_uuid();
    insert into vocabulary_items(
      id, topic_id, word, meaning_vi, definition_en, example_sentence, pronunciation_ipa, level, cefr_level, status, source, source_ref
    )
    values (
      v_id, v_topic_id, btrim(p_fields->>'word'), btrim(p_fields->>'meaning_vi'),
      nullif(btrim(coalesce(p_fields->>'definition_en', '')), ''), btrim(p_fields->>'example_sentence'),
      nullif(btrim(coalesce(p_fields->>'pronunciation_ipa', '')), ''), v_level, v_cefr, v_status, 'admin-ui', v_id::text
    );
    perform write_admin_audit(p_actor, 'VOCAB_CREATE', 'vocabulary_item', v_id::text, null, (select to_jsonb(v) from vocabulary_items v where v.id = v_id));
  else
    select * into v_current from vocabulary_items where id = p_item_id for update;
    if not found then
      raise exception 'NOT_FOUND';
    end if;
    if v_current.updated_at is distinct from p_expected_updated_at then
      raise exception 'VERSION_CONFLICT';
    end if;
    v_before := to_jsonb(v_current);
    v_id := p_item_id;

    update vocabulary_items
    set topic_id = v_topic_id,
        word = btrim(p_fields->>'word'),
        meaning_vi = btrim(p_fields->>'meaning_vi'),
        definition_en = nullif(btrim(coalesce(p_fields->>'definition_en', '')), ''),
        example_sentence = btrim(p_fields->>'example_sentence'),
        pronunciation_ipa = nullif(btrim(coalesce(p_fields->>'pronunciation_ipa', '')), ''),
        level = v_level,
        cefr_level = v_cefr,
        updated_at = now()
    where id = v_id;
    perform write_admin_audit(p_actor, 'VOCAB_UPDATE', 'vocabulary_item', v_id::text, v_before, (select to_jsonb(v) from vocabulary_items v where v.id = v_id));
  end if;

  return (select to_jsonb(v) from vocabulary_items v where v.id = v_id);
end;
$$;

create function public.admin_set_vocabulary_status(p_actor uuid, p_item_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before vocabulary_items%rowtype;
  v_status text := upper(coalesce(p_status, ''));
begin
  if v_status not in ('DRAFT', 'ACTIVE', 'ARCHIVED') then
    raise exception 'INVALID_INPUT';
  end if;
  select * into v_before from vocabulary_items where id = p_item_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_before.status <> v_status then
    update vocabulary_items set status = v_status, updated_at = now() where id = p_item_id;
    perform write_admin_audit(
      p_actor, 'VOCAB_STATUS', 'vocabulary_item', p_item_id::text,
      jsonb_build_object('status', v_before.status), jsonb_build_object('status', v_status),
      jsonb_build_object('word', v_before.word)
    );
  end if;
  return (select to_jsonb(v) from vocabulary_items v where v.id = p_item_id);
end;
$$;

-- p_rows: [{ source, source_ref, topic_id, word, meaning_vi, definition_en, example_sentence, pronunciation_ipa,
--            level, cefr_level, status, line }], already validated by the server.
-- p_overwrite_keys: 'source::source_ref' of existing rows the admin ticked. All or nothing.
create function public.admin_import_vocabulary(p_actor uuid, p_rows jsonb, p_overwrite_keys text[], p_metadata jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb;
  v_existing vocabulary_items%rowtype;
  v_before jsonb;
  v_cefr text;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_skipped integer := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'INVALID_INPUT';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    if not exists (
      select 1 from topics t join practice_modes m on m.id = t.mode_id
      where t.id = (v_row->>'topic_id')::uuid and m.code = 'GENERAL'
    ) then
      raise exception 'INVALID_REFERENCE';
    end if;

    select * into v_existing from vocabulary_items
    where source = v_row->>'source' and source_ref = v_row->>'source_ref'
    for update;

    if not found then
      insert into vocabulary_items(
        topic_id, word, meaning_vi, definition_en, example_sentence, pronunciation_ipa, level, cefr_level, status, source, source_ref
      )
      values (
        (v_row->>'topic_id')::uuid, v_row->>'word', v_row->>'meaning_vi', nullif(v_row->>'definition_en', ''),
        v_row->>'example_sentence', nullif(v_row->>'pronunciation_ipa', ''), v_row->>'level', nullif(v_row->>'cefr_level', ''),
        coalesce(nullif(v_row->>'status', ''), 'ACTIVE'), v_row->>'source', v_row->>'source_ref'
      );
      v_inserted := v_inserted + 1;
    elsif ((v_row->>'source') || '::' || (v_row->>'source_ref')) = any(coalesce(p_overwrite_keys, '{}')) then
      v_before := to_jsonb(v_existing);
      -- A missing label keeps the current one when it still fits the level, as the CLI does.
      v_cefr := coalesce(
        nullif(v_row->>'cefr_level', ''),
        case when admin_cefr_matches(v_row->>'level', v_existing.cefr_level) then v_existing.cefr_level end
      );
      -- status is deliberately not updated: hiding a word stays an explicit admin action.
      update vocabulary_items
      set topic_id = (v_row->>'topic_id')::uuid,
          word = v_row->>'word',
          meaning_vi = v_row->>'meaning_vi',
          definition_en = nullif(v_row->>'definition_en', ''),
          example_sentence = v_row->>'example_sentence',
          pronunciation_ipa = nullif(v_row->>'pronunciation_ipa', ''),
          level = v_row->>'level',
          cefr_level = v_cefr,
          updated_at = now()
      where id = v_existing.id;
      perform write_admin_audit(p_actor, 'VOCAB_UPDATE', 'vocabulary_item', v_existing.id::text, v_before,
        (select to_jsonb(v) from vocabulary_items v where v.id = v_existing.id), jsonb_build_object('via', 'import'));
      v_updated := v_updated + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  perform write_admin_audit(
    p_actor, 'VOCAB_IMPORT', 'vocabulary_import', null, null, null,
    coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object('inserted', v_inserted, 'updated', v_updated, 'skipped', v_skipped)
  );
  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated, 'skipped', v_skipped);
end;
$$;

revoke all on function public.admin_cefr_matches(text, text) from public, anon, authenticated;
revoke all on function public.admin_vocabulary_usage(uuid) from public, anon, authenticated;
revoke all on function public.admin_save_vocabulary_item(uuid, uuid, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.admin_set_vocabulary_status(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.admin_import_vocabulary(uuid, jsonb, text[], jsonb) from public, anon, authenticated;
grant execute on function public.admin_cefr_matches(text, text) to service_role;
grant execute on function public.admin_vocabulary_usage(uuid) to service_role;
grant execute on function public.admin_save_vocabulary_item(uuid, uuid, timestamptz, jsonb) to service_role;
grant execute on function public.admin_set_vocabulary_status(uuid, uuid, text) to service_role;
grant execute on function public.admin_import_vocabulary(uuid, jsonb, text[], jsonb) to service_role;

commit;
