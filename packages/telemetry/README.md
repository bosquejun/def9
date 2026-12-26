# @def9/telemetry

The anonymous usage reports that [Def9](https://def9.dev) sends. The CLI and `@def9/core` install it for you.

[Usage data](https://def9.dev/docs/telemetry) lists every field, and what is never sent. To turn it off for your computer:

```sh
npx def9 telemetry disable
```

Or set `DEF9_TELEMETRY_DISABLED=1`, which also works on a server. Set `DEF9_TELEMETRY_DEBUG=1` to print the reports instead of sending them.
