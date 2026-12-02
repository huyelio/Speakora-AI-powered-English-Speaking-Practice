-- Admin management of IELTS test sets (docs/architecture/ielts-test-sets.md). Writes go through these RPCs, which
-- audit in the same transaction. Errors are a bare code (NOT_FOUND, VERSION_CONFLICT, DUPLICATE_CODE,
-- INVALID_REFERENCE, INVALID_INPUT, NOT_PUBLISHABLE, CLUSTER_LIMIT, CLUSTER_IN_USE, IN_USE).
-- A set links Part 1 clusters (question_groups TOPIC_SET) and one Part 2+3 cluster (CUE_CARD_SET). The form can pick
-- existing clusters or create new ones; new questions start REVIEW and publishing the set activates them.
-- A Part 1 cluster is shared by at most 3 sets (PART1_REUSE_LIMIT in src/modules/admin/ielts-sets/input.ts).
begin;

-- The set with its ordered clusters, as stored in the audit log's before/after.
create function public.admin_ielts_test_set_state(p_set_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(s) || jsonb_build_object('groups', coalesce((
    select jsonb_agg(jsonb_build_object('group_id', g.id, 'code', g.code, 'part', l.part, 'sequence_no', l.sequence_no) order by l.sequence_no)
    from ielts_test_set_groups l join question_groups g on g.id = l.group_id
    where l.test_set_id = s.id
  ), '[]'::jsonb))
  from ielts_test_sets s
  where s.id = p_set_id;
$$;

-- Adds one question to a new cluster and audits it. Code: <set code>_P<part>_nnn, numbered after existing ones.
create function public.admin_add_ielts_cluster_question(
  p_actor uuid, p_mode_id uuid, p_group_id uuid, p_set_code text, p_type text, p_topic_id uuid,
  p_sequence integer, p_prompt text, p_bullets jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_part text := case p_type when 'IELTS_PART_1' then 'P1' when 'IELTS_PART_2_CUE_CARD' then 'P2' else 'P3' end;
  v_number integer;
  v_id uuid;
begin
  if btrim(coalesce(p_prompt, '')) = '' then
    raise exception 'INVALID_INPUT';
  end if;
  select coalesce(max(substring(code from '_([0-9]+)$')::integer), 0) + 1 into v_number
  from questions where code ~ ('^' || p_set_code || '_' || v_part || '_[0-9]+$');
  insert into questions(
    mode_id, question_type_id, group_id, topic_id, code, sequence_in_group, prompt_text, instruction_text,
    difficulty_level, status, version, config
  )
  values (
    p_mode_id, (select id from question_types where mode_id = p_mode_id and code = p_type), p_group_id, p_topic_id,
    p_set_code || '_' || v_part || '_' || lpad(v_number::text, 3, '0'), p_sequence, btrim(p_prompt),
    case when p_type = 'IELTS_PART_2_CUE_CARD' then 'You should say:' end,
    case when p_type = 'IELTS_PART_3' then 'ADVANCED' else 'INTERMEDIATE' end, 'REVIEW', 1,
    jsonb_build_object('source_name', 'admin-ielts-set', 'license', 'ORIGINAL')
  )
  returning id into v_id;
  perform admin_replace_prompt_items(v_id, (
    select coalesce(jsonb_agg(jsonb_build_object('item_type', 'BULLET', 'content', b.value)), '[]'::jsonb)
    from jsonb_array_elements_text(coalesce(p_bullets, '[]'::jsonb)) as b(value)
  ));
  perform write_admin_audit(p_actor, 'QUESTION_CREATE', 'question', v_id::text, null, admin_question_state(v_id), jsonb_build_object('via', 'ielts_set'));
end;
$$;

-- Creates a cluster from the form. Part 1: {topic_id, questions:[text]}. Part 2+3: {topic_id, cue_card:{prompt,
-- bullets:[text]}, part3:[{topic_id, questions:[text]}]}. Topics must belong to the IELTS mode.
create function public.admin_create_ielts_cluster(p_actor uuid, p_set_code text, p_part text, p_cluster jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mode_id uuid := (select id from practice_modes where code = 'IELTS');
  v_topic topics%rowtype;
  v_base text;
  v_code text;
  v_suffix integer := 2;
  v_group_id uuid;
  v_sequence integer := 0;
  v_entry jsonb;
  v_question text;
begin
  select * into v_topic from topics where id = nullif(p_cluster->>'topic_id', '')::uuid and mode_id = v_mode_id;
  if not found then
    raise exception 'INVALID_REFERENCE';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_cluster->'part3', '[]'::jsonb)) e
    where not exists (select 1 from topics t where t.id = nullif(e->>'topic_id', '')::uuid and t.mode_id = v_mode_id)
  ) then
    raise exception 'INVALID_REFERENCE';
  end if;

  v_base := p_set_code || case when p_part = 'PART_1' then '_P1_' || upper(replace(v_topic.slug, '-', '_')) else '_P23' end;
  v_code := v_base;
  while exists (select 1 from question_groups where code = v_code) loop
    v_code := v_base || '_' || v_suffix;
    v_suffix := v_suffix + 1;
  end loop;

  insert into question_groups(mode_id, topic_id, code, group_type, title, shared_context, difficulty_level, status, metadata)
  values (
    v_mode_id, v_topic.id, v_code, case when p_part = 'PART_1' then 'TOPIC_SET' else 'CUE_CARD_SET' end,
    case when p_part = 'PART_1' then v_topic.name else btrim(p_cluster->'cue_card'->>'prompt') end,
    null, 'INTERMEDIATE', 'ACTIVE', jsonb_build_object('source_name', 'admin-ielts-set')
  )
  returning id into v_group_id;

  if p_part = 'PART_1' then
    for v_question in select jsonb_array_elements_text(coalesce(p_cluster->'questions', '[]'::jsonb)) loop
      v_sequence := v_sequence + 1;
      perform admin_add_ielts_cluster_question(p_actor, v_mode_id, v_group_id, p_set_code, 'IELTS_PART_1', v_topic.id, v_sequence, v_question, null);
    end loop;
  else
    v_sequence := 1;
    perform admin_add_ielts_cluster_question(p_actor, v_mode_id, v_group_id, p_set_code, 'IELTS_PART_2_CUE_CARD', v_topic.id, 1,
      p_cluster->'cue_card'->>'prompt', p_cluster->'cue_card'->'bullets');
    for v_entry in select value from jsonb_array_elements(coalesce(p_cluster->'part3', '[]'::jsonb)) loop
      for v_question in select jsonb_array_elements_text(coalesce(v_entry->'questions', '[]'::jsonb)) loop
        v_sequence := v_sequence + 1;
        perform admin_add_ielts_cluster_question(p_actor, v_mode_id, v_group_id, p_set_code, 'IELTS_PART_3', (v_entry->>'topic_id')::uuid, v_sequence, v_question, null);
      end loop;
    end loop;
  end if;
  return v_group_id;
end;
$$;

-- Creates (p_set_id null) or updates a set. p_fields: {code (create only), title, status (create only: DRAFT or
-- PUBLISHED), part1: [{group_id} | {new: cluster}], part23: {group_id} | {new: cluster}}. The cluster list replaces
-- the set's links. A set learners can see must stay publishable.
create function public.admin_save_ielts_test_set(p_actor uuid, p_set_id uuid, p_expected_version integer, p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current ielts_test_sets%rowtype;
  v_before jsonb;
  v_id uuid;
  v_title text := btrim(coalesce(p_fields->>'title', ''));
  v_status text := upper(coalesce(nullif(p_fields->>'status', ''), 'DRAFT'));
  v_entry jsonb;
  v_group_id uuid;
  v_sequence integer := 0;
  v_part1 uuid[] := '{}';
begin
  if v_title = '' or char_length(v_title) > 120
    or jsonb_typeof(p_fields->'part1') is distinct from 'array' or jsonb_array_length(p_fields->'part1') < 1
    or jsonb_typeof(p_fields->'part23') is distinct from 'object' then
    raise exception 'INVALID_INPUT';
  end if;

  if p_set_id is null then
    if coalesce(p_fields->>'code', '') !~ '^IELTS_[A-Z0-9_]{1,60}$' or v_status not in ('DRAFT', 'PUBLISHED') then
      raise exception 'INVALID_INPUT';
    end if;
    if exists (select 1 from ielts_test_sets where code = p_fields->>'code') then
      raise exception 'DUPLICATE_CODE';
    end if;
    insert into ielts_test_sets(code, title, status, created_by, updated_by)
    values (p_fields->>'code', v_title, 'DRAFT', p_actor, p_actor)
    returning * into v_current;
    v_id := v_current.id;
  else
    select * into v_current from ielts_test_sets where id = p_set_id for update;
    if not found then
      raise exception 'NOT_FOUND';
    end if;
    if v_current.version is distinct from p_expected_version then
      raise exception 'VERSION_CONFLICT';
    end if;
    v_before := admin_ielts_test_set_state(p_set_id);
    v_id := p_set_id;
    update ielts_test_sets set title = v_title, version = version + 1, updated_by = p_actor, updated_at = now() where id = v_id;
  end if;

  delete from ielts_test_set_groups where test_set_id = v_id;

  for v_entry in select value from jsonb_array_elements(p_fields->'part1') loop
    if v_entry ? 'new' then
      v_group_id := admin_create_ielts_cluster(p_actor, v_current.code, 'PART_1', v_entry->'new');
    else
      v_group_id := nullif(v_entry->>'group_id', '')::uuid;
      if not exists (
        select 1 from question_groups g join practice_modes m on m.id = g.mode_id
        where g.id = v_group_id and m.code = 'IELTS' and g.group_type = 'TOPIC_SET'
      ) then
        raise exception 'INVALID_REFERENCE';
      end if;
      if (select count(*) from ielts_test_set_groups where group_id = v_group_id and test_set_id <> v_id) >= 3 then
        raise exception 'CLUSTER_LIMIT';
      end if;
    end if;
    if v_group_id = any(v_part1) then
      raise exception 'INVALID_INPUT';
    end if;
    v_part1 := v_part1 || v_group_id;
    v_sequence := v_sequence + 1;
    insert into ielts_test_set_groups(test_set_id, group_id, part, sequence_no) values (v_id, v_group_id, 'PART_1', v_sequence);
  end loop;

  v_entry := p_fields->'part23';
  if v_entry ? 'new' then
    v_group_id := admin_create_ielts_cluster(p_actor, v_current.code, 'PART_2_3', v_entry->'new');
  else
    v_group_id := nullif(v_entry->>'group_id', '')::uuid;
    if not exists (
      select 1 from question_groups g join practice_modes m on m.id = g.mode_id
      where g.id = v_group_id and m.code = 'IELTS' and g.group_type = 'CUE_CARD_SET'
    ) then
      raise exception 'INVALID_REFERENCE';
    end if;
    if exists (select 1 from ielts_test_set_groups where group_id = v_group_id and test_set_id <> v_id) then
      raise exception 'CLUSTER_IN_USE';
    end if;
  end if;
  insert into ielts_test_set_groups(test_set_id, group_id, part, sequence_no) values (v_id, v_group_id, 'PART_2_3', v_sequence + 1);

  if v_current.status <> 'DRAFT' and not ielts_test_set_publishable(v_id) then
    raise exception 'NOT_PUBLISHABLE';
  end if;

  if p_set_id is null then
    perform write_admin_audit(p_actor, 'IELTS_SET_CREATE', 'ielts_test_set', v_id::text, null, admin_ielts_test_set_state(v_id));
    if v_status = 'PUBLISHED' then
      return admin_set_ielts_test_set_status(p_actor, v_id, 'PUBLISHED');
    end if;
  else
    perform write_admin_audit(p_actor, 'IELTS_SET_UPDATE', 'ielts_test_set', v_id::text, v_before, admin_ielts_test_set_state(v_id));
  end if;
  return admin_ielts_test_set_state(v_id);
end;
$$;

-- DRAFT -> PUBLISHED, PUBLISHED -> ARCHIVED, ARCHIVED -> PUBLISHED. Never back to DRAFT. Publishing needs a
-- publishable set and turns the REVIEW and DRAFT questions of its clusters ACTIVE: the set page is where they are read.
create function public.admin_set_ielts_test_set_status(p_actor uuid, p_set_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current ielts_test_sets%rowtype;
  v_activated text[] := '{}';
begin
  select * into v_current from ielts_test_sets where id = p_set_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if p_status not in ('PUBLISHED', 'ARCHIVED') or (p_status = 'ARCHIVED' and v_current.status <> 'PUBLISHED') then
    raise exception 'INVALID_INPUT';
  end if;
  if v_current.status = p_status then
    return admin_ielts_test_set_state(p_set_id);
  end if;
  if p_status = 'PUBLISHED' then
    if not ielts_test_set_publishable(p_set_id) then
      raise exception 'NOT_PUBLISHABLE';
    end if;
    with activated as (
      update questions q set status = 'ACTIVE', updated_at = now()
      from ielts_test_set_groups l
      where l.test_set_id = p_set_id and q.group_id = l.group_id and q.status in ('REVIEW', 'DRAFT')
      returning q.code
    )
    select coalesce(array_agg(code order by code), '{}') into v_activated from activated;
  end if;
  update ielts_test_sets set status = p_status, updated_by = p_actor, updated_at = now() where id = p_set_id;
  perform write_admin_audit(
    p_actor, 'IELTS_SET_STATUS', 'ielts_test_set', p_set_id::text,
    jsonb_build_object('status', v_current.status), jsonb_build_object('status', p_status),
    jsonb_build_object('activated_questions', to_jsonb(v_activated))
  );
  return admin_ielts_test_set_state(p_set_id);
end;
$$;

-- Only a DRAFT set that no session used. Its clusters and questions stay in the bank.
create function public.admin_delete_ielts_test_set(p_actor uuid, p_set_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  perform 1 from ielts_test_sets where id = p_set_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if (select status from ielts_test_sets where id = p_set_id) <> 'DRAFT'
    or exists (select 1 from practice_sessions where test_set_id = p_set_id) then
    raise exception 'IN_USE';
  end if;
  v_before := admin_ielts_test_set_state(p_set_id);
  delete from ielts_test_sets where id = p_set_id;
  perform write_admin_audit(p_actor, 'IELTS_SET_DELETE', 'ielts_test_set', p_set_id::text, v_before, null);
end;
$$;

revoke all on function public.admin_ielts_test_set_state(uuid) from public, anon, authenticated;
revoke all on function public.admin_add_ielts_cluster_question(uuid, uuid, uuid, text, text, uuid, integer, text, jsonb) from public, anon, authenticated;
revoke all on function public.admin_create_ielts_cluster(uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.admin_save_ielts_test_set(uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function public.admin_set_ielts_test_set_status(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.admin_delete_ielts_test_set(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_save_ielts_test_set(uuid, uuid, integer, jsonb) to service_role;
grant execute on function public.admin_set_ielts_test_set_status(uuid, uuid, text) to service_role;
grant execute on function public.admin_delete_ielts_test_set(uuid, uuid) to service_role;

commit;
