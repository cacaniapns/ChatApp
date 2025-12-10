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
    User
} from "firebase/auth";

const firebaseConfig = {
    apiKey: "AIzaSyBN6g_IqLvACvDLwXZIEx9SgSKbaJdS9zc",
    authDomain: "chatapp-2d812.firebaseapp.com",
    projectId: "chatapp-2d812",
    storageBucket: "chatapp-2d812.firebasestorage.app",
    messagingSenderId: "321980226056",
    appId: "1:321980226056:web:3664d04647bcfc07b40fbd",
    measurementId: "G-KEHN9F3CRZ"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export const messagesCollection = collection(db, "messages") as CollectionReference<DocumentData>;

export {
  auth,
  db,
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  signInAnonymously,
  onAuthStateChanged,
};