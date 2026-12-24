import { type SubmitEvent, useMemo, useState } from "react";
import { Lock, LockOpen, Plus, Star, X } from "lucide-react";
import { toast } from "sonner";

import { FormError } from "@/components/AuthLayout";
import { PasswordInput } from "@/components/PasswordInput";
import { RichNoteEditor } from "@/components/RichNoteEditor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { GeneratorPopover } from "@/features/generator/GeneratorPanel";
import { AttachmentEditor } from "@/features/items/Attachments";
import { type FieldDef, RECORD_TYPES } from "@/features/items/recordTypes";
import { TagInput } from "@/features/items/TagInput";
import { useVault } from "@/features/vault/vault-context";
import { FileTooLargeError } from "@/features/vault/vaultFiles";
import { cn } from "@/lib/utils";
import {
  type CustomField,
  emptyItem,
  itemData,
  ITEM_TYPES,
  type ItemType,
  type VaultItem,
  type VaultItemData,
} from "@/types/vault";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Item to edit; omit to create. */
  item?: VaultItem | null;
  initialType?: ItemType;
  onSaved?: (id: string) => void;
};

export function ItemFormDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="flex max-h-[90svh] flex-col gap-0 p-0 sm:max-w-xl">
        {/* Mounted only while open so every open starts from fresh state. */}
        {props.open && <ItemFormBody {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function toDraft(item: VaultItem | null | undefined, type: ItemType): VaultItemData {
  return item ? structuredClone(itemData(item)) : emptyItem(type);
}

function ItemFormBody({ item, initialType = "login", onOpenChange, onSaved }: Props) {
  const { items, saveItem } = useVault();
  const [draft, setDraft] = useState<VaultItemData>(() => toDraft(item, initialType));
  /** Picked files, encrypted and uploaded only when the item is saved. */
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const def = RECORD_TYPES[draft.type];
  const isEdit = Boolean(item);

  const tagSuggestions = useMemo(
    () => [...new Set(items.flatMap((entry) => entry.tags))].sort(),
    [items],
  );

  const setField = (key: string, value: string) =>
    setDraft((d) => ({ ...d, fields: { ...d.fields, [key]: value } }));

  const setCustom = (id: string, patch: Partial<CustomField>) =>
    setDraft((d) => ({
      ...d,
      customFields: d.customFields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));

  async function handleSubmit(event?: SubmitEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!draft.title.trim()) {
      setError("Give it a title.");
      return;
    }
    // Only keep fields that belong to the current type, and drop empty ones.
    const allowed = new Set(def.fields.map((field) => field.key));
    const fields = Object.fromEntries(
      Object.entries(draft.fields).filter(([key, value]) => allowed.has(key) && value !== ""),
    );
    const customFields = draft.customFields.filter((f) => f.label.trim() || f.value);
    if (draft.type === "file" && draft.attachments.length + pendingFiles.length === 0) {
      setError("Add at least one file.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const id = await saveItem({ ...draft, fields, customFields }, item?.id, pendingFiles);
      toast.success(isEdit ? "Saved" : `${def.label} added`);
      onSaved?.(id);
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof FileTooLargeError
          ? err.message
          : pendingFiles.length > 0
            ? "Could not save. Check your connection, and that file storage is set up (see the Supabase setup guide)."
            : "Could not save. Check your connection and try again.",
      );
      setSaving(false);
    }
  }

  const attachmentsSection = (
    <div className="space-y-2">
      <Label>{draft.type === "file" ? "Files" : "Attachments"}</Label>
      <AttachmentEditor
        attachments={draft.attachments}
        pending={pendingFiles}
        onAdd={(files) => setPendingFiles((current) => [...current, ...files])}
        onRemovePending={(index) =>
          setPendingFiles((current) => current.filter((_, i) => i !== index))
        }
        onRemoveAttachment={(id) =>
          setDraft((d) => ({ ...d, attachments: d.attachments.filter((file) => file.id !== id) }))
        }
      />
    </div>
  );

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          void handleSubmit();
        }
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <DialogHeader className="border-b p-4">
        <DialogTitle>{isEdit ? `Edit ${def.label.toLowerCase()}` : "New item"}</DialogTitle>
        <DialogDescription className="sr-only">
          Encrypted in your browser before it is saved.
        </DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {!isEdit && (
          <div className="grid grid-cols-3 gap-1 rounded-lg border p-1 sm:grid-cols-6">
            {ITEM_TYPES.map((type) => {
              const t = RECORD_TYPES[type];
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, type }))}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-md px-1 py-2 text-[11px] text-muted-foreground transition-colors hover:text-foreground",
                    draft.type === type && "bg-muted text-foreground",
                  )}
                >
                  <t.icon className="size-4" />
                  {t.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-2">
            <Label htmlFor="item-title">Title</Label>
            <Input
              id="item-title"
              autoFocus
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
              placeholder={draft.type === "login" ? "GitHub" : def.label}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Favorite"
            aria-pressed={draft.favorite}
            onClick={() => setDraft((d) => ({ ...d, favorite: !d.favorite }))}
          >
            <Star className={cn(draft.favorite && "fill-amber-400 text-amber-400")} />
          </Button>
        </div>

        {draft.type === "file" && attachmentsSection}

        {def.fields.map((field) => (
          <FieldInput
            key={field.key}
            field={field}
            value={draft.fields[field.key] ?? ""}
            onChange={(value) => setField(field.key, value)}
          />
        ))}

        <div className="space-y-2">
          <Label>{draft.type === "note" ? "Note" : "Notes"}</Label>
          <RichNoteEditor
            value={draft.notes}
            onChange={(notes) => setDraft((d) => ({ ...d, notes }))}
            minHeight={draft.type === "note" ? "min-h-48" : "min-h-20"}
          />
        </div>

        {draft.type !== "file" && attachmentsSection}

        <div className="space-y-2">
          <Label>Custom fields</Label>
          {draft.customFields.map((custom) => (
            <div key={custom.id} className="flex items-center gap-1.5">
              <Input
                className="w-1/3"
                placeholder="Label"
                value={custom.label}
                onChange={(e) => setCustom(custom.id, { label: e.target.value })}
              />
              <div className="flex-1">
                {custom.secret ? (
                  <PasswordInput
                    placeholder="Value"
                    value={custom.value}
                    onChange={(e) => setCustom(custom.id, { value: e.target.value })}
                  />
                ) : (
                  <Input
                    placeholder="Value"
                    value={custom.value}
                    onChange={(e) => setCustom(custom.id, { value: e.target.value })}
                  />
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title={custom.secret ? "Secret (hidden)" : "Visible"}
                aria-label="Toggle secret"
                onClick={() => setCustom(custom.id, { secret: !custom.secret })}
              >
                {custom.secret ? <Lock /> : <LockOpen className="text-muted-foreground" />}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove field"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    customFields: d.customFields.filter((f) => f.id !== custom.id),
                  }))
                }
              >
                <X />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setDraft((d) => ({
                ...d,
                customFields: [
                  ...d.customFields,
                  { id: crypto.randomUUID(), label: "", value: "", secret: false },
                ],
              }))
            }
          >
            <Plus /> Add field
          </Button>
        </div>

        <div className="space-y-2">
          <Label>Tags</Label>
          <TagInput
            value={draft.tags}
            onChange={(tags) => setDraft((d) => ({ ...d, tags }))}
            suggestions={tagSuggestions}
          />
        </div>
      </div>

      <DialogFooter className="m-0 items-center rounded-b-xl border-t p-4">
        <FormError>{error}</FormError>
        <span className="mr-auto hidden text-xs text-muted-foreground sm:inline">⌘/Ctrl + Enter to save</span>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? (pendingFiles.length > 0 ? "Uploading…" : "Encrypting…") : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: FieldDef;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `field-${field.key}`;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{field.label}</Label>
      {field.kind === "secret" ? (
        <PasswordInput
          id={id}
          value={value}
          placeholder={field.placeholder}
          className={cn(field.mono && "font-mono")}
          onChange={(e) => onChange(e.target.value)}
          addons={field.generate ? <GeneratorPopover onUse={onChange} /> : undefined}
        />
      ) : field.kind === "multilineSecret" ? (
        <Textarea
          id={id}
          value={value}
          rows={5}
          spellCheck={false}
          placeholder={field.placeholder ?? "-----BEGIN OPENSSH PRIVATE KEY-----"}
          className="font-mono text-xs"
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          id={id}
          value={value}
          placeholder={field.placeholder}
          inputMode={field.kind === "url" ? "url" : undefined}
          autoComplete="off"
          spellCheck={false}
          className={cn(field.mono && "font-mono")}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
