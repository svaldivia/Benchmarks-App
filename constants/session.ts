/**
 * How long someone can stay away from the website before they have to log in
 * again. Shared by the cookie's expiry (server) and the inactivity check
 * (browser) so the two cannot drift apart.
 */
export const SESSION_IDLE_SECONDS = 3 * 24 * 60 * 60;
