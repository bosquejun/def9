---
"@def9/core": minor
"@def9/auth": minor
"@def9/admin": patch
"@def9/cli": minor
---

Creating the first admin takes one step less. With the admin installed, the app now logs a setup link that already holds the token, and `def9 develop` opens it in your browser. While an app has no system admin, `/admin` leads to the setup page instead of a sign-in form that can't work yet. **The log message changed**: with the admin installed, the token is at the end of the link, after `#token=`. An app without the admin still logs `Setup token: …`.

- Set `DEF9_APP_URL`, or `url` in `defineConfig()`, to your app's public address to get the whole link on a server.
- `GET /api/v1/auth/setup` (`getSetup`) says whether the app still needs its first system admin, for a setup page of your own.
- The token stays the same while `def9 develop` runs, so saving a file no longer breaks a setup page you have open.
