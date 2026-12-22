# Testing the docs with a developer

This checks one claim: a developer who has never seen Def9 can build a feature using only the docs. It covers [Validate the authoring docs](../milestones/v0.1.md) and follows [the specification](../specs/v0.1/07-documentation.md).

| File                 | For                                                         |
| -------------------- | ----------------------------------------------------------- |
| [brief.md](brief.md) | The tester. It has the task, three rules and a checklist.   |
| [notes.md](notes.md) | The tester. They write down times and where they got stuck. |
| This page            | You.                                                        |

## Who to ask

Someone who writes TypeScript most weeks and has never seen Def9 or its code. Start with one person. Fix what they hit before you ask the next, or everyone reports the same problem.

## What to ask for

There are two tests. Most people get the short one, and anyone who enjoys it can go on to the full one.

- **Short:** follow [Install](https://def9.dev/docs/install) until they're signed in to the admin.
- **Full:** build the changelog in [brief.md](brief.md).

Before any big launch post, [three people in a row](../../.scratch/discoverability/issues/11-launch-readiness.md) have to pass the short test, and at least one of them the full one. Invite about ten, because many won't have time.

## The short invitation

> Hi! I'm building Def9, a TypeScript framework for SaaS apps. It's in preview, and I want to know whether someone new can get it running from the docs alone.
>
> Could you follow https://def9.dev/docs/install until you're signed in to the admin? You need Node 24 or newer. I'm testing the docs, not you, so please tell me about every place you got stuck, even for a minute.
>
> If you'd rather share your screen while you do it, I'd love to watch quietly. Otherwise, a few lines afterwards are perfect.

## The full invitation

> Hi! I'm building Def9, a TypeScript framework for adding features like accounts and teams to an app. It's in preview, and I need someone who has never seen it to try the docs.
>
> You'd create an app and add a small changelog feature, using only the docs. Please set aside up to two hours. You can stop at any point. I'm testing the docs, not you, so getting stuck is useful.
>
> Here's the task: https://github.com/bosquejun/def9/blob/main/docs/validation/brief.md
>
> If you'd rather share your screen while you do it, I'd love to watch quietly. Otherwise, just send me your notes at the end.

## While they work

- **Watch if you can.** People forget to write down the small things. Say nothing until they ask.
- **When they ask, ask back first:** "Where would you look for that?" Their answer shows where the docs should have said it.
- **Then help them**, and write down the question, your answer and the time. A run with help still counts as a result, but not as a pass.

## After each run

1. Try their checklist yourself if they sent code. Read it before you run it.
2. Give each problem one cause: the docs didn't say it, the docs said it where nobody looked, an error message was unclear, or Def9 did the wrong thing.
3. Fix those, then add a row below. Leave out names and anything that identifies the person.

**The short test passes** when someone signs in to the admin without help.

**The full test passes** when someone finishes the checklist without help. If their notes led to changes in the guide, a new person has to pass with the changed guide. Then check off the milestone item and link to this page.

## Results

| Date | Test | Def9 | System | First request | Changelog done | Help needed | Finished | What we changed |
| ---- | ---- | ---- | ------ | ------------- | -------------- | ----------- | -------- | --------------- |

Nobody has tried it yet.

## Dry run

On 22 December 2026, Claude built the changelog in a new app from the live docs and `@def9/*` 0.1.1 on npm, with Node 26. Everything on the checklist worked. Claude already knew the code, so this shows that the task is possible, not that the docs are clear.

It hit one gap. The docs didn't say that a paginated query can't sort by a nullable column, or that you can't filter for an empty one, and the type error doesn't explain it. [Handlers and services](https://def9.dev/docs/handlers#read-and-write-records) now does.
