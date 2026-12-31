import { importPKCS8, jwtVerify, SignJWT } from "jose";

/**
 * Server half of the website's login cookie. Imported only by
 * app/api/session+api.ts; nothing here may reach the client bundle.
 *
 * Signs its own cookie with `jose` rather than using firebase-admin, whose
 * session cookies last 2 weeks at most: too short for the installed app.
 */

const API_KEY = process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
const EMULATOR_HOST = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;
const IDENTITY_TOOLKIT = EMULATOR_HOST
  ? `http://${EMULATOR_HOST}:9099/identitytoolkit.googleapis.com/v1`
  : "https://identitytoolkit.googleapis.com/v1";

const CUSTOM_TOKEN_AUDIENCE =
  "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";
/** Keeps a cookie from being accepted as any other kind of token. */
const COOKIE_AUDIENCE = "benchmarks-session-cookie";

const IS_PRODUCTION = process.env.NODE_ENV === "production";
// `__Host-` makes the browser insist on Secure, Path=/ and no Domain. Plain
// http dev servers cannot set Secure cookies, so they use an ordinary name.
const COOKIE_NAME = IS_PRODUCTION ? "__Host-session" : "session";

type ServiceAccount = { client_email: string; private_key: string };

/** Null when FIREBASE_SERVICE_ACCOUNT is unset, which turns the cookie off. */
export function getServiceAccount(): ServiceAccount | null {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT;
  return json ? JSON.parse(json) : null;
}

// Keyed on the service account's private key, so there is only one secret to
// configure and rotating it ends every session.
const cookieKey = (account: ServiceAccount) =>
  new TextEncoder().encode(account.private_key);

/** Firebase turned the request down, as opposed to being unreachable. */
export class RejectedError extends Error {}

async function identityToolkit<T>(method: string, body: object): Promise<T> {
  const res = await fetch(
    `${IDENTITY_TOOLKIT}/accounts:${method}?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (res.ok) return res.json();

  const { error } = await res.json().catch(() => ({ error: undefined }));
  const message = `accounts:${method} ${res.status}: ${error?.message}`;
  // Bad, expired or revoked tokens and disabled or deleted users are all 400s.
  throw res.status === 400 ? new RejectedError(message) : new Error(message);
}

type FirebaseUser = { localId: string; validSince?: string };

/** Has Firebase check an ID token, and returns the user it belongs to. */
export async function lookUpUser(idToken: string): Promise<FirebaseUser> {
  const { users } = await identityToolkit<{ users?: FirebaseUser[] }>(
    "lookup",
    { idToken },
  );
  if (!users?.[0]) throw new RejectedError("No user for this ID token");
  return users[0];
}

export function createCookieToken(
  account: ServiceAccount,
  uid: string,
  lifetimeSeconds: number,
) {
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(uid)
    .setAudience(COOKIE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${lifetimeSeconds}s`)
    .sign(cookieKey(account));
}

/**
 * Exchanges a login cookie for a token the browser can pass to
 * `signInWithCustomToken`. Null if the cookie is forged or expired, or if the
 * account was disabled or had its password changed since it was issued.
 */
export async function redeemCookieToken(
  account: ServiceAccount,
  cookieToken: string,
): Promise<string | null> {
  const verified = await jwtVerify(cookieToken, cookieKey(account), {
    algorithms: ["HS256"],
    audience: COOKIE_AUDIENCE,
    requiredClaims: ["sub", "iat", "exp"],
  }).catch(() => null);
  if (!verified) return null;
  const userId = verified.payload.sub!;
  const cookieIssuedAt = verified.payload.iat!;

  const customToken = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience(CUSTOM_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(await importPKCS8(account.private_key, "RS256"));

  try {
    // Sign in to Firebase with it here first, to learn whether the account was
    // disabled or had its password changed after the cookie was issued.
    const { idToken } = await identityToolkit<{ idToken: string }>(
      "signInWithCustomToken",
      { token: customToken, returnSecureToken: true },
    );
    const { validSince } = await lookUpUser(idToken);
    if (Number(validSince ?? 0) > cookieIssuedAt) return null;
  } catch (error) {
    if (error instanceof RejectedError) {
      console.error("Login cookie rejected", error);
      return null;
    }
    throw error;
  }
  return customToken;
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
