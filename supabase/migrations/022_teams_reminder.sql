-- From the business: if nobody has downloaded a sent check a day after it was sent, it is posted to
-- the Teams group again, marked important. Each check is reminded once (a failed post is tried
-- again, up to three times). Test records are skipped, and so is anything sent before the Teams
-- alerts began, since it has no teams_posts row.

alter table teams_posts add column if not exists reminded_at timestamptz;
alter table teams_posts add column if not exists remind_request_id bigint;
alter table teams_posts add column if not exists remind_tries int not null default 0;
alter table teams_posts add column if not exists remind_ok boolean;

-- One call to the server for a check: the first alert, or with p_reminder the important one.
create or replace function teams_send(p_id uuid, p_reminder boolean)
returns bigint
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  c checks;
  k text;
  rid bigint;
begin
  select * into c from checks where id = p_id and deleted_at is null;
  if not found or c.status <> 'sent' then return null; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'notify_key';
  if k is null then return null; end if;
  select net.http_post(
    url := 'https://stc-trailer-check.vercel.app/api/notify-teams',
    body := jsonb_build_object(
      'id', c.id, 'token', c.pack_token, 'ref', c.ref, 'version', c.version, 'direction', c.direction,
      'line', c.data->>'line', 'inReason', c.data->>'inReason',
      'stc', c.stc_no, 'cNo', c.c_no, 'chassis', c.data->>'chassisNo',
      'customer', c.customer, 'by', c.data->>'userName', 'site', c.data->>'siteName',
      'sentAt', c.sent_at, 'newDamage', c.new_damage, 'isTest', c.is_test, 'reminder', p_reminder),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-key', k),
    timeout_milliseconds := 20000
  ) into rid;
  return rid;
end $$;

revoke execute on function teams_send(uuid, boolean) from public, anon, authenticated;

create or replace function teams_post(p_id uuid)
returns bigint
language plpgsql
security definer
set search_path to 'public'
as $$
declare rid bigint;
begin
  rid := teams_send(p_id, false);
  if rid is null then return null; end if;
  insert into teams_posts (check_id, request_id, tries, updated_at)
  values (p_id, rid, 1, now())
  on conflict (check_id) do update
    set request_id = excluded.request_id, tries = teams_posts.tries + 1, updated_at = now();
  return rid;
end $$;

revoke execute on function teams_post(uuid) from public, anon, authenticated;

create or replace function teams_remind()
returns int
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r record;
  rid bigint;
  n int := 0;
begin
  -- How the last reminders went.
  update teams_posts p set remind_ok = true
  from net._http_response h
  where h.id = p.remind_request_id and p.remind_ok is null and h.status_code between 200 and 299;
  update teams_posts p set reminded_at = null
  from net._http_response h
  where h.id = p.remind_request_id and p.remind_ok is null and p.remind_tries < 3
    and (h.status_code is null or h.status_code not between 200 and 299 or h.error_msg is not null or h.timed_out);

  for r in
    select c.id from checks c join teams_posts p on p.check_id = c.id
    where c.status = 'sent' and c.deleted_at is null and not c.is_test and c.downloaded_at is null
      and c.sent_at < now() - interval '24 hours'
      and p.reminded_at is null and p.remind_tries < 3
  loop
    rid := teams_send(r.id, true);
    update teams_posts set reminded_at = now(), remind_request_id = rid, remind_tries = remind_tries + 1
    where check_id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function teams_remind() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'teams-remind';
select cron.schedule('teams-remind', '17 * * * *', 'select public.teams_remind()');
