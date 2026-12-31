-- Apply after 202612260002. Safe to run more than once.

create index if not exists forecast_runs_region_created_idx
  on public.forecast_runs(region_id, created_at desc);

-- RLS on every domain table. service_role bypasses it; browser roles get no write policy.
do $$
declare
  t text;
begin
  foreach t in array array[
    'regions', 'region_sector_demand', 'monitoring_wells', 'groundwater_observations',
    'climate_observations', 'resource_assessments', 'forecast_runs', 'forecast_points',
    'model_evaluations', 'stress_assessments'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- The two reference tables stay publicly readable.
drop policy if exists aquifer_public_read on public.regions;
create policy aquifer_public_read on public.regions
  for select to anon, authenticated using (true);
drop policy if exists aquifer_public_read on public.region_sector_demand;
create policy aquifer_public_read on public.region_sector_demand
  for select to anon, authenticated using (true);

-- Run, points, evaluation and stress row in one transaction.
create or replace function public.persist_intelligence_atomic(
  p_run jsonb, p_points jsonb, p_evaluation jsonb, p_stress jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_run_id uuid;
  v_shared jsonb;
begin
  if jsonb_typeof(p_evaluation) is distinct from 'object'
     or jsonb_typeof(p_stress) is distinct from 'object' then
    raise exception 'Evaluation and stress payloads must be JSON objects';
  end if;

  v_run_id := public.persist_forecast_run_atomic(p_run, p_points);
  v_shared := jsonb_build_object('region_id', p_run->>'region_id', 'data_origin', p_run->>'data_origin');

  -- jsonb_populate_record converts each value to the column's own type.
  insert into public.model_evaluations
    (region_id, model_id, model_version, evaluated_at, mae, rmse, coverage, recursive_mae,
     recursive_rmse, recursive_coverage, training_samples, data_origin, source_agency,
     quality_flag, metadata)
  select region_id, model_id, model_version, evaluated_at, mae, rmse, coverage, recursive_mae,
     recursive_rmse, recursive_coverage, training_samples, data_origin, source_agency,
     quality_flag, metadata
  from jsonb_populate_record(
    null::public.model_evaluations,
    p_evaluation || v_shared || jsonb_build_object(
      'model_id', p_run->>'model_id', 'model_version', p_run->>'model_version')
  );

  insert into public.stress_assessments
    (region_id, assessment_date, stress_score, stress_category, contributing_indicators,
     data_origin, source_agency, quality_flag, metadata)
  select region_id, assessment_date, stress_score, stress_category, contributing_indicators,
     data_origin, source_agency, quality_flag, metadata
  from jsonb_populate_record(null::public.stress_assessments, p_stress || v_shared);

  return v_run_id;
end;
$$;
revoke all on function public.persist_intelligence_atomic(jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.persist_intelligence_atomic(jsonb, jsonb, jsonb, jsonb)
  to service_role;
