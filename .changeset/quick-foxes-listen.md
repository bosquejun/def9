---
"@def9/core": patch
"@def9/http": patch
"@def9/fastify": patch
"@def9/client": patch
---

Receive requests from another service, such as a payment provider, with `webhook()` in a contract. The handler gets the exact text of the body and the headers you name, so it can check the sender's signature. The typed client leaves webhooks out.
