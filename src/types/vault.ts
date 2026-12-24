import type { EncryptedPayload, KdfParams } from "@/lib/crypto";

export type ItemType = "login" | "note" | "apiKey" | "server" | "card" | "file";

export const ITEM_TYPES: ItemType[] = ["login", "note", "apiKey", "server", "card", "file"];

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

/**
 * A file attached to an item. The file itself is encrypted with its own `key`
 * and stored in Supabase Storage at `<user id>/<id>`; this metadata (including
 * the key) only ever exists inside the encrypted item.
 */
export type Attachment = {
  /** Random UUID; also the storage object name and the encryption AAD. */
  id: string;
  name: string;
  mimeType: string;
  /** Plaintext size in bytes. */
  size: number;
  /** Base64 raw AES-256-GCM key for this file. */
  key: string;
  addedAt: string;
};

/** Everything in here is encrypted before it reaches the database. */
export type VaultItemData = {
  type: ItemType;
  title: string;
  favorite: boolean;
  tags: string[];
  fields: Record<string, string>;
  customFields: CustomField[];
  attachments: Attachment[];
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

/** Table `vaults` (one row per user). */
export type VaultMeta = {
  kdf: KdfParams;
  salt: string;
  keyCheck: EncryptedPayload;
};

/** Table `vault_items`. */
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
    attachments: [],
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
    attachments: Array.isArray(raw.attachments) ? raw.attachments.filter(isAttachment) : [],
    notes: typeof raw.notes === "string" ? raw.notes : "",
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Attachment ids become storage paths, so only accept real UUIDs. */
export function isAttachmentId(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

function isAttachment(value: unknown): value is Attachment {
  const a = value as Partial<Attachment> | null;
  return (
    typeof a === "object" &&
    a !== null &&
    isAttachmentId(a.id) &&
    typeof a.name === "string" &&
    typeof a.mimeType === "string" &&
    typeof a.size === "number" &&
    Number.isFinite(a.size) &&
    a.size >= 0 &&
    typeof a.key === "string" &&
    a.key.length > 0 &&
    typeof a.addedAt === "string"
  );
}
