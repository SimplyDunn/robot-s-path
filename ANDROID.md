# Publishing the Android app on Google Play

This guide takes you from nothing to the app on the Play Store. You do not need Android Studio or any coding tools. GitHub builds the app for you.

## How the app is made

The Android app is the same app as the web site, packed inside a small Android shell (a tool called Capacitor). That means:

- Everything works offline, inside the app. Board scanning stays on the phone, as it does on the web site.
- Taking a photo and picking a saved photo both use the phone's normal camera and photo picker.
- Any change merged into `main` updates the web site straight away, and GitHub also builds a new Android app file. Phones only get the change when you upload that new file to Google Play.

## Part 1: try the app on your phone (about 10 minutes)

1. On GitHub, open the repository, click **Actions**, then **Android app** on the left.
2. Click the newest run with a green tick. At the bottom, under **Artifacts**, download **robots-path-test-apk**. It is a zip file.
3. Unzip it to get `app-debug.apk`. Send it to your Android phone (email it to yourself, or put it in Google Drive).
4. Open it on the phone. Android will ask you to allow installing from that app (Gmail, Drive or Files). Allow it, then tap **Install**.
5. Try everything: scan a board with the camera, scan a saved photo, solve, move pieces.

This test version is only for you. Google Play needs a signed file, made in Part 2.

## Part 2: make your upload key (one time, about 15 minutes)

Google Play only accepts files signed with your own private key. You make it once and keep it forever. **If you lose it, you can ask Google to reset it, but it takes days, so keep two safe copies.**

### 2a. Install Java (needed for one command)

Open **PowerShell** (Start menu, type PowerShell) and run:

```powershell
winget install EclipseAdoptium.Temurin.21.JDK
```

Close PowerShell and open it again so it finds Java.

### 2b. Create the key

In PowerShell, run these lines one at a time. Pick a strong password and write it down; you will type it twice.

```powershell
cd $HOME\Documents
keytool -genkeypair -v -keystore robots-path-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

It asks for a password, then your name, organisation and so on (any sensible answers are fine), then `yes` to confirm. You now have `Documents\robots-path-upload.jks`.

Back it up now: copy the `.jks` file and the password somewhere safe, such as a password manager or a USB stick. **Never put this file in the GitHub repository.** The repository is public.

### 2c. Give the key to GitHub, privately

**First, disconnect Lovable from this repository** (GitHub, **Settings**, **Applications**, **Installed GitHub Apps**, Lovable, **Configure**, remove this repository). Anything that can push to `main` can change the build that uses your signing key.

GitHub "secrets" are stored encrypted. Nobody can read them back, including you, and they never appear in the public repository.

1. In PowerShell, turn the key into text and copy it to your clipboard:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Documents\robots-path-upload.jks")) | Set-Clipboard
   ```
2. On GitHub, open the repository, then **Settings**, **Secrets and variables**, **Actions**, **New repository secret**. Add these four, one at a time:

   | Name | Value |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | paste from the clipboard (a long block of text) |
   | `ANDROID_KEYSTORE_PASSWORD` | the password you chose |
   | `ANDROID_KEY_PASSWORD` | the same password |
   | `ANDROID_KEY_ALIAS` | `upload` |

3. Go to **Actions**, **Android app**, click **Run workflow**, then **Run workflow** again. When it finishes (about 5 minutes), the run's **Artifacts** include **robots-path-release-aab**. Download and unzip it to get `app-release.aab`. That is the file you upload to Google Play.

Every later merge to `main` makes a fresh `.aab` automatically, with a higher version number, ready to upload.

## Part 3: set up the app in Google Play Console

Before you can publish, Google also asks you to verify your identity and to confirm you have a real Android phone using the Play Console mobile app.

1. Go to [play.google.com/console](https://play.google.com/console) and click **Create app**.
   - App name: see the note on the name below.
   - Default language, **App** (not game, or **Game** if you prefer; puzzle games are fine either way), **Free**.
   - Tick the declarations and click **Create app**.
2. The **Dashboard** shows a list of setup tasks. Work through them. Suggested answers:
   - **Privacy policy**: `https://simplydunn.github.io/robot-s-path/privacy.html`
   - **App access**: All functionality is available without special access.
   - **Ads**: No ads.
   - **Content rating**: fill in the questionnaire; the category is likely "Puzzle" or "Game", answer No to violence and the rest. It will come out as suitable for everyone.
   - **Target audience**: choose 13 and over (simplest; choosing under 13 adds extra family rules).
   - **Data safety**: The app does **not** collect or share any user data. Photos are read on the device and never leave it. You still have to fill in the form and give the privacy policy link.
   - **Government apps, financial features, health**: No.
3. **Store listing** (under Grow, Store presence):
   - Short description (up to 80 characters), full description.
   - App icon 512 x 512: use `public/icon-512.png` from the repository.
   - Feature graphic 1024 x 500, and at least 2 phone screenshots. Take screenshots on your phone with the test app from Part 1.

### Note on the name

"Ricochet Robots" is the name of a published board game, and Google Play often rejects apps that use another product's name. The Android app is called **Robot's Path** for that reason. In your description you can say something like "a solver for robot-moving board puzzles". Do not use the board game's name, box art or photos of the real board in the listing, icon or screenshots. Take screenshots of the app's own drawn board.

## Part 4: testing, then release

New personal developer accounts must run a **closed test with at least 12 testers for 14 days in a row** before Google lets the app go public. Plan for this.

1. In Play Console, open **Test and release**, **Testing**, **Closed testing**, and create a track.
2. **Testers**: make an email list with at least 12 people (friends and family with Google accounts). Each one must open the opt-in link the console gives you and accept.
3. **Create new release**: when asked about app signing, choose **Use Google-generated key** (Play App Signing; this is the default). Upload `app-release.aab`. Give the release a short name and notes, then **Review** and **Start rollout**.
4. Keep the 12 testers opted in for 14 days. Ask them to open and use the app a few times; Google checks that testing really happened.
5. After 14 days, the Dashboard offers **Apply for production**. Answer the short questions about your testing. Once approved, create a production release using the same or a newer `.aab`.

Google's review of each release usually takes from a few hours to a few days.

## Updating the app later

1. Merge the change into `main` on GitHub.
2. Wait for the **Android app** run to finish, download **robots-path-release-aab** and unzip it.
3. In Play Console, create a new release on your track and upload the new `app-release.aab`.

## If something goes wrong

- **"Version code 1 has already been used"**: upload the `.aab` from a newer run.
- **The Android app run has no robots-path-release-aab**: a signing secret is missing or misspelled. Check the four names in Part 2c.
- **Forgot the key password or lost the `.jks` file**: in Play Console, **Test and release**, **App integrity**, request an upload key reset.

## Asking ChatGPT (or Claude) for help

If you get stuck, paste this into ChatGPT, followed by your question or the error you see:

> I am publishing my first Android app on Google Play from Windows, and I am not an experienced developer. The app is a React web app packed with Capacitor 8 (app id `io.github.simplydunn.robotspath`, targets Android API 36). GitHub Actions builds it: each run produces a debug APK, and when four repository secrets are set (ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_PASSWORD, ANDROID_KEY_ALIAS = upload), a signed release `.aab`. My upload key is `robots-path-upload.jks`, created with keytool, and I use Play App Signing. I have a new personal developer account, so I need a closed test with 12 testers for 14 days before production. The app collects no data; photos are read on the device only. My privacy policy is at https://simplydunn.github.io/robot-s-path/privacy.html. Please give me simple, step-by-step instructions using the Play Console website. My question is:
