---
"@def9/admin": patch
"@def9/fastify": patch
---

`http://localhost:39490/admin` opens the admin while `npm run dev` runs. It ended on a 404 unless you typed a slash at the end, and so did `http://localhost:39491/admin`. Both now work at any `path` you give the admin, and keep the query string. An admin you built with `npm run build` was not affected.
