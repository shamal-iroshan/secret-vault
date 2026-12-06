import type { ReactNode } from "react";
import { Clock, Copy, ShieldCheck, ShieldAlert } from "lucide-react";

import { RECORD_TYPES } from "@/features/items/recordTypes";
import { type HealthReport, OLD_AFTER_DAYS } from "@/lib/health";
import type { VaultItem } from "@/types/vault";

type Props = {
  report: HealthReport;
  onOpen: (id: string) => void;
};

export function HealthView({ report, onOpen }: Props) {
  const total = report.weak.length + report.reused.flat().length + report.old.length;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-8">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Password health</h2>
        <p className="text-sm text-muted-foreground">
          Checked {report.checked} password{report.checked === 1 ? "" : "s"} from logins and servers.
          Analysis runs locally on decrypted data.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Weak" value={report.weak.length} />
        <Stat label="Reused" value={report.reused.flat().length} />
        <Stat label="Old" value={report.old.length} />
      </div>

      {total === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border p-10 text-center">
          <ShieldCheck className="size-8 text-emerald-500" />
          <p className="font-medium">All good</p>
          <p className="text-sm text-muted-foreground">No weak, reused or old passwords found.</p>
        </div>
      ) : (
        <>
          <Section
            icon={<ShieldAlert className="size-4" />}
            title="Weak passwords"
            hint="Estimated under 60 bits of entropy. Replace with a generated password."
            items={report.weak}
            onOpen={onOpen}
          />
          {report.reused.length > 0 && (
            <div className="space-y-2">
              <SectionTitle
                icon={<Copy className="size-4" />}
                title="Reused passwords"
                hint="If one site leaks, every item sharing that password is exposed."
              />
              {report.reused.map((group, index) => (
                <ItemRows key={index} items={group} onOpen={onOpen} />
              ))}
            </div>
          )}
          <Section
            icon={<Clock className="size-4" />}
            title="Old passwords"
            hint={`Not changed in over ${OLD_AFTER_DAYS} days.`}
            items={report.old}
            onOpen={onOpen}
          />
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function SectionTitle({ icon, title, hint }: { icon: ReactNode; title: string; hint: string }) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-medium">
        {icon} {title}
      </h3>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function Section(props: {
  icon: ReactNode;
  title: string;
  hint: string;
  items: VaultItem[];
  onOpen: (id: string) => void;
}) {
  if (props.items.length === 0) return null;
  return (
    <div className="space-y-2">
      <SectionTitle icon={props.icon} title={props.title} hint={props.hint} />
      <ItemRows items={props.items} onOpen={props.onOpen} />
    </div>
  );
}

function ItemRows({ items, onOpen }: { items: VaultItem[]; onOpen: (id: string) => void }) {
  return (
    <ul className="divide-y rounded-lg border">
      {items.map((item) => {
        const def = RECORD_TYPES[item.type];
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onOpen(item.id)}
              className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/60"
            >
              <def.icon className="size-4 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-sm">{item.title || "Untitled"}</span>
              <span className="truncate text-xs text-muted-foreground">{def.subtitle(item)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
