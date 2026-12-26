import { Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { LAYERS } from "@/lib/aquifer/app-data";
import { REGIONS } from "@/lib/aquifer/data";
import { MODELS } from "@/lib/aquifer/models";
import { useAuth } from "@/lib/auth/auth-context";
import { authErrorMessage, MIN_PASSWORD_LENGTH } from "@/lib/auth/auth-utils";
import { DEFAULT_PREFERENCES, HORIZONS, usePreferences, type Preferences } from "@/lib/preferences";
import { supabase } from "@/lib/supabase";

type Status = { kind: "idle" | "saving" } | { kind: "success" | "error"; message: string };

function StatusLine({ status }: { status: Status }) {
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

export function SettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useAuth();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="settings-dialog max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            {user
              ? "Preferences are saved to your account."
              : "Preferences are saved in this browser."}
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so drafts always start from the saved values. */}
        <PreferencesForm />
        {user ? (
          <AccountForms />
        ) : (
          <p className="settings-demo-note">
            <Link to="/login" onClick={() => onOpenChange(false)} className="underline">
              Sign in
            </Link>{" "}
            to keep preferences with your account and manage your profile.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PreferencesForm() {
  const { preferences, savePreferences } = usePreferences();
  const [draft, setDraft] = useState<Preferences>(preferences);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  // Account preferences can arrive after the dialog opens.
  useEffect(() => setDraft(preferences), [preferences]);

  const set = <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setStatus({ kind: "idle" });
  };

  const save = async () => {
    setStatus({ kind: "saving" });
    try {
      await savePreferences(draft);
      setStatus({ kind: "success", message: "Preferences saved." });
    } catch (error) {
      setStatus({ kind: "error", message: authErrorMessage(error) });
    }
  };

  return (
    <div>
      <div className="settings-list">
        <div className="setting-row">
          <div className="setting-copy">
            <strong>Reduce motion</strong>
            <span>Pause ambient and interface animations.</span>
          </div>
          <Switch
            checked={draft.reduceMotion}
            onCheckedChange={(value) => set("reduceMotion", value)}
            aria-label="Reduce motion"
          />
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <strong>Compact metric cards</strong>
            <span>Use tighter spacing for dashboard numbers.</span>
          </div>
          <Switch
            checked={draft.compactMetrics}
            onCheckedChange={(value) => set("compactMetrics", value)}
            aria-label="Compact metric cards"
          />
        </div>
        <SelectRow
          label="Default station"
          value={draft.defaultStation}
          onChange={(value) => set("defaultStation", value)}
        >
          {REGIONS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}, {r.state}
            </option>
          ))}
        </SelectRow>
        <SelectRow
          label="Default forecast model"
          value={draft.defaultModel}
          onChange={(value) => set("defaultModel", value as Preferences["defaultModel"])}
        >
          {MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </SelectRow>
        <SelectRow
          label="Default forecast horizon"
          value={String(draft.defaultHorizon)}
          onChange={(value) => set("defaultHorizon", Number(value))}
        >
          {HORIZONS.map((months) => (
            <option key={months} value={months}>
              {months} months
            </option>
          ))}
        </SelectRow>
        <SelectRow
          label="Default map layer"
          value={draft.defaultMapLayer}
          onChange={(value) => set("defaultMapLayer", value as Preferences["defaultMapLayer"])}
        >
          {LAYERS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </SelectRow>
      </div>
      <StatusLine status={status} />
      <div className="mt-3 flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setDraft(DEFAULT_PREFERENCES);
            setStatus({ kind: "idle" });
          }}
        >
          Restore defaults
        </Button>
        <Button type="button" size="sm" onClick={save} disabled={status.kind === "saving"}>
          {status.kind === "saving" ? "Saving…" : "Save preferences"}
        </Button>
      </div>
    </div>
  );
}

function SelectRow({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="setting-row">
      <span className="setting-copy">
        <strong>{label}</strong>
      </span>
      <select
        className="w-48 rounded-md border border-input bg-background px-2 py-1.5 text-xs"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {children}
      </select>
    </label>
  );
}

function AccountForms() {
  const { user } = useAuth();
  const savedName = String(user?.user_metadata?.["full_name"] ?? "");
  const [name, setName] = useState(savedName);
  const [nameStatus, setNameStatus] = useState<Status>({ kind: "idle" });
  const [passwordStatus, setPasswordStatus] = useState<Status>({ kind: "idle" });

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setNameStatus({ kind: "error", message: "Enter your name." });
    setNameStatus({ kind: "saving" });
    try {
      const { error } = await supabase.auth.updateUser({ data: { full_name: name.trim() } });
      if (error) throw error;
      setNameStatus({ kind: "success", message: "Profile updated." });
    } catch (error) {
      setNameStatus({ kind: "error", message: authErrorMessage(error) });
    }
  };

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (password.length < MIN_PASSWORD_LENGTH)
      return setPasswordStatus({
        kind: "error",
        message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
    if (password !== data.get("confirm"))
      return setPasswordStatus({ kind: "error", message: "Those passwords do not match." });
    setPasswordStatus({ kind: "saving" });
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      form.reset();
      setPasswordStatus({ kind: "success", message: "Password changed." });
    } catch (error) {
      setPasswordStatus({ kind: "error", message: authErrorMessage(error) });
    }
  };

  return (
    <div className="space-y-4 border-t border-border pt-4">
      <form onSubmit={saveName} className="space-y-2">
        <label htmlFor="settings-name" className="text-xs font-semibold">
          Full name
        </label>
        <Input
          id="settings-name"
          value={name}
          autoComplete="name"
          onChange={(event) => setName(event.target.value)}
        />
        <p className="settings-demo-note">Signed in as {user?.email}</p>
        <StatusLine status={nameStatus} />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={nameStatus.kind === "saving"}>
            {nameStatus.kind === "saving" ? "Saving…" : "Save profile"}
          </Button>
        </div>
      </form>
      <form onSubmit={savePassword} method="post" className="space-y-2">
        <p className="text-xs font-semibold">Change password</p>
        <Input
          name="password"
          type="password"
          autoComplete="new-password"
          aria-label="New password"
          placeholder="New password"
          required
        />
        <Input
          name="confirm"
          type="password"
          autoComplete="new-password"
          aria-label="Confirm new password"
          placeholder="Confirm new password"
          required
        />
        <StatusLine status={passwordStatus} />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={passwordStatus.kind === "saving"}>
            {passwordStatus.kind === "saving" ? "Saving…" : "Change password"}
          </Button>
        </div>
      </form>
    </div>
  );
}
