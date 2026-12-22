# Independent module authoring

An unfamiliar TypeScript developer should build a second feature without private guidance.

## Dependencies

A repeatable installation path and reference application.

## Acceptance criteria

- Use a small waitlist as a second example. Declare a Zod contract, a typed model, migrations, handlers and an optional admin page.
- Demonstrate typed client use, invalid input, an unauthorized operation and a successful call. Explain where to put each file.
- Give an independent reader only the published guide. Record where they get stuck, how long they need and whether they finish without assistance. Use [the test kit](../../validation/README.md).
- Update the guide for observed blockers and repeat with a new reader.

## Outside this specification

Inferred testimonials, and hosting the documentation site, which lives in `apps/docs`.

## Verification

```sh
bun run build
node scripts/check-preview-packages.mjs
bun run typecheck
bun run --filter @def9/sample test
```

Record results and remaining manual checks in the [milestone tracker](../../milestones/v0.1.md).
