import {
  INSTALLED_SESSION_SECONDS,
  SESSION_IDLE_SECONDS,
} from "@/constants/session";
import {
  clearCookieHeader,
  createCookieToken,
  getServiceAccount,
  lookUpUser,
  readCookie,
  redeemCookieToken,
  RejectedError,
  setCookieHeader,
} from "@/server/session";

/**
 * The website's login cookie, called only by data/firebase/session.ts. See
 * docs/auth.md.
 */

const respond = (body: object, status = 200, setCookie?: string) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(setCookie ? { "Set-Cookie": setCookie } : {}),
    },
  });

/** Cookie → a Firebase custom token, or `{ token: null }` if logged out. */
export async function GET(request: Request) {
  const cookie = readCookie(request);
  if (!cookie) return respond({ token: null });

  try {
    const account = getServiceAccount();
    if (!account) return respond({ token: null });

    const token = await redeemCookieToken(account, cookie);
    return respond({ token }, 200, token ? undefined : clearCookieHeader());
  } catch (error) {
    // Keep the cookie: this is an outage, not a verdict on the session.
    console.error("Could not restore session", error);
    return respond({ error: "Could not restore session" }, 502);
  }
}

/** Firebase ID token → a new cookie, good for another idle period. */
export async function POST(request: Request) {
  // Prevents login CSRF.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return respond({ error: "Expected JSON" }, 415);
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.idToken !== "string") {
    return respond({ error: "Expected an idToken" }, 400);
  }

  try {
    const account = getServiceAccount();
    if (!account) {
      return respond({ error: "FIREBASE_SERVICE_ACCOUNT is not set" }, 503);
    }
    const { localId } = await lookUpUser(body.idToken);
    // Safe to trust the browser here: it only sets how long the login lasts.
    const lifetime =
      body.installed === true
        ? INSTALLED_SESSION_SECONDS
        : SESSION_IDLE_SECONDS;
    const cookie = await createCookieToken(account, localId, lifetime);
    return respond({ ok: true }, 200, setCookieHeader(cookie, lifetime));
  } catch (error) {
    if (error instanceof RejectedError) {
      return respond({ error: "Invalid ID token" }, 401);
    }
    console.error("Could not save session", error);
    return respond({ error: "Could not save session" }, 502);
  }
}

export function DELETE() {
  return respond({ ok: true }, 200, clearCookieHeader());
}
