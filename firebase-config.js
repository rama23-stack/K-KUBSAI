import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyB7lvvLA_1x0C-IExIdfIq-t5LVppKP0pc",
  authDomain: "k-kubsai.firebaseapp.com",
  databaseURL: "https://k-kubsai-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "k-kubsai",
  storageBucket: "k-kubsai.firebasestorage.app",
  messagingSenderId: "944840811210",
  appId: "1:944840811210:web:6d8ee7945bb4c7ff404a33"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

// Helper Global: Sinkronisasi status Login Admin di semua halaman
export function initGlobalAuth(onStatusChange) {
  const banner = document.getElementById("adminBanner");
  const emailLabel = document.getElementById("adminEmailLabel");
  const btnLogout = document.getElementById("btnLogoutGlobal");

  if (btnLogout) {
    btnLogout.addEventListener("click", async () => {
      await signOut(auth);
      window.location.href = "index.html";
    });
  }

  onAuthStateChanged(auth, (user) => {
    const isAdmin = !!user;
    if (banner) banner.classList.toggle("hidden", !isAdmin);
    if (emailLabel && isAdmin) emailLabel.textContent = user.email;

    document.querySelectorAll(".admin-only").forEach((el) => {
      el.classList.toggle("hidden", !isAdmin);
    });
    document.querySelectorAll(".guest-only").forEach((el) => {
      el.classList.toggle("hidden", isAdmin);
    });

    if (onStatusChange) onStatusChange(isAdmin, user);
  });
}