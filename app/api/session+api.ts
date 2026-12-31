import {
  INSTALLED_SESSION_SECONDS,
  SESSION_IDLE_SECONDS,
} from "@/auth/constants";
import {
  clearCookieHeader,
  getAdminAuth,
  isSessionEnded,
  readCookie,
  setCookieHeader,
} from "@/server/session";

/**
 * The website's login cookie, called only by auth/session.ts. See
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
    const auth = getAdminAuth();
    if (!auth) return respond({ token: null });

    // `true` also checks that the account wasn't disabled and its password
    // wasn't changed since the cookie was issued.
    const { uid } = await auth.verifySessionCookie(cookie, true);
    return respond({ token: await auth.createCustomToken(uid) });
  } catch (error) {
    if (isSessionEnded(error)) {
      return respond({ token: null }, 200, clearCookieHeader());
    }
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
    const auth = getAdminAuth();
    if (!auth) {
      return respond({ error: "FIREBASE_SERVICE_ACCOUNT is not set" }, 503);
    }
    // Safe to trust the browser here: it only sets how long the login lasts.
    const lifetime =
      body.installed === true
        ? INSTALLED_SESSION_SECONDS
        : SESSION_IDLE_SECONDS;
    const cookie = await auth.createSessionCookie(body.idToken, {
      expiresIn: lifetime * 1000,
    });
    return respond({ ok: true }, 200, setCookieHeader(cookie, lifetime));
  } catch (error) {
    console.error("Could not save session", error);
    return respond({ error: "Could not save session" }, 502);
  }
}

export function DELETE() {
  return respond({ ok: true }, 200, clearCookieHeader());
}
