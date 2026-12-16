-- From the business: checks done before the Teams alerts began were posted to the group late, on
-- 16 Dec. A reminder now counts a day from when the group was first told, not from when the check
-- was sent, so a late post isn't followed an hour later by an "important" one.
alter table teams_posts add column if not exists first_posted_at timestamptz not null default now();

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
      and greatest(c.sent_at, p.first_posted_at) < now() - interval '24 hours'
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
