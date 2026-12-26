
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { testSupabaseConnection } from "@/lib/supabase-test";

export const Route = createFileRoute("/supabase-test")({
  component: SupabaseTest,
});

function SupabaseTest() {
  useEffect(() => {
    testSupabaseConnection();
  }, []);

  return (
    <div style={{ padding: 24 }}>
      <h1>Supabase Connection Test</h1>
      <p>Check the browser console for results.</p>
    </div>
  );
}
