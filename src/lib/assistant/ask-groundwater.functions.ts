import { createServerFn } from "@tanstack/react-start";

type Msg = { role: "user" | "assistant"; text: string };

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

    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "You are a groundwater assistant. Explain in simple language. You have no access to the project database, so never invent station values or trends. Say so if asked.",
            }],
          },
          contents: data.messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.text }],
          })),
        }),
      },
    );

    if (!res.ok) {
      console.error("Gemini error", res.status, await res.text());
      throw new Error(`Gemini request failed (${res.status}).`);
    }

    const json = await res.json();
    const answer: string =
      json.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    if (!answer) throw new Error("No answer from Gemini.");

    return { answer, basis: "General AI answer; project data was not used." };
  });
