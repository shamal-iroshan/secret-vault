import {
  CreditCard,
  FileLock2,
  KeyRound,
  type LucideIcon,
  Server,
  StickyNote,
  Webhook,
} from "lucide-react";

import { formatBytes } from "@/lib/utils";
import type { ItemType, VaultItemData } from "@/types/vault";

export type FieldKind = "text" | "secret" | "url" | "multilineSecret";

export type FieldDef = {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
  /** Show the password generator next to this field. */
  generate?: boolean;
  mono?: boolean;
};

export type RecordTypeDef = {
  type: ItemType;
  label: string;
  plural: string;
  icon: LucideIcon;
  fields: FieldDef[];
  /** Secondary line in the item list. */
  subtitle: (item: VaultItemData) => string;
};

export const RECORD_TYPES: Record<ItemType, RecordTypeDef> = {
  login: {
    type: "login",
    label: "Login",
    plural: "Logins",
    icon: KeyRound,
    fields: [
      { key: "url", label: "Website", kind: "url", placeholder: "https://example.com" },
      { key: "username", label: "Username / email", kind: "text" },
      { key: "password", label: "Password", kind: "secret", generate: true, mono: true },
    ],
    subtitle: (item) => item.fields.username || hostname(item.fields.url),
  },
  note: {
    type: "note",
    label: "Secure note",
    plural: "Notes",
    icon: StickyNote,
    fields: [],
    subtitle: (item) => htmlToText(item.notes).slice(0, 80),
  },
  apiKey: {
    type: "apiKey",
    label: "API key",
    plural: "API keys",
    icon: Webhook,
    fields: [
      { key: "service", label: "Service", kind: "text", placeholder: "Stripe, OpenAI, AWS…" },
      { key: "environment", label: "Environment", kind: "text", placeholder: "production" },
      { key: "keyId", label: "Key / client ID", kind: "text", mono: true },
      { key: "secret", label: "Secret / token", kind: "secret", mono: true },
    ],
    subtitle: (item) =>
      [item.fields.service, item.fields.environment].filter(Boolean).join(" · "),
  },
  server: {
    type: "server",
    label: "Server",
    plural: "Servers",
    icon: Server,
    fields: [
      { key: "host", label: "Host", kind: "text", placeholder: "10.0.0.1 or host.example.com", mono: true },
      { key: "port", label: "Port", kind: "text", placeholder: "22", mono: true },
      { key: "username", label: "Username", kind: "text", mono: true },
      { key: "password", label: "Password", kind: "secret", generate: true, mono: true },
      { key: "privateKey", label: "Private key", kind: "multilineSecret", mono: true },
    ],
    subtitle: (item) => {
      const { username, host, port } = item.fields;
      if (!host) return username ?? "";
      return `${username ? `${username}@` : ""}${host}${port ? `:${port}` : ""}`;
    },
  },
  card: {
    type: "card",
    label: "Card",
    plural: "Cards",
    icon: CreditCard,
    fields: [
      { key: "cardholder", label: "Cardholder", kind: "text" },
      { key: "number", label: "Card number", kind: "secret", mono: true },
      { key: "expiry", label: "Expiry", kind: "text", placeholder: "MM/YY", mono: true },
      { key: "cvv", label: "CVV", kind: "secret", mono: true },
      { key: "pin", label: "PIN", kind: "secret", mono: true },
    ],
    subtitle: (item) => {
      const digits = (item.fields.number ?? "").replace(/\D/g, "");
      return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : item.fields.cardholder ?? "";
    },
  },
  file: {
    type: "file",
    label: "File",
    plural: "Files",
    icon: FileLock2,
    fields: [],
    subtitle: (item) => {
      const files = item.attachments;
      if (files.length === 0) return "No files";
      if (files.length === 1) return `${files[0].name} · ${formatBytes(files[0].size)}`;
      const total = files.reduce((sum, file) => sum + file.size, 0);
      return `${files.length} files · ${formatBytes(total)}`;
    },
  },
};

export function hostname(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url.includes("://") ? url : `https://${url}`).hostname;
  } catch {
    return url;
  }
}

export function toHref(url: string): string | null {
  try {
    const parsed = new URL(url.includes("://") ? url : `https://${url}`);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

export function htmlToText(html: string): string {
  return html
    .replace(/<\/(p|h[1-6]|li|pre)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Text used for search: everything except secret values. */
export function searchableText(item: VaultItemData): string {
  const def = RECORD_TYPES[item.type];
  const fieldText = def.fields
    .filter((field) => field.kind === "text" || field.kind === "url")
    .map((field) => item.fields[field.key] ?? "");
  const customText = item.customFields
    .filter((field) => !field.secret)
    .flatMap((field) => [field.label, field.value]);
  const fileNames = item.attachments.map((file) => file.name);
  return [
    item.title,
    def.label,
    ...item.tags,
    ...fieldText,
    ...customText,
    ...fileNames,
    htmlToText(item.notes),
  ]
    .join(" ")
    .toLowerCase();
}
