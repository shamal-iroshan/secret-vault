import { type ReactNode, type SubmitEvent, useRef, useState } from "react";
import { Download, LogOut, Upload } from "lucide-react";
import { toast } from "sonner";

import { FormError } from "@/components/AuthLayout";
import { PasswordInput } from "@/components/PasswordInput";
import { StrengthMeter } from "@/components/StrengthMeter";
import { ThemeSegmented } from "@/components/theme/ThemeToggle";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { logout } from "@/features/auth/emailLink";
import { useVault } from "@/features/vault/vault-context";
import { MIN_KEY_LENGTH, WrongKeyError } from "@/lib/crypto";
import { updateSettings, useSettings } from "@/lib/settings";

type Props = { open: boolean; onOpenChange: (open: boolean) => void };

export function SettingsDialog({ open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90svh] flex-col gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="border-b p-4">
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription className="sr-only">Vault preferences</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 divide-y overflow-y-auto">{open && <SettingsBody />}</div>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 p-4">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function NumberSelect({
  value,
  options,
  onChange,
}: {
  value: number;
  options: Array<[number, string]>;
  onChange: (value: number) => void;
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="w-32">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([optionValue, label]) => (
          <SelectItem key={optionValue} value={String(optionValue)}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SettingsBody() {
  const settings = useSettings();
  const { user } = useVault();

  return (
    <>
      <Section title="Appearance">
        <Row label="Theme">
          <ThemeSegmented />
        </Row>
      </Section>

      <Section title="Security">
        <Row label="Auto-lock" hint="Lock after this much inactivity">
          <NumberSelect
            value={settings.autoLockMinutes}
            onChange={(autoLockMinutes) => updateSettings({ autoLockMinutes })}
            options={[
              [1, "1 minute"],
              [5, "5 minutes"],
              [15, "15 minutes"],
              [30, "30 minutes"],
              [60, "1 hour"],
              [0, "Never"],
            ]}
          />
        </Row>
        <Row label="Lock when hidden" hint="Lock as soon as you switch tabs or minimise">
          <Switch
            checked={settings.lockOnHide}
            onCheckedChange={(lockOnHide) => updateSettings({ lockOnHide })}
          />
        </Row>
        <Row label="Clear clipboard" hint="Wipe copied secrets after">
          <NumberSelect
            value={settings.clipboardClearSeconds}
            onChange={(clipboardClearSeconds) => updateSettings({ clipboardClearSeconds })}
            options={[
              [15, "15 seconds"],
              [30, "30 seconds"],
              [60, "1 minute"],
              [120, "2 minutes"],
              [0, "Never"],
            ]}
          />
        </Row>
      </Section>

      <BackupSection />
      <ChangeKeySection />

      <Section title="Account">
        <Row label={user.email ?? "Signed in"} hint="Signing out also locks the vault">
          <Button variant="outline" size="sm" onClick={() => void logout()}>
            <LogOut /> Sign out
          </Button>
        </Row>
      </Section>
    </>
  );
}

function BackupSection() {
  const { exportBackup, importBackup } = useVault();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onExport() {
    try {
      await exportBackup();
      toast.success("Backup downloaded", {
        description: "Restore it with the encryption key you use today.",
      });
    } catch {
      toast.error("Export failed");
    }
  }

  async function onImport(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const count = await importBackup(file, passphrase);
      toast.success(`Imported ${count} item${count === 1 ? "" : "s"}`);
      setFile(null);
      setPassphrase("");
    } catch (err) {
      setError(
        err instanceof WrongKeyError
          ? "Wrong key for this backup."
          : err instanceof Error
            ? err.message
            : "Import failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Backup">
      <Row label="Export" hint="Encrypted JSON file, readable only with your key">
        <Button variant="outline" size="sm" onClick={() => void onExport()}>
          <Download /> Export
        </Button>
      </Row>
      <Row label="Import" hint="Adds items from a backup file (no duplicates are removed)">
        <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
          <Upload /> Choose file
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setError("");
            event.target.value = "";
          }}
        />
      </Row>
      {file && (
        <form onSubmit={onImport} className="space-y-2 rounded-lg border p-3">
          <p className="truncate text-xs text-muted-foreground">{file.name}</p>
          <Label htmlFor="backup-key">Key used when this backup was made</Label>
          <PasswordInput
            id="backup-key"
            autoFocus
            required
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
          <FormError>{error}</FormError>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setFile(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={busy || !passphrase}>
              {busy ? "Importing…" : "Import"}
            </Button>
          </div>
        </form>
      )}
    </Section>
  );
}

function ChangeKeySection() {
  const { changeKey } = useVault();
  const [expanded, setExpanded] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (next.length < MIN_KEY_LENGTH) return setError(`Use at least ${MIN_KEY_LENGTH} characters.`);
    if (next !== confirm) return setError("The new keys don't match.");
    if (next === current) return setError("The new key is the same as the current one.");

    setBusy(true);
    try {
      await changeKey(current, next);
      toast.success("Encryption key changed", {
        description: "Older backups still need the old key.",
      });
      setExpanded(false);
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      setError(err instanceof WrongKeyError ? "Current key is wrong." : "Could not change the key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Encryption key">
      <Row label="Change key" hint="Re-encrypts every item with a new key">
        <Button variant="outline" size="sm" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Cancel" : "Change"}
        </Button>
      </Row>
      {expanded && (
        <form onSubmit={onSubmit} className="space-y-3 rounded-lg border p-3">
          <div className="space-y-1.5">
            <Label htmlFor="current-key">Current key</Label>
            <PasswordInput id="current-key" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="next-key">New key</Label>
            <PasswordInput
              id="next-key"
              required
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            <StrengthMeter value={next} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-next-key">Confirm new key</Label>
            <PasswordInput
              id="confirm-next-key"
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <FormError>{error}</FormError>
          <Button type="submit" size="sm" className="w-full" disabled={busy}>
            {busy ? "Re-encrypting…" : "Change key"}
          </Button>
        </form>
      )}
    </Section>
  );
}
