import type { Auth } from "firebase-admin/auth";

/**
 * Server half of the website's login cookie, which is a Firebase session
 * cookie. See docs/auth.md.
 */

// `require`, because firebase-admin's ES module build is undefined under Metro.
const { cert, getApps, initializeApp } =
  require("firebase-admin/app") as typeof import("firebase-admin/app");
const { getAuth } =
  require("firebase-admin/auth") as typeof import("firebase-admin/auth");

const EMULATOR_HOST = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;
if (EMULATOR_HOST) {
  // firebase-admin's own switch for the emulator.
  process.env.FIREBASE_AUTH_EMULATOR_HOST = `${EMULATOR_HOST}:9099`;
}

const IS_PRODUCTION = process.env.NODE_ENV === "production";
// `__Host-` makes the browser insist on Secure, Path=/ and no Domain. Plain
// http dev servers cannot set Secure cookies, so they use an ordinary name.
const COOKIE_NAME = IS_PRODUCTION ? "__Host-session" : "session";

/** Null when FIREBASE_SERVICE_ACCOUNT is unset, which turns the cookie off. */
export function getAdminAuth(): Auth | null {
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccount) return null;
  const app =
    getApps()[0] ??
    initializeApp({ credential: cert(JSON.parse(serviceAccount)) });
  return getAuth(app);
}

const ENDED_CODES = [
  "auth/session-cookie-expired",
  "auth/session-cookie-revoked",
  "auth/user-disabled",
  "auth/user-not-found",
];

/**
 * Whether Firebase said the session is over. Any other error may be an outage:
 * failing to fetch Google's public keys looks the same as a malformed cookie.
 */
export function isSessionEnded(error: unknown): boolean {
  return ENDED_CODES.includes((error as { code?: string } | null)?.code ?? "");
}

export function readCookie(request: Request): string | null {
  const prefix = `${COOKIE_NAME}=`;
  const pair = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return pair?.slice(prefix.length) || null;
}

const cookieAttributes = `Path=/; HttpOnly; SameSite=Strict${IS_PRODUCTION ? "; Secure" : ""}`;

export const setCookieHeader = (token: string, lifetimeSeconds: number) =>
  `${COOKIE_NAME}=${token}; Max-Age=${lifetimeSeconds}; ${cookieAttributes}`;

export const clearCookieHeader = () =>
  `${COOKIE_NAME}=; Max-Age=0; ${cookieAttributes}`;
