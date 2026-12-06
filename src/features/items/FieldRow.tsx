import { useState } from "react";
import { ExternalLink, Eye, EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CopyButton } from "@/features/items/CopyButton";
import { toHref } from "@/features/items/recordTypes";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  value: string;
  secret?: boolean;
  multiline?: boolean;
  url?: boolean;
  mono?: boolean;
};

const MASK = "••••••••••••";

/** Read-only field with reveal / copy / open actions. */
export function FieldRow({ label, value, secret, multiline, url, mono }: Props) {
  const [revealed, setRevealed] = useState(false);
  const hidden = secret && !revealed;
  const href = url ? toHref(value) : null;

  return (
    <div className="group flex items-start gap-2 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-xs text-muted-foreground">{label}</p>
        {multiline && !hidden ? (
          <pre className="max-h-64 overflow-auto rounded-md bg-muted p-2 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">
            {value}
          </pre>
        ) : (
          <p
            className={cn(
              "text-sm break-all",
              (mono || secret) && "font-mono",
              hidden && "tracking-wider text-muted-foreground select-none",
            )}
          >
            {hidden ? MASK : value}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 pt-3.5">
        {secret && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={revealed ? "Hide" : "Reveal"}
                onClick={() => setRevealed((v) => !v)}
              >
                {revealed ? <EyeOff /> : <Eye />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{revealed ? "Hide" : "Reveal"}</TooltipContent>
          </Tooltip>
        )}
        {href && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-sm" asChild>
                <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Open">
                  <ExternalLink />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Open</TooltipContent>
          </Tooltip>
        )}
        <CopyButton value={value} label={label} secret={secret} />
      </div>
    </div>
  );
}
