-- Admin actor. Roles live apart from profiles, which only exist after onboarding.
-- Admin changes are recorded in an append-only audit log, written by the admin RPCs
-- in the same transaction as the change they describe.
begin;

create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('ADMIN')),
  granted_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;
revoke all on public.user_roles from anon, authenticated;

-- actor_user_id has no foreign key on purpose: the log must outlive the account, and an
-- ON DELETE SET NULL cascade would be an UPDATE, which the append-only trigger refuses.
-- A null actor means the CLI (npm run admin:grant).
create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid null,
  action text not null check (action ~ '^[A-Z][A-Z_]{1,63}$'),
  entity_type text not null,
  entity_id text null,
  before jsonb null,
  after jsonb null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_logs_created_idx on public.admin_audit_logs(created_at desc);
create index admin_audit_logs_entity_idx on public.admin_audit_logs(entity_type, entity_id, created_at desc);
create index admin_audit_logs_actor_idx on public.admin_audit_logs(actor_user_id, created_at desc);

alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from anon, authenticated;

create function public.prevent_admin_audit_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'admin_audit_logs is append-only';
end;
$$;

create trigger admin_audit_logs_append_only
  before update or delete on public.admin_audit_logs
  for each row execute function public.prevent_admin_audit_change();

create function public.write_admin_audit(
  p_actor uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_before jsonb,
  p_after jsonb,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.admin_audit_logs(actor_user_id, action, entity_type, entity_id, before, after, metadata)
  values (p_actor, p_action, p_entity_type, p_entity_id, p_before, p_after, coalesce(p_metadata, '{}'::jsonb));
$$;

revoke all on function public.prevent_admin_audit_change() from public, anon, authenticated;
revoke all on function public.write_admin_audit(uuid, text, text, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.write_admin_audit(uuid, text, text, text, jsonb, jsonb, jsonb) to service_role;

commit;
