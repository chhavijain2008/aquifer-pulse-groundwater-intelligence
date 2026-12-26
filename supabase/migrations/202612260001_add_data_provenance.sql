-- The deployed schema already contains source_agency, data_origin and quality_flag.
-- This migration adds only indexes; it intentionally does not add unsupported columns.
-- All operations are additive and safe to re-run.
do $$
begin
  if to_regclass('public.monitoring_wells') is not null then
    create index if not exists monitoring_wells_region_code_idx on public.monitoring_wells(region_id, well_code);
  end if;
  if to_regclass('public.groundwater_observations') is not null then
    create index if not exists groundwater_observations_well_date_idx on public.groundwater_observations(well_id, observation_date);
  end if;
  if to_regclass('public.climate_observations') is not null then
    create index if not exists climate_observations_region_date_idx on public.climate_observations(region_id, observation_date);
  end if;
  if to_regclass('public.resource_assessments') is not null then
    create index if not exists resource_assessments_region_year_idx on public.resource_assessments(region_id, assessment_year desc);
  end if;
  if to_regclass('public.forecast_runs') is not null then
    create index if not exists forecast_runs_region_created_idx on public.forecast_runs(region_id, created_at desc);
  end if;
  if to_regclass('public.forecast_points') is not null then
    create index if not exists forecast_points_run_date_idx on public.forecast_points(forecast_run_id, forecast_date);
  end if;
  if to_regclass('public.model_evaluations') is not null then
    create index if not exists model_evaluations_region_time_idx on public.model_evaluations(region_id, evaluated_at desc);
  end if;
  if to_regclass('public.stress_assessments') is not null then
    create index if not exists stress_assessments_region_date_idx on public.stress_assessments(region_id, assessment_date desc);
  end if;
end $$;
