# What Def9 promises authors when versions change

Type: grilling
Status: open
Blocked by: 05, 09

## Question

When Def9 or a module releases a new version, what may break an extension, who finds out, and when?

- What counts as a breaking change to an open place, for Def9 before and after 1.0, and for other authors. [An operation promises only what its contract says, and a record only that it keeps a page](05-open-places.md). So who notices when a new operation gets around an extension's check? An extension's names for its additions are a promise too, because [an app's config uses them](04-declaration.md) to turn one off.
- What range a package should declare. Def9's packages share one version, and before 1.0 a minor release may need changes in an app.
- What `def9 upgrade` does when an installed extension doesn't support the new version yet. Today it moves only Def9's own packages, and then `check`, `build` and `develop` stop until the extension's author publishes a range that fits.
- Whether a place can be marked experimental, and how long an old one stays.

## Notes

[A package states its versions only in `peerDependencies`](09-package.md). `def9 check` compares those ranges only for Def9's own packages, so one between two packages from other authors goes unchecked.
