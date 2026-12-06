import type { ReactNode } from "react";
import { Hash, Layers, ShieldAlert, Star } from "lucide-react";

import { RECORD_TYPES } from "@/features/items/recordTypes";
import { cn } from "@/lib/utils";
import { ITEM_TYPES, type ItemType } from "@/types/vault";

export type Filter =
  | { kind: "all" }
  | { kind: "favorites" }
  | { kind: "type"; type: ItemType }
  | { kind: "tag"; tag: string }
  | { kind: "health" };

function sameFilter(a: Filter, b: Filter): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

type Props = {
  filter: Filter;
  onFilter: (filter: Filter) => void;
  counts: {
    all: number;
    favorites: number;
    byType: Record<ItemType, number>;
    tags: Array<[string, number]>;
    issues: number;
  };
};

export function Sidebar({ filter, onFilter, counts }: Props) {
  const item = (target: Filter, icon: ReactNode, label: string, count?: number) => (
    <button
      type="button"
      onClick={() => onFilter(target)}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground",
        sameFilter(filter, target) && "bg-muted font-medium text-foreground",
      )}
    >
      {icon}
      <span className="flex-1 truncate text-left">{label}</span>
      {count !== undefined && count > 0 && (
        <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
      )}
    </button>
  );

  return (
    <nav className="flex flex-col gap-4 p-3">
      <div className="space-y-0.5">
        {item({ kind: "all" }, <Layers className="size-4" />, "All items", counts.all)}
        {item({ kind: "favorites" }, <Star className="size-4" />, "Favorites", counts.favorites)}
      </div>

      <div className="space-y-0.5">
        <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Types</p>
        {ITEM_TYPES.map((type) => {
          const def = RECORD_TYPES[type];
          return (
            <div key={type}>
              {item({ kind: "type", type }, <def.icon className="size-4" />, def.plural, counts.byType[type])}
            </div>
          );
        })}
      </div>

      {counts.tags.length > 0 && (
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Tags</p>
          {counts.tags.map(([tag, count]) => (
            <div key={tag}>{item({ kind: "tag", tag }, <Hash className="size-4" />, tag, count)}</div>
          ))}
        </div>
      )}

      <div className="space-y-0.5">
        <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Security</p>
        {item(
          { kind: "health" },
          <ShieldAlert className={cn("size-4", counts.issues > 0 && "text-amber-500")} />,
          "Password health",
          counts.issues,
        )}
      </div>
    </nav>
  );
}
