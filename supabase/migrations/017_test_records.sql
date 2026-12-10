-- From the business: a check can be marked as a test record from the phone's History, by
-- holding it down (or right clicking). Before go live the test records are removed and the
-- live ones kept. A sent check can't otherwise change, so the flag is its own column and is
-- only ever set through set_check_test, which changes nothing else.
alter table checks add column if not exists is_test boolean not null default false;

create or replace function set_check_test(p_id uuid, p_test boolean)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  -- Only a check this person can already see in History.
  if not exists (
    select 1 from checks
    where id = p_id and deleted_at is null
      and (person_id = (me()).id or (status = 'sent' and has_perm('do_checks')) or has_perm('see_unfinished'))
  ) then
    raise exception 'That check isn''t one you can see.';
  end if;
  perform set_config('checks.server', '1', true);
  update checks set is_test = p_test where id = p_id;
  return p_test;
end $$;

revoke execute on function set_check_test(uuid, boolean) from public, anon;
grant execute on function set_check_test(uuid, boolean) to authenticated;
