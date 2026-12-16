-- From the business: staff can't have their STC email on a personal phone, so a finished check
-- is not emailed from the phone. Instead the office is told in a Teams chat, and downloads the
-- check from the app on an office PC.
--
-- How it runs: when a check becomes sent, the database calls the app's server
-- (/api/notify-teams) with a short summary. The server posts a card into the Teams chat through
-- the link in Vercel's TEAMS_WEBHOOK_URL. The call carries the key kept in Vault as notify_key,
-- which the server checks against its own NOTIFY_KEY. Every five minutes, anything that didn't
-- reach the server is tried again, up to five times.
--
-- Separately, each sent check records when it was first downloaded and by whom, so History can
-- show what the office still has to collect.

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- One row per sent check: the last call to the server and whether it got through.
create table if not exists teams_posts (
  check_id uuid primary key references checks(id) on delete cascade,
  request_id bigint,
  tries int not null default 0,
  posted_at timestamptz,
  last_result text,
  updated_at timestamptz not null default now()
);
alter table teams_posts enable row level security;
revoke all on teams_posts from anon, authenticated;

create or replace function teams_post(p_id uuid)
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
      'id', c.id, 'ref', c.ref, 'version', c.version, 'direction', c.direction,
      'line', c.data->>'line', 'inReason', c.data->>'inReason',
      'stc', c.stc_no, 'cNo', c.c_no, 'chassis', c.data->>'chassisNo',
      'customer', c.customer, 'by', c.data->>'userName', 'site', c.data->>'siteName',
      'sentAt', c.sent_at, 'newDamage', c.new_damage, 'isTest', c.is_test),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-key', k),
    timeout_milliseconds := 20000
  ) into rid;
  insert into teams_posts (check_id, request_id, tries, updated_at)
  values (p_id, rid, 1, now())
  on conflict (check_id) do update
    set request_id = excluded.request_id, tries = teams_posts.tries + 1, updated_at = now();
  return rid;
end $$;

revoke execute on function teams_post(uuid) from public, anon, authenticated;

-- A check that has just become sent. Nothing here may stop the send, so any failure is swallowed
-- and left to the retry.
create or replace function checks_teams()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.status = 'sent' and (tg_op = 'INSERT' or old.status is distinct from 'sent') then
    begin
      perform teams_post(new.id);
    exception when others then
      null;
    end;
  end if;
  return null;
end $$;

drop trigger if exists checks_teams on checks;
create trigger checks_teams after insert or update of status on checks
  for each row execute function checks_teams();

-- Every five minutes: mark what got through, and call again for what didn't.
create or replace function teams_retry()
returns int
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select p.check_id, p.tries, p.updated_at, h.status_code, h.content, h.error_msg, h.timed_out
    from teams_posts p
    left join net._http_response h on h.id = p.request_id
    where p.posted_at is null and p.tries < 5
  loop
    if r.status_code between 200 and 299 then
      update teams_posts set posted_at = now(), last_result = left(coalesce(r.content, ''), 300), updated_at = now()
      where check_id = r.check_id;
    elsif r.status_code is not null or r.error_msg is not null or r.timed_out
          or r.updated_at < now() - interval '10 minutes' then
      update teams_posts set last_result = left(coalesce(r.status_code::text || ' ', '') || coalesce(r.error_msg, r.content, 'no answer'), 300)
      where check_id = r.check_id;
      perform teams_post(r.check_id);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

revoke execute on function teams_retry() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'teams-retry';
select cron.schedule('teams-retry', '*/5 * * * *', 'select public.teams_retry()');

-- Downloaded: first time a sent check's pack was downloaded, and by whom.
alter table checks add column if not exists downloaded_at timestamptz;
alter table checks add column if not exists downloaded_by text;

create or replace function mark_check_downloaded(p_id uuid, p_by text)
returns timestamptz
language plpgsql
security definer
set search_path to 'public'
as $$
declare t timestamptz;
begin
  if not exists (
    select 1 from checks
    where id = p_id and deleted_at is null and status = 'sent'
      and (person_id = (me()).id or has_perm('do_checks') or has_perm('see_unfinished'))
  ) then
    return null;
  end if;
  perform set_config('checks.server', '1', true);
  update checks set downloaded_at = coalesce(downloaded_at, now()),
                    downloaded_by = coalesce(downloaded_by, nullif(left(trim(p_by), 80), ''))
  where id = p_id
  returning downloaded_at into t;
  return t;
end $$;

revoke execute on function mark_check_downloaded(uuid, text) from public, anon;
grant execute on function mark_check_downloaded(uuid, text) to authenticated;

-- Checks sent before this went in were emailed from the phone, so they count as collected.
do $$
begin
  perform set_config('checks.server', '1', true);
  update checks set downloaded_at = sent_at, downloaded_by = 'Emailed from the phone'
  where status = 'sent' and downloaded_at is null;
end $$;
