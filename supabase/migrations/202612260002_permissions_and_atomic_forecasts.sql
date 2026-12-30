-- Least-privilege grants for the ten existing domain tables.
-- RLS remains enabled; this migration does not create permissive policies.
revoke all privileges on table public.regions, public.region_sector_demand,
  public.monitoring_wells, public.groundwater_observations,
  public.climate_observations, public.resource_assessments,
  public.forecast_runs, public.forecast_points, public.model_evaluations,
  public.stress_assessments from anon, authenticated;

-- Dashboard reference data remains publicly readable, as already required.
grant select on table public.regions, public.region_sector_demand to anon, authenticated;

-- Trusted backend role needs table access; BYPASSRLS does not itself grant SQL privileges.
grant select, insert, update, delete on table
  public.regions, public.region_sector_demand, public.monitoring_wells,
  public.groundwater_observations, public.climate_observations,
  public.resource_assessments, public.forecast_runs, public.forecast_points,
  public.model_evaluations, public.stress_assessments to service_role;
grant usage, select, update on all sequences in schema public to service_role;

-- Explicitly remove powerful privileges from browser roles even if granted separately.
revoke truncate, trigger, references on table public.regions, public.region_sector_demand,
  public.monitoring_wells, public.groundwater_observations,
  public.climate_observations, public.resource_assessments,
  public.forecast_runs, public.forecast_points, public.model_evaluations,
  public.stress_assessments from anon, authenticated;

-- Atomic forecast persistence. SECURITY INVOKER plus service_role-only EXECUTE
-- prevents a browser anon/authenticated session from bypassing RLS.
create or replace function public.persist_forecast_run_atomic(p_run jsonb, p_points jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_run_id uuid;
  v_point jsonb;
  v_date date;
  v_prediction double precision;
  v_lower double precision;
  v_upper double precision;
  v_sd double precision;
begin
  if p_run is null or jsonb_typeof(p_run) <> 'object' then
    raise exception 'Forecast run payload must be a JSON object';
  end if;
  if p_points is null or jsonb_typeof(p_points) <> 'array' or jsonb_array_length(p_points) < 1 then
    raise exception 'At least one forecast point is required';
  end if;
  if jsonb_array_length(p_points) > 120 then
    raise exception 'Forecast point count exceeds the safety limit';
  end if;
  if nullif(p_run->>'region_id', '') is null or nullif(p_run->>'model_id', '') is null
     or nullif(p_run->>'model_version', '') is null then
    raise exception 'Region, model and model version are required';
  end if;
  if coalesce((p_run->>'horizon_months')::integer, 0) < 1 then
    raise exception 'horizon_months must be positive';
  end if;
  if coalesce(p_run->>'data_origin', '') not in ('synthetic', 'observed', 'derived') then
    raise exception 'Invalid data_origin';
  end if;

  insert into public.forecast_runs
    (region_id, model_id, horizon_months, rain_factor, draft_factor, model_version, data_origin)
  values
    ((p_run->>'region_id')::uuid, p_run->>'model_id', (p_run->>'horizon_months')::integer,
     coalesce((p_run->>'rain_factor')::double precision, 1),
     coalesce((p_run->>'draft_factor')::double precision, 1),
     p_run->>'model_version', p_run->>'data_origin')
  returning id into v_run_id;

  for v_point in select value from jsonb_array_elements(p_points)
  loop
    v_date := (v_point->>'forecast_date')::date;
    v_prediction := (v_point->>'predicted_depth')::double precision;
    v_lower := (v_point->>'lower_bound')::double precision;
    v_upper := (v_point->>'upper_bound')::double precision;
    v_sd := (v_point->>'standard_deviation')::double precision;
    if v_date is null or v_prediction is null or v_lower is null or v_upper is null or v_sd is null
       or v_sd < 0 or v_lower > v_prediction or v_prediction > v_upper then
      raise exception 'Invalid forecast point payload';
    end if;
    insert into public.forecast_points
      (forecast_run_id, forecast_date, predicted_depth, lower_bound, upper_bound, standard_deviation)
    values (v_run_id, v_date, v_prediction, v_lower, v_upper, v_sd);
  end loop;
  return v_run_id;
end;
$$;
revoke all on function public.persist_forecast_run_atomic(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.persist_forecast_run_atomic(jsonb, jsonb) to service_role;
