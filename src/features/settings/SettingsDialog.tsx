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
import { logout } from "@/features/auth/emailOtp";
import { type BackupKind, useVault } from "@/features/vault/vault-context";
import { MIN_KEY_LENGTH, WrongKeyError } from "@/lib/crypto";
import { updateSettings, useSettings } from "@/lib/settings";
import { formatBytes } from "@/lib/utils";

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
      <FilesSection />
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

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function progressText(label: string, progress: { done: number; total: number } | null) {
  return progress && progress.total > 0 ? `${label} ${progress.done}/${progress.total}…` : `${label}…`;
}

function BackupSection() {
  const { exportBackup, importBackup } = useVault();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [exporting, setExporting] = useState<BackupKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState("");

  const onProgress = (done: number, total: number) => setProgress({ done, total });

  async function onExport(kind: BackupKind) {
    setExporting(kind);
    setProgress(null);
    try {
      const result = await exportBackup(kind, onProgress);
      if (result.missingFiles > 0) {
        toast.warning("Backup downloaded, but some files are missing", {
          description: `${plural(result.missingFiles, "attached file")} couldn't be found in storage and aren't in the backup.`,
        });
      } else {
        toast.success("Backup downloaded", {
          description:
            kind === "full"
              ? `${plural(result.items, "item")} and ${plural(result.files, "file")}. Restore it with the encryption key you use today.`
              : "Items only, no files. Restore it with the encryption key you use today.",
        });
      }
    } catch (err) {
      console.error(err);
      toast.error("Export failed", { description: "Check your connection and try again." });
    } finally {
      setExporting(null);
      setProgress(null);
    }
  }

  async function onImport(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setProgress(null);
    setError("");
    try {
      const result = await importBackup(file, passphrase, onProgress);
      const summary = [plural(result.items, "item"), result.files > 0 && plural(result.files, "file")]
        .filter(Boolean)
        .join(" and ");
      if (result.missingFiles > 0) {
        toast.warning(`Imported ${summary}`, {
          description: `${plural(result.missingFiles, "attached file")} weren't in this backup. They open only if they are still in storage; a full (.zip) backup includes them.`,
        });
      } else {
        toast.success(`Imported ${summary}`);
      }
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
      setProgress(null);
    }
  }

  return (
    <Section title="Backup">
      <Row label="Full backup" hint="Items and files in one encrypted .zip">
        <Button
          variant="outline"
          size="sm"
          disabled={exporting !== null}
          onClick={() => void onExport("full")}
        >
          <Download /> {exporting === "full" ? progressText("Files", progress) : "Export"}
        </Button>
      </Row>
      <Row label="Items only" hint="Small encrypted .json, without files">
        <Button
          variant="outline"
          size="sm"
          disabled={exporting !== null}
          onClick={() => void onExport("items")}
        >
          <Download /> {exporting === "items" ? "Exporting…" : "Export"}
        </Button>
      </Row>
      <Row label="Import" hint="Adds items (and files) from a .zip or .json backup">
        <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
          <Upload /> Choose file
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json,application/zip,.zip"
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
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setFile(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={busy || !passphrase}>
              {busy ? progressText(progress ? "Restoring files" : "Importing", progress) : "Import"}
            </Button>
          </div>
        </form>
      )}
    </Section>
  );
}

function FilesSection() {
  const { items, cleanUpFiles } = useVault();
  const [busy, setBusy] = useState(false);
  const files = items.flatMap((item) => item.attachments);
  const bytes = files.reduce((sum, file) => sum + file.size, 0);

  async function onCleanUp() {
    setBusy(true);
    try {
      const removed = await cleanUpFiles();
      toast.success(removed > 0 ? `Removed ${plural(removed, "unused file")}` : "No unused files");
    } catch (err) {
      console.error(err);
      toast.error("Clean-up failed", {
        description: err instanceof Error && !("statusCode" in err) ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Files">
      <Row label="Stored files" hint="Encrypted in your browser before upload">
        <span className="text-sm tabular-nums text-muted-foreground">
          {plural(files.length, "file")} · {formatBytes(bytes)}
        </span>
      </Row>
      <Row label="Clean up" hint="Delete stored files that no item uses any more">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void onCleanUp()}>
          {busy ? "Cleaning…" : "Clean up"}
        </Button>
      </Row>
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
      <Row label="Change key" hint="Re-encrypts every item with a new key (files keep their own keys)">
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
