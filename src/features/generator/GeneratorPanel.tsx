import { useState } from "react";
import { RefreshCw, Wand2 } from "lucide-react";

import { StrengthMeter } from "@/components/StrengthMeter";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CopyButton } from "@/features/items/CopyButton";
import {
  generatePassword,
  type GeneratorOptions,
  MAX_LENGTH,
  MIN_LENGTH,
} from "@/lib/generator";
import { updateSettings, useSettings } from "@/lib/settings";

const TOGGLES: Array<{ key: keyof Omit<GeneratorOptions, "length">; label: string }> = [
  { key: "upper", label: "A–Z" },
  { key: "lower", label: "a–z" },
  { key: "digits", label: "0–9" },
  { key: "symbols", label: "!@#" },
  { key: "excludeAmbiguous", label: "Avoid look-alikes (Il1O0)" },
];

function safeGenerate(options: GeneratorOptions) {
  try {
    return generatePassword(options);
  } catch {
    return "";
  }
}

/** Password generator. Options are remembered per device. */
export function GeneratorPanel({ onUse }: { onUse?: (password: string) => void }) {
  const { generator: options } = useSettings();
  const [password, setPassword] = useState(() => safeGenerate(options));

  function update(patch: Partial<GeneratorOptions>) {
    const next = { ...options, ...patch };
    const charsetsOn = next.upper || next.lower || next.digits || next.symbols;
    if (!charsetsOn) return; // keep at least one set
    updateSettings({ generator: next });
    setPassword(safeGenerate(next));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 rounded-lg border bg-muted/40 py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-sm" title={password}>
          {password}
        </code>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Regenerate"
              onClick={() => setPassword(safeGenerate(options))}
            >
              <RefreshCw />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Regenerate</TooltipContent>
        </Tooltip>
        <CopyButton value={password} label="Password" secret />
      </div>
      <StrengthMeter value={password} />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Length</Label>
          <span className="font-mono text-sm tabular-nums">{options.length}</span>
        </div>
        <Slider
          min={MIN_LENGTH}
          max={MAX_LENGTH}
          step={1}
          value={[options.length]}
          onValueChange={([length]) => update({ length })}
        />
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {TOGGLES.map((toggle) => (
          <label
            key={toggle.key}
            className={
              toggle.key === "excludeAmbiguous"
                ? "col-span-2 flex items-center justify-between gap-2 text-sm"
                : "flex items-center justify-between gap-2 text-sm"
            }
          >
            <span className="text-muted-foreground">{toggle.label}</span>
            <Switch
              size="sm"
              checked={options[toggle.key]}
              onCheckedChange={(checked) => update({ [toggle.key]: checked })}
            />
          </label>
        ))}
      </div>

      {onUse && (
        <Button type="button" className="w-full" onClick={() => onUse(password)} disabled={!password}>
          Use this password
        </Button>
      )}
    </div>
  );
}

/** Wand button that opens the generator; used next to password inputs. */
export function GeneratorPopover({
  onUse,
  trigger,
}: {
  onUse?: (password: string) => void;
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button type="button" variant="ghost" size="icon-xs" aria-label="Generate password">
            <Wand2 />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        {open && (
          <GeneratorPanel
            onUse={
              onUse &&
              ((password) => {
                onUse(password);
                setOpen(false);
              })
            }
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
