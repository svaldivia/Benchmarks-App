/**
 * How long someone can stay away from the website, in a browser, before they
 * have to log in again. Shared by the cookie's expiry (server) and the inactivity check
 * (browser) so the two cannot drift apart.
 */
export const SESSION_IDLE_SECONDS = 3 * 24 * 60 * 60;

/**
 * The same for the installed app, which is meant to stay logged in. Browsers
 * cap cookies at 400 days, so this is as close to "never" as one can get; the
 * app has no inactivity check, and each use starts the period again.
 */
export const INSTALLED_SESSION_SECONDS = 400 * 24 * 60 * 60;
