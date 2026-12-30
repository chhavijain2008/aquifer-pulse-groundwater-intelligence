import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

type SerializableJson =
  string | number | boolean | null | SerializableJson[] | { [key: string]: SerializableJson };
type Payload = {
  accessToken: string;
  run: {
    region_id: string;
    model_id: string;
    horizon_months: number;
    rain_factor: number;
    draft_factor: number;
    model_version: string;
    data_origin: "synthetic" | "observed" | "derived";
  };
  points: Array<{
    forecast_date: string;
    predicted_depth: number;
    lower_bound: number;
    upper_bound: number;
    standard_deviation: number;
  }>;
};

/** Trusted server boundary: verifies the user's JWT and checks a server-side UID allowlist. */
export const persistForecastRunServer = createServerFn({ method: "POST" })
  .validator((data: Payload) => data)
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"];
    const anonKey = process.env["SUPABASE_ANON_KEY"] ?? process.env["VITE_SUPABASE_ANON_KEY"];
    const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const allowedUsers = (process.env["AQUIFER_INGESTION_USER_IDS"] ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    if (!url || !anonKey || !serviceKey)
      throw new Error(
        "Server Supabase configuration is incomplete. Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY on the server.",
      );
    if (!allowedUsers.length)
      throw new Error(
        "Forecast persistence is disabled until AQUIFER_INGESTION_USER_IDS is configured on the server.",
      );
    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(data.accessToken);
    if (authError || !authData.user)
      throw new Error("A valid signed-in Supabase user is required.");
    if (!allowedUsers.includes(authData.user.id))
      throw new Error("This account is not authorized to persist forecast runs.");
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: runId, error } = await admin.rpc("persist_forecast_run_atomic", {
      p_run: data.run,
      p_points: data.points,
    });
    if (error) throw new Error(`Could not save forecast run atomically: ${error.message}`);
    if (!runId) throw new Error("Forecast persistence returned no run ID.");
    return String(runId);
  });

const INGESTION_TABLES = [
  "monitoring_wells",
  "groundwater_observations",
  "climate_observations",
  "resource_assessments",
  "model_evaluations",
  "stress_assessments",
] as const;

type IngestionTable = (typeof INGESTION_TABLES)[number];
const INGESTION_COLUMNS: Record<IngestionTable, readonly string[]> = {
  monitoring_wells: ["id", "well_code", "region_id", "latitude", "longitude", "well_name", "aquifer", "metadata", "data_origin", "source_agency", "source_name", "source_url", "source_file", "source_record_id", "processing_status", "quality_flag", "provenance_notes"],
  groundwater_observations: ["well_id", "observation_date", "depth_m_bgl", "measurement_method", "parameters", "data_origin", "source_agency", "source_name", "source_url", "source_file", "source_record_id", "processing_status", "quality_flag", "provenance_notes", "metadata"],
  climate_observations: ["region_id", "observation_date", "rainfall_mm", "temperature_avg_c", "temperature_min_c", "temperature_max_c", "humidity_pct", "parameters", "data_origin", "source_agency", "source_name", "source_url", "source_file", "source_record_id", "processing_status", "quality_flag", "provenance_notes", "metadata"],
  resource_assessments: ["region_id", "assessment_unit", "assessment_year", "annual_extractable_resource_mcm", "total_extraction_mcm", "extraction_stage_pct", "official_category", "metadata", "data_origin", "source_agency", "source_name", "source_url", "source_file", "source_record_id", "processing_status", "quality_flag", "provenance_notes"],
  model_evaluations: ["region_id", "model_id", "mae", "rmse", "evaluated_at", "metadata", "data_origin", "source_agency", "source_name", "source_url", "source_file", "source_record_id", "processing_status", "quality_flag", "provenance_notes"],
  stress_assessments: ["region_id", "assessment_date", "score", "level", "components", "metadata", "data_origin", "source_agency", "source_name", "source_url", "source_file", "source_record_id", "processing_status", "quality_flag", "provenance_notes"],
};

export const insertIngestionRowsServer = createServerFn({ method: "POST" })
  .validator(
    (data: { accessToken: string; table: IngestionTable; rows: Array<Record<string, unknown>> }) =>
      data,
  )
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"];
    const anonKey = process.env["SUPABASE_ANON_KEY"] ?? process.env["VITE_SUPABASE_ANON_KEY"];
    const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const allowedUsers = (process.env["AQUIFER_INGESTION_USER_IDS"] ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    if (!url || !anonKey || !serviceKey)
      throw new Error("Server Supabase configuration is incomplete.");
    if (!allowedUsers.length)
      throw new Error(
        "CSV/data ingestion is disabled until AQUIFER_INGESTION_USER_IDS is configured on the server.",
      );
    if (!INGESTION_TABLES.includes(data.table)) throw new Error("Unsupported ingestion table.");
    if (!data.rows.length || data.rows.length > 5000)
      throw new Error("An import must contain between 1 and 5,000 rows.");
    for (const row of data.rows) {
      const unknownColumns = Object.keys(row).filter((column) => !INGESTION_COLUMNS[data.table].includes(column));
      if (unknownColumns.length) throw new Error(`Unsupported ${data.table} column(s): ${unknownColumns.join(", ")}.`);
      if (
        [
          "monitoring_wells",
          "groundwater_observations",
          "climate_observations",
          "resource_assessments",
        ].includes(data.table) &&
        (!row["source_agency"] ||
          typeof row["source_agency"] !== "string" ||
          !row["source_agency"].trim())
      )
        throw new Error("Every source row requires source_agency.");
      if (!["synthetic", "observed", "derived"].includes(String(row["data_origin"])))
        throw new Error("Every imported row requires a valid data_origin.");
    }
    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(data.accessToken);
    if (authError || !authData.user)
      throw new Error("A valid signed-in Supabase user is required.");
    if (!allowedUsers.includes(authData.user.id))
      throw new Error("This account is not authorized to ingest source data.");
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // Check natural keys in the incoming batch. SQL unique indexes in the
    // companion migration provide the final race-safe guard.
    const keyFor = (row: Record<string, unknown>) => {
      if (data.table === "monitoring_wells") return `${row["region_id"]}:${String(row["well_code"]).trim().toLowerCase()}`;
      if (data.table === "groundwater_observations") return `${row["well_id"]}:${row["observation_date"]}`;
      if (data.table === "climate_observations") return `${row["region_id"]}:${row["observation_date"]}`;
      if (data.table === "resource_assessments") return `${row["region_id"]}:${row["assessment_year"]}:${row["assessment_unit"] ?? ""}`;
      return null;
    };
    const incomingKeys = data.rows.map(keyFor).filter((key): key is string => key !== null);
    if (new Set(incomingKeys).size !== incomingKeys.length)
      throw new Error("CSV contains duplicate natural keys. Remove duplicate rows and upload again.");
    const { data: inserted, error } = await admin
      .from(data.table)
      // Omitted columns take their database default instead of NULL.
      .insert(data.rows, { defaultToNull: false })
      .select();
    if (error?.code === "23505")
      throw new Error("Some records already exist. Duplicate data was not imported; check the unique record keys.");
    if (error) throw new Error(`Could not ingest ${data.table}: ${error.message}`);
    return { inserted: inserted?.length ?? 0 };
  });

const READABLE_TABLE_COLUMNS = {
  monitoring_wells: ["region_id", "well_code"],
  groundwater_observations: ["well_id", "observation_date"],
  climate_observations: ["region_id", "observation_date"],
  resource_assessments: ["region_id", "assessment_year"],
  forecast_runs: ["region_id", "created_at"],
  model_evaluations: ["region_id", "evaluated_at"],
  stress_assessments: ["region_id", "assessment_date"],
} as const;

type ReadableTable = keyof typeof READABLE_TABLE_COLUMNS;
export const fetchRestrictedRowsServer = createServerFn({ method: "POST" })
  .validator(
    (data: {
      accessToken: string;
      table: ReadableTable;
      filterColumn?: string;
      filterValue?: string;
      orderColumn: string;
      ascending?: boolean;
      limit?: number;
      offset?: number;
      includeForecastPoints?: boolean;
    }) => data,
  )
  .handler(async ({ data }): Promise<Array<Record<string, SerializableJson>>> => {
    const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"];
    const anonKey = process.env["SUPABASE_ANON_KEY"] ?? process.env["VITE_SUPABASE_ANON_KEY"];
    const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const allowedUsers = (process.env["AQUIFER_INGESTION_USER_IDS"] ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    if (!url || !anonKey || !serviceKey || !allowedUsers.length)
      throw new Error("Trusted Supabase read access is not configured.");
    const allowedColumns = READABLE_TABLE_COLUMNS[data.table] as readonly string[];
    if (!allowedColumns.includes(data.orderColumn))
      throw new Error("Unsupported history sort column.");
    if (
      data.filterColumn &&
      (!allowedColumns.includes(data.filterColumn) || data.filterValue === undefined)
    )
      throw new Error("Unsupported history filter.");
    if (data.table === "forecast_runs" && data.includeForecastPoints !== true)
      throw new Error("Forecast history must include its saved points.");
    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(data.accessToken);
    if (authError || !authData.user || !allowedUsers.includes(authData.user.id))
      throw new Error("This account is not authorized to read restricted groundwater history.");
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const selection = data.table === "forecast_runs" ? "*, forecast_points(*)" : "*";
    let query = admin.from(data.table).select(selection);
    if (data.filterColumn && data.filterValue !== undefined)
      query = query.eq(data.filterColumn, data.filterValue);
    const limit = Math.min(Math.max(data.limit ?? 100, 1), 500);
    const offset = Math.max(Math.trunc(data.offset ?? 0), 0);
    // The id tie-breaker keeps pages stable when several rows share a date.
    const { data: rows, error } = await query
      .order(data.orderColumn, { ascending: data.ascending ?? false })
      .order("id", { ascending: true })
      .range(offset, offset + limit - 1);
    if (error) throw new Error(`Could not retrieve ${data.table}: ${error.message}`);
    return (rows ?? []) as unknown as Array<Record<string, SerializableJson>>;
  });
