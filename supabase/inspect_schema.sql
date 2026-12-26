-- Read-only schema audit. Run this in Supabase SQL Editor before applying migrations.
select
  table_name, ordinal_position, column_name, data_type, is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in (
    'regions', 'region_sector_demand', 'monitoring_wells',
    'groundwater_observations', 'climate_observations',
    'resource_assessments', 'forecast_runs', 'forecast_points',
    'model_evaluations', 'stress_assessments'
  )
order by table_name, ordinal_position;

select
  tc.table_name, tc.constraint_name, tc.constraint_type,
  kcu.column_name, ccu.table_name as foreign_table_name,
  ccu.column_name as foreign_column_name
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
  on tc.constraint_name = kcu.constraint_name and tc.constraint_schema = kcu.constraint_schema
left join information_schema.constraint_column_usage ccu
  on ccu.constraint_name = tc.constraint_name and ccu.constraint_schema = tc.constraint_schema
where tc.table_schema = 'public'
  and tc.table_name in (
    'regions', 'region_sector_demand', 'monitoring_wells',
    'groundwater_observations', 'climate_observations',
    'resource_assessments', 'forecast_runs', 'forecast_points',
    'model_evaluations', 'stress_assessments'
  )
order by tc.table_name, tc.constraint_type, tc.constraint_name;

select schemaname, tablename, rowsecurity, hasindexes
from pg_tables
join pg_class on pg_class.relname = pg_tables.tablename
where schemaname = 'public'
  and tablename in (
    'regions', 'region_sector_demand', 'monitoring_wells',
    'groundwater_observations', 'climate_observations',
    'resource_assessments', 'forecast_runs', 'forecast_points',
    'model_evaluations', 'stress_assessments'
  );

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'regions', 'region_sector_demand', 'monitoring_wells',
    'groundwater_observations', 'climate_observations',
    'resource_assessments', 'forecast_runs', 'forecast_points',
    'model_evaluations', 'stress_assessments'
  )
order by tablename, policyname;
