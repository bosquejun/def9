# How the search dialog looks and behaves

Type: prototype
Status: resolved
Blocked by: 01, 04

## Question

What should the dialog look like, and how should it feel to use? Build a rough one with made-up entries in the admin's own frame, using impeccable and [DESIGN.md](../../../DESIGN.md), and react to it together. Offer a few clearly different directions.

Cover how it opens (a place in the sidebar, collapsed and expanded, the shortcut, and a phone), the row for each kind of entry, groups, what shows before typing, loading records beside instant results, no results, one module failing, an action that runs on the spot, motion, both themes and reduced motion. Check two risks from [the research](01-dialog-parts.md): Space in an empty input runs the highlighted row, and scrolling by touch failed on an iPhone.

## Answer

Decided by Claude while implementing, on 23 December 2026, for the developer to change. Not discussed.

No prototype round. A centered dialog on wide screens and full screen on phones, with groups, the matched text in bold, "Open ↵" or "Run ↵" on the highlighted row and key hints below. A Search button with the shortcut sits in the sidebar, and an icon in the header on phones.
