import { estimateStrength } from "@/lib/generator";
import { cn } from "@/lib/utils";

const COLORS = ["bg-red-500", "bg-orange-500", "bg-amber-500", "bg-lime-500", "bg-emerald-500"];

export function StrengthMeter({ value, className }: { value: string; className?: string }) {
  const strength = estimateStrength(value);
  return (
    <div className={cn("space-y-1", className)}>
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className={cn(
              "h-1 flex-1 rounded-full bg-muted transition-colors",
              value && strength.score > index && COLORS[strength.score],
            )}
          />
        ))}
      </div>
      {value && (
        <p className="text-xs text-muted-foreground">
          {strength.label} · ~{strength.bits} bits
        </p>
      )}
    </div>
  );
}
