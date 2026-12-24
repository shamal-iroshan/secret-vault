import { useState } from "react";
import { ArrowLeft, Pencil, Star, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { NoteView } from "@/components/NoteView";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AttachmentList } from "@/features/items/Attachments";
import { FieldRow } from "@/features/items/FieldRow";
import { RECORD_TYPES } from "@/features/items/recordTypes";
import { useVault } from "@/features/vault/vault-context";
import type { HealthIssue } from "@/lib/health";
import { cn } from "@/lib/utils";
import type { VaultItem } from "@/types/vault";

const ISSUE_TEXT: Record<HealthIssue, string> = {
  weak: "Weak password",
  reused: "Password is reused on another item",
  old: "Password not changed in over a year",
};

type Props = {
  item: VaultItem;
  issues?: HealthIssue[];
  onEdit: () => void;
  onBack: () => void;
  onDeleted: () => void;
};

function formatDate(iso: string | undefined) {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function ItemDetail({ item, issues = [], onEdit, onBack, onDeleted }: Props) {
  const { deleteItem, toggleFavorite } = useVault();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const def = RECORD_TYPES[item.type];

  const fields = def.fields.filter((field) => item.fields[field.key]);
  const customFields = item.customFields.filter((field) => field.value);

  async function remove() {
    try {
      await deleteItem(item.id);
      toast.success("Deleted");
      onDeleted();
    } catch {
      toast.error("Could not delete");
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b px-2 py-2 md:px-4">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Back">
          <ArrowLeft />
        </Button>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="hidden size-9 shrink-0 items-center justify-center rounded-lg border md:flex">
            <def.icon className="size-4 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-medium">{item.title || "Untitled"}</h2>
            <p className="text-xs text-muted-foreground">{def.label}</p>
          </div>
        </div>
        {!item.unreadable && (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Favorite"
                  aria-pressed={item.favorite}
                  onClick={() => void toggleFavorite(item)}
                >
                  <Star className={cn(item.favorite && "fill-amber-400 text-amber-400")} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{item.favorite ? "Unfavorite" : "Favorite"}</TooltipContent>
            </Tooltip>
            <Button variant="outline" size="sm" onClick={onEdit}>
              <Pencil /> Edit
            </Button>
          </>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => setConfirmDelete(true)}>
              <Trash2 />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete</TooltipContent>
        </Tooltip>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
        {item.unreadable && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            This item could not be decrypted with the current key. It may be corrupted.
          </p>
        )}

        {issues.length > 0 && (
          <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
            {issues.map((issue) => (
              <p key={issue} className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
                <TriangleAlert className="size-4 shrink-0" /> {ISSUE_TEXT[issue]}
              </p>
            ))}
          </div>
        )}

        {item.type === "file" && item.attachments.length > 0 && (
          <AttachmentList attachments={item.attachments} />
        )}

        {(fields.length > 0 || customFields.length > 0) && (
          <div className="divide-y rounded-lg border">
            {fields.map((field) => (
              <FieldRow
                key={field.key}
                label={field.label}
                value={item.fields[field.key]}
                secret={field.kind === "secret" || field.kind === "multilineSecret"}
                multiline={field.kind === "multilineSecret"}
                url={field.kind === "url"}
                mono={field.mono}
              />
            ))}
            {customFields.map((field) => (
              <FieldRow
                key={field.id}
                label={field.label || "Field"}
                value={field.value}
                secret={field.secret}
              />
            ))}
          </div>
        )}

        {item.notes && (
          <div className="rounded-lg border p-4">
            {item.type !== "note" && <p className="mb-2 text-xs text-muted-foreground">Notes</p>}
            <NoteView html={item.notes} />
          </div>
        )}

        {item.type !== "file" && item.attachments.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Attachments</p>
            <AttachmentList attachments={item.attachments} />
          </div>
        )}

        {item.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {item.tags.map((tag) => (
              <span key={tag} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                #{tag}
              </span>
            ))}
          </div>
        )}

        {!item.unreadable && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pt-2 text-xs text-muted-foreground">
            <dt>Created</dt>
            <dd>{formatDate(item.createdAt)}</dd>
            <dt>Updated</dt>
            <dd>{formatDate(item.updatedAt)}</dd>
            {item.passwordUpdatedAt && (
              <>
                <dt>Password changed</dt>
                <dd>{formatDate(item.passwordUpdatedAt)}</dd>
              </>
            )}
          </dl>
        )}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{item.title || "Untitled"}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the item
              {item.attachments.length > 0 &&
                ` and its ${item.attachments.length === 1 ? "attached file" : `${item.attachments.length} attached files`}`}
              . Export a backup first if you might need it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void remove()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
