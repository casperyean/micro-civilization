// ==========================================
// Firebase Authentication (Google 登入) + Firestore 雲端存檔模組
// 按需動態載入官方 Firebase Compat SDK，未設定時完全不載入外部腳本
// ==========================================

window.FirebaseClient = {
  _readyPromise: null,
  _auth: null,
  _db: null,
  _currentUser: null,

  isConfigured() {
    const cfg = window.FIREBASE_CONFIG;
    return !!(cfg && cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
  },

  _loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`無法載入 Firebase SDK：${src}`));
      document.head.appendChild(s);
    });
  },

  async init(onAuthChange) {
    if (!this.isConfigured()) return false;
    if (window.location.protocol === 'file:') return false;

    if (!this._readyPromise) {
      const base = 'https://www.gstatic.com/firebasejs/10.14.1';
      this._readyPromise = (async () => {
        await this._loadScript(`${base}/firebase-app-compat.js`);
        await this._loadScript(`${base}/firebase-auth-compat.js`);
        await this._loadScript(`${base}/firebase-firestore-compat.js`);

        if (!window.firebase.apps.length) {
          window.firebase.initializeApp(window.FIREBASE_CONFIG);
        }
        this._auth = window.firebase.auth();
        this._db = window.firebase.firestore();

        // 若前一次使用 redirect 登入，處理回傳結果
        this._auth.getRedirectResult().catch(() => {});

        this._auth.onAuthStateChanged((user) => {
          this._currentUser = user || null;
          if (typeof onAuthChange === 'function') {
            onAuthChange(this._currentUser);
          }
        });
        return true;
      })();
    }
    return this._readyPromise;
  },

  async signInWithGoogle() {
    await this.init();
    if (!this._auth) throw new Error('Firebase 尚未初始化，請先於 js/firebase_config.js 填入設定。');
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const result = await this._auth.signInWithPopup(provider);
      return result.user;
    } catch (err) {
      // 手機瀏覽器或彈窗被封鎖時，改用同頁跳轉登入
      if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
        await this._auth.signInWithRedirect(provider);
        return null;
      }
      throw err;
    }
  },

  async signOut() {
    if (this._auth) {
      await this._auth.signOut();
    }
    this._currentUser = null;
  },

  async listSaves(uid) {
    if (!this._db || !uid) return [];
    const snap = await this._db
      .collection('users')
      .doc(uid)
      .collection('saves')
      .orderBy('updatedAtMs', 'desc')
      .limit(20)
      .get();

    return snap.docs.map(doc => {
      const d = doc.data();
      return {
        id: doc.id,
        slot_name: d.slot_name || '雲端存檔',
        civ_icon: d.civ_icon || '🏛️',
        civ_name: d.civ_name || '未知文明',
        player_name: d.player_name || '開國君主',
        turn: d.turn || 1,
        year_str: d.year_str || '',
        cities_count: d.cities_count || 0,
        size_bytes: d.size_bytes || 0,
        updated_at: d.updated_at || ''
      };
    });
  },

  async saveGame(uid, slotName, summary, payload) {
    if (!this._db || !uid) throw new Error('尚未登入雲端帳號');
    const payloadJson = JSON.stringify(payload);
    const sizeBytes = new Blob([payloadJson]).size;
    // Firestore 單一文件上限為 1 MiB (~1,048,576 bytes)
    if (sizeBytes > 950 * 1024) {
      throw new Error(`存檔大小 (${Math.round(sizeBytes / 1024)} KB) 超過 Firestore 單檔上限，請改用較小地圖或本機存檔。`);
    }

    const slotId = 'slot_' + slotName.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_').slice(0, 32);
    const nowStr = new Date().toLocaleString('zh-TW', { hour12: false });

    await this._db
      .collection('users')
      .doc(uid)
      .collection('saves')
      .doc(slotId)
      .set({
        slot_name: slotName,
        civ_icon: summary?.civIcon || '🏛️',
        civ_name: summary?.civName || '未知文明',
        player_name: summary?.playerName || '開國君主',
        turn: summary?.turn || 1,
        year_str: summary?.year || '',
        cities_count: summary?.cities || 0,
        size_bytes: sizeBytes,
        updated_at: nowStr,
        updatedAtMs: Date.now(),
        payloadJson
      });
    return slotId;
  },

  async loadSave(uid, slotId) {
    if (!this._db || !uid) throw new Error('尚未登入雲端帳號');
    const doc = await this._db
      .collection('users')
      .doc(uid)
      .collection('saves')
      .doc(slotId)
      .get();
    if (!doc.exists) throw new Error('找不到該雲端存檔');
    const data = doc.data();
    return {
      slot_name: data.slot_name || '雲端存檔',
      payload: JSON.parse(data.payloadJson)
    };
  },

  async deleteSave(uid, slotId) {
    if (!this._db || !uid) return;
    await this._db
      .collection('users')
      .doc(uid)
      .collection('saves')
      .doc(slotId)
      .delete();
  }
};
