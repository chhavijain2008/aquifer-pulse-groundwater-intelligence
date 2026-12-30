-- Race-safe duplicate protection for source imports.
-- Existing duplicate data is preserved. An index is created only when its
-- natural-key columns contain no duplicates; resolve existing duplicates and
-- re-run this migration to enable the relevant index.
do $$
begin
  if to_regclass('public.monitoring_wells') is not null
     and not exists (select 1 from public.monitoring_wells group by region_id, lower(trim(well_code)) having count(*) > 1) then
    execute 'create unique index if not exists monitoring_wells_region_code_uidx on public.monitoring_wells(region_id, lower(trim(well_code)))';
  end if;
  if to_regclass('public.groundwater_observations') is not null
     and not exists (select 1 from public.groundwater_observations group by well_id, observation_date having count(*) > 1) then
    execute 'create unique index if not exists groundwater_observations_well_date_uidx on public.groundwater_observations(well_id, observation_date)';
  end if;
  if to_regclass('public.climate_observations') is not null
     and not exists (select 1 from public.climate_observations group by region_id, observation_date having count(*) > 1) then
    execute 'create unique index if not exists climate_observations_region_date_uidx on public.climate_observations(region_id, observation_date)';
  end if;
  if to_regclass('public.resource_assessments') is not null
     and not exists (select 1 from public.resource_assessments group by region_id, assessment_year, coalesce(assessment_unit, '') having count(*) > 1) then
    execute 'create unique index if not exists resource_assessments_region_year_unit_uidx on public.resource_assessments(region_id, assessment_year, coalesce(assessment_unit, ''''))';
  end if;
end $$;
