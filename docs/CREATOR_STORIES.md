# Creator Stories (Jhalak 1.1, likes and comments in 1.2)

A long-form writing feed alongside the short-video feed: topic labels, reading time, five cover themes, a reading view, saving, following, **likes, comments, Pro-only stories, tips and boosts**.

## Try it
1. Open **Stories** at the top of the home screen.
2. Tap the centre **+** and choose **Write a blog story**, or tap **Write your story** in the Stories feed.
3. Enter a title (4–90 characters), choose a topic and cover, write at least 40 characters, then **Publish**. Unfinished drafts are kept and restored the next time you open the writer.
4. In the feed, open, save or follow a story. In the reading view you can also **Report story**. Blocking a creator hides their reels and stories.

## Demo mode vs live
| | Demo mode (no `VITE_API_URL`) | Live (connected to the server) |
|---|---|---|
| Stories feed | 3 sample stories plus the ones you write, kept on the phone | Everyone's stories from the server, newest first |
| Publish | Saved on the phone only | Needs sign-in and a handle. Saved on the server, visible to everyone. |
| Save / Follow | Remembered on the phone | Saved to your account (`/stories/:id/save`, `/users/:id/follow`) |
| Report | Confirmation only | Goes to the owner console's **Stories** queue. Child-safety reports hide the story at once. |

## Server API
| Method | Path | Notes |
|---|---|---|
| GET | `/stories?limit&offset&author&following=1&saved=1` | Live stories, excluding banned and blocked writers. Each item has `saved` and `following` for the signed-in user. |
| POST | `/stories` | `{title, topic, theme, body}`. Topics: Travel, Food, Culture, Farming, Technology, Personal, How-to. Themes: sunrise, lagoon, paper, orchid, night. |
| DELETE | `/stories/:id` | Author deletes their own story |
| POST/DELETE | `/stories/:id/save`, `/users/:id/follow`, `/stories/:id/like` | |
| GET/POST | `/stories/:id/comments` | 1–500 characters, max 5 per minute per person |
| DELETE | `/comments/:id` | The commenter or the story's author |
| POST | `/comments/:id/report` | Goes to the console's Stories page |
| POST | `/stories/:id/report` | Same reasons as reels |
| GET | `/admin/stories?filter=all` | Owner: reported stories (default) or all recent ones |
| POST | `/admin/stories/:id` | Owner: `{action: keep \| remove \| remove_and_ban}`. Logged in the audit log. |

Deleting an account also deletes that user's stories.

## Owner console
**Stories** in the left menu lists reported stories, child safety first, with the reasons and an excerpt. Use **Keep**, **Remove** or **Remove and ban**. **Show all recent stories** lets you review anything. The overview shows stories live and posted today, and story reports count towards "reports need you".

## Builds
Every push to `main` runs **Actions → Test builds**, which publishes `Jhalak-debug.apk` and an unsigned `Jhalak-unsigned.ipa` to the `test-build` release. See `docs/BUILD_APPS.md` for signed store builds.

## Not yet included
Images inside stories, replies to comments, and editing a published story.
