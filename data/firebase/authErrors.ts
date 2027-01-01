// Turns a Firebase Auth rejection into something worth showing a user.
//
// The screens used to report every failure as a bare "Login failed", which
// leaves the user unable to tell a wrong password from a dropped connection.
// These are the codes the email/password flows actually raise.
import { FirebaseError } from "firebase/app";

const MESSAGES: Record<string, string> = {
  // Current Firebase returns this for a wrong password AND an unknown email.
  // Keeping them merged is deliberate: distinguishing them would let anyone
  // test which email addresses have accounts.
  "auth/invalid-credential": "That email or password isn’t right.",
  "auth/invalid-email": "That doesn’t look like a valid email address.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/too-many-requests":
    "Too many attempts. Wait a few minutes before trying again.",
  "auth/network-request-failed":
    "Couldn’t reach the server. Check your connection.",
  // Sign-up paths — reachable once sign up is re-enabled in login.tsx.
  "auth/email-already-in-use": "An account already uses that email address.",
  "auth/weak-password": "Pick a password of at least 6 characters.",
  "auth/operation-not-allowed": "Email sign-in isn’t enabled for this app.",
};

/**
 * A user-facing sentence for an auth failure, or `undefined` when the cause
 * isn't one we have copy for — callers then show their generic message rather
 * than leaking a raw Firebase string.
 */
export function authErrorMessage(error: unknown): string | undefined {
  if (error instanceof FirebaseError) return MESSAGES[error.code];
  return undefined;
}
