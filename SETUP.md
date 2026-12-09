# Setup

The app builds and works on one phone with no setup at all. These three one-time steps turn on
the rest: updates that install over each other, the shared list, and the iPhone version.

## 1. Signing key (so updates install over the old version) — 2 minutes

Android only installs an update if it is signed with the same key as the app already on the
phone. The key was generated on your computer and is **not** in the repository.

1. Open `signing/github-secrets.txt` (in the project folder on your computer).
2. Go to **GitHub → super-shopping → Settings → Secrets and variables → Actions → New repository secret**.
3. Add the two secrets from that file: `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEYSTORE_BASE64`.
4. Run the build again: **Actions → Build APK → Run workflow**.

Back up the `signing/` folder somewhere private (a password manager works). If the key is lost,
the app has to be uninstalled before a build signed with a new key can be installed.

Until the secrets exist, each build is signed with a throwaway key: it installs on a phone that
doesn't have the app yet, but the next build won't install over it.

## 2. Shared list (Firebase) — about 10 minutes, free

The shared list uses a Firestore database in your own Firebase project. The free plan is plenty.
You can reuse the project you made for ReadQuest or create a new one.

1. Open <https://console.firebase.google.com> and pick or create a project.
2. **Build → Firestore Database**. Create it if the project has none (production mode).
3. On the **Rules** tab, add the `match /households/...` block from [`firestore.rules`](firestore.rules)
   inside the existing `match /databases/{database}/documents { ... }`, next to any rules already
   there, and **Publish**. (In a new project, replace everything with the file's contents.)
4. **Project settings (gear) → General → Your apps → Add app → Web** (`</>`). Name it `Súper Lista`.
   Hosting is not needed.
5. Firebase shows a `firebaseConfig` block. Copy `apiKey`, `authDomain`, `projectId` and `appId`
   into [`src/lib/firebase-config.ts`](src/lib/firebase-config.ts) and push. These values identify
   the project; they are not secrets.

After the next build, **Ajustes → Lista compartida → Crear lista compartida** shows a QR code and
a link to send. Whoever opens the link joins the same list.

How access works: each household gets a long random code, and anyone who has the invite link can
read and edit that household's list. Share the link only with family.

## 3. iPhone version (web) — 2 minutes

An iPhone can't install an APK, so it uses the same app as a web page added to the home screen.
The workflow publishes it with GitHub Pages, which is free for **public** repositories only.

1. Make the repository public (**Settings → General → Danger zone → Change visibility**), or
   use a GitHub plan that allows Pages on private repositories.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. **Actions → Publish web version → Run workflow**.

The web version lives at <https://carduarte.github.io/super-shopping/>. On the iPhone: open the
invite link in Safari → Share → **Add to Home Screen**.

If you'd rather keep the repository private, the web version can be hosted on Firebase Hosting
instead; that needs a different deploy step in `.github/workflows/web.yml`.

## Installing the APK

Every push to `main` publishes a release: <https://github.com/CarDuarte/super-shopping/releases/latest>.
Download `super-lista.apk` on the phone and open it. On a Galaxy phone, turn off **Auto Blocker**
(Settings → Security and privacy) while installing, and allow *Install unknown apps* when asked.
