import { auth, db } from "../../firebase/firebase-config.js";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const sessionState = {
  user: null,
  role: "user",
  isAdmin: false,
  isActive: false,
  profile: null
};

export function getSessionState() {
  return sessionState;
}

export async function loginWithEmail(email, password) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function resetPassword(email) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function logoutUser() {
  return signOut(auth);
}

export function watchAuthState(onReady) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      sessionState.user = null;
      sessionState.role = "user";
      sessionState.isAdmin = false;
      sessionState.isActive = false;
      sessionState.profile = null;
      onReady(sessionState);
      return;
    }

    let claimAdmin = false;
    try {
      const tokenResult = await user.getIdTokenResult(false);
      claimAdmin =
        tokenResult.claims.admin === true || tokenResult.claims.role === "admin";
    } catch {
      claimAdmin = false;
    }

    const userRef = doc(db, "users", user.uid);
    let snap = await getDoc(userRef);

    if (!snap.exists()) {
      await setDoc(
        userRef,
        {
          uid: user.uid,
          email: user.email || "",
          displayName: user.displayName || user.email?.split("@")[0] || "User",
          role: "user",
          status: "pending",
          preferences: {
            lang: "ar",
            theme: "medical-cyan",
            mode: "dark",
            glassOpacity: 0.78,
            glassBlur: 14,
            shadowStrength: 0.16
          },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      snap = await getDoc(userRef);
    }

    const profile = snap.exists() ? { id: snap.id, ...snap.data() } : null;
    const isActive = profile?.status === "active" || claimAdmin;
    const isAdmin = claimAdmin || profile?.role === "admin";

    sessionState.user = user;
    sessionState.profile = profile;
    sessionState.isActive = Boolean(isActive);
    sessionState.isAdmin = Boolean(isAdmin);
    sessionState.role = isAdmin ? "admin" : "user";

    onReady(sessionState);
  });
}

export function applyRoleVisibility(root = document) {
  root.querySelectorAll("[data-admin-only]").forEach((el) => {
    el.classList.toggle("hidden", !sessionState.isAdmin);
  });
}
