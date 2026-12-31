import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

type SerializableJson =
  string | number | boolean | null | SerializableJson[] | { [key: string]: SerializableJson };
const token = z.string().min(1).max(8000);
const id = z.string().min(1).max(100);
const text = z.string().max(500).nullish();
const origin = z.enum(["synthetic", "observed", "derived"]);
const isoDate = z.iso.date();
const num = z.number().finite();
const positive = num.min(0);
const json = z.record(z.string(), z.unknown());

const provenance = {
  data_origin: origin,
  source_agency: text,
  quality_flag: text,
  source_name: text,
  source_url: text,
  source_file: text,
  source_record_id: text,
  processing_status: text,
  provenance_notes: text,
};

// strictObject rejects unknown columns, so a caller cannot set fields the app never sends.
const ROW_SCHEMAS = {
  monitoring_wells: z.strictObject({
    ...provenance,
    id: id.optional(),
    well_code: z.string().trim().min(1).max(100),
    region_id: id,
    latitude: num.min(-90).max(90),
    longitude: num.min(-180).max(180),
    well_name: text,
    aquifer: text,
    metadata: json.optional(),
  }),
  groundwater_observations: z.strictObject({
    ...provenance,
    well_id: id,
    observation_date: isoDate,
    depth_m_bgl: positive,
    measurement_method: text,
    parameters: json.optional(),
  }),
  climate_observations: z.strictObject({
    ...provenance,
    region_id: id,
    observation_date: isoDate,
    rainfall_mm: positive.nullish(),
    temperature_avg_c: num.nullish(),
    temperature_min_c: num.nullish(),
    temperature_max_c: num.nullish(),
    humidity_pct: positive.max(100).nullish(),
    parameters: json.optional(),
  }),
  resource_assessments: z.strictObject({
    ...provenance,
    region_id: id,
    assessment_unit: text,
    assessment_year: z.number().int().min(1900).max(2200),
    annual_extractable_resource_mcm: positive.nullish(),
    total_extraction_mcm: positive.nullish(),
    extraction_stage_pct: positive.nullish(),
    official_category: text,
    metadata: json.optional(),
  }),
};

type IngestionTable = keyof typeof ROW_SCHEMAS;

const point = z.strictObject({
  forecast_date: isoDate,
  predicted_depth: num,
  lower_bound: num,
  upper_bound: num,
  standard_deviation: positive,
});

const intelligenceSchema = z.strictObject({
  accessToken: token,
  run: z.strictObject({
    region_id: id,
    model_id: id,
    horizon_months: z.number().int().min(1).max(120),
    rain_factor: positive,
    draft_factor: positive,
    model_version: id,
    data_origin: origin,
  }),
  points: z.array(point).min(1).max(120),
  evaluation: z.strictObject({
    evaluated_at: z.iso.datetime(),
    mae: positive,
    rmse: positive,
    coverage: positive.max(1),
    recursive_mae: positive,
    recursive_rmse: positive,
    recursive_coverage: positive.max(1),
    training_samples: z.number().int().min(0),
    source_agency: text,
    quality_flag: text,
    metadata: json,
  }),
  stress: z.strictObject({
    assessment_date: isoDate,
    stress_score: num,
    stress_category: id,
    contributing_indicators: z.json(),
    source_agency: text,
    quality_flag: text,
    metadata: json,
  }),
});

function parse<T>(schema: z.ZodType<T>, value: unknown, label = "request"): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new Error(`Invalid ${label}: ${issue?.path.join(".") || "value"}: ${issue?.message}`);
}

/** The full database error stays in the server log; the browser gets a short, safe message. */
function databaseError(action: string, error: { code?: string; message: string }): Error {
  console.error(`${action} failed`, error);
  const reason =
    error.code === "23505"
      ? "A matching record already exists."
      : error.code === "23503"
        ? "A referenced region or well does not exist."
        : "Please try again. Details are in the server log.";
  return new Error(`${action} failed. ${reason}`);
}

/** Verifies the user's JWT and the server-side allowlist, then returns a service-role client. */
async function trustedClient(accessToken: string) {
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
      "Restricted data access is disabled until AQUIFER_INGESTION_USER_IDS is configured on the server.",
    );
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const { data, error } = await createClient(url, anonKey, options).auth.getUser(accessToken);
  if (error || !data.user) throw new Error("A valid signed-in Supabase user is required.");
  if (!allowedUsers.includes(data.user.id))
    throw new Error("This account is not authorized to access restricted groundwater data.");
  return createClient(url, serviceKey, options);
}

/** Saves the run, its points, the evaluation and the stress row in one transaction. */
export const persistIntelligenceServer = createServerFn({ method: "POST" })
  .validator((data: z.input<typeof intelligenceSchema>) => parse(intelligenceSchema, data))
  .handler(async ({ data }) => {
    const admin = await trustedClient(data.accessToken);
    const { data: runId, error } = await admin.rpc("persist_intelligence_atomic", {
      p_run: data.run,
      p_points: data.points,
      p_evaluation: data.evaluation,
      p_stress: data.stress,
    });
    if (error) throw databaseError("Saving the forecast", error);
    if (!runId) throw new Error("Forecast persistence returned no run ID.");
    return String(runId);
  });

type IngestionRequest = {
  accessToken: string;
  table: IngestionTable;
  rows: Array<Record<string, unknown>>;
};
const INGESTION_TABLES = [
  "monitoring_wells",
  "groundwater_observations",
  "climate_observations",
  "resource_assessments",
  "model_evaluations",
  "stress_assessments",
] as const;

type IngestionTable = (typeof INGESTION_TABLES)[number];

function parseIngestion(data: IngestionRequest): IngestionRequest {
  const request = parse(
    z.strictObject({
      accessToken: token,
      table: z.enum(Object.keys(ROW_SCHEMAS) as [IngestionTable, ...IngestionTable[]]),
      rows: z.array(json).min(1).max(5000),
    }),
    data,
  );
  request.rows.forEach((row, i) => {
    const checked = parse<Record<string, unknown>>(ROW_SCHEMAS[request.table], row, `row ${i + 1}`);
    if (checked["data_origin"] !== "synthetic" && !String(checked["source_agency"] ?? "").trim())
      throw new Error(`Invalid row ${i + 1}: source_agency is required.`);
  });
  return request;
}

export const insertIngestionRowsServer = createServerFn({ method: "POST" })
  .validator(parseIngestion)
  .handler(async ({ data }) => {
    const admin = await trustedClient(data.accessToken);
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
    const { data: inserted, error } = await admin
      .from(data.table)
      // Omitted columns take their database default instead of NULL.
      .insert(data.rows, { defaultToNull: false })
      .select();
    if (error) throw databaseError(`Importing ${data.table}`, error);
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
    }) =>
      parse(
        z.strictObject({
          accessToken: token,
          table: z.enum(Object.keys(READABLE_TABLE_COLUMNS) as [ReadableTable, ...ReadableTable[]]),
          filterColumn: z.string().optional(),
          filterValue: z.string().max(100).optional(),
          orderColumn: z.string(),
          ascending: z.boolean().optional(),
          limit: z.number().int().optional(),
          offset: z.number().int().optional(),
          includeForecastPoints: z.boolean().optional(),
        }),
        data,
      ),
  )
  .handler(async ({ data }): Promise<Array<Record<string, SerializableJson>>> => {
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
    const admin = await trustedClient(data.accessToken);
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
    if (error) throw databaseError(`Reading ${data.table}`, error);
    return (rows ?? []) as unknown as Array<Record<string, SerializableJson>>;
  });
