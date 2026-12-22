# @def9/cli

The `def9` command creates, runs, checks and upgrades [Def9](https://github.com/bosquejun/def9) apps.

## Start an app

You need Node 24 or newer.

```sh
npx @def9/cli create my-app
```

To add Def9 to a project you already have, run `npx @def9/cli init` in it. Both add the CLI to the app, so afterwards you run `npx def9`.

## Commands

| Command             | What it does                                             |
| ------------------- | -------------------------------------------------------- |
| `def9 develop`      | Runs the app and restarts it when you save               |
| `def9 add <module>` | Installs `auth`, `organizations` or `admin`              |
| `def9 check`        | Finds mistakes in the config, types and package versions |
| `def9 describe`     | Lists the app's modules and operations                   |
| `def9 build`        | Builds the app for production                            |
| `def9 migrate`      | Updates the database                                     |
| `def9 upgrade`      | Moves every Def9 package to one version                  |

Run `npx def9 --help` for the rest, or `npx def9` alone for a menu.

## Read more

- [Every command](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/cli/index.mdx)
- [Install Def9](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/install.mdx)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
