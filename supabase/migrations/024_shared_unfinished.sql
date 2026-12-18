-- From the business (18 Dec): unfinished checks are shared. Anyone who does checks can see everyone's unfinished
-- checks in Unfinished, carry one on, and send it. Sent checks still can't be changed.

drop policy if exists checks_checks_read on checks;
create policy checks_checks_read on checks for select using (
  deleted_at is null and (person_id = (me()).id or has_perm('do_checks') or has_perm('see_unfinished')));

drop policy if exists checks_checks_update on checks;
create policy checks_checks_update on checks for update
  using (status <> 'sent' and (person_id = (me()).id or has_perm('do_checks')))
  with check (person_id = (me()).id or has_perm('do_checks'));

drop policy if exists checks_pins_write on damage_pins;
create policy checks_pins_write on damage_pins for all
  using (exists (select 1 from checks c where c.id = damage_pins.check_id and c.status <> 'sent' and (c.person_id = (me()).id or has_perm('do_checks'))))
  with check (exists (select 1 from checks c where c.id = damage_pins.check_id and c.status <> 'sent' and (c.person_id = (me()).id or has_perm('do_checks'))));

drop policy if exists checks_photos_write on photos;
create policy checks_photos_write on photos for all
  using (exists (select 1 from checks c where c.id = photos.check_id and c.status <> 'sent' and (c.person_id = (me()).id or has_perm('do_checks'))))
  with check (exists (select 1 from checks c where c.id = photos.check_id and c.status <> 'sent' and (c.person_id = (me()).id or has_perm('do_checks'))));

drop policy if exists checks_storage_insert on storage.objects;
create policy checks_storage_insert on storage.objects for insert with check (
  bucket_id = 'checks' and exists (select 1 from checks c where c.id::text = (storage.foldername(objects.name))[1]
    and c.status <> 'sent' and (c.person_id = (me()).id or has_perm('do_checks'))));

drop policy if exists checks_storage_update on storage.objects;
create policy checks_storage_update on storage.objects for update using (
  bucket_id = 'checks' and exists (select 1 from checks c where c.id::text = (storage.foldername(objects.name))[1]
    and c.status <> 'sent' and (c.person_id = (me()).id or has_perm('do_checks'))));

-- The hidden switch for "Sign now, do the full check later". Read by the phones with the other settings.
insert into settings (key, value) values ('signLater', '{"on": false, "until": null}'::jsonb)
on conflict (key) do nothing;
