---
"@def9/admin": patch
"@def9/auth": patch
"@def9/billing": patch
"@def9/organizations": patch
"@def9/plan-limits": patch
---

Every Def9 module now says what it's for in its `package.json`, such as `"def9": { "category": "payments" }`, so a directory can read it without running the module.
