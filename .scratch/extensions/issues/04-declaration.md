# How an extension is written and installed

Type: grilling
Status: claimed
Blocked by: 01

## Question

What does an author write, and what does an app add to its config? Decide by writing the three test cases in two or three shapes and comparing them.

- Is an extension a definition of its own, or a module that also says what it extends? The audit log is both, and user profiles may have no operations of its own.
- How does it name the module it extends: by importing its contract, or by ID? After a rename, an import fails at type-check and an ID matches nothing without a word. How does the audit log say "every module"?
- What can it own: an ID, tables and migrations, options, environment variables, permissions, operations, jobs and admin pages? Under which address are its operations served?
- Where does it go in `defineConfig()`, how does the config turn one part off, and does the order matter?
- What happens when the module it extends isn't installed, or no longer has the place it uses? In Vendure, such an addition vanishes without a word.
- Where does an extension live in an app that never publishes it?
