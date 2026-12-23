# How results are ordered and grouped

Type: grilling
Status: resolved
Blocked by: 04, 05

## Question

In what order do results appear when pages, actions and records from several modules match at once?

Decide between grouping by kind, by module or one ranked list, what counts as a better match, whether past choices count, how many of each show, and how to keep rows from moving under the pointer when records arrive late. Can a module influence its own rank? Can an app hide or reorder what a module adds?

## Answer

Decided by Claude while implementing, on 23 December 2026, for the developer to change. Not discussed.

Pages and actions are ranked by match: label start, word start, any part, then keywords. The group with the best match comes first. Record groups follow in module install order so rows don't move. No recents, history or app-level hiding.
