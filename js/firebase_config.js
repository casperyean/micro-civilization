// ==========================================
// Firebase 專案設定檔（GitHub Pages 真正 Google 登入＋雲端存檔）
// ==========================================
// 請至 Firebase Console (https://console.firebase.google.com/)：
// 1. 建立專案 → 專案設定 → 您的應用程式 → 新增「網頁應用程式 (</>)」
// 2. 將產生的 firebaseConfig 內容貼入下方對應欄位即可啟用！
//    （Firebase 的前端 apiKey / authDomain / projectId 本身就設計為公開值，
//     真正的資料保護是由 Firestore Security Rules 控制，可安全提交至 GitHub。）

window.FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};
