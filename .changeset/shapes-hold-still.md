---
"@def9/ui": patch
"@def9/admin-kit": patch
"@def9/admin": patch
"@def9/auth": patch
"@def9/billing": patch
"@def9/organizations": patch
---

Admin pages now show a skeleton of their own layout while their data loads, and the logo only while their code does. To do the same in your screens, use `AdminPageSkeleton` from `@def9/admin-kit`, and `SkeletonText`, `SkeletonButton`, `SkeletonField` and `SkeletonGroup` from `@def9/ui/components/skeleton`.
