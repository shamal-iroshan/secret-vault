import { useMemo } from "react";

import { sanitizeHtml } from "@/lib/sanitize";
import { cn } from "@/lib/utils";

export function NoteView({ html, className }: { html: string; className?: string }) {
  const safe = useMemo(() => sanitizeHtml(html), [html]);
  return (
    <div
      className={cn("note-content text-sm", className)}
      // Sanitised with an allow-list in lib/sanitize.ts.
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
}
