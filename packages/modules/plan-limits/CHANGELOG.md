# @def9/plan-limits

## 0.11.0

### Patch Changes

- @def9/billing@0.11.0
  - @def9/organizations@0.11.0
  - @def9/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [8ea7900]
  - @def9/core@0.10.0
  - @def9/billing@0.10.0
  - @def9/organizations@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [7953f46]
  - @def9/core@0.9.0
  - @def9/billing@0.9.0
  - @def9/organizations@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [0cbbdf7]
- Updated dependencies [0cbbdf7]
  - @def9/core@0.8.0
  - @def9/billing@0.8.0
  - @def9/organizations@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [341f2bf]
  - @def9/core@0.7.0
  - @def9/billing@0.7.0
  - @def9/organizations@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [8416f4e]
- Updated dependencies [2040664]
- Updated dependencies [d017441]
- Updated dependencies [9f444e2]
- Updated dependencies [8416f4e]
  - @def9/core@0.6.0
  - @def9/billing@0.6.0
  - @def9/organizations@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [34b7769]
  - @def9/core@0.5.0
  - @def9/organizations@0.5.0
  - @def9/billing@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [9a068a6]
  - @def9/organizations@0.4.0
  - @def9/core@0.4.0
  - @def9/billing@0.4.0

## 0.3.0

### Patch Changes

- ffbc796: Every Def9 module now says what it's for in its `package.json`, such as `"def9": { "category": "payments" }`, so a directory can read it without running the module.
- ffbc796: Every Def9 module and adapter now has the npm keyword `def9`, so one search finds them all, and its `package.json` says which of the two it is, its ID and what it extends.
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [9ffcce4]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ce604ff]
  - @def9/core@0.3.0
  - @def9/billing@0.3.0
  - @def9/organizations@0.3.0

## 0.2.2

### Patch Changes

- 00898fd: Every Def9 module now has the npm keyword `def9-module`, so you can find them all with one search.
- Updated dependencies [00898fd]
  - @def9/billing@0.2.2
  - @def9/organizations@0.2.2
  - @def9/core@0.2.2

## 0.2.1

### Patch Changes

- @def9/billing@0.2.1
  - @def9/organizations@0.2.1
  - @def9/core@0.2.1

## 0.2.0

### Patch Changes

- e4e1d20: Hold a plan's member limit with `@def9/plan-limits`, the first extension you can install. It refuses new invites to an organization once its members and open invites fill its billing plan.

  Install it with `npx def9 add plan-limits`, and give every plan a `members` limit. You can use another name for the limit and write your own message. See [Plan limits](https://def9.dev/docs/plan-limits).

- Updated dependencies [71d79b2]
- Updated dependencies [14f8e73]
- Updated dependencies [78c9bd7]
- Updated dependencies [0a2022d]
- Updated dependencies [41936c4]
- Updated dependencies [e6f48ca]
- Updated dependencies [5b2cdd7]
- Updated dependencies [1821b6d]
- Updated dependencies [2f7d35d]
  - @def9/core@0.2.0
  - @def9/billing@0.2.0
  - @def9/organizations@0.2.0
