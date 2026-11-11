-- Admin processing jobs (phase 2.1). Jobs exist only for practice sessions; the owner's email lives in
-- auth.users, which PostgREST does not expose, so listing is an RPC. Retrying reuses the existing atomic
-- retry_failed_processing_jobs and adds an audit entry in the same transaction.
begin;

-- Days are Vietnam-time calendar days on updated_at (when the job last changed, e.g. failed).
-- p_q matches the error text or a session id prefix. Callers strip LIKE wildcards from p_q.
create function public.admin_list_jobs(
  p_status text,
  p_job_type text,
  p_from date,
  p_to date,
  p_q text,
  p_limit integer,
  p_offset integer
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with filtered as (
    select j.id, j.session_id, j.answer_id, j.job_type, j.status, j.attempt_count, j.max_attempts,
           j.error_message, j.created_at, j.updated_at,
           s.status as session_status, s.mode as session_mode,
           s.user_id is null as is_guest, u.email as owner_email
    from processing_jobs j
    join practice_sessions s on s.id = j.session_id
    left join auth.users u on u.id = s.user_id
    where (p_status is null or j.status = p_status)
      and (p_job_type is null or j.job_type = p_job_type)
      and (p_from is null or j.updated_at >= (p_from::timestamp at time zone 'Asia/Ho_Chi_Minh'))
      and (p_to is null or j.updated_at < ((p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh'))
      and (p_q is null or j.error_message ilike '%' || p_q || '%' or j.session_id::text like lower(p_q) || '%')
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'items', coalesce((
      select jsonb_agg(to_jsonb(page) order by page.updated_at desc, page.id)
      from (
        select * from filtered
        order by updated_at desc, id
        limit least(greatest(coalesce(p_limit, 25), 1), 100)
        offset greatest(coalesce(p_offset, 0), 0)
      ) page
    ), '[]'::jsonb)
  );
$$;

-- Returns { retried }. 0 means the session was not FAILED (already retried or still processing).
create function public.admin_retry_session_jobs(p_actor uuid, p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_failed jsonb;
  v_retried integer;
begin
  if not exists (select 1 from practice_sessions where id = p_session_id) then
    raise exception 'NOT_FOUND';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'job_type', job_type, 'attempt_count', attempt_count, 'error_message', error_message
         ) order by created_at), '[]'::jsonb)
  into v_failed
  from processing_jobs
  where session_id = p_session_id and status = 'FAILED';

  v_retried := retry_failed_processing_jobs(p_session_id);

  if v_retried > 0 then
    perform write_admin_audit(
      p_actor, 'JOBS_RETRY', 'practice_session', p_session_id::text,
      jsonb_build_object('failed_jobs', v_failed), jsonb_build_object('retried', v_retried)
    );
  end if;

  return jsonb_build_object('retried', v_retried);
end;
$$;

revoke all on function public.admin_list_jobs(text, text, date, date, text, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_retry_session_jobs(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_list_jobs(text, text, date, date, text, integer, integer) to service_role;
grant execute on function public.admin_retry_session_jobs(uuid, uuid) to service_role;

commit;
