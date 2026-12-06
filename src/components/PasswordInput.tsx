import { type ComponentProps, type ReactNode, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = Omit<ComponentProps<typeof Input>, "type"> & {
  /** Extra buttons rendered inside the field, after the reveal toggle. */
  addons?: ReactNode;
};

export function PasswordInput({ className, addons, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        autoComplete={props.autoComplete ?? "off"}
        spellCheck={false}
        className={cn(addons ? "pr-16" : "pr-9", className)}
      />
      <div className="absolute inset-y-0 right-1 flex items-center">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          tabIndex={-1}
          aria-label={visible ? "Hide" : "Show"}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
        {addons}
      </div>
    </div>
  );
}
