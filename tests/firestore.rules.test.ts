import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const OWNER = { uid: "owner-uid", email: "owner@test.dev" };

// Swap the placeholder allow-list for a test email.
const rules = readFileSync(resolve(__dirname, "../firestore.rules"), "utf8").replace(
  /return \[.*\]; \/\/ ALLOWED_EMAILS/,
  `return ['${OWNER.email}']; // ALLOWED_EMAILS`,
);

const payload = { iv: "aXY=", data: "ZGF0YQ==" };
const meta = {
  kdf: { name: "PBKDF2", hash: "SHA-256", iterations: 600000 },
  salt: "c2FsdA==",
  keyCheck: payload,
};
const item = { encrypted: payload, v: 1 };

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    // Separate project so these test rules never replace the dev emulator's rules.
    projectId: "demo-rules-test",
    firestore: {
      rules,
      host: process.env.FIRESTORE_HOST ?? "127.0.0.1",
      port: Number(process.env.FIRESTORE_PORT ?? 8180),
    },
  });
});

afterAll(() => env?.cleanup());
beforeEach(() => env.clearFirestore());

const owner = () =>
  env.authenticatedContext(OWNER.uid, { email: OWNER.email, email_verified: true }).firestore();

describe("vault rules", () => {
  it("lets the verified owner create and read their vault and items", async () => {
    const db = owner();
    await assertSucceeds(setDoc(doc(db, "vaults", OWNER.uid), meta));
    await assertSucceeds(getDoc(doc(db, "vaults", OWNER.uid)));
    await assertSucceeds(setDoc(doc(db, "vaults", OWNER.uid, "items", "a"), item));
    await assertSucceeds(getDoc(doc(db, "vaults", OWNER.uid, "items", "a")));
    await assertSucceeds(deleteDoc(doc(db, "vaults", OWNER.uid, "items", "a")));
  });

  it("denies unauthenticated access", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "vaults", OWNER.uid)));
    await assertFails(setDoc(doc(db, "vaults", OWNER.uid), meta));
  });

  it("denies another signed-in user, even on their own uid", async () => {
    const stranger = env
      .authenticatedContext("stranger", { email: "stranger@test.dev", email_verified: true })
      .firestore();
    await assertFails(getDoc(doc(stranger, "vaults", OWNER.uid)));
    await assertFails(setDoc(doc(stranger, "vaults", "stranger"), meta));
  });

  it("denies the owner's email when it is not verified", async () => {
    const db = env
      .authenticatedContext(OWNER.uid, { email: OWNER.email, email_verified: false })
      .firestore();
    await assertFails(getDoc(doc(db, "vaults", OWNER.uid)));
  });

  it("rejects items with unexpected or plaintext fields", async () => {
    const db = owner();
    await assertFails(
      setDoc(doc(db, "vaults", OWNER.uid, "items", "b"), { ...item, title: "leak" }),
    );
    await assertFails(
      setDoc(doc(db, "vaults", OWNER.uid, "items", "c"), { encrypted: "plain", v: 1 }),
    );
    await assertFails(setDoc(doc(db, "vaults", OWNER.uid), { ...meta, password: "x" }));
  });

  it("does not let the owner delete the vault document", async () => {
    const db = owner();
    await assertSucceeds(setDoc(doc(db, "vaults", OWNER.uid), meta));
    await assertFails(deleteDoc(doc(db, "vaults", OWNER.uid)));
  });

  it("denies everything outside /vaults", async () => {
    await assertFails(setDoc(doc(owner(), "users", OWNER.uid), { a: 1 }));
  });
});
