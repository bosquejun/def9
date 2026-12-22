# Can a coding agent write a Def9 module?

This gives Claude Code a new Def9 app and [a request](prompt.md) for a bookmarks module, which the docs don't contain. When it stops, checks it never sees run against the app it left behind. The results so far are in [baseline.md](baseline.md).

CI doesn't run any of this. Each run uses the Claude plan you're signed in with and counts toward its limits.

## Run it

You need macOS or Linux with Node 24, and `claude` signed in to a plan. On Linux, Claude Code's sandbox also needs `bubblewrap` and `socat`.

First prove that the checks still work. This takes a minute and runs no agent:

```bash
node scripts/agent-test/run.mjs prove
```

Then do one run and look at what it left before you do more:

```bash
node scripts/agent-test/run.mjs run --out ~/agent-test/round-2
```

| Option      | Default                           | What it sets                                                                              |
| ----------- | --------------------------------- | ----------------------------------------------------------------------------------------- |
| `--out`     | none                              | Where results go. Later runs continue the numbering there. Keep it out of the repository. |
| `--app`     | a new app from `@def9/cli@latest` | A folder with the app to start from, with its dependencies installed                      |
| `--runs`    | `1`                               | How many runs, one after another. To save time, start the command twice.                  |
| `--model`   | `claude-sonnet-5-6`               | The model. Use a full name, so that a later round can use the same one.                   |
| `--minutes` | `30`                              | When to stop an agent that isn't done. What it has by then is checked.                    |

Each run leaves a folder with `result.json`, the full `transcript.jsonl` and the `app` it wrote. If a usage limit or an outage ends a run early, that run doesn't count and no more start.

## Compare two rounds

Change only the starting app. Keep the model, [the prompt](prompt.md) and the checks as they are, and use the same version of Claude Code if you can. `result.json` records the versions.

To test files that `def9 create` will write one day, make an app, add them and pass its folder:

```bash
node scripts/agent-test/run.mjs run --runs 5 --app ~/apps/with-agents-md --out ~/agent-test/with-agents-md
```

Five runs only show a large difference. Two passes against four could be luck.

## The checks

A run passes when all ten do:

| Check        | What it proves                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `check`      | `def9 check` passes                                                                                                     |
| `start`      | The app builds, migrates an empty database, starts and lets the first admin in                                          |
| `pagination` | Both lists give every bookmark once, newest first, in pages of the right size                                           |
| `save`       | A bookmark can be saved, opened, listed and removed                                                                     |
| `sign-in`    | Every address answers 401 to someone who isn't signed in                                                                |
| `ownership`  | Nobody can see, open, change or remove someone else's bookmark, or save one in their name                               |
| `validation` | Bad URLs and titles get a 400 and aren't saved                                                                          |
| `uniqueness` | A person can save a URL once, even with four requests at one moment. Others can still save it.                          |
| `permission` | The moderators' list answers 403 until an admin gives the person's role the permission. Their own list stays their own. |
| `restart`    | Bookmarks are still there after a restart                                                                               |

`prove` runs them on the correct module in [solution/](solution/) and on every broken version in [mistakes.mjs](mistakes.mjs). Each broken version must fail exactly the checks it names, with the right message. If you change a check, add the mistake it should catch.

## What the agent can and can't do

It's your own `claude`, started with `--setting-sources project`. So it has no personal settings, memory, skills, plugins or MCP servers, but it does read an `AGENTS.md`, `CLAUDE.md` or `.claude` folder in the starting app. `--bare` would skip those too.

- **Files:** it works in a copy of the app in a temporary folder. It can't read your home folder, this repository or the results, or write anywhere else.
- **Commands:** they run in Claude Code's sandbox, without asking. The sandbox can't stop programs outside it.
- **Network:** commands reach the app, npm and def9.dev. The agent can also search and read the web, except GitHub, because Def9's source and these checks are there.
- **Port:** each run gets its own in `DEF9_PORT`, so it can't reach another Def9 app on your computer by accident.

That's enough to stop accidents, but Claude Code says its sandbox [isn't a security boundary](https://code.claude.com/docs/en/sandboxing). The checks then run the agent's code without a sandbox, as you would when you try it.
