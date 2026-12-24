import { createContext, useContext } from "react";
import type { User } from "@supabase/supabase-js";

import type { Attachment, VaultItem, VaultItemData } from "@/types/vault";

export type BackupKind = "full" | "items";

/** Called as work progresses, e.g. files downloaded so far out of `total`. */
export type ProgressFn = (done: number, total: number) => void;

export type ExportResult = {
  items: number;
  files: number;
  /** Referenced files that couldn't be downloaded, so aren't in the backup. */
  missingFiles: number;
};

export type ImportResult = {
  items: number;
  /** Files restored to storage from the archive (or already there). */
  files: number;
  /** Referenced files the backup didn't contain. */
  missingFiles: number;
};

export type VaultContextValue = {
  user: User;
  items: VaultItem[];
  loading: boolean;
  error: string | null;
  /** `newFiles` are encrypted and uploaded, then attached to the item. */
  saveItem: (data: VaultItemData, id?: string, newFiles?: File[]) => Promise<string>;
  deleteItem: (id: string) => Promise<void>;
  toggleFavorite: (item: VaultItem) => Promise<void>;
  /** Downloads and decrypts an attachment. */
  openAttachment: (attachment: Attachment) => Promise<Blob>;
  exportBackup: (kind: BackupKind, onProgress?: ProgressFn) => Promise<ExportResult>;
  /** Accepts a .json or .zip backup. Throws WrongKeyError on bad passphrase. */
  importBackup: (file: File, passphrase: string, onProgress?: ProgressFn) => Promise<ImportResult>;
  /** Deletes stored files no item refers to. Returns how many were removed. */
  cleanUpFiles: () => Promise<number>;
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
