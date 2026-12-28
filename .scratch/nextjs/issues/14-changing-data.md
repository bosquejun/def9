# How an app page changes data

Type: grilling
Status: open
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
