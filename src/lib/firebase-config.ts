/**
 * Firebase web config for the shared list (the same Firebase project as ReadQuest).
 * These values identify the project; they are not secrets. Access is governed by firestore.rules.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyCX1WOrmuBbo6i9QTjIC7yLKYxtbDUWoV4',
  authDomain: 'readquest-b1969.firebaseapp.com',
  projectId: 'readquest-b1969',
  appId: '1:429451387611:web:b9cc1ab4dbdb76f11be2fe',
};

/** Where the web version is served, used to build the invite link from inside the Android app. */
export const WEB_APP_URL = 'https://carduarte.github.io/super-shopping/';

export const APK_URL = 'https://github.com/CarDuarte/super-shopping/releases/latest';

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
