---
"@def9/core": minor
"@def9/cli": minor
---

`createApp(config).run()` starts an app as a server and stops it cleanly on `SIGTERM` or Ctrl+C, so a custom `src/server.ts` no longer needs its own signal handlers. `start()` and `close()` work as before, for tests and scripts.
