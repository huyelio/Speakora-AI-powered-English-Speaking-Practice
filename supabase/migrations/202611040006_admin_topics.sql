-- Admin topics (phase 2.2). Topics are shared by questions, vocabulary and sessions. The slug appears in URLs,
-- CSV imports and icon lookup, so slug and mode never change after creation. A rename relabels old sessions in
-- history (they read the live name); hiding keeps the row, so old results are unchanged.
begin;

-- About 36 rows: the server filters in memory, so this returns every topic with its usage counts.
create function public.admin_list_topics()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.mode_code, x.name), '[]'::jsonb)
  from (
    select t.id, t.mode_id, m.code as mode_code, t.name, t.slug, t.description, t.difficulty_level, t.is_active,
           t.created_at, t.updated_at,
           (select count(*) from questions q where q.topic_id = t.id and q.status = 'ACTIVE') as questions_active,
           (select count(*) from questions q where q.topic_id = t.id) as questions_total,
           (select count(*) from vocabulary_items v where v.topic_id = t.id and v.status = 'ACTIVE') as words_active,
           (select count(*) from vocabulary_items v where v.topic_id = t.id) as words_total,
           (select count(*) from practice_sessions s where s.topic_id = t.id)
             + (select count(*) from pronunciation_sessions s where s.topic_id = t.id)
             + (select count(*) from vocabulary_sessions s where s.topic_id = t.id) as sessions
    from topics t
    left join practice_modes m on m.id = t.mode_id
  ) x;
$$;

-- Creates (p_topic_id null) or updates name, description and difficulty. New topics start hidden unless
-- is_active is passed, so an empty topic never shows up in a learner hub.
create function public.admin_save_topic(p_actor uuid, p_topic_id uuid, p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
  v_id uuid;
  v_mode_id uuid;
  v_name text := btrim(coalesce(p_fields->>'name', ''));
  v_slug text := lower(btrim(coalesce(p_fields->>'slug', '')));
  v_description text := nullif(btrim(coalesce(p_fields->>'description', '')), '');
  v_difficulty text := nullif(upper(btrim(coalesce(p_fields->>'difficulty_level', ''))), '');
begin
  if char_length(v_name) not between 2 and 120
    or char_length(coalesce(v_description, '')) > 1000
    or (v_difficulty is not null and v_difficulty not in ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')) then
    raise exception 'INVALID_INPUT';
  end if;

  if p_topic_id is null then
    v_mode_id := nullif(p_fields->>'mode_id', '')::uuid;
    if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) > 80
      or not exists (select 1 from practice_modes where id = v_mode_id) then
      raise exception 'INVALID_INPUT';
    end if;
    if exists (select 1 from topics where mode_id = v_mode_id and slug = v_slug) then
      raise exception 'DUPLICATE_SLUG';
    end if;

    insert into topics(mode_id, name, slug, description, difficulty_level, is_active)
    values (v_mode_id, v_name, v_slug, v_description, v_difficulty, coalesce((p_fields->>'is_active')::boolean, false))
    returning id into v_id;
    perform write_admin_audit(p_actor, 'TOPIC_CREATE', 'topic', v_id::text, null, (select to_jsonb(t) from topics t where t.id = v_id));
  else
    select to_jsonb(t) into v_before from topics t where t.id = p_topic_id for update;
    if v_before is null then
      raise exception 'NOT_FOUND';
    end if;

    update topics
    set name = v_name, description = v_description, difficulty_level = v_difficulty, updated_at = now()
    where id = p_topic_id;
    v_id := p_topic_id;
    perform write_admin_audit(p_actor, 'TOPIC_UPDATE', 'topic', v_id::text, v_before, (select to_jsonb(t) from topics t where t.id = v_id));
  end if;

  return (select to_jsonb(t) from topics t where t.id = v_id);
end;
$$;

create function public.admin_set_topic_active(p_actor uuid, p_topic_id uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb;
begin
  select to_jsonb(t) into v_before from topics t where t.id = p_topic_id for update;
  if v_before is null then
    raise exception 'NOT_FOUND';
  end if;
  if (v_before->>'is_active')::boolean is distinct from p_active then
    update topics set is_active = p_active, updated_at = now() where id = p_topic_id;
    perform write_admin_audit(
      p_actor, 'TOPIC_VISIBILITY', 'topic', p_topic_id::text,
      jsonb_build_object('is_active', (v_before->>'is_active')::boolean), jsonb_build_object('is_active', p_active),
      jsonb_build_object('slug', v_before->>'slug', 'name', v_before->>'name')
    );
  end if;
  return (select to_jsonb(t) from topics t where t.id = p_topic_id);
end;
$$;

revoke all on function public.admin_list_topics() from public, anon, authenticated;
revoke all on function public.admin_save_topic(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.admin_set_topic_active(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_list_topics() to service_role;
grant execute on function public.admin_save_topic(uuid, uuid, jsonb) to service_role;
grant execute on function public.admin_set_topic_active(uuid, uuid, boolean) to service_role;

commit;
