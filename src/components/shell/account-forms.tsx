// Account management for the signed-in user. Everything goes through their own Supabase session.
import { useState, type FormEvent } from "react";
import { useSignOut } from "@/components/shell/account-menu";
import { StatusLine, type Status } from "@/components/shell/status-line";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth/auth-context";
import { authErrorMessage, MIN_PASSWORD_LENGTH } from "@/lib/auth/auth-utils";
import { supabase } from "@/lib/supabase";

const MAX_NAME_LENGTH = 80;

const formatDate = (value: string | undefined) =>
  value ? new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "—";

export function AccountForms() {
  return (
    <div className="space-y-4 border-t border-border pt-4">
      <AccountDetails />
      <ProfileForm />
      <EmailForm />
      <PasswordForm />
      <SignOutRow />
    </div>
  );
}

function AccountDetails() {
  const { user } = useAuth();
  const rows = [
    ["Email", user?.email ?? "—"],
    ["Email status", user?.email_confirmed_at ? "Confirmed" : "Not confirmed"],
    ["Member since", formatDate(user?.created_at)],
    ["Last sign-in", formatDate(user?.last_sign_in_at)],
  ] as const;
  return (
    <section aria-label="Account information">
      <p className="text-xs font-semibold">Account</p>
      <dl className="mt-2 space-y-1 text-xs">
        {rows.map(([term, detail]) => (
          <div key={term} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="min-w-0 truncate">{detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Runs one account update and tracks its saving, success and error states. */
function useAccountAction() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const fail = (message: string) => setStatus({ kind: "error", message });
  const run = async (action: () => Promise<{ error: unknown }>, success: string) => {
    setStatus({ kind: "saving" });
    try {
      const { error } = await action();
      if (error) throw error;
      setStatus({ kind: "success", message: success });
      return true;
    } catch (error) {
      fail(authErrorMessage(error));
      return false;
    }
  };
  return { status, run, fail, saving: status.kind === "saving" };
}

function ProfileForm() {
  const { user } = useAuth();
  const [name, setName] = useState(String(user?.user_metadata?.["full_name"] ?? ""));
  const { status, run, fail, saving } = useAccountAction();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const fullName = name.trim();
    if (!fullName) return fail("Enter your name.");
    if (fullName.length > MAX_NAME_LENGTH)
      return fail(`Keep your name to ${MAX_NAME_LENGTH} characters or fewer.`);
    void run(() => supabase.auth.updateUser({ data: { full_name: fullName } }), "Profile updated.");
  };

  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      <label htmlFor="settings-name" className="text-xs font-semibold">
        Full name
      </label>
      <Input
        id="settings-name"
        value={name}
        autoComplete="name"
        onChange={(event) => setName(event.target.value)}
      />
      <StatusLine status={status} />
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}

function EmailForm() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const { status, run, fail, saving } = useAccountAction();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(next)) return fail("Enter a valid email address.");
    if (next === user?.email?.toLowerCase()) return fail("That is already your email address.");
    const sent = await run(
      () =>
        supabase.auth.updateUser(
          { email: next },
          { emailRedirectTo: `${window.location.origin}/login` },
        ),
      "Check your inbox to confirm the change. Your current address may get a link too.",
    );
    if (sent) setEmail("");
  };

  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      <label htmlFor="settings-email" className="text-xs font-semibold">
        Change email
      </label>
      <Input
        id="settings-email"
        type="email"
        value={email}
        autoComplete="email"
        placeholder="New email address"
        onChange={(event) => setEmail(event.target.value)}
      />
      {user?.new_email ? (
        <p className="settings-demo-note">Waiting for confirmation: {user.new_email}</p>
      ) : null}
      <StatusLine status={status} />
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "Sending…" : "Change email"}
        </Button>
      </div>
    </form>
  );
}

function PasswordForm() {
  const { status, run, fail, saving } = useAccountAction();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (password.length < MIN_PASSWORD_LENGTH)
      return fail(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (password !== data.get("confirm")) return fail("Those passwords do not match.");
    if (await run(() => supabase.auth.updateUser({ password }), "Password changed.")) form.reset();
  };

  return (
    <form onSubmit={submit} method="post" className="space-y-2" noValidate>
      <p className="text-xs font-semibold">Change password</p>
      <Input
        name="password"
        type="password"
        autoComplete="new-password"
        aria-label="New password"
        placeholder="New password"
      />
      <Input
        name="confirm"
        type="password"
        autoComplete="new-password"
        aria-label="Confirm new password"
        placeholder="Confirm new password"
      />
      <StatusLine status={status} />
      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? "Saving…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}

function SignOutRow() {
  const signOut = useSignOut();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
      <p className="text-xs text-muted-foreground">Signs out this device only.</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await signOut();
          setBusy(false);
        }}
      >
        {busy ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}
