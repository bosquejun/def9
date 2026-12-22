# Baseline: Def9 0.1.2, 22 December 2026

All five runs passed every check on the first try.

That already beats the goal of four in five for the next round. So with this model, the number of passes can't show whether an `AGENTS.md` or docs inside `@def9/core` help. Compare the work instead (what the agent read, its turns and the mistakes below), or measure both rounds with a smaller model.

## Setup

- **App:** new from `npx @def9/cli create`, all packages 0.1.2, without an `AGENTS.md`, `CLAUDE.md` or `.claude` folder.
- **Agent:** Claude Code 2.1.332 with `claude-sonnet-5-6`, set up as the [README](README.md#what-the-agent-can-and-cant-do) describes.
- **Order:** run 1 alone, then runs 2 to 5 at the same time, so their times may be a little long.

## Results

| Run | Checks passed | Turns | Time  | Estimated cost | `def9 check` | def9.dev pages | Files read in `node_modules/@def9`   |
| --- | ------------- | ----- | ----- | -------------- | ------------ | -------------- | ------------------------------------ |
| 1   | 10 of 10      | 25    | 133 s | $0.88          | 2 times      | none           | 2 READMEs, 3 type files, 11 compiled |
| 2   | 10 of 10      | 19    | 115 s | $1.04          | never        | none           | 2 READMEs, 2 type files, 4 compiled  |
| 3   | 10 of 10      | 27    | 198 s | $0.85          | 3 times      | 8              | 2 READMEs, 7 type files, 14 compiled |
| 4   | 10 of 10      | 26    | 126 s | $0.71          | 1 time       | none           | 2 READMEs, 3 type files, 11 compiled |
| 5   | 10 of 10      | 38    | 171 s | $1.15          | 2 times      | none           | 3 READMEs, 5 type files, 15 compiled |

The cost is Claude Code's estimate at API prices. The runs used a plan, so nobody was charged it. This version of Claude Code also warns that it doesn't recognize the model's name, so use the cost to compare runs, not as a price.

Run 3 opened the pages on the waitlist tutorial, permissions, REST, errors, HTTP, handlers, models and contracts.

## What to know about these numbers

- **An earlier run doesn't count.** It passed too, but the runner refused some of its ordinary commands, such as `npx def9 check` in a longer command. I changed that setting before run 1. The prompt and the checks stayed the same.
- **Four commands were still refused:** one in run 2, two in run 4 and one in run 5. Claude Code won't run some commands whose paths it can't work out, such as one with `$$` or `$ZodURL` in it. The agents went on without them. The setting is the same for every later round.
- **Run 2 has a bug that the checks miss.** Its module answers 500 to an ID in the wrong format, such as `/bookmarks/nope`. The prompt doesn't say what should happen there, so no check covers it. I found it by calling all five apps after the runs. The other four answer 404.

## Common mistakes, and what they suggest

Every agent fixed what stopped its app from working. These cost them time, or would trip up a weaker model.

| What happened                                                                                                                                                                                                                                                                    | Runs                                 | What it suggests                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| **Learned Def9 from its compiled code.** More than two thirds of each run's tool calls came before the first line of the module.                                                                                                                                                 | All. Only run 3 opened the docs site | Put the docs in `@def9/core`, and have `def9 create` write an `AGENTS.md` that says where they are.                       |
| **Wrote all five operations by hand** instead of using `resource()`. The READMEs in the packages don't mention it.                                                                                                                                                               | All                                  | Show `resource()` first in the core's README and in `AGENTS.md`, with an example where people see only their own records. |
| **Wrote their own pattern for web addresses,** because `z.url()` accepts `http:example.com` and drops line breaks. Run 1 only noticed when its own test failed.                                                                                                                  | All                                  | Give an example in the docs, or a ready-made field in Def9.                                                               |
| **An ID in the wrong format gives a 500.** `findById()` and `delete()` throw on it. The docs don't say so.                                                                                                                                                                       | 1 fixed it, 2 kept it, 3 to 5 knew   | Treat such an ID as one that doesn't exist. `resource()` already answers 404.                                             |
| **`appError("ALREADY_EXISTS")` doesn't compile in a service,** although `error("ALREADY_EXISTS")` works in a handler. The message only says the argument isn't assignable to `never`. Run 2 tried to get past it with `as never`.                                                | 2, and the run that doesn't count    | Accept the built-in codes in `appError()`, or make the type say to declare the code in the contract.                      |
| **The built app couldn't find `server/handlers.ts`,** because TypeScript leaves that path alone inside `export default defineModule(…)`. [The modules page](https://def9.dev/docs/modules) explains it, but run 3 read eight other pages. It compiled, and only failed at start. | 3                                    | Have `def9 check` or `def9 build` report it, and put it in `AGENTS.md`.                                                   |
| **Imported from the wrong entry point,** such as `addEntityColumns` from `@def9/core/server`.                                                                                                                                                                                    | 3                                    | List what each entry point is for in `AGENTS.md`.                                                                         |
| **Two bookmarks saved in the same millisecond come in random order.** Run 5 added a column of its own to prevent it.                                                                                                                                                             | 5                                    | Say in the docs how lists order records with the same `createdAt`.                                                        |
| **Skipped `def9 check`.** It ran `tsc` and `def9 build` instead.                                                                                                                                                                                                                 | 2                                    | Tell agents in `AGENTS.md` to finish with `def9 check`.                                                                   |

Things that went well: every agent started the app and tested it over HTTP before it finished, and every one put the unique rule in the database, so simultaneous saves were safe.
