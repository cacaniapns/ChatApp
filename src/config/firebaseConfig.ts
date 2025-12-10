import firebase from '@react-native-firebase/app';
import auth from '@react-native-firebase/auth';
import database from '@react-native-firebase/database';
import storage from '@react-native-firebase/storage';

// Firebase configuration dari Firebase Console
const firebaseConfig = {
  apiKey: 'AIzaSyBH1dIY0yMCwoxqg12Do8F55PJf96qDECI',
  authDomain: 'chatapp-a670f.firebaseapp.com',
  databaseURL: 'https://chatapp-a670f-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'chatapp-a670f',
  storageBucket: 'chatapp-a670f.firebasestorage.app',
  messagingSenderId: '121793978690',
  appId: '1:121793978690:web:3261e6e05e2e4f7eb268db',
};

// Initialize Firebase
let initPromise: Promise<void> | null = null;

export const initializeFirebaseApp = async (): Promise<void> => {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      // Try to get the default app - if it exists, Firebase is already initialized
      const app = firebase.app();
      console.log('✓ Firebase app already initialized');
      return;
    } catch (error) {
      console.log('Firebase initializing...');
    }

    // Wait for auth() to be accessible (triggers initialization)
    const maxAttempts = 25; // 25 * 200ms = 5 seconds
    let attempts = 0;

    return new Promise<void>((resolve) => {
      const tryInit = () => {
        try {
          // Accessing auth() should trigger Firebase initialization from native
          const authInstance = auth();
          console.log('✓ Firebase initialized successfully');
          
          // Suppress warnings
          try {
            authInstance.settings.appVerificationDisabledForTesting = true;
          } catch (e) {
            // Ignore
          }
          
          resolve();
        } catch (error) {
          attempts++;
          if (attempts < maxAttempts) {
            setTimeout(tryInit, 200);
          } else {
            console.warn('Firebase initialization timeout after 5 seconds, continuing anyway');
            resolve(); // Resolve anyway
          }
        }
      };

      tryInit();
    });
  })();

  return initPromise;
};

export { firebase, auth, database, storage, firebaseConfig };
export default firebase;