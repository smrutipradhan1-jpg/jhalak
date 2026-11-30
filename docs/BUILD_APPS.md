# Building the Android and iPhone apps

The app is one codebase (`app/`). Capacitor wraps it into a native Android project (`app/android`) and iOS project (`app/ios`).

## Option A: let GitHub build them (no Mac needed)

1. Create a **private** GitHub repository and push this folder to it.
2. In the repository, open **Settings → Secrets and variables → Actions**.
3. Under **Variables**, add:
   - `API_URL`: your server address, e.g. `https://api.jhalak.in`
   - `RC_ANDROID_KEY` and `RC_IOS_KEY`: RevenueCat public keys
   - `TERMS_URL` and `PRIVACY_URL`
4. Run **Actions → Android build → Run workflow**.
   - With no secrets, you get **`jhalak-debug-apk`**. Download it, send it to any Android phone, and install it (allow "install unknown apps"). Use it for testing only.
   - For the Play Store, add these **Secrets**, then run it again to get the signed `.aab` and `.apk` in **`jhalak-release`**:
     - `ANDROID_KEYSTORE_BASE64`: your upload keystore, base64-encoded. Create it once with the first command below, then encode it with the second.
     - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`jhalak`), `ANDROID_KEY_PASSWORD`

     ```bash
     keytool -genkey -v -keystore jhalak-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias jhalak
     ```

     ```bash
     base64 -w0 jhalak-upload.jks
     ```

     **Back up the keystore and passwords.** Losing them means you can't update the app.
5. Run **Actions → iOS build → Run workflow**.
   - With no secrets, it compiles for the iOS Simulator, which proves the project builds.
   - For a real `.ipa`, you need an Apple Developer account ($99/year). Then:
     1. Create an **Apple Distribution** certificate (`.p12`) and an **App Store** provisioning profile for bundle ID `in.jhalak.app`.
     2. Add these Secrets: `IOS_CERT_P12_BASE64`, `IOS_CERT_PASSWORD`, `IOS_PROFILE_BASE64`, `IOS_PROFILE_NAME` (the profile's name), `IOS_TEAM_ID`.
     3. Run it again. **`jhalak-ios`** holds the `.ipa`. Upload it with Apple's Transporter app, then test it through TestFlight.
   - iPhones can't install an `.ipa` the way Android installs an APK. Testers get it through **TestFlight**.

## Option B: build on your own computer

- **Android:** install Android Studio, then run the command below and use **Build → Generate Signed App Bundle / APK**.

  ```bash
  cd app && npm install && npm run android
  ```

- **iOS:** needs a Mac with Xcode. Run the command below, set your Team under Signing & Capabilities, then use **Product → Archive**.

  ```bash
  cd app && npm install && npm run ios
  ```

## Before the first store upload

- Change `appId` in `app/capacitor.config.json` if you don't own `jhalak.in`. It can't be changed after release.
- Create the app icon and splash screen. Put a 1024×1024 `app/assets/icon.png` in place, then run the command below.

  ```bash
  npx @capacitor/assets generate
  ```

- Bump the version: the Android `versionCode` comes from the CI run number, and iOS uses `CURRENT_PROJECT_VERSION`.
