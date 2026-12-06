import {
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signOut,
} from "firebase/auth";

import { auth } from "@/lib/firebase";

const EMAIL_KEY = "sv-signin-email";
export const FINISH_PATH = "/auth/finish";

export async function sendLoginLink(email: string) {
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}${FINISH_PATH}`,
    handleCodeInApp: true,
  });
  localStorage.setItem(EMAIL_KEY, email);
}

export function isLoginLink(href = window.location.href): boolean {
  return isSignInWithEmailLink(auth, href);
}

/** Email saved when the link was requested on this device, if any. */
export function pendingLoginEmail(): string | null {
  return localStorage.getItem(EMAIL_KEY);
}

export async function completeLogin(email: string) {
  await signInWithEmailLink(auth, email, window.location.href);
  localStorage.removeItem(EMAIL_KEY);
  // Drop the one-time code from the URL and history.
  window.history.replaceState(null, "", "/");
}

export async function logout() {
  await signOut(auth);
}

export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code ?? "";
  switch (code) {
    case "auth/invalid-email":
      return "That email address doesn't look right.";
    case "auth/invalid-action-code":
    case "auth/expired-action-code":
      return "This sign-in link has expired or was already used. Request a new one.";
    case "auth/too-many-requests":
    case "auth/quota-exceeded":
      return "Too many attempts. Wait a few minutes and try again.";
    case "auth/operation-not-allowed":
      return "Email-link sign-in is not enabled in Firebase Authentication.";
    case "auth/unauthorized-continue-uri":
    case "auth/unauthorized-domain":
      return "This domain is not in Firebase Authentication's authorized domains.";
    case "auth/network-request-failed":
      return "Network error. Check your connection.";
    default:
      return "Something went wrong. Please try again.";
  }
}
