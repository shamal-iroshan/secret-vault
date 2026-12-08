import { createContext, useContext } from "react";
import type { User } from "@supabase/supabase-js";

import type { VaultItem, VaultItemData } from "@/types/vault";

export type VaultContextValue = {
  user: User;
  items: VaultItem[];
  loading: boolean;
  error: string | null;
  saveItem: (data: VaultItemData, id?: string) => Promise<string>;
  deleteItem: (id: string) => Promise<void>;
  toggleFavorite: (item: VaultItem) => Promise<void>;
  exportBackup: () => Promise<void>;
  /** Returns the number of imported items. Throws WrongKeyError on bad passphrase. */
  importBackup: (file: File, passphrase: string) => Promise<number>;
  /** Throws WrongKeyError if `current` is wrong. */
  changeKey: (current: string, next: string) => Promise<void>;
  lock: () => void;
};

export const VaultContext = createContext<VaultContextValue | null>(null);

export function useVault(): VaultContextValue {
  const value = useContext(VaultContext);
  if (!value) throw new Error("useVault must be used inside VaultProvider");
  return value;
}
