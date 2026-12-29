import { signInWithCustomToken, signOut, User } from 'firebase/auth';

import { SESSION_IDLE_SECONDS } from '@/constants/session';

import { auth } from './firebaseConfig';

/**
 * Browser half of the website's login cookie (app/api/session+api.ts).
 *
 * Firebase keeps its login in IndexedDB. When the site is added to an iPhone's
 * home screen the app starts with empty storage, except for a copy of Safari's
 * cookies, so the cookie is what carries the login across.
 */

const ENDPOINT = '/api/session';
const LAST_ACTIVE_KEY = 'session:last-active';
const LOGGED_OUT_KEY = 'session:logged-out';
const INSTALLED_KEY = 'session:installed';
/** How often to push the cookie's expiry back while the site is in use. */
const RENEW_INTERVAL_MS = 60 * 60_000;
/** The app shows nothing until the session is restored, so don't wait long. */
const RESTORE_TIMEOUT_MS = 5_000;

let lastRenewedAt = 0;
let pendingSave: Promise<void> = Promise.resolve();

/** Running from a home screen or app launcher icon, not in a browser tab. */
function isRunningInstalled() {
  return (
    // iOS only, and set there even without a web app manifest.
    (navigator as { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui)')
      .matches
  );
}

/**
 * Whether this login belongs to the installed app and so never goes idle.
 * Outside iOS the app shares its storage with the browser, so a tab has to
 * honour the app's login too: signing out there would sign out both.
 */
function isInstalled() {
  return isRunningInstalled() || localStorage.getItem(INSTALLED_KEY) !== null;
}

function isIdle() {
  if (isInstalled()) return false;
  // No timestamp means a login from before this check existed: let it stay.
  const lastActive = Number(localStorage.getItem(LAST_ACTIVE_KEY) ?? Date.now());
  return Date.now() - lastActive > SESSION_IDLE_SECONDS * 1000;
}

/**
 * Settles whether someone is logged in. Run once at startup, before listening
 * to auth state. Never rejects: on failure Firebase's own state stands.
 */
export async function restoreSession(): Promise<void> {
  try {
    await auth.authStateReady();

    if (auth.currentUser) {
      if (isIdle()) {
        await signOut(auth);
        await endSession();
      }
      return;
    }

    if (localStorage.getItem(LOGGED_OUT_KEY)) {
      // They logged out here, possibly offline, so the cookie may have
      // survived. Remove it instead of logging them back in.
      await endSession();
      return;
    }

    const res = await fetch(ENDPOINT, {
      signal: AbortSignal.timeout(RESTORE_TIMEOUT_MS),
    });
    if (!res.ok) return;
    const { token } = await res.json();
    if (token) await signInWithCustomToken(auth, token);
  } catch (error) {
    console.warn('Could not restore session', error);
  }
}

/** Records activity and starts a new idle period on the cookie. */
export function saveSession(user: User): Promise<void> {
  localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
  localStorage.removeItem(LOGGED_OUT_KEY);
  const installed = isInstalled();
  if (installed) localStorage.setItem(INSTALLED_KEY, '1');
  lastRenewedAt = Date.now();

  pendingSave = (async () => {
    try {
      const idToken = await user.getIdToken();
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, installed }),
      });
      if (!res.ok) console.warn('Could not save session', res.status);
    } catch (error) {
      console.warn('Could not save session', error);
    }
  })();
  return pendingSave;
}

export async function endSession(): Promise<void> {
  localStorage.setItem(LOGGED_OUT_KEY, '1');
  localStorage.removeItem(LAST_ACTIVE_KEY);
  localStorage.removeItem(INSTALLED_KEY);
  // A save still in flight would put the cookie back after it is deleted.
  await pendingSave;
  try {
    await fetch(ENDPOINT, {
      method: 'DELETE',
      keepalive: true,
      signal: AbortSignal.timeout(RESTORE_TIMEOUT_MS),
    });
  } catch (error) {
    console.warn('Could not clear session cookie', error);
  }
}

/**
 * Applies the idle limit to a page that was left open: coming back to it
 * either counts as activity or, after too long, logs out.
 */
export function watchSessionActivity(): () => void {
  const onVisibilityChange = () => {
    const user = auth.currentUser;
    if (document.visibilityState !== 'visible' || !user) return;
    if (isIdle()) {
      // The auth listener in AuthContext ends the session.
      signOut(auth).catch((error) => console.warn('Idle logout failed', error));
    } else if (Date.now() - lastRenewedAt > RENEW_INTERVAL_MS) {
      saveSession(user);
    } else {
      localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () =>
    document.removeEventListener('visibilitychange', onVisibilityChange);
}
