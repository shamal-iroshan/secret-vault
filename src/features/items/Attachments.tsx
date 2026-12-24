import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react";
import {
  Download,
  Eye,
  File as FileIcon,
  FileArchive,
  FileImage,
  FileText,
  Loader2,
  Paperclip,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useVault } from "@/features/vault/vault-context";
import { FileMissingError, MAX_FILE_BYTES } from "@/features/vault/vaultFiles";
import { FileDecryptError } from "@/lib/crypto";
import { cn, formatBytes } from "@/lib/utils";
import type { Attachment } from "@/types/vault";

/** Raster formats the browser can show in an <img>. SVG is left out on purpose. */
const PREVIEWABLE = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);

function FileTypeIcon({ mimeType, name }: { mimeType: string; name: string }) {
  const className = "size-4 shrink-0 text-muted-foreground";
  if (mimeType.startsWith("image/")) return <FileImage className={className} />;
  if (mimeType.startsWith("text/") || mimeType === "application/pdf") {
    return <FileText className={className} />;
  }
  if (/\.(zip|7z|rar|tar|gz|tgz)$/i.test(name)) return <FileArchive className={className} />;
  return <FileIcon className={className} />;
}

function FileLine({
  name,
  mimeType,
  size,
  badge,
  children,
}: {
  name: string;
  mimeType: string;
  size: number;
  badge?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <FileTypeIcon mimeType={mimeType} name={name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{name}</p>
        <p className="text-xs text-muted-foreground">
          {formatBytes(size)}
          {badge && <span className="ml-2 text-amber-700 dark:text-amber-400">{badge}</span>}
        </p>
      </div>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editing (item form)
// ---------------------------------------------------------------------------

type EditorProps = {
  attachments: Attachment[];
  pending: File[];
  onRemoveAttachment: (id: string) => void;
  onRemovePending: (index: number) => void;
  onAdd: (files: File[]) => void;
};

export function AttachmentEditor({
  attachments,
  pending,
  onRemoveAttachment,
  onRemovePending,
  onAdd,
}: EditorProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function add(list: FileList | null) {
    const files = [...(list ?? [])];
    const tooBig = files.filter((file) => file.size > MAX_FILE_BYTES);
    if (tooBig.length > 0) {
      toast.error(
        tooBig.length === 1 ? `“${tooBig[0].name}” is larger than 25 MB` : `${tooBig.length} files are larger than 25 MB`,
        { description: "Files up to 25 MB can be stored." },
      );
    }
    const ok = files.filter((file) => file.size <= MAX_FILE_BYTES);
    if (ok.length > 0) onAdd(ok);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    add(event.dataTransfer.files);
  }

  const empty = attachments.length === 0 && pending.length === 0;

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn("rounded-lg border", dragging && "border-primary bg-muted/50")}
    >
      {!empty && (
        <div className="divide-y border-b">
          {attachments.map((file) => (
            <FileLine key={file.id} name={file.name} mimeType={file.mimeType} size={file.size}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${file.name}`}
                onClick={() => onRemoveAttachment(file.id)}
              >
                <X />
              </Button>
            </FileLine>
          ))}
          {pending.map((file, index) => (
            <FileLine
              key={`${file.name}-${index}`}
              name={file.name}
              mimeType={file.type}
              size={file.size}
              badge="Not saved yet"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${file.name}`}
                onClick={() => onRemovePending(index)}
              >
                <X />
              </Button>
            </FileLine>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 p-3">
        <p className="text-xs text-muted-foreground">
          {dragging ? "Drop to attach" : "Drop files here. Up to 25 MB each, encrypted before upload."}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          <Paperclip /> Add files
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            add(event.target.files);
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Viewing (item detail)
// ---------------------------------------------------------------------------

function openError(err: unknown): string {
  if (err instanceof FileMissingError || err instanceof FileDecryptError) return err.message;
  return "Could not download the file. Check your connection and try again.";
}

export function AttachmentList({ attachments }: { attachments: Attachment[] }) {
  const { openAttachment } = useVault();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);

  // Revoke the decrypted image as soon as the preview closes (or on unmount/lock).
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function run(file: Attachment, action: "download" | "preview") {
    setBusyId(file.id);
    try {
      const blob = await openAttachment(file);
      const url = URL.createObjectURL(blob);
      if (action === "preview") {
        setPreview({ name: file.name, url });
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (err) {
      console.error(err);
      toast.error(openError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="divide-y rounded-lg border">
        {attachments.map((file) => {
          const busy = busyId === file.id;
          return (
            <FileLine key={file.id} name={file.name} mimeType={file.mimeType} size={file.size}>
              {PREVIEWABLE.has(file.mimeType) && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Preview ${file.name}`}
                  disabled={busyId !== null}
                  onClick={() => void run(file, "preview")}
                >
                  <Eye />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Download ${file.name}`}
                disabled={busyId !== null}
                onClick={() => void run(file, "download")}
              >
                {busy ? <Loader2 className="animate-spin" /> : <Download />}
              </Button>
            </FileLine>
          );
        })}
      </div>

      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="truncate pr-6">{preview?.name}</DialogTitle>
            <DialogDescription className="sr-only">Decrypted image preview</DialogDescription>
          </DialogHeader>
          {preview && (
            <img
              src={preview.url}
              alt={preview.name}
              className="max-h-[70svh] w-full rounded-md object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
