import { estimateStrength } from "@/lib/generator";
import { PASSWORD_FIELD, type VaultItem } from "@/types/vault";

export const WEAK_BITS = 60;
export const OLD_AFTER_DAYS = 365;

export type HealthIssue = "weak" | "reused" | "old";

export type HealthReport = {
  checked: number;
  weak: VaultItem[];
  /** Groups of items sharing the same password (each group has 2+ items). */
  reused: VaultItem[][];
  old: VaultItem[];
  issuesById: Map<string, HealthIssue[]>;
};

export function passwordOf(item: VaultItem): string {
  const field = PASSWORD_FIELD[item.type];
  return field ? (item.fields[field] ?? "") : "";
}

export function analyzeHealth(items: VaultItem[], now = new Date()): HealthReport {
  const withPassword = items.filter((item) => !item.unreadable && passwordOf(item));
  const issuesById = new Map<string, HealthIssue[]>();
  const flag = (item: VaultItem, issue: HealthIssue) => {
    issuesById.set(item.id, [...(issuesById.get(item.id) ?? []), issue]);
  };

  const weak = withPassword.filter(
    (item) => estimateStrength(passwordOf(item)).bits < WEAK_BITS,
  );
  weak.forEach((item) => flag(item, "weak"));

  const byPassword = new Map<string, VaultItem[]>();
  for (const item of withPassword) {
    const password = passwordOf(item);
    byPassword.set(password, [...(byPassword.get(password) ?? []), item]);
  }
  const reused = [...byPassword.values()].filter((group) => group.length > 1);
  reused.flat().forEach((item) => flag(item, "reused"));

  const cutoff = now.getTime() - OLD_AFTER_DAYS * 24 * 60 * 60 * 1000;
  const old = withPassword.filter((item) => {
    const changed = Date.parse(item.passwordUpdatedAt ?? item.createdAt);
    return Number.isFinite(changed) && changed < cutoff;
  });
  old.forEach((item) => flag(item, "old"));

  return { checked: withPassword.length, weak, reused, old, issuesById };
}
