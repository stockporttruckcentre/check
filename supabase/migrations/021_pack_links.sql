-- From the business: the Teams card's button downloads the check straight away, on an office PC
-- that isn't signed in to the app. Each check gets its own random pack_token. The link in the card
-- carries it, and the `pack` edge function hands over that one check (its data, its checklist
-- version and short-lived links to its photos) only when the token matches. The page at /pack/:id
-- then builds the zip and the check sheet in the browser, as the app always has.
--
-- Anyone holding a card's link can download that one check, so the link lives only in the Teams
-- chat. Changing a check's pack_token stops its old link working.

alter table checks add column if not exists pack_token text not null
  default encode(extensions.gen_random_bytes(24), 'hex');

-- The edge function runs as the service role, which can't set checks.server through the API, so it
-- records the download through this.
create or replace function mark_check_downloaded_by_link(p_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform set_config('checks.server', '1', true);
  update checks set downloaded_at = coalesce(downloaded_at, now()),
                    downloaded_by = coalesce(downloaded_by, 'Downloaded from Teams')
  where id = p_id and status = 'sent';
end $$;

revoke execute on function mark_check_downloaded_by_link(uuid) from public, anon, authenticated;
grant execute on function mark_check_downloaded_by_link(uuid) to service_role;

-- The card needs the token, so the call to the server now carries it.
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
      'id', c.id, 'token', c.pack_token, 'ref', c.ref, 'version', c.version, 'direction', c.direction,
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
