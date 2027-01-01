import { signInWithCustomToken, signOut, User } from 'firebase/auth';

import { SESSION_IDLE_SECONDS } from './constants';

import { auth } from '@/data/firebase/firebaseConfig';

/**
 * Browser half of the website's login cookie, which keeps people logged in
 * when they install the site. See docs/auth.md.
 */

const ENDPOINT = '/api/session';
/**
 * What this browser knows about the login, as one localStorage value:
 *   (missing)     never logged in here, though a copied cookie may exist
 *   a timestamp   logged in from a browser tab, last active then
 *   "installed"   logged in from the installed app, so never idle
 *   "logged-out"  logged out here, so a leftover cookie must not be used
 */
const STATE_KEY = 'session';
const INSTALLED = 'installed';
const LOGGED_OUT = 'logged-out';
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
 * Notes that the site is in use, and returns whether the login belongs to the
 * installed app. Outside iOS the app shares its storage with the browser, so a
 * tab keeps the app's state: going idle there would log out both.
 */
function recordActivity(): boolean {
  const installed =
    isRunningInstalled() || localStorage.getItem(STATE_KEY) === INSTALLED;
  localStorage.setItem(STATE_KEY, installed ? INSTALLED : String(Date.now()));
  return installed;
}

function isIdle() {
  if (isRunningInstalled()) return false;
  // Anything but a timestamp gives NaN, which is never past the limit.
  const lastActive = parseInt(localStorage.getItem(STATE_KEY) ?? '', 10);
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

    if (localStorage.getItem(STATE_KEY) === LOGGED_OUT) {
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
  const installed = recordActivity();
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
  localStorage.setItem(STATE_KEY, LOGGED_OUT);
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
      recordActivity();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () =>
    document.removeEventListener('visibilitychange', onVisibilityChange);
}
