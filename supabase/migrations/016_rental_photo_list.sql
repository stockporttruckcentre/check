-- From the business: the photos on a rental check are Front, Nearside, Rear, Offside, Floor, VTG plate and
-- Interior. No tyre photos: tyre damage is marked as damage, and a damage mark needs its close-up.
-- Published as a new checklist version, as Publish in the office would, so checks already started keep theirs.
do $$
declare v_cfg jsonb; v_all jsonb; v_list jsonb; v_next int;
begin
  select config into v_cfg from config_versions where status = 'live';
  v_all := v_cfg->'shots'->0->'types';
  select jsonb_agg(s order by ord) into v_list from (
    select 1 ord, jsonb_build_object('id','front','label','Front','guide','','types',v_all) s
    union all select 2, jsonb_build_object('id','ns_side','label','Nearside','guide','Stand back from the nearside. Fit the whole side in.','types',v_all)
    union all select 3, jsonb_build_object('id','rear','label','Rear','guide','','types',v_all)
    union all select 4, jsonb_build_object('id','os_side','label','Offside','guide','Stand back from the offside. Fit the whole side in.','types',v_all)
    union all select 5, (select x from jsonb_array_elements(v_cfg->'shots') x where x->>'id' = 'floor')
    union all select 6, (select x from jsonb_array_elements(v_cfg->'shots') x where x->>'id' = 'vtg')
    union all select 7, (select x from jsonb_array_elements(v_cfg->'shots') x where x->>'id' = 'interior')
  ) q where s is not null;
  select max(number) + 1 into v_next from config_versions;
  update config_versions set status = 'old' where status = 'live';
  insert into config_versions (number, status, config, reason, changed, published_at)
  values (v_next, 'live', jsonb_set(v_cfg, '{shots}', v_list),
          'Rental photos: Front, Nearside, Rear, Offside, Floor, VTG plate, Interior. No tyre photos.', 1, now());
end $$;
