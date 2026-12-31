-- Read-only. Run in the Supabase SQL Editor. Each result set should be EMPTY.

-- 1. Columns the application reads or writes that are missing.
with expected(table_name, columns) as (values
  ('regions', 'id,name,state,latitude,longitude,aquifer,annual_rain_mm,initial_depth,drift,critical_depth,sustainable_yield_mcm,rooftop_km2,monsoon,data_origin'),
  ('region_sector_demand', 'region_id,sector,demand_mcm_year'),
  ('monitoring_wells', 'id,region_id,well_code,well_name,aquifer,latitude,longitude,data_origin,source_agency,quality_flag'),
  ('groundwater_observations', 'id,well_id,observation_date,depth_m_bgl,measurement_method,data_origin,source_agency,quality_flag'),
  ('climate_observations', 'id,region_id,observation_date,rainfall_mm,temperature_avg_c,temperature_min_c,temperature_max_c,humidity_pct,data_origin,source_agency,quality_flag'),
  ('resource_assessments', 'id,region_id,assessment_unit,assessment_year,annual_extractable_resource_mcm,total_extraction_mcm,extraction_stage_pct,official_category,data_origin,source_agency,quality_flag'),
  ('forecast_runs', 'id,region_id,model_id,horizon_months,rain_factor,draft_factor,model_version,data_origin,created_at'),
  ('forecast_points', 'id,forecast_run_id,forecast_date,predicted_depth,lower_bound,upper_bound,standard_deviation'),
  ('model_evaluations', 'id,region_id,model_id,model_version,evaluated_at,mae,rmse,coverage,recursive_mae,recursive_rmse,recursive_coverage,training_samples,data_origin,source_agency,quality_flag,metadata'),
  ('stress_assessments', 'id,region_id,assessment_date,stress_score,stress_category,contributing_indicators,data_origin,source_agency,quality_flag,metadata')
)
select e.table_name, c.column_name as missing_column
from expected e
cross join lateral unnest(string_to_array(e.columns, ',')) as c(column_name)
where not exists (
  select 1 from information_schema.columns i
  where i.table_schema = 'public' and i.table_name = e.table_name and i.column_name = c.column_name
)
order by 1, 2;

-- 2. Required columns (NOT NULL, no default) on tables the app inserts into.
--    Rows listed here are only a problem if the app does not send that column:
--    forecast_runs gets the columns named in persist_forecast_run_atomic,
--    forecast_points likewise; see docs/data-pipeline.md for the others.
select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and table_name in ('forecast_runs', 'forecast_points')
  and is_nullable = 'NO' and column_default is null
  and column_name not in ('region_id', 'model_id', 'horizon_months', 'rain_factor', 'draft_factor',
    'model_version', 'data_origin', 'forecast_run_id', 'forecast_date', 'predicted_depth',
    'lower_bound', 'upper_bound', 'standard_deviation');

-- 3. Tables with row level security switched off.
select c.relname as table_without_rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- 4. Privileges that browser roles should not have.
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
  and not (table_name in ('regions', 'region_sector_demand') and privilege_type = 'SELECT')
order by 1, 2, 3;

-- 5. The forecast function is missing (apply migration 202612260002).
select 'persist_forecast_run_atomic' as missing_function
where to_regprocedure('public.persist_forecast_run_atomic(jsonb,jsonb)') is null;

-- 6. The combined save function is missing (apply migration 202612310003).
select 'persist_intelligence_atomic' as missing_function
where to_regprocedure('public.persist_intelligence_atomic(jsonb,jsonb,jsonb,jsonb)') is null;
