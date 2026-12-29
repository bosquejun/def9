# Def9

Def9 is a framework for building apps out of installable modules, each declared by a contract. This glossary names the concepts that modules and apps share.

## Building blocks

**Module**:
One installable part of an app, such as auth or the admin, described by its own contract.
_Avoid_: plugin, extension (for one that adds to no other Module), package, feature (as a name for the part itself)

**Extension point**:
A place on every **Module** where an **Extension** can add something: around an operation, or on the page of a **Record** in the admin.
_Avoid_: hook, slot (which is a place in the admin's own frame)

**Extension**:
A **Module** that adds to other Modules from outside them, without changing their code.
_Avoid_: add-on, plugin

**Addition**:
One named thing that an **Extension** puts in an **Extension point**, which the app can turn off by that name.
_Avoid_: part, contribution, add-on

**Gap**:
Something a **Module** asks the app for because it can't know or do it alone, such as the name a new customer gets in Stripe. It has exactly one answer.
_Avoid_: extension point, hook, port

**Adapter**:
A package that connects Def9 to a technology it runs on, such as a database, a **Host framework** or a cache.
_Avoid_: driver, plugin, integration

**Host framework**:
The web framework that receives an app's requests and passes them to Def9, such as Fastify or Next.js.
_Avoid_: framework (which can also mean Def9), host (which can also mean a hosting company), server framework

**App page**:
A page an app's author makes for the people who use the app. "Page" alone means a **Module**'s screen in the admin.
_Avoid_: customer page, public page, frontend

**Directory**:
The public list of **Modules** and **Adapters** that people can install, from Def9 and other authors.
_Avoid_: marketplace, store, registry, catalog

## Access

**Sign-in provider**:
A service whose accounts people can sign in with, such as Google.
_Avoid_: social login, connection

**Identity**:
The link from a user to their account at a **Sign-in provider**. A user can have several.
_Avoid_: linked account, social account

**Visitor**:
Someone using an app without being signed in.
_Avoid_: guest, anonymous user

**Permission**:
A named right a module declares, such as moderating items, that an operation can require.
_Avoid_: scope, privilege, capability

**Role**:
A named set of **Permissions**, defined in the auth module.
_Avoid_: group, profile

**Global role**:
A **Role** a user or API key holds everywhere in the app.
_Avoid_: system role, app role

**Public role**:
The built-in **Global role** that says what everyone may do, **Visitors** included. Nobody is given it.
_Avoid_: guest role, anonymous role

**Authenticated role**:
The built-in **Global role** that every signed-in person has, on top of the Roles they were given. API keys don't have it.
_Avoid_: user role, member role, default role

**Tenant role**:
A **Role** someone holds inside one **Tenant** only, on top of their **Global roles**.
_Avoid_: organization role, membership role, scoped role

**Grant**:
Giving a **Role** to a user, an API key or a **Member**, including through an **Invite**.
_Avoid_: assign, attach

**Cover**:
A caller covers a **Role** when they hold every **Permission** it grants, counting their **Tenant role** where the **Grant** happens. Granting a Role you don't cover, or changing someone whose Role you don't cover, is refused.
_Avoid_: outrank, exceed

## Tenancy

**Tenant**:
An isolated part of an app whose data and **Tenant roles** apply only inside it. The caller names it on each request.
_Avoid_: workspace, account, space

**Organization**:
The **Tenant** the organizations module provides, which people create and join.
_Avoid_: company, org (in prose), team (except when introducing Def9 to newcomers)

**Existing data**:
What an app stored before it had **Organizations**. It has no **Members**, so nobody can open it, until someone adopts it, which makes it an Organization with them as its owner.
_Avoid_: default organization, legacy data

**Member**:
A person who belongs to an **Organization**, holding exactly one **Tenant role** there.
_Avoid_: user (inside an Organization), seat

**Owner role**:
The **Tenant role** an **Organization**'s first **Member** receives, whether they created it or it was created for them. At least one **Member** must hold it from then on.
_Avoid_: admin role, creator role

**Invite**:
An offer to join an **Organization** as a **Member** with a named **Tenant role**.
_Avoid_: invitation link, join code

## Admin

**Platform**:
The part of the admin outside every **Organization**, where staff manage what belongs to the app as a whole. It holds no Organization's data.
_Avoid_: whole app, global admin, all organizations

**Brand**:
The name and logo a page shows as its own: an **Organization**'s inside it, on its sign-in page and on its **Invites**, and the app's everywhere else.
_Avoid_: identity, theme, white label

**Search**:
The admin's one place to find and open anything by typing.
_Avoid_: command palette, command menu, quick open

**Search entry**:
One thing **Search** can find: a page, a **Search action** or a **Record**.
_Avoid_: command, result (for what a **Module** declares)

**Search action**:
A **Search entry** that opens a page to do something or does it on the spot, in one step, and never deletes, removes or revokes.
_Avoid_: command, shortcut

**Record**:
One item of a **Module**'s data with its own address in the admin, such as a customer.
_Avoid_: item, row, object
