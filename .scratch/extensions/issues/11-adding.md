# What `def9 add` checks and shows before installing someone else's package

Type: grilling
Status: open
Blocked by: 09

## Question

Installing a package means trusting its code. What does a person see first, and what does the command refuse?

- What to show: who publishes it, what it extends, which operations it can refuse or change, and the tables, permissions and environment variables it adds.
- How much of that can be known before the package is on the computer, and without running it.
- What to refuse: versions that don't work together, a module ID that's taken, or a missing module that it adds to or [needs](04-declaration.md).
- How it edits the config. Today it adds one of four official names to a plain list of modules.
- What a coding agent or CI gets, where nobody can answer a question.

## Notes

[The directory](13-directory.md) keeps a file with a reason for each package it hides. Decide here whether `def9 add` refuses those, and what it says about a package that isn't listed.
