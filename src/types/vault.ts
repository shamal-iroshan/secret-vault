import type { EncryptedPayload, KdfParams } from "@/lib/crypto";

export type ItemType = "login" | "note" | "apiKey" | "server" | "card";

export const ITEM_TYPES: ItemType[] = ["login", "note", "apiKey", "server", "card"];

/** The field treated as "the password" for password-health checks. */
export const PASSWORD_FIELD: Partial<Record<ItemType, string>> = {
  login: "password",
  server: "password",
};

export type CustomField = {
  id: string;
  label: string;
  value: string;
  secret: boolean;
};

/** Everything in here is encrypted before it reaches Firestore. */
export type VaultItemData = {
  type: ItemType;
  title: string;
  favorite: boolean;
  tags: string[];
  fields: Record<string, string>;
  customFields: CustomField[];
  /** Sanitised rich-text HTML. */
  notes: string;
  createdAt: string;
  updatedAt: string;
  passwordUpdatedAt?: string;
};

export type VaultItem = VaultItemData & {
  id: string;
  /** Set when the stored blob could not be decrypted or parsed. */
  unreadable?: boolean;
};

/** Firestore: vaults/{uid} */
export type VaultMeta = {
  kdf: KdfParams;
  salt: string;
  keyCheck: EncryptedPayload;
};

/** Firestore: vaults/{uid}/items/{id} */
export type StoredItem = {
  encrypted: EncryptedPayload;
  v: 1;
};

/** The encrypted part of an item (drops client-only fields). */
export function itemData(item: VaultItem): VaultItemData {
  const data: Partial<VaultItem> = { ...item };
  delete data.id;
  delete data.unreadable;
  return data as VaultItemData;
}

export function emptyItem(type: ItemType = "login"): VaultItemData {
  const now = new Date().toISOString();
  return {
    type,
    title: "",
    favorite: false,
    tags: [],
    fields: {},
    customFields: [],
    notes: "",
    createdAt: now,
    updatedAt: now,
  };
}

/** Fills defaults so older or partial blobs never crash the UI. */
export function normalizeItem(raw: Partial<VaultItemData>): VaultItemData {
  const base = emptyItem(
    raw.type && ITEM_TYPES.includes(raw.type) ? raw.type : "note",
  );
  return {
    ...base,
    ...raw,
    type: base.type,
    title: typeof raw.title === "string" ? raw.title : "",
    favorite: Boolean(raw.favorite),
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t) => typeof t === "string") : [],
    fields: raw.fields && typeof raw.fields === "object" ? raw.fields : {},
    customFields: Array.isArray(raw.customFields) ? raw.customFields : [],
    notes: typeof raw.notes === "string" ? raw.notes : "",
  };
}
