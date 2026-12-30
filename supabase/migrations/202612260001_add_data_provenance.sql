-- Additive provenance support only. Existing application tables and records are retained.
-- This migration deliberately does not create or recreate the ten domain tables.
do $$
declare
  t text;
begin
  foreach t in array array[
    'monitoring_wells',
    'groundwater_observations',
    'climate_observations',
    'resource_assessments',
    'forecast_runs',
    'forecast_points',
    'model_evaluations',
    'stress_assessments'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists data_origin text', t);
      execute format('alter table public.%I add column if not exists source_agency text', t);
      execute format('alter table public.%I add column if not exists source_name text', t);
      execute format('alter table public.%I add column if not exists source_url text', t);
      execute format('alter table public.%I add column if not exists source_file text', t);
      execute format('alter table public.%I add column if not exists source_record_id text', t);
      execute format('alter table public.%I add column if not exists processing_status text', t);
      execute format('alter table public.%I add column if not exists quality_flag text', t);
      execute format('alter table public.%I add column if not exists provenance_notes text', t);
      execute format('alter table public.%I add column if not exists metadata jsonb not null default ''{}''::jsonb', t);
      execute format(
        'do $inner$ begin
          if not exists (
            select 1 from pg_constraint
            where conname = %L and conrelid = %L::regclass
          ) then
            alter table public.%I add constraint %I
              check (data_origin is null or data_origin in (''synthetic'', ''observed'', ''derived''));
          end if;
        end $inner$',
        t || '_data_origin_check', 'public.' || t, t, t || '_data_origin_check'
      );
    end if;
  end loop;
end $$;

-- Indexes are conditional on both the table and expected columns existing.
do $$
begin
  if to_regclass('public.monitoring_wells') is not null
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='monitoring_wells' and column_name='region_id') then
    create index if not exists monitoring_wells_region_idx on public.monitoring_wells(region_id);
  end if;
  if to_regclass('public.groundwater_observations') is not null
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='groundwater_observations' and column_name='well_id')
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='groundwater_observations' and column_name='observation_date') then
    create index if not exists groundwater_observations_well_date_idx
      on public.groundwater_observations(well_id, observation_date);
  end if;
  if to_regclass('public.climate_observations') is not null
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='climate_observations' and column_name='region_id')
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='climate_observations' and column_name='observation_date') then
    create index if not exists climate_observations_region_date_idx
      on public.climate_observations(region_id, observation_date);
  end if;
  if to_regclass('public.resource_assessments') is not null
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='resource_assessments' and column_name='region_id')
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='resource_assessments' and column_name='assessment_year') then
    create index if not exists resource_assessments_region_year_idx
      on public.resource_assessments(region_id, assessment_year);
  end if;
  if to_regclass('public.forecast_runs') is not null
   and exists (
     select 1
     from information_schema.columns
     where table_schema = 'public'
       and table_name = 'forecast_runs'
       and column_name = 'region_id'
   )
   and exists (
     select 1
     from information_schema.columns
     where table_schema = 'public'
       and table_name = 'forecast_runs'
       and column_name = 'created_at'
   ) then
  create index if not exists monitoring_forecast_runs_region_created_idx
    on public.forecast_runs(region_id, created_at desc);
end if;
  if to_regclass('public.forecast_points') is not null
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='forecast_points' and column_name='forecast_run_id') then
    create index if not exists forecast_points_run_idx
      on public.forecast_points(forecast_run_id);
  end if;
  if to_regclass('public.model_evaluations') is not null
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='model_evaluations' and column_name='region_id')
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='model_evaluations' and column_name='evaluated_at') then
    create index if not exists model_evaluations_region_time_idx
      on public.model_evaluations(region_id, evaluated_at desc);
  end if;
  if to_regclass('public.stress_assessments') is not null
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='stress_assessments' and column_name='region_id')
     and exists (select 1 from information_schema.columns where table_schema='public' and table_name='stress_assessments' and column_name='assessment_date') then
    create index if not exists stress_assessments_region_date_idx
      on public.stress_assessments(region_id, assessment_date desc);
  end if;
end $$;

-- RLS policies are intentionally not altered here: the original schema and its
-- auth model were not supplied. Review policies against your app's access model
-- before enabling ingestion from authenticated clients.
