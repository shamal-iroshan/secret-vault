import type { ReactNode } from "react";
import { Lock } from "lucide-react";

import { ThemeToggle } from "@/components/theme/ThemeToggle";

type Props = {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
};

/** Centered, compact card used by every pre-vault screen. */
export function AuthLayout({ title, description, children, action }: Props) {
  return (
    <main className="relative flex min-h-svh items-center justify-center p-6">
      <div className="absolute top-4 right-4 flex items-center gap-1">
        {action}
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-4 text-center">
          <div className="flex size-11 items-center justify-center rounded-xl border bg-card">
            <Lock className="size-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            {description && (
              <p className="text-sm text-balance text-muted-foreground">{description}</p>
            )}
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}

export function Splash({ label = "Loading…" }: { label?: string }) {
  return (
    <main className="flex min-h-svh items-center justify-center">
      <p className="animate-pulse text-sm text-muted-foreground">{label}</p>
    </main>
  );
}
