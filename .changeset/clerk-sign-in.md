---
"@def9/auth": minor
"@def9/ui": minor
---

People can sign in with Clerk: `auth({ signInWith: [clerk()] })` accepts Clerk's tokens from your frontend and gives each person an account here, with roles of their own. With an OAuth application at Clerk, the admin also gets a **Continue with Clerk** button. `jwt()` accepts tokens from any other service that issues JWTs, such as Auth0 or Supabase. `ProviderMark` draws Clerk's logo.
