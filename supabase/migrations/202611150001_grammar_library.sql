-- Grammar library (UC-07, UC-12). Admins write short lessons; learners read PUBLISHED ones and mark them learned.
-- The roadmap catalog refers to lessons by slug and snapshots them at confirm, so a slug never changes and a lesson
-- never goes back to DRAFT once published. Content shape and length limits are checked in the server
-- (src/modules/admin/grammar/input.ts); the checks here are the backstop.
begin;

create table public.grammar_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  topic_id uuid null references public.topics(id),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  explanation text not null default '' check (char_length(explanation) <= 300),
  patterns jsonb not null default '[]'::jsonb check (jsonb_typeof(patterns) = 'array' and jsonb_array_length(patterns) <= 4),
  common_mistakes jsonb not null default '[]'::jsonb check (jsonb_typeof(common_mistakes) = 'array' and jsonb_array_length(common_mistakes) <= 3),
  quiz jsonb not null default '[]'::jsonb check (jsonb_typeof(quiz) = 'array' and jsonb_array_length(quiz) <= 3),
  speaking_prompt jsonb null check (speaking_prompt is null or jsonb_typeof(speaking_prompt) = 'object'),
  cefr_level text not null check (cefr_level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  tags text[] not null default '{}' check (cardinality(tags) <= 5),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  version integer not null default 1 check (version >= 1),
  created_by uuid null references auth.users(id) on delete set null,
  updated_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index grammar_items_status_level on public.grammar_items(status, cefr_level, title);

-- "Đã học": one row per learner and lesson, written by the library button or by the roadmap's grammar activity.
create table public.grammar_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  grammar_item_id uuid not null references public.grammar_items(id) on delete restrict,
  item_version integer not null check (item_version >= 1),
  learned_at timestamptz not null default now(),
  unique (user_id, grammar_item_id)
);

create index grammar_progress_item on public.grammar_progress(grammar_item_id);

alter table public.grammar_items enable row level security;
alter table public.grammar_progress enable row level security;
revoke all on public.grammar_items, public.grammar_progress from anon, authenticated;

-- Publish rules: an explanation, 1-4 patterns, each with at least one example.
create function public.grammar_publishable(p_explanation text, p_patterns jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select btrim(coalesce(p_explanation, '')) <> ''
    and jsonb_typeof(p_patterns) = 'array'
    and jsonb_array_length(p_patterns) between 1 and 4
    and not exists (
      select 1 from jsonb_array_elements(p_patterns) p
      where jsonb_typeof(p -> 'examples') is distinct from 'array' or jsonb_array_length(p -> 'examples') < 1
    );
$$;

create function public.admin_grammar_usage(p_item_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('learners', count(*)) from grammar_progress where grammar_item_id = p_item_id;
$$;

-- Creates (p_item_id null) or updates a lesson. Updates need the current version and raise it by one.
-- A new lesson may start PUBLISHED; later status changes go through admin_set_grammar_status.
create function public.admin_save_grammar_item(p_actor uuid, p_item_id uuid, p_expected_version integer, p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current grammar_items%rowtype;
  v_id uuid;
  v_topic_id uuid := nullif(p_fields->>'topic_id', '')::uuid;
  v_title text := btrim(coalesce(p_fields->>'title', ''));
  v_explanation text := btrim(coalesce(p_fields->>'explanation', ''));
  v_patterns jsonb := coalesce(p_fields->'patterns', '[]'::jsonb);
  v_mistakes jsonb := coalesce(p_fields->'common_mistakes', '[]'::jsonb);
  v_quiz jsonb := coalesce(p_fields->'quiz', '[]'::jsonb);
  v_speaking jsonb := nullif(p_fields->'speaking_prompt', 'null'::jsonb);
  v_cefr text := upper(btrim(coalesce(p_fields->>'cefr_level', '')));
  v_tags text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p_fields->'tags', '[]'::jsonb))), '{}');
  v_status text := upper(coalesce(nullif(p_fields->>'status', ''), 'DRAFT'));
begin
  if v_title = '' or v_cefr not in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2') then
    raise exception 'INVALID_INPUT';
  end if;
  if v_topic_id is not null and not exists (
    select 1 from topics t join practice_modes m on m.id = t.mode_id
    where t.id = v_topic_id and m.code = 'GENERAL'
  ) then
    raise exception 'INVALID_REFERENCE';
  end if;

  if p_item_id is null then
    if v_status not in ('DRAFT', 'PUBLISHED')
      or (v_status = 'PUBLISHED' and not grammar_publishable(v_explanation, v_patterns)) then
      raise exception 'INVALID_INPUT';
    end if;
    if exists (select 1 from grammar_items where slug = p_fields->>'slug') then
      raise exception 'DUPLICATE_SLUG';
    end if;
    insert into grammar_items(
      slug, topic_id, title, explanation, patterns, common_mistakes, quiz, speaking_prompt, cefr_level, tags, status,
      created_by, updated_by
    )
    values (
      p_fields->>'slug', v_topic_id, v_title, v_explanation, v_patterns, v_mistakes, v_quiz, v_speaking, v_cefr, v_tags, v_status,
      p_actor, p_actor
    )
    returning id into v_id;
    perform write_admin_audit(p_actor, 'GRAMMAR_CREATE', 'grammar_item', v_id::text, null, (select to_jsonb(g) from grammar_items g where g.id = v_id));
  else
    select * into v_current from grammar_items where id = p_item_id for update;
    if not found then
      raise exception 'NOT_FOUND';
    end if;
    if v_current.version is distinct from p_expected_version then
      raise exception 'VERSION_CONFLICT';
    end if;
    -- A lesson learners can see must stay publishable.
    if v_current.status <> 'DRAFT' and not grammar_publishable(v_explanation, v_patterns) then
      raise exception 'INVALID_INPUT';
    end if;
    v_id := p_item_id;

    update grammar_items
    set topic_id = v_topic_id,
        title = v_title,
        explanation = v_explanation,
        patterns = v_patterns,
        common_mistakes = v_mistakes,
        quiz = v_quiz,
        speaking_prompt = v_speaking,
        cefr_level = v_cefr,
        tags = v_tags,
        version = version + 1,
        updated_by = p_actor,
        updated_at = now()
    where id = v_id;
    perform write_admin_audit(p_actor, 'GRAMMAR_UPDATE', 'grammar_item', v_id::text, to_jsonb(v_current), (select to_jsonb(g) from grammar_items g where g.id = v_id));
  end if;

  return (select to_jsonb(g) from grammar_items g where g.id = v_id);
end;
$$;

-- DRAFT -> PUBLISHED, PUBLISHED -> ARCHIVED, ARCHIVED -> PUBLISHED. Never back to DRAFT.
create function public.admin_set_grammar_status(p_actor uuid, p_item_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before grammar_items%rowtype;
  v_status text := upper(coalesce(p_status, ''));
begin
  if v_status not in ('PUBLISHED', 'ARCHIVED') then
    raise exception 'INVALID_INPUT';
  end if;
  select * into v_before from grammar_items where id = p_item_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_before.status = v_status then
    return to_jsonb(v_before);
  end if;
  if (v_status = 'ARCHIVED' and v_before.status <> 'PUBLISHED')
    or (v_status = 'PUBLISHED' and not grammar_publishable(v_before.explanation, v_before.patterns)) then
    raise exception 'INVALID_INPUT';
  end if;
  update grammar_items set status = v_status, updated_by = p_actor, updated_at = now() where id = p_item_id;
  perform write_admin_audit(
    p_actor, 'GRAMMAR_STATUS', 'grammar_item', p_item_id::text,
    jsonb_build_object('status', v_before.status), jsonb_build_object('status', v_status),
    jsonb_build_object('slug', v_before.slug)
  );
  return (select to_jsonb(g) from grammar_items g where g.id = p_item_id);
end;
$$;

-- Only a DRAFT nobody has learned. A DRAFT was never published, so no roadmap snapshot refers to it either.
create function public.admin_delete_grammar_item(p_actor uuid, p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before grammar_items%rowtype;
begin
  select * into v_before from grammar_items where id = p_item_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_before.status <> 'DRAFT' or exists (select 1 from grammar_progress where grammar_item_id = p_item_id) then
    raise exception 'IN_USE';
  end if;
  delete from grammar_items where id = p_item_id;
  perform write_admin_audit(p_actor, 'GRAMMAR_DELETE', 'grammar_item', p_item_id::text, to_jsonb(v_before), null);
end;
$$;

revoke all on function public.grammar_publishable(text, jsonb) from public, anon, authenticated;
revoke all on function public.admin_grammar_usage(uuid) from public, anon, authenticated;
revoke all on function public.admin_save_grammar_item(uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function public.admin_set_grammar_status(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.admin_delete_grammar_item(uuid, uuid) from public, anon, authenticated;
grant execute on function public.grammar_publishable(text, jsonb) to service_role;
grant execute on function public.admin_grammar_usage(uuid) to service_role;
grant execute on function public.admin_save_grammar_item(uuid, uuid, integer, jsonb) to service_role;
grant execute on function public.admin_set_grammar_status(uuid, uuid, text) to service_role;
grant execute on function public.admin_delete_grammar_item(uuid, uuid) to service_role;

commit;
