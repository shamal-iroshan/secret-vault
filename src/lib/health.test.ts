import { describe, expect, it } from "vitest";

import { analyzeHealth } from "@/lib/health";
import { emptyItem, type VaultItem } from "@/types/vault";

const now = new Date("2026-06-01T00:00:00Z");
const STRONG = "x9$Kq!2vR#mP7&zL4@wT";

function login(id: string, password: string, passwordUpdatedAt = now.toISOString()): VaultItem {
  return {
    ...emptyItem("login"),
    id,
    title: id,
    fields: { password },
    createdAt: passwordUpdatedAt,
    passwordUpdatedAt,
  };
}

describe("analyzeHealth", () => {
  it("flags weak, reused and old passwords", () => {
    const items: VaultItem[] = [
      login("weak", "password1"),
      login("reuseA", STRONG),
      login("reuseB", STRONG),
      login("old", "Zr8#pW2!mQ9$vK4&nT7@", "2024-01-01T00:00:00Z"),
      login("fine", "Hq3!xT8#bN5$wM2&kR9@"),
    ];

    const report = analyzeHealth(items, now);

    expect(report.checked).toBe(5);
    expect(report.weak.map((item) => item.id)).toEqual(["weak"]);
    expect(report.reused).toHaveLength(1);
    expect(report.reused[0].map((item) => item.id).sort()).toEqual(["reuseA", "reuseB"]);
    expect(report.old.map((item) => item.id)).toEqual(["old"]);
    expect(report.issuesById.has("fine")).toBe(false);
  });

  it("ignores notes, empty passwords and unreadable items", () => {
    const items: VaultItem[] = [
      { ...emptyItem("note"), id: "note" },
      login("empty", ""),
      { ...login("broken", "123"), unreadable: true },
    ];
    expect(analyzeHealth(items, now).checked).toBe(0);
  });
});
