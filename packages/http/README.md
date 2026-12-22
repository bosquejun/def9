# @def9/http

The REST adapter for [Def9](https://def9.dev). It turns a module's contract into HTTP routes, checks requests, writes the response envelopes and describes the API with OpenAPI.

**You probably don't need to install this yourself.** [`@def9/fastify`](https://www.npmjs.com/package/@def9/fastify) and [`@def9/client`](https://www.npmjs.com/package/@def9/client) bring it with them. Install it to connect Def9 to another HTTP framework.

```sh
npm install @def9/http
```

`@def9/http/routes` works out an operation's URL without any server code, so browser code can import it.

## Read more

- [Requests and responses](https://def9.dev/docs/rest)
- [OpenAPI](https://def9.dev/docs/openapi)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
