import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { MessageCircle, Send } from "lucide-react";
import { PageHeader, Section } from "@/components/shell/widgets";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { askGroundwaterAssistant } from "@/lib/assistant/ask-groundwater.functions";
import { useAuth } from "@/lib/auth/auth-context";
import { pageMeta } from "@/lib/page-meta";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/assistant")({
  head: () =>
    pageMeta(
      "AI Groundwater Assistant — AQUIFER PULSE",
      "Ask questions about observed groundwater measurements and forecasts.",
    ),
  component: Assistant,
});

interface Message {
  role: "user" | "assistant";
  text: string;
  basis?: string;
}

const SUGGESTIONS = [
  "Which regions show concerning groundwater trends?",
  "What is the current groundwater situation in Ludhiana?",
  "How have groundwater levels changed over time in Ludhiana?",
  "Explain the groundwater data in simple language.",
];

function Assistant() {
  const { status, user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);

  // A different account must not see the previous user's conversation.
  useEffect(() => {
    setMessages([]);
    setError("");
  }, [user?.id]);
  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, busy]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy || status !== "signedIn") return;
    const next: Message[] = [...messages, { role: "user", text }];
    setMessages(next);
    setDraft("");
    setError("");
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("Sign in to use the assistant.");
      const reply = await askGroundwaterAssistant({
        data: {
          accessToken,
          messages: next.slice(-11).map((m) => ({ role: m.role, text: m.text.slice(0, 4000) })),
        },
      });
      setMessages([...next, { role: "assistant", text: reply.answer, basis: reply.basis }]);
    } catch (cause) {
      // Put the question back so it can be retried.
      setMessages(messages);
      setDraft(text);
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(draft);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 lg:p-6">
      <PageHeader
        icon={MessageCircle}
        title="AI Groundwater Assistant"
        subtitle="Answers use your project's database. Observed, predicted and simulated figures are labelled. AI can make mistakes, so check important numbers."
      />
      <Section title="Conversation" description="Read-only: the assistant cannot change any data.">
        {status === "signedOut" ? (
          <p className="text-sm text-muted-foreground">
            <Link to="/login" search={{ redirect: "/assistant" }} className="underline">
              Sign in
            </Link>{" "}
            to ask questions.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="max-h-[55vh] space-y-3 overflow-y-auto" aria-live="polite">
              {messages.length === 0 ? (
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <Button
                      key={s}
                      variant="outline"
                      size="sm"
                      className="h-auto whitespace-normal py-2 text-left"
                      disabled={busy || status !== "signedIn"}
                      onClick={() => void ask(s)}
                    >
                      {s}
                    </Button>
                  ))}
                </div>
              ) : (
                messages.map((m, i) => (
                  <div key={i} className={m.role === "user" ? "flex justify-end" : "flex"}>
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap break-words rounded-xl border px-4 py-3 text-sm ${
                        m.role === "user" ? "bg-primary text-primary-foreground" : "bg-card"
                      }`}
                    >
                      <span className="sr-only">{m.role === "user" ? "You: " : "Assistant: "}</span>
                      {m.text}
                      {m.basis ? (
                        <p className="mt-2 text-xs text-muted-foreground">{m.basis}</p>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
              {busy ? <p className="text-sm text-muted-foreground">Reading the data…</p> : null}
              <div ref={end} />
            </div>
            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}
            <form onSubmit={submit} className="flex items-end gap-2">
              <Textarea
                aria-label="Your question"
                placeholder="Ask about a region, a trend or a forecast"
                value={draft}
                maxLength={2000}
                rows={2}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void ask(draft);
                  }
                }}
              />
              <Button type="submit" disabled={busy || !draft.trim() || status !== "signedIn"}>
                <Send aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Send</span>
              </Button>
            </form>
          </div>
        )}
      </Section>
    </div>
  );
}
