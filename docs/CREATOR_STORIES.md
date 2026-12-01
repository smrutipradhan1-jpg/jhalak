# Creator stories in Jhalak 1.1

This update adds a long-form Stories area alongside the existing short-video feed.

## Try it on a phone

1. Open **Stories** at the top of the home screen.
2. Tap the centre **+** button and choose **Write a blog story**.
3. Enter a title, choose a topic and cover palette, write at least 40 characters, then publish.
4. Find the post in **Stories**. Open it, save it, or follow the writer.

Stories and bookmarks are saved on the device in local storage for this prototype. The existing server API currently handles reels; multi-device blog publishing and synced follows/saves need backend endpoints before launch.

## Android test build

The included `.github/workflows/android.yml` builds a debug APK in GitHub Actions. Push this project to a GitHub repository, run **Actions → Android build → Run workflow**, then download the `jhalak-debug-apk` artifact. The local workspace used to prepare this update has no Android SDK and cannot download the Gradle wrapper distribution, so it could build the web assets but not compile an APK here.
