import { createServerFn } from "@tanstack/react-start";

type Msg = { role: "user" | "assistant"; text: string };

const MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];

const PROMPT = `You are a groundwater assistant. Reply in simple language.
Use only the SIMULATED demo snapshot below for numbers. These are not official observations. Say so, and never invent values.
28 stations; average depth 31.0 m below ground, 0.96 m deeper than a year earlier.
Risk bands: 11 Critical, 5 High, 4 Moderate, 8 Low. 21 stations declining faster than 0.5 m/year. 13 over-extracting.
Highest risk scores: Kolar (Karnataka) 100; Mehsana (Gujarat) 93.7, trend 2.51 m/year; Bengaluru 88.6; Agra 88.4; Ludhiana 85, depth 35.0 m.
Karnataka has the highest mean state risk score, 94.3.
Year-by-year history is not available to you.`;

export const askGroundwaterAssistant = createServerFn({ method: "POST" })
  .inputValidator((d: { accessToken: string; messages: Msg[] }) => d)
  .handler(async ({ data }) => {
    const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const anon =
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY;
    const key = process.env.GEMINI_API_KEY;

    if (!url || !anon) throw new Error("Supabase env variables missing.");
    if (!key) throw new Error("GEMINI_API_KEY missing.");

    const auth = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anon, Authorization: `Bearer ${data.accessToken}` },
    });
    if (!auth.ok) throw new Error("Please sign in again.");

    let problem = "";
    for (const model of MODELS) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: PROMPT }] },
            contents: data.messages.map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.text }],
            })),
          }),
        },
      );

      const json = await res.json();
      if (res.ok) {
        const answer: string =
          json.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text ?? "")
            .join("") ?? "";
        if (answer) {
          return { answer, basis: "Based on a fixed snapshot of simulated demo data." };
        }
      }
      problem = `${model}: ${res.status} ${json.error?.message ?? "empty answer"}`;
      console.error(problem);
    }

    throw new Error(problem);
  });
