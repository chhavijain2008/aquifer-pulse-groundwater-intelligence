export type Status = { kind: "idle" | "saving" } | { kind: "success" | "error"; message: string };

export function StatusLine({ status }: { status: Status }) {
  if (status.kind === "success")
    return (
      <p className="auth-success" role="status">
        {status.message}
      </p>
    );
  if (status.kind === "error")
    return (
      <p className="auth-error" role="alert">
        {status.message}
      </p>
    );
  return null;
}
