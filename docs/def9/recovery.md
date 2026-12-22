# SQLite recovery and membership walkthrough

The preview targets a single server process with a persistent SQLite file. This procedure covers the sample's shared database. Save configuration, the matching application revision, secrets and any external assets separately.

## Automated rehearsal

From the checkout root, use Node 24 or newer and the Bun version declared by the project.

```sh
bun install --frozen-lockfile
bun run check:recovery
```

The [snapshot tests](../../scripts/snapshot-sqlite.test.mjs) exercise a live writer, overwrite protection and invalid inputs. The [HTTP drill](../../scripts/check-recovery.mjs) starts the built sample on loopback with temporary data. It creates two organizations, saves different feedback in each and admits a second account to one by invitation. It checks that the member cannot manage invitations.

The drill makes a live snapshot, writes another item and stops the sample with SIGTERM. It restores into a new directory, signs both users back in and compares feedback IDs and contents. The later write must be absent. It removes the member, checks that reads and writes fail in the existing session and confirms removal after a restart. The drill deletes its temporary data on exit.

## Take a snapshot

Use the absolute path of the database the server actually opened. The default sample file is `apps/sample/.data/app.sqlite` relative to the checkout root. Set `DB` to the live file and `BACKUPS` to an existing private directory outside the checkout. Run from the repository root.

```sh
backup="$(mktemp -d "${BACKUPS:?}/def9.XXXXXXXX")/app.sqlite"
node scripts/snapshot-sqlite.mjs "${DB:?}" "$backup"
```

The [snapshot command](../../scripts/snapshot-sqlite.mjs) uses SQLite's backup API to capture committed data including WAL entries. It runs integrity and foreign key checks before creating the destination. Choose a local filesystem that supports hard links. An existing destination causes the command to fail. Record the snapshot time and application revision. Keep a protected off-host copy and retain the corresponding auth pepper if configured.

## Restore into a clean location

1. Pause traffic and stop the old process with SIGTERM. Wait for a successful exit. The generated server waits for `app.close()`. Leave the original file and its WAL and shared-memory files together.
2. Use the matching application build and configuration. Set `backup` to the chosen snapshot and `DATA` to an existing persistent directory. Run these commands from the checkout root, stopping at any error.

   ```sh
   restored="$(mktemp -d "${DATA:?}/restore.XXXXXXXX")/app.sqlite"
   node scripts/snapshot-sqlite.mjs "${backup:?}" "$restored"
   export DEF9_SQLITE_PATH="$restored"
   cd apps/sample
   node ../../apps/cli/bin/def9.mjs migrate status
   ```

3. Investigate drift or pending migrations before starting. A matching release should have neither. For an intentional upgrade, review changes, run the CLI's `migrate` on the restored copy and repeat the status check. [Production startup refuses pending migrations](data-layer.md#applying-migrations).
4. Start privately with the restored path. Check known feedback IDs and memberships. A restore can reinstate revoked sessions, memberships and unused invitations. Reconcile access changes since the backup before admitting users.
5. Persist the verified path in service configuration. If verification fails, stop the restored process and keep traffic paused while selecting another snapshot or the intact original.

## Browser acceptance checklist

Use disposable data. Start the sample with `bun run start:api` and the web app in a second terminal with `bun run dev --filter=@def9/web`. Use separate browser profiles for the owner and invited member. Keep setup tokens, session cookies and invitation links out of recordings.

| Step                                                                                                                          | Expected result                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Complete first-admin setup. Create Orchid and Iris and save different titles in each. Restart the API on the same file.       | Each board retains only its own titles and record IDs.                                                               |
| Sign up the second account and attempt to open Orchid before joining.                                                         | The account cannot read the board.                                                                                   |
| Create a role without membership management permissions. Invite the second account to Orchid and accept once.                 | The new member sees Orchid only. Reusing the invite fails.                                                           |
| Try to manage invitations as the member.                                                                                      | The member cannot issue invitations. The owner still can.                                                            |
| Remove the member while their board is open. Refresh and try opening a saved item URL and submitting a new title.             | Both requests fail. The board clears private rows after access loss. Restarting the API does not restore membership. |
| Expire the session, then refresh a protected page at a 390-pixel viewport. Repeat using only the keyboard and reduced motion. | Sign-in is reachable, private rows are absent and no control requires horizontal scrolling.                          |

Record the Git revision, Node and Bun versions, package versions, browser, viewport and result for each step. Mark any absent UI control as a gap. The HTTP drill does not establish that browser controls work.

## Deployment rehearsal

```sh
bun run check:deploy
```

The [rehearsal](../../scripts/check-deploy.mjs) installs the newest Def9 from npm in a temporary folder and follows the [deploy](https://def9.dev/docs/deploy) and [backup](https://def9.dev/docs/backup) guides with the files those pages show. It adds the waitlist tutorial, organizations and the admin, removes the development packages, and puts an HTTPS server in front.

It checks that production refuses pending migrations, that session cookies are secure, and that another site's requests are refused. It backs up the running app, restores into a new file, and compares accounts, membership and data. It then kills the process and checks that nothing saved was lost. Pass a version to try another one, such as `bun run check:deploy 0.1.1`.

The HTTPS server is a small stand-in that sends the same headers as Caddy, on one computer. A run on a real server, with a real domain and certificate, remains separate.
