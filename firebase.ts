import { initializeApp } from "firebase/app";
import {
    getFirestore,
    collection,
    addDoc,
    serverTimestamp,
    query,
    orderBy,
    onSnapshot,
    CollectionReference,
    DocumentData,
} from "firebase/firestore";

import {
    getAuth,
    signInAnonymously,
    onAuthStateChanged,
} from "firebase/auth";

const firebaseConfig = {
    apiKey: “API_KEY",
    authDomain: “AUTH_DOMAIN",
    projectId: “PROJECT_ID",
    storageBucket: “STORAGE_BUCKET",
    messagingSenderId: “SENDER_ID",
    appId: “APP_ID"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
}