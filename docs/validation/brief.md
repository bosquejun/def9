# Build a changelog with Def9

Thank you for trying Def9. It's a TypeScript framework for building an app's backend one feature at a time, and it's in preview.

You'll create an app and add a small feature to it, using only the public docs. **This tests the docs, not you.** Anything that slows you down is what we want to find.

## Before you start

- You need Node 24 or newer, a terminal and your usual editor.
- Set aside up to two hours. If you're not finished by then, stop there and send what you have. An unfinished run is just as useful.
- Open the [notes sheet](notes.md) and copy it into a file of your own. Fill it in as you go, because small problems are easy to forget.

## Three rules

1. **Use only [def9.dev/docs](https://def9.dev/docs)** for anything about Def9. Please don't read its source code. Looking up TypeScript, Zod or SQL anywhere is fine.
2. **Write the code yourself**, without an AI assistant. An assistant can work around an unclear page, and then we'd never hear about it.
3. **Stuck for 15 minutes? Ask** whoever invited you, and write down what you asked.

## What to build

First, create a new app by following [Install](https://def9.dev/docs/install). Then add a changelog: the page where a product lists what's new. You only need the API, not a web page.

- An **entry** has a title of 1 to 100 characters, and a text that can't be empty.
- A new entry is a **draft**. Publishing it is a separate action, which also records when it happened.
- **Anyone** can read published entries without signing in, newest first, one page at a time.
- **Only people with permission** can create, edit, delete and publish entries, or see drafts.

How you name and arrange things is up to you. You can follow the docs' tutorial first if you like. It builds a different feature.

## Check that it works

You're done when all of these are true:

- [ ] Signed out, you can read the published entries.
- [ ] A draft never appears in the public list.
- [ ] An empty title is refused, with a message that a person would understand.
- [ ] Creating or editing an entry can't make it published.
- [ ] Publishing an entry twice gives a clear error the second time.
- [ ] Publishing an entry you've deleted says that it doesn't exist.
- [ ] A second account, with no role, can't create or publish anything.
- [ ] Your entries are still there after you stop and start the app.
- [ ] A short script prints the published titles using Def9's typed client.

## When you finish or stop

Send your notes to whoever invited you. If you're happy to share your code, send only the `src` folder. Leave out `.data` and `.env`, which hold your accounts and secrets.

Your notes help fix the docs. We may publish what we learned and how long it took, but never your name.
