/**
 * How long someone can stay away from the website, in a browser, before they
 * have to log in again. Shared by the cookie's expiry (server) and the inactivity check
 * (browser) so the two cannot drift apart.
 */
export const SESSION_IDLE_SECONDS = 3 * 24 * 60 * 60;

/**
 * The same for the installed app's cookie: the longest Firebase allows. The app
 * itself has no inactivity check, so this only matters if the phone clears the
 * app's storage.
 */
export const INSTALLED_SESSION_SECONDS = 14 * 24 * 60 * 60;
