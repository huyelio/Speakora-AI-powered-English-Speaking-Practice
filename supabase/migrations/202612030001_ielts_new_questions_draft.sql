-- New questions created by the IELTS test-set form start DRAFT instead of REVIEW: the legacy questions_status_check
-- constraint on the live database (that table predates supabase/migrations) does not accept REVIEW. Publishing a set
-- still activates its DRAFT questions (admin_set_ielts_test_set_status). Same signature, so grants are kept.
begin;

create or replace function public.admin_add_ielts_cluster_question(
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
    case when p_type = 'IELTS_PART_3' then 'ADVANCED' else 'INTERMEDIATE' end, 'DRAFT', 1,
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

commit;
