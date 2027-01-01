# @def9/client

## 0.11.0

### Minor Changes

- e1fae3b: Use `upload()` and `download()` from `@def9/http/routes` to stream files through Fastify or Next.js with the same access checks and rate limits as other operations. Set `maxBytes` per upload and `requestTimeoutSeconds` on Fastify for slow connections. Call these routes with Fetch. The JSON client omits them.

### Patch Changes

- Updated dependencies [e1fae3b]
  - @def9/http@0.11.0
  - @def9/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [8ea7900]
  - @def9/core@0.10.0
  - @def9/http@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [7953f46]
  - @def9/core@0.9.0
  - @def9/http@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [0cbbdf7]
- Updated dependencies [0cbbdf7]
  - @def9/core@0.8.0
  - @def9/http@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [341f2bf]
  - @def9/core@0.7.0
  - @def9/http@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [8416f4e]
- Updated dependencies [2040664]
- Updated dependencies [d017441]
- Updated dependencies [9f444e2]
  - @def9/core@0.6.0
  - @def9/http@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [34b7769]
  - @def9/core@0.5.0
  - @def9/http@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [9a068a6]
  - @def9/core@0.4.0
  - @def9/http@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies [ffbc796]
- Updated dependencies [9ffcce4]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ce604ff]
  - @def9/core@0.3.0
  - @def9/http@0.3.0

## 0.2.2

### Patch Changes

- @def9/core@0.2.2
  - @def9/http@0.2.2

## 0.2.1

### Patch Changes

- @def9/core@0.2.1
  - @def9/http@0.2.1

## 0.2.0

### Patch Changes

- Updated dependencies [71d79b2]
- Updated dependencies [78c9bd7]
- Updated dependencies [41936c4]
- Updated dependencies [1821b6d]
  - @def9/core@0.2.0
  - @def9/http@0.2.0

## 0.1.7

### Patch Changes

- @def9/core@0.1.7
  - @def9/http@0.1.7

## 0.1.6

### Patch Changes

- f76f91d: Let people safely send a request again after a lost connection. Declare a mutation with `idempotent: true`, and Def9 runs it once for each `Idempotency-Key` and gives repeats the first answer. `@def9/client` adds a key and retries on its own, and takes your own `idempotencyKey` for a "Try again" button. Def9 keeps the answers in the app's database for a day, which `idempotency: { keepFor }` in the config changes.

  An app with such an operation gets one more migration, for the table that holds the answers. Leave the option off for operations that return a secret, because the answer is stored.

- 69c2488: Receive requests from another service, such as a payment provider, with `webhook()` in a contract. The handler gets the exact text of the body and the headers you name, so it can check the sender's signature. The typed client leaves webhooks out.
- Updated dependencies [f76f91d]
- Updated dependencies [ee6c5ca]
- Updated dependencies [bd20c85]
- Updated dependencies [2df0bf7]
- Updated dependencies [69c2488]
  - @def9/core@0.1.6
  - @def9/http@0.1.6

## 0.1.5

### Patch Changes

- Updated dependencies [893c8da]
- Updated dependencies [44ef482]
- Updated dependencies [6c4b150]
- Updated dependencies [fe93558]
- Updated dependencies [834bf5e]
  - @def9/core@0.1.5
  - @def9/http@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [3883bb3]
- Updated dependencies [afe4a83]
  - @def9/core@0.1.4
  - @def9/http@0.1.4

## 0.1.3

### Patch Changes

- @def9/core@0.1.3
  - @def9/http@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies [53337f5]
- Updated dependencies [0e1209b]
- Updated dependencies [1f1e72b]
  - @def9/core@0.1.2
  - @def9/http@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [d7486e9]
  - @def9/core@0.1.1
  - @def9/http@0.1.1

## 0.1.0

### Patch Changes

- Updated dependencies [4407c34]
  - def9@0.1.0
  - @def9/http@0.1.0
