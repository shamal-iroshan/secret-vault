import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { copyToClipboard } from "@/lib/clipboard";
import { getSettings } from "@/lib/settings";

type Props = {
  value: string;
  label: string;
  /** Secret values are auto-cleared from the clipboard. */
  secret?: boolean;
  size?: "icon-xs" | "icon-sm" | "icon";
};

export function CopyButton({ value, label, secret = false, size = "icon-sm" }: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const seconds = secret ? getSettings().clipboardClearSeconds : 0;
    try {
      await copyToClipboard(value, seconds);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
      toast.success(`${label} copied`, {
        description: seconds > 0 ? `Clipboard clears in ${seconds}s` : undefined,
        duration: 2000,
      });
    } catch {
      toast.error("Clipboard is not available");
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size={size} onClick={copy} aria-label={`Copy ${label}`}>
          {copied ? <Check className="text-emerald-500" /> : <Copy />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>Copy</TooltipContent>
    </Tooltip>
  );
}
