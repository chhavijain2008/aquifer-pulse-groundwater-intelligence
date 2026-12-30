import { Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AccountForms } from "@/components/shell/account-forms";
import { StatusLine, type Status } from "@/components/shell/status-line";
import { Switch } from "@/components/ui/switch";
import { LAYERS } from "@/lib/aquifer/app-data";
import { REGIONS } from "@/lib/aquifer/data";
import { MODELS } from "@/lib/aquifer/models";
import { useAuth } from "@/lib/auth/auth-context";
import { authErrorMessage } from "@/lib/auth/auth-utils";
import { DEFAULT_PREFERENCES, HORIZONS, usePreferences, type Preferences } from "@/lib/preferences";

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
          <section>
            <h3 className="settings-group">Account</h3>
            <AccountForms />
          </section>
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
      <h3 className="settings-group">Display</h3>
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
      </div>
      <h3 className="settings-group">Analysis defaults</h3>
      <div className="settings-list">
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
            setStatus({ kind: "success", message: "Defaults filled in. Save to keep them." });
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
