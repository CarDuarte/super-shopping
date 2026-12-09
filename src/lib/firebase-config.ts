/**
 * Firebase web config for the shared list. Leave empty to keep everything on this phone only.
 * See SETUP.md, step 2. These values identify the project; they are not secrets.
 */
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  appId: '',
};

/** Where the web version is served, used to build the invite link from inside the Android app. */
export const WEB_APP_URL = 'https://carduarte.github.io/super-shopping/';

export const APK_URL = 'https://github.com/CarDuarte/super-shopping/releases/latest';

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
