-- From the business: photos can be picked from the phone's gallery as well as taken in the app.
-- Published as a new checklist version, as Publish in the office would. The photo still records
-- that it came from the gallery.
do $$
declare v_cfg jsonb; v_next int;
begin
  select config into v_cfg from config_versions where status = 'live';
  select max(number) + 1 into v_next from config_versions;
  update config_versions set status = 'old' where status = 'live';
  insert into config_versions (number, status, config, reason, changed, published_at)
  values (v_next, 'live', jsonb_set(v_cfg, '{allowGallery}', 'true'::jsonb), 'Allow photos from the gallery', 1, now());
end $$;
