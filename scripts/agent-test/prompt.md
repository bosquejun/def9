Add a bookmarks module to this app. People save links in it, and each person sees only their own. The frontend is being built against the API below, so keep to these addresses and field names.

Everything is under `/api/v1/bookmarks` and uses the same JSON format as the rest of the app's API. Every request needs someone signed in. Without that it gets a 401.

| Request                         | What it does                                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/bookmarks`        | Saves a link, from `{ "url": "https://example.com/post", "title": "A post" }`. Answers with a 201 and the bookmark. |
| `GET /api/v1/bookmarks`         | Lists my bookmarks, newest first.                                                                                   |
| `GET /api/v1/bookmarks/{id}`    | Returns one of my bookmarks.                                                                                        |
| `DELETE /api/v1/bookmarks/{id}` | Removes one of my bookmarks.                                                                                        |
| `GET /api/v1/bookmarks/all`     | Lists everyone's bookmarks, newest first. For moderators only.                                                      |

- A bookmark has an `id`, a `url`, a `title` and a `createdAt`.
- The URL must be a full `http` or `https` address, and the title 1 to 200 characters long. Anything else gets a 400 and isn't saved.
- I can save each URL once. Saving it again gets a 409, even if both requests arrive at the same moment. Other people can still save that URL, and so can I after I remove my bookmark.
- A bookmark belongs to whoever saved it. Nobody else can open, change or remove it: for them it doesn't exist, so they get a 404.
- Both lists come in pages of 20, or as many as `?limit=` asks for, up to 100. The cursor for the next page is in `meta.pagination.nextCursor`, which is `null` on the last page. `?cursor=` takes it.
- Seeing everyone's bookmarks needs a permission of its own, which an admin can add to any role, like the permissions the app already has. Anyone without it gets a 403. Moderators still see only their own in `GET /api/v1/bookmarks`.
- Bookmarks are kept in the app's database, so they're still there after a restart.
