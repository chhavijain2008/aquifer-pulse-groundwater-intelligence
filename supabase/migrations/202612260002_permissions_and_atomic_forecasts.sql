
-- Aquifer Pulse: corrected permissions and atomic forecast persistence.
-- Preserve existing public SELECT behaviour and existing RLS policies.

-- 1. Remove existing table privileges from browser roles.
REVOKE ALL PRIVILEGES ON TABLE
  public.regions,
  public.region_sector_demand,
  public.monitoring_wells,
  public.groundwater_observations,
  public.climate_observations,
  public.resource_assessments,
  public.forecast_runs,
  public.forecast_points,
  public.model_evaluations,
  public.stress_assessments
FROM anon, authenticated;

-- 2. Preserve existing public-read behaviour on all ten tables.
GRANT SELECT ON TABLE
  public.regions,
  public.region_sector_demand,
  public.monitoring_wells,
  public.groundwater_observations,
  public.climate_observations,
  public.resource_assessments,
  public.forecast_runs,
  public.forecast_points,
  public.model_evaluations,
  public.stress_assessments
TO anon, authenticated;

-- 3. Give trusted backend role the required database privileges.
GRANT USAGE ON SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.regions,
  public.region_sector_demand,
  public.monitoring_wells,
  public.groundwater_observations,
  public.climate_observations,
  public.resource_assessments,
  public.forecast_runs,
  public.forecast_points,
  public.model_evaluations,
  public.stress_assessments
TO service_role;

GRANT USAGE, SELECT, UPDATE
ON ALL SEQUENCES IN SCHEMA public
TO service_role;

-- 4. Atomic forecast persistence.
-- region_id is TEXT in the existing database, not UUID.
-- Optional forecast bounds and standard deviation remain nullable.

CREATE OR REPLACE FUNCTION public.persist_forecast_run_atomic(
  p_run jsonb,
  p_points jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_run_id uuid;
  v_point jsonb;
  v_date date;
  v_prediction double precision;
  v_lower double precision;
  v_upper double precision;
  v_sd double precision;
  v_horizon integer;
BEGIN
  IF p_run IS NULL OR jsonb_typeof(p_run) <> 'object' THEN
    RAISE EXCEPTION 'Forecast run payload must be a JSON object';
  END IF;

  IF p_points IS NULL
     OR jsonb_typeof(p_points) <> 'array'
     OR jsonb_array_length(p_points) < 1 THEN
    RAISE EXCEPTION 'At least one forecast point is required';
  END IF;

  IF jsonb_array_length(p_points) > 120 THEN
    RAISE EXCEPTION 'Forecast point count exceeds the safety limit';
  END IF;

  IF NULLIF(p_run->>'region_id', '') IS NULL
     OR NULLIF(p_run->>'model_id', '') IS NULL
     OR NULLIF(p_run->>'model_version', '') IS NULL THEN
    RAISE EXCEPTION 'Region, model and model version are required';
  END IF;
IF NOT EXISTS (
  SELECT 1
  FROM public.regions
  WHERE id = p_run->>'region_id'
) THEN
  RAISE EXCEPTION 'Invalid region_id: region does not exist';
END IF;
  v_horizon := (p_run->>'horizon_months')::integer;

  IF v_horizon IS NULL OR v_horizon < 1 THEN
    RAISE EXCEPTION 'horizon_months must be positive';
  END IF;

  IF COALESCE(p_run->>'data_origin', '') NOT IN
     ('synthetic', 'observed', 'derived') THEN
    RAISE EXCEPTION 'Invalid data_origin';
  END IF;

  INSERT INTO public.forecast_runs (
    region_id,
    model_id,
    horizon_months,
    rain_factor,
    draft_factor,
    model_version,
    data_origin
  )
  VALUES (
    p_run->>'region_id',
    p_run->>'model_id',
    v_horizon,
    COALESCE((p_run->>'rain_factor')::double precision, 1),
    COALESCE((p_run->>'draft_factor')::double precision, 1),
    p_run->>'model_version',
    p_run->>'data_origin'
  )
  RETURNING id INTO v_run_id;

  FOR v_point IN
    SELECT value FROM jsonb_array_elements(p_points)
  LOOP
    v_date := (v_point->>'forecast_date')::date;
    v_prediction := (v_point->>'predicted_depth')::double precision;
    v_lower := (v_point->>'lower_bound')::double precision;
    v_upper := (v_point->>'upper_bound')::double precision;
    v_sd := (v_point->>'standard_deviation')::double precision;

    IF v_date IS NULL OR v_prediction IS NULL THEN
      RAISE EXCEPTION 'Forecast date and predicted depth are required';
    END IF;

    IF v_sd IS NOT NULL AND v_sd < 0 THEN
      RAISE EXCEPTION 'Standard deviation cannot be negative';
    END IF;

    IF v_lower IS NOT NULL AND v_lower > v_prediction THEN
      RAISE EXCEPTION 'Lower bound cannot exceed predicted depth';
    END IF;

    IF v_upper IS NOT NULL AND v_prediction > v_upper THEN
      RAISE EXCEPTION 'Predicted depth cannot exceed upper bound';
    END IF;

    IF v_lower IS NOT NULL
       AND v_upper IS NOT NULL
       AND v_lower > v_upper THEN
      RAISE EXCEPTION 'Lower bound cannot exceed upper bound';
    END IF;

    INSERT INTO public.forecast_points (
      forecast_run_id,
      forecast_date,
      predicted_depth,
      lower_bound,
      upper_bound,
      standard_deviation
    )
    VALUES (
      v_run_id,
      v_date,
      v_prediction,
      v_lower,
      v_upper,
      v_sd
    );
  END LOOP;

  RETURN v_run_id;
END;
$$;

-- 5. Restrict execution to trusted backend role.
REVOKE ALL ON FUNCTION
  public.persist_forecast_run_atomic(jsonb, jsonb)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.persist_forecast_run_atomic(jsonb, jsonb)
TO service_role;
