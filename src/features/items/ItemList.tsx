import { Star, TriangleAlert } from "lucide-react";

import { RECORD_TYPES } from "@/features/items/recordTypes";
import type { HealthIssue } from "@/lib/health";
import { cn } from "@/lib/utils";
import type { VaultItem } from "@/types/vault";

type Props = {
  items: VaultItem[];
  selectedId: string | null;
  issuesById: Map<string, HealthIssue[]>;
  onSelect: (id: string) => void;
  emptyText: string;
};

export function ItemList({ items, selectedId, issuesById, onSelect, emptyText }: Props) {
  if (items.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
        {emptyText}
      </div>
    );
  }

  return (
    <ul className="p-2">
      {items.map((item) => {
        const def = RECORD_TYPES[item.type];
        const subtitle = item.unreadable ? "Could not decrypt" : def.subtitle(item);
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onSelect(item.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted/60",
                selectedId === item.id && "bg-muted hover:bg-muted",
              )}
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background">
                <def.icon className="size-4 text-muted-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <p className={cn("truncate text-sm font-medium", item.unreadable && "text-destructive")}>
                  {item.title || "Untitled"}
                </p>
                {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
              </div>
              {issuesById.has(item.id) && (
                <TriangleAlert className="size-3.5 shrink-0 text-amber-500" aria-label="Has issues" />
              )}
              {item.favorite && (
                <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Favorite" />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
