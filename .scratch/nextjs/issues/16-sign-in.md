# How people sign in on app pages

Type: grilling
Status: resolved
Blocked by: 11, 14

## Question

Def9 ships no app pages. What does someone need to write their own sign-in, sign-up and password pages, and to keep a page for signed-in people only?

- **Protecting a page:** in the page, in a layout or in `proxy.ts`? What stops someone from protecting the page but not its data? Where does a visitor go, and how do they come back?
- **One sign-in for everything:** app pages, the API and the admin share [the session cookie](../../../docs/def9/auth.md#the-session-cookie). Is that what an app wants for its staff and its customers?
- **Google and GitHub:** today [a page of the app finishes the sign-in](../../../docs/def9/auth.md#google-and-github), because no operation can answer with a redirect. A Route Handler could. Does that change the steps?
- **A prebuilt page with someone's name in the corner:** how does it show who is signed in?
- **Pages that only the admin has:** accepting an invite, an organization's own sign-in page, finishing a Google or GitHub sign-in, and the first setup. Can an app replace each one, and how do links find it? Resetting a password [has no page at all](../../../docs/def9/auth.md#password-resets).
- **Where helpers go:** `@def9/auth/client` works with any UI. The auth module can't know about Next.js, and the Next.js adapter shouldn't know about auth, so who joins the two?

## Answer

The app writes its own pages with the auth module's operations, and one line keeps a page for signed-in people. Decided with the developer on 28 December 2026.

```tsx
const visitor = await def9.requireVisitor({ returnTo: "/projects" })
```

- **Protecting a page:** in the page itself. Without a session, the visitor goes to the sign-in page that the config names once, `nextjs({ signIn: "/sign-in" })`, and comes back afterwards. Def9 only sends people back to the app's own pages. A page without this line still leaks nothing, because every operation checks access.
- **One sign-in** for app pages, the API and the admin, as today. Permissions decide who may use the admin. Separate sign-ins for staff and customers would be another feature.
- **Pages:** the app writes the ones that its customers see. The docs show sign-in, sign-up, resetting a password, and finishing a Google or GitHub sign-in. The sign-up page passes on an `invite` [while sign-up is off](../../../docs/def9/auth.md#invites-while-sign-up-is-off).
- **The admin** keeps its own pages, and its invite links open there.
- **A name on a prebuilt page** goes in a small component inside `<Suspense>`, so only the name loads per visitor.
- **Who joins auth and Next.js:** nobody has to. The adapter knows callers and session changes through the core, and the pages call the auth module's operations like any other.

The code is a draft, and nothing was run.
