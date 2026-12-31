# How auth works

Firebase Auth handles logging in, and Firestore's rules use that login to decide
what a user can read and write. The native apps keep it in AsyncStorage. The
website keeps it in the browser's IndexedDB, backed up by a cookie so that
people stay logged in when they install the site: a newly installed iPhone app
gets a copy of Safari's cookies but none of its other storage.

## Opening the website

```mermaid
flowchart TD
  open([Site opens]) --> stored{Firebase login<br/>in IndexedDB?}

  stored -- yes --> installed{Installed app<br/>used here?}
  installed -- yes --> in
  installed -- no --> idle{Away more<br/>than 3 days?}
  idle -- no --> in
  idle -- yes --> clear[Clear login<br/>and cookie]

  stored -- no --> out{Logged out<br/>here before?}
  out -- yes --> clear
  out -- no --> cookie{Server accepts<br/>the cookie?}
  cookie -- yes --> token[Sign in with the<br/>token it returns]
  cookie -- no --> login
  token --> in

  clear --> login[Login screen]
  login -- password OK --> in([Logged in, cookie renewed])
```

If the server can't be reached, the cookie is kept and the login screen shows.

## Installing it on an iPhone

```mermaid
sequenceDiagram
  participant S as Safari
  participant A as Installed app
  participant V as /api/session
  participant F as Firebase

  S->>V: POST ID token
  V->>F: Is this token valid?
  V-->>S: Cookie (3 days)
  Note over S,A: Add to Home Screen copies the cookie
  A->>V: GET, sends the cookie
  V->>F: Is the account still OK?
  V-->>A: Custom token (5 minutes)
  A->>F: Sign in with the custom token
  A->>V: POST ID token, installed
  V-->>A: Cookie (400 days)
```

## How long a login lasts

| Where | Ends after | Renewed |
| --- | --- | --- |
| Browser tab | 3 days without a visit | On login, on opening the site, and on returning to it (at most hourly) |
| Installed website | 400 days without use for the cookie, the most browsers allow; a login still in IndexedDB has no limit | Same |
| Native apps | No limit | – |

- Logging out clears the login and cookie on that device.
- Changing the password or disabling the account makes the server refuse
  existing cookies.
- Outside iOS, the installed app and the browser share storage. Once the app has
  been used, tabs drop the 3-day limit too, until logout.
- On iOS the copied cookie keeps Safari's 3 days until the app is first opened.

## Where the code is

| File | Role |
| --- | --- |
| `auth/AuthContext.tsx` | Restores the session at startup, then follows Firebase's login state |
| `auth/session.ts` | Browser side: restore, renew, end, inactivity check |
| `auth/session.native.ts` | Does nothing; the native apps need no cookie |
| `app/api/session+api.ts` | The endpoint: `GET` redeems the cookie, `POST` sets it, `DELETE` clears it |
| `server/session.ts` | Signs and checks the cookie, and talks to Firebase |
| `auth/constants.ts` | Session lengths |

What may import what:

- `server/` holds the code that uses secrets. Only API routes (`app/**/*+api.ts`)
  may import it, never screens, components or `auth/`.
- `auth/` is app code, for screens and components. The exception is
  `auth/constants.ts`, which the server uses too, so it must stay plain values
  with no imports.
- The browser and server otherwise only talk through `/api/session`.

The browser tracks its side in one `localStorage` value, `session`: a last-active
timestamp, `installed` or `logged-out`.

The cookie is HttpOnly, so page scripts can't read it. It is a JWT holding the
user's ID, signed with the service account's private key, and nothing is stored
on the server.

## Setup

`/api/session` needs `FIREBASE_SERVICE_ACCOUNT`: the full JSON of a service
account key, from Firebase console → Project settings → Service accounts →
Generate new private key. Without it the website works but sets no cookie.

- Add it to the EAS `production` environment as **Sensitive**. EAS Hosting can't
  read **Secret** variables, and the route also reads
  `EXPO_PUBLIC_FIREBASE_API_KEY`, so that can't be Secret either.
- Never commit it or give it an `EXPO_PUBLIC_` prefix.
- Redeploy after changing it. A new key invalidates every cookie.

With the [local emulators](../data/firebase/README.md#local-emulators) any RSA
key works. This adds one to `.env.local`:

```bash
node -e 'const {privateKey}=crypto.generateKeyPairSync("rsa",{modulusLength:2048,privateKeyEncoding:{type:"pkcs8",format:"pem"},publicKeyEncoding:{type:"spki",format:"pem"}});console.log("FIREBASE_SERVICE_ACCOUNT="+JSON.stringify({client_email:"dev@example.com",private_key:privateKey}))' >> .env.local
```
