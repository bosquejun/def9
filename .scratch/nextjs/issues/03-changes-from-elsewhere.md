# How cached pages find out about changes made elsewhere

Type: research
Status: resolved

## Question

When data changes somewhere other than the page that shows it, how can a Next.js app clear the cached copies? In Def9 a change can come from an app page, the REST API, the admin, a webhook or a background job.

- **Where clearing works:** from which places can `revalidateTag`, `updateTag`, `refresh` and `revalidatePath` be called? What happens in a Route Handler, in `after()`, and in a timer or job that no request started?
- **Ways around the limits:** a request to the app's own Route Handler, a cache handler that keeps tags in a store the library can write to, and Vercel's own calls for clearing by tag. For each, what it needs, what it costs and how it fails.
- **Many copies of the app:** how does a cleared tag reach the others, on Vercel and when self-hosted?
- **When people see it:** does the next visitor get the old page once more, or the new one? What about a tab that's already open, and Next.js's cache in the browser?
- **Limits:** how many tags one entry takes, how long they may be, and what clearing many at once does.
- **How others do it:** Payload, Sanity, Contentful, Convex and Next.js's own guides. Who names the tags, the library or the app's author, and what do people get wrong?

Where the docs leave something open, try it in a throwaway app. Say for each answer whether it was run or only read.

## Answer

Clearing works only inside a request. A background job that clears a cached page gets no error, and nothing is cleared.

- **Where it works:** Server Actions, Route Handlers and `after()` can call `revalidateTag`. `updateTag` and `refresh` are for Server Actions.
- **Where it fails:** a timer that no request started gets an error. A timer that a request started, which is how Def9 queues jobs, gets none. `proxy.ts` fails without a word too.
- **Ways around that:** a job can run inside a request, or send one to the app's own Route Handler. A tag store that the library writes to works on one server, but wouldn't clear whole pages on Vercel. Vercel's own calls do nothing elsewhere.
- **Who sees the old page:** after `'max'`, the next visitor still does. After `{ expire: 0 }`, the next visitor waits and gets the new one. An open tab isn't told, unless its own Server Action did the clearing.
- **Lost clears:** on one server, a prebuilt page stays old if the clear lands while the page is being rebuilt ([an open bug](https://github.com/vercel/next.js/issues/102637)), if the server restarts before a visit, or if the Route Handler throws. Nothing reports any of these.
- **Copies:** on Vercel, a clear reaches every region within 300 ms. Copies that people run themselves don't tell each other.
- **Limits:** 128 tags per call, 256 characters each, and no commas.
- **Who names the tags:** Sanity's library does. Payload and Contentful leave it to the app's author.

What this means for Def9, still to be decided:

- **How a job clears:** inside a request, or by sending one.
- **Which of the two is the default:** the old page once more, or a wait.
- **Who names the tags:** Def9 or the app's author.
- **How long a prebuilt page may be wrong** after a lost clear, and whether Def9 clears twice.

Most of this was run on one server, with Next.js 16.5.3. The timer, the failed route, the restart and the two kinds of expiry were run again in a separate app. Everything about Vercel, browsers and other products was only read. Not tried: Def9's own worker and API inside Next.js, and apps without Cache Components.

Full findings and sources: [How cached pages find out about changes made elsewhere](https://github.com/bosquejun/def9/blob/research/nextjs-changes-from-elsewhere/.scratch/nextjs/research/03-changes-from-elsewhere.md).
