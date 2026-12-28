# How an app page changes data

Type: grilling
Status: resolved
Blocked by: 04, 11

## Question

How does someone build a form or a button that calls a mutation: with a Server Action, with [the typed client](../../../docs/def9/client.md) in the browser, or either?

- **A Server Action around an operation:** does the package offer one, and what does it look like next to a plain `"use server"` function?
- **Forms:** what turns form fields into the operation's input, and how do the contract's messages get back to each field, as they do [with the client](../../../docs/def9/client.md#in-a-form)?
- **Errors that an operation declares:** how are they shown without losing what someone typed?
- **Signing in and out** inside a Server Action: a handler [asks for a session change](../../../docs/def9/auth.md#signing-in-without-touching-http), and the host framework turns it into a cookie. When the action goes through the typed client instead, [the browser gets no cookie](22-edge-runtime.md#answer) unless something copies it. Who does that?
- **Protection:** Next.js checks where a Server Action came from, and Def9 [checks it for the API](../../../docs/def9/security.md#origins). Are the two equally strict?
- **Sending twice, and rate limits:** the API takes an `Idempotency-Key` and counts attempts by address. What do Server Actions get?
- **Afterwards,** the person sees their own change at once. In a Server Action that takes `updateTag` or `{ expire: 0 }`, not `'max'`. The typed client goes through the API, which [refreshes no open page](03-changes-from-elsewhere.md#answer). [How soon a cached page shows a change](13-freshness.md) covers everyone else.

## Answer

With a normal Server Action that calls `def9.api()`, and one helper for forms. Decided with the developer on 28 December 2026.

```tsx
"use server"
export async function createProject(_previous: FormState, form: FormData) {
  const result = await def9.submit(def9.api(projects).createProject, form)
  if (result.ok) redirect("/projects")
  return result
}
```

- **No Def9 version of an action.** The typed client keeps working in the browser, for screens that need it.
- **`def9.submit()`** turns the form's fields into the operation's input. It returns the contract's messages for each field, and the errors that the operation declares. Other errors reach the app's error page. Fields keep what the person typed, except passwords. It's for flat forms. For nested data, the author calls the operation.
- **Sessions:** Def9 sets and removes the cookie when an operation asks for it. Next.js doesn't allow that while a page renders, so a mutation there stops with an error that says so.
- **Protection:** requests from other sites are refused by the API's rule, with the same `security.allowedOrigins`.
- **Rate limits** count mutations from a page's action, by the visitor's address. Otherwise a sign-in form would allow endless guesses. [Page reads](11-reading.md#answer) aren't counted.
- **Sending twice:** the form disables its button. Operations where a duplicate would hurt use the typed client, which sends an `Idempotency-Key`. Server Actions get none for now.
- **Afterwards,** the person sees their change at once, through [the clearing that Def9 does](13-freshness.md#answer).

The code is a draft, and nothing was run. How the fields keep their values, and how `submit()` knows which one is a password, still has to be tried.
