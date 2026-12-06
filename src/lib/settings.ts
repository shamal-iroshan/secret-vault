import { useSyncExternalStore } from "react";

import { DEFAULT_GENERATOR, type GeneratorOptions } from "@/lib/generator";

/** Non-sensitive per-device preferences, stored in localStorage. */
export type Settings = {
  /** Minutes of inactivity before the vault locks. 0 = never. */
  autoLockMinutes: number;
  /** Lock as soon as the tab is hidden / window minimised. */
  lockOnHide: boolean;
  /** Seconds before copied values are wiped from the clipboard. 0 = never. */
  clipboardClearSeconds: number;
  generator: GeneratorOptions;
};

const STORAGE_KEY = "sv-settings";

export const DEFAULT_SETTINGS: Settings = {
  autoLockMinutes: 5,
  lockOnHide: false,
  clipboardClearSeconds: 30,
  generator: DEFAULT_GENERATOR,
};

function read(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      generator: { ...DEFAULT_GENERATOR, ...stored.generator },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

let current: Settings = read();
const listeners = new Set<() => void>();

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSettings(): Settings {
  return current;
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings);
}
