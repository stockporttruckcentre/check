-- On the trial's shared account everyone is the same person, so who did a check is the
-- name typed on the phone, kept in the check itself. Fall back to the person's name.
create or replace function public.last_check_by()
returns table(stc_no text, ref text, person_name text)
language sql stable security definer set search_path = public as $$
  select distinct on (c.stc_no) c.stc_no, c.ref, coalesce(nullif(trim(c.data->>'userName'), ''), p.name)
    from checks c join people p on p.id = c.person_id
   where c.status = 'sent' and c.deleted_at is null and has_perm('do_checks')
   order by c.stc_no, c.sent_at desc
$$;
