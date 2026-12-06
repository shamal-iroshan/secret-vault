import { useEffect, useMemo, useRef, useState } from "react";
import { Lock, Menu, Plus, Search, Settings, Wand2 } from "lucide-react";

import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { GeneratorPanel } from "@/features/generator/GeneratorPanel";
import { HealthView } from "@/features/health/HealthView";
import { ItemDetail } from "@/features/items/ItemDetail";
import { ItemFormDialog } from "@/features/items/ItemForm";
import { ItemList } from "@/features/items/ItemList";
import { RECORD_TYPES, searchableText } from "@/features/items/recordTypes";
import { SettingsDialog } from "@/features/settings/SettingsDialog";
import { type Filter, Sidebar } from "@/features/shell/Sidebar";
import { useVault } from "@/features/vault/vault-context";
import { analyzeHealth } from "@/lib/health";
import { cn } from "@/lib/utils";
import { ITEM_TYPES, type ItemType } from "@/types/vault";

type FormState = { open: false } | { open: true; editId?: string; type: ItemType };

function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return Boolean(
    element &&
      (element.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName)),
  );
}

export function AppShell() {
  const { items, loading, error, lock } = useVault();
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({ open: false });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const health = useMemo(() => analyzeHealth(items), [items]);

  const counts = useMemo(() => {
    const byType = Object.fromEntries(ITEM_TYPES.map((type) => [type, 0])) as Record<ItemType, number>;
    const tagCounts = new Map<string, number>();
    for (const item of items) {
      byType[item.type] += 1;
      item.tags.forEach((tag) => tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1));
    }
    return {
      all: items.length,
      favorites: items.filter((item) => item.favorite).length,
      byType,
      tags: [...tagCounts.entries()].sort(([a], [b]) => a.localeCompare(b)),
      issues: health.issuesById.size,
    };
  }, [items, health]);

  const visible = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      if (filter.kind === "favorites" && !item.favorite) return false;
      if (filter.kind === "type" && item.type !== filter.type) return false;
      if (filter.kind === "tag" && !item.tags.includes(filter.tag)) return false;
      if (terms.length === 0) return true;
      const text = searchableText(item);
      return terms.every((term) => text.includes(term));
    });
  }, [items, filter, query]);

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const editing = form.open && form.editId ? items.find((i) => i.id === form.editId) : null;
  const showHealth = filter.kind === "health" && !query;

  function openNew(type: ItemType = filter.kind === "type" ? filter.type : "login") {
    setForm({ open: true, type });
  }

  function chooseFilter(next: Filter) {
    setFilter(next);
    setNavOpen(false);
  }

  // Keyboard shortcuts: "/" search, "n" new item, "l" lock.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=menu]")) return;
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "n") {
        event.preventDefault();
        setForm({ open: true, type: "login" });
      } else if (event.key === "l") {
        event.preventDefault();
        lock();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lock]);

  const filterLabel =
    filter.kind === "all"
      ? "All items"
      : filter.kind === "favorites"
        ? "Favorites"
        : filter.kind === "type"
          ? RECORD_TYPES[filter.type].plural
          : filter.kind === "tag"
            ? `#${filter.tag}`
            : "Password health";

  const emptyText = loading
    ? "Decrypting…"
    : error
      ? error
      : query
        ? "No matches."
        : items.length === 0
          ? "Your vault is empty. Press N or click New to add your first item."
          : "Nothing here yet.";

  const sidebar = <Sidebar filter={filter} onFilter={chooseFilter} counts={counts} />;

  return (
    <div className="flex h-svh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Menu"
          onClick={() => setNavOpen(true)}
        >
          <Menu />
        </Button>
        <div className="hidden w-52 items-center gap-2 px-1 lg:flex">
          <Lock className="size-4" />
          <span className="text-sm font-semibold tracking-tight">Vault</span>
        </div>

        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setQuery("");
                event.currentTarget.blur();
              }
            }}
            placeholder="Search"
            className="pl-8"
            aria-label="Search"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border px-1.5 font-mono text-[10px] text-muted-foreground sm:block">
            /
          </kbd>
        </div>

        <div className="ml-auto flex items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="mr-1">
                <Plus /> <span className="hidden sm:inline">New</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {ITEM_TYPES.map((type) => {
                const def = RECORD_TYPES[type];
                return (
                  <DropdownMenuItem key={type} onSelect={() => openNew(type)}>
                    <def.icon /> {def.label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <Popover>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Password generator">
                    <Wand2 />
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent>Password generator</TooltipContent>
            </Tooltip>
            <PopoverContent align="end" className="w-80">
              <GeneratorPanel />
            </PopoverContent>
          </Popover>

          <ThemeToggle />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Settings" onClick={() => setSettingsOpen(true)}>
                <Settings />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Settings</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Lock" onClick={lock}>
                <Lock />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Lock (L)</TooltipContent>
          </Tooltip>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-60 shrink-0 overflow-y-auto border-r lg:block">{sidebar}</aside>

        <Sheet open={navOpen} onOpenChange={setNavOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="border-b">
              <SheetTitle className="flex items-center gap-2">
                <Lock className="size-4" /> Vault
              </SheetTitle>
              <SheetDescription className="sr-only">Filters</SheetDescription>
            </SheetHeader>
            <div className="overflow-y-auto">{sidebar}</div>
          </SheetContent>
        </Sheet>

        {showHealth ? (
          <main className="min-w-0 flex-1 overflow-y-auto">
            <HealthView
              report={health}
              onOpen={(id) => {
                setFilter({ kind: "all" });
                setSelectedId(id);
              }}
            />
          </main>
        ) : (
          <>
            <section
              className={cn(
                "flex min-w-0 flex-col border-r md:w-80 md:shrink-0",
                selected ? "hidden md:flex" : "flex flex-1 md:flex-none",
              )}
            >
              <div className="flex h-10 shrink-0 items-center justify-between px-4 text-xs text-muted-foreground">
                <span className="font-medium">{query ? "Search results" : filterLabel}</span>
                <span className="tabular-nums">{visible.length}</span>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <ItemList
                  items={visible}
                  selectedId={selectedId}
                  issuesById={health.issuesById}
                  onSelect={setSelectedId}
                  emptyText={emptyText}
                />
              </div>
            </section>

            <main className={cn("min-w-0 flex-1", !selected && "hidden md:block")}>
              {selected ? (
                <ItemDetail
                  key={selected.id}
                  item={selected}
                  issues={health.issuesById.get(selected.id)}
                  onEdit={() => setForm({ open: true, editId: selected.id, type: selected.type })}
                  onBack={() => setSelectedId(null)}
                  onDeleted={() => setSelectedId(null)}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-1 text-sm text-muted-foreground">
                  <p>Select an item</p>
                  <p className="text-xs">
                    <kbd className="rounded border px-1 font-mono">N</kbd> new ·{" "}
                    <kbd className="rounded border px-1 font-mono">/</kbd> search ·{" "}
                    <kbd className="rounded border px-1 font-mono">L</kbd> lock
                  </p>
                </div>
              )}
            </main>
          </>
        )}
      </div>

      <ItemFormDialog
        open={form.open}
        onOpenChange={(open) => !open && setForm({ open: false })}
        item={editing}
        initialType={form.open ? form.type : "login"}
        onSaved={(id) => setSelectedId(id)}
      />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
