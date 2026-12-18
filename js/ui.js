// ==========================================
// 微文明：帝國崛起 — 完整 UI 與主選單控制器
// ==========================================

class GameUI {
  constructor() {
    this.game = new GameEngine();
    this.canvas = document.getElementById('map-canvas');
    this.minimap = document.getElementById('minimap-canvas');
    this.renderer = new MapRenderer(this.canvas, this.minimap, this.game);

    // 帳號系統：支援 Firebase 雲端 Google 登入 / 本機 SQLite / 瀏覽器離線模式
    this.cloudOnline = false;
    this.cloudUser = null;
    this.cloudSaves = [];
    this.serverOnline = false;
    this.authToken = localStorage.getItem('mini_civ_token') || null;
    this.currentAccount = this.loadAccount();
    this.serverSaves = [];

    // 開局設定暫存
    this.setupDraft = {
      playerName: this.currentAccount ? this.currentAccount.name : '開國君主',
      civId: 'china',
      mapSize: 'medium',
      difficulty: 'normal',
      gameSpeed: 'standard'
    };

    this.selectedUnitId = null;
    this.selectedCityId = null;
    this.selectedTile = null;
    this.buyTileMode = false;

    this.isDragging = false;
    this.dragMoved = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.camStartX = 0;
    this.camStartY = 0;
    this.keysDown = new Set();

    this.bindEvents();
    this.renderTitleScreen();
    this.initBackendConnection();
    this.initFirebaseConnection();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  // ------------------------------------------
  // 本機 SQLite 資料庫 API 連線與多槽位存檔管理
  // ------------------------------------------
  async apiFetch(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.authToken) headers['Authorization'] = `Bearer ${this.authToken}`;
    const resp = await fetch(path, { ...options, headers });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
    return data;
  }

  async initBackendConnection() {
    if (window.location.protocol === 'file:') return;
    try {
      const h = await this.apiFetch('/api/health');
      if (h.ok) {
        this.serverOnline = true;
        if (this.authToken) {
          try {
            const me = await this.apiFetch('/api/auth/me');
            this.currentAccount = { id: String(me.user.id), provider: me.user.provider, handle: me.user.handle, name: me.user.display_name };
            this.setupDraft.playerName = me.user.display_name;
            await this.refreshServerSaves();
          } catch {
            this.authToken = null;
            localStorage.removeItem('mini_civ_token');
          }
        }
        this.renderTitleScreen();
      }
    } catch {
      this.serverOnline = false;
    }
  }

  async refreshServerSaves() {
    if (!this.serverOnline || !this.authToken) { this.serverSaves = []; return; }
    try {
      const res = await this.apiFetch('/api/saves');
      this.serverSaves = res.saves || [];
    } catch { this.serverSaves = []; }
  }

  async initFirebaseConnection() {
    if (!window.FirebaseClient || !window.FirebaseClient.isConfigured()) return;
    try {
      const ok = await window.FirebaseClient.init(async (user) => {
        this.cloudOnline = true;
        this.cloudUser = user || null;
        if (user) {
          this.currentAccount = {
            id: user.uid,
            provider: 'google',
            handle: user.email || user.uid,
            name: user.displayName || (user.email ? user.email.split('@')[0] : 'Google 領袖'),
            photoURL: user.photoURL || '',
            isCloud: true
          };
          this.setupDraft.playerName = this.currentAccount.name;
          await this.refreshCloudSaves();
        } else {
          this.cloudSaves = [];
          if (this.currentAccount && this.currentAccount.isCloud) {
            this.currentAccount = null;
          }
        }
        if (!document.getElementById('title-screen').classList.contains('hidden')) {
          this.renderTitleScreen();
        } else {
          this.renderAuthBar();
        }
      });
      if (ok) {
        this.cloudOnline = true;
        if (!document.getElementById('title-screen').classList.contains('hidden')) {
          this.renderTitleScreen();
        }
      }
    } catch (err) {
      console.warn('Firebase 初始化失敗：', err);
    }
  }

  async refreshCloudSaves() {
    if (!this.cloudUser || !window.FirebaseClient) { this.cloudSaves = []; return; }
    try {
      this.cloudSaves = await window.FirebaseClient.listSaves(this.cloudUser.uid);
    } catch (err) {
      console.warn('讀取雲端存檔清單失敗：', err);
      this.cloudSaves = [];
    }
  }

  async openSavesModal(mode = 'manage') {
    const useCloud = !!(this.cloudUser && window.FirebaseClient);
    const useServer = !useCloud && !!(this.serverOnline && this.authToken);

    if (!useCloud && !useServer) {
      if (mode === 'save') {
        this.game.saveToStorage(this.currentAccount ? this.currentAccount.id : null);
        this.game.addLog('💾 遊戲進度已儲存至瀏覽器！', 'good');
        this.renderLog();
      } else {
        this.loadSavedGameAndEnter();
      }
      return;
    }

    if (useCloud) await this.refreshCloudSaves();
    else await this.refreshServerSaves();

    const saves = useCloud ? this.cloudSaves : this.serverSaves;
    const modal = document.getElementById('saves-modal');
    const inGame = document.getElementById('title-screen').classList.contains('hidden');
    document.getElementById('saves-modal-title').textContent = useCloud
      ? (mode === 'save' ? '☁️ 儲存至 Google 雲端存檔 (Firestore)' : '☁️ Google 雲端存檔管理')
      : (mode === 'save' ? '💾 儲存至本機 SQLite 資料庫' : '📂 本機 SQLite 存檔槽位管理');

    const saveFormHtml = inGame ? `
      <div style="display:flex;gap:8px;margin-bottom:14px;">
        <input type="text" id="input-save-slot" value="存檔_${this.game.turn}回合" maxlength="24"
          style="flex:1;padding:8px 11px;border-radius:8px;border:1px solid rgba(148,163,184,0.4);background:#1e293b;color:#fff;font-family:inherit;" />
        <button class="top-btn primary" id="btn-do-db-save">${useCloud ? '☁️ 上傳雲端存檔' : '💾 寫入資料庫'}</button>
      </div>` : '';

    const listHtml = saves.length > 0
      ? saves.map(s => `
          <div class="official-row">
            <div>
              <div style="font-weight:700;color:#fde68a;">${s.civ_icon} ${s.slot_name} <span style="font-size:11px;color:#94a3b8;">(${s.civ_name} ・ ${s.player_name})</span></div>
              <div style="font-size:11.5px;color:#cbd5e1;">第 ${s.turn} 回合 (${s.year_str}) ・ ${s.cities_count} 座城 ・ ${Math.round((s.size_bytes || 0) / 1024)} KB ・ ${s.updated_at}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="top-btn primary" data-db-load="${s.id}">讀取</button>
              <button class="top-btn danger" data-db-del="${s.id}">刪除</button>
            </div>
          </div>`).join('')
      : `<div style="color:#94a3b8;padding:12px 0;">此帳號在${useCloud ? '雲端' : ' SQLite 資料庫'}尚無任何存檔。</div>`;

    const body = document.getElementById('saves-modal-body');
    body.innerHTML = `${saveFormHtml}<div class="prod-section-title" style="margin-top:0;">${useCloud ? '☁️ 雲端存檔列表' : '🗄️ 資料庫存檔列表'}（共 ${saves.length} 筆）</div>${listHtml}`;

    const doSaveBtn = document.getElementById('btn-do-db-save');
    if (doSaveBtn) {
      doSaveBtn.onclick = async () => {
        const slotName = document.getElementById('input-save-slot').value.trim() || '快速存檔';
        doSaveBtn.disabled = true;
        try {
          const payload = this.game.exportSaveData();
          if (useCloud) {
            await window.FirebaseClient.saveGame(this.cloudUser.uid, slotName, payload.summary, payload);
            this.game.addLog(`☁️ 已上傳 Google 雲端存檔：【${slotName}】！`, 'good');
          } else {
            await this.apiFetch('/api/saves', { method: 'POST', body: JSON.stringify({ slotName, summary: payload.summary, payload }) });
            this.game.addLog(`💾 已寫入 SQLite 資料庫存檔：【${slotName}】！`, 'good');
          }
          this.renderLog();
          await this.openSavesModal(mode);
        } catch (err) {
          alert('存檔失敗：' + err.message);
          doSaveBtn.disabled = false;
        }
      };
    }

    body.querySelectorAll('[data-db-load]').forEach(btn => {
      btn.onclick = async () => {
        try {
          await BuildingLoader.ensureLoaded();
          const saveObj = useCloud
            ? await window.FirebaseClient.loadSave(this.cloudUser.uid, btn.dataset.dbLoad)
            : (await this.apiFetch(`/api/saves/${btn.dataset.dbLoad}`)).save;
          if (this.game.importSaveData(saveObj.payload)) {
            modal.classList.add('hidden');
            document.getElementById('title-screen').classList.add('hidden');
            document.getElementById('setup-screen').classList.add('hidden');
            this.clearSelection();
            this.game.addLog(`📂 已從${useCloud ? ' Google 雲端' : ' SQLite 資料庫'}載入存檔【${saveObj.slot_name}】！`, 'good');
            this.refreshAllUI();
            this.centerOnPlayer();
            window.AudioManager?.syncWithGame(this.game);
            this.refreshAudioUI();
          }
        } catch (err) { alert('讀取失敗：' + err.message); }
      };
    });

    body.querySelectorAll('[data-db-del]').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm(`確定要從${useCloud ? '雲端' : ' SQLite 資料庫'}永久刪除此存檔？`)) return;
        if (useCloud) await window.FirebaseClient.deleteSave(this.cloudUser.uid, btn.dataset.dbDel);
        else await this.apiFetch(`/api/saves/${btn.dataset.dbDel}`, { method: 'DELETE' });
        await this.openSavesModal(mode);
        if (!document.getElementById('title-screen').classList.contains('hidden')) this.renderTitleScreen();
      };
    });

    modal.classList.remove('hidden');
  }

  // ------------------------------------------
  // 帳號登入（Google / 微信 / 訪客獨立存檔）與主選單
  // ------------------------------------------
  loadAccount() {
    try { return JSON.parse(localStorage.getItem('mini_civ_account') || 'null'); } catch { return null; }
  }

  saveAccount(acc) {
    this.currentAccount = acc;
    if (acc) {
      localStorage.setItem('mini_civ_account', JSON.stringify(acc));
      this.setupDraft.playerName = acc.name;
    } else {
      localStorage.removeItem('mini_civ_account');
    }
    this.renderTitleScreen();
  }

  renderAuthBar() {
    const bar = document.getElementById('auth-bar');
    const fbConfigured = !!(window.FirebaseClient && window.FirebaseClient.isConfigured());
    const dbBadge = this.cloudOnline || fbConfigured
      ? '<span style="color:#60a5fa;font-size:11px;font-weight:700;">☁️ Firebase Google 雲端登入已啟用</span>'
      : this.serverOnline
        ? '<span style="color:#4ade80;font-size:11px;font-weight:700;">🟢 本機 SQLite 資料庫已連線</span>'
        : '<span style="color:#94a3b8;font-size:11px;">⚪ 離線瀏覽器模式（設定 Firebase 可啟用 Google 雲端登入）</span>';

    if (this.currentAccount) {
      const p = this.currentAccount.provider;
      const bg = p === 'google' ? '#2563eb' : p === 'wechat' ? '#07c160' : '#d97706';
      const tag = this.currentAccount.isCloud ? 'Google 雲端帳號' : (p === 'google' ? 'Google 帳號' : p === 'wechat' ? '微信帳號' : '本機帳號');
      const avatarHtml = this.currentAccount.photoURL
        ? `<img src="${this.currentAccount.photoURL}" alt="" style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:1px solid rgba(255,255,255,0.35);" referrerpolicy="no-referrer" />`
        : `<div class="auth-avatar" style="background:${bg}">${this.currentAccount.name.slice(0, 1)}</div>`;
      bar.innerHTML = `
        <div style="margin-bottom:6px;text-align:right;">${dbBadge}</div>
        <div class="auth-logged-in">
          <div class="auth-user-pill">
            ${avatarHtml}
            <div>
              <div style="font-weight:700;color:#f8fafc;">${this.currentAccount.name}</div>
              <div style="font-size:11px;color:#94a3b8;">${tag} (${this.currentAccount.handle}) ・ ${this.currentAccount.isCloud ? '雲端存檔已同步' : '專屬存檔已啟用'}</div>
            </div>
          </div>
          <button class="top-btn" id="btn-auth-logout">登出</button>
        </div>
      `;
      document.getElementById('btn-auth-logout').onclick = async () => {
        if (this.cloudUser && window.FirebaseClient) {
          try { await window.FirebaseClient.signOut(); } catch {}
          this.cloudUser = null;
          this.cloudSaves = [];
        }
        if (this.serverOnline && this.authToken) {
          try { await this.apiFetch('/api/auth/logout', { method: 'POST' }); } catch {}
        }
        this.authToken = null;
        this.serverSaves = [];
        localStorage.removeItem('mini_civ_token');
        this.saveAccount(null);
      };
    } else {
      bar.innerHTML = `
        <div style="margin-bottom:8px;">${dbBadge}</div>
        <div class="auth-btn-row">
          ${this.serverOnline ? '<button class="oauth-btn" id="btn-login-local" style="background:#b45309;color:#fff;flex:1 1 100%;">🔑 本機帳號登入 / 註冊 (SQLite)</button>' : ''}
          <button class="oauth-btn google" id="btn-login-google">🔵 Google 帳號登入${fbConfigured ? '（雲端同步）' : ''}</button>
          <button class="oauth-btn wechat" id="btn-login-wechat">💬 微信帳號登入</button>
        </div>
      `;
      const localBtn = document.getElementById('btn-login-local');
      if (localBtn) localBtn.onclick = () => this.openAuthModal('local');
      document.getElementById('btn-login-google').onclick = async () => {
        if (fbConfigured) {
          const btn = document.getElementById('btn-login-google');
          btn.disabled = true;
          btn.textContent = '⏳ 正在開啟 Google 登入...';
          try {
            await window.FirebaseClient.signInWithGoogle();
          } catch (err) {
            if (err?.code !== 'auth/popup-closed-by-user') {
              alert('Google 登入失敗：' + (err?.message || err));
            }
            this.renderAuthBar();
          }
        } else {
          this.openAuthModal('google');
        }
      };
      document.getElementById('btn-login-wechat').onclick = () => this.openAuthModal('wechat');
    }
  }

  openAuthModal(provider) {
    const isLocal = provider === 'local';
    const isGoogle = provider === 'google';
    document.getElementById('auth-modal-title').textContent = isLocal ? '🔑 本機 SQLite 帳號登入 / 註冊' : isGoogle ? '🔵 使用 Google 帳號登入' : '💬 使用微信帳號登入';
    const body = document.getElementById('auth-modal-body');

    if (isLocal) {
      body.innerHTML = `
        <div class="form-group"><label>帳號名稱（至少 3 字元）</label><input type="text" id="auth-input-handle" placeholder="例如：player01" /></div>
        <div class="form-group"><label>密碼（至少 4 字元，SQLite scrypt 加密儲存）</label><input type="password" id="auth-input-pw" placeholder="請輸入密碼" style="width:100%;padding:10px 13px;border-radius:9px;border:1px solid rgba(148,163,184,0.4);background:rgba(30,41,59,0.9);color:#fff;font-size:15px;" /></div>
        <div class="form-group"><label>領袖暱稱（註冊新帳號時使用）</label><input type="text" id="auth-input-name" placeholder="例如：帝國統帥" maxlength="16" /></div>
        <div style="display:flex;gap:8px;">
          <button class="hero-btn primary" id="btn-db-login" style="flex:1;padding:10px;font-size:15px;">登入帳號</button>
          <button class="hero-btn secondary" id="btn-db-reg" style="flex:1;padding:10px;font-size:15px;">註冊新帳號</button>
        </div>
      `;
      const submitLocal = async (endpoint) => {
        const handle = document.getElementById('auth-input-handle').value.trim();
        const password = document.getElementById('auth-input-pw').value;
        const displayName = document.getElementById('auth-input-name').value.trim() || handle;
        try {
          const res = await this.apiFetch(endpoint, { method: 'POST', body: JSON.stringify({ handle, password, displayName }) });
          this.authToken = res.token;
          localStorage.setItem('mini_civ_token', res.token);
          await this.refreshServerSaves();
          this.saveAccount({ id: String(res.user.id), provider: 'local', handle: res.user.handle, name: res.user.display_name });
          document.getElementById('auth-modal').classList.add('hidden');
        } catch (err) { alert(err.message); }
      };
      document.getElementById('btn-db-login').onclick = () => submitLocal('/api/auth/login');
      document.getElementById('btn-db-reg').onclick = () => submitLocal('/api/auth/register');
    } else {
      body.innerHTML = `
        <div style="font-size:12.5px;color:#cbd5e1;background:rgba(30,41,59,0.75);padding:10px 12px;border-radius:8px;margin-bottom:12px;line-height:1.5;">
          💡 ${this.serverOnline ? '已連線至本機 SQLite 資料庫！登入後將自動綁定資料庫專屬帳號與多槽位存檔。' : '本機離線帳號模式：輸入後將為此帳號建立專屬瀏覽器存檔。'}
        </div>
        <div class="form-group"><label>${isGoogle ? 'Google 電子郵件 (Gmail)' : '微信號 / 微信帳號'}</label><input type="text" id="auth-input-handle" placeholder="${isGoogle ? 'example@gmail.com' : 'wxid_xxxxxx'}" /></div>
        <div class="form-group"><label>遊戲內領袖顯示名稱</label><input type="text" id="auth-input-name" placeholder="例如：帝國統帥" maxlength="16" /></div>
        <button class="hero-btn primary" id="btn-confirm-auth" style="width:100%;padding:11px;">確認登入</button>
      `;
      document.getElementById('btn-confirm-auth').onclick = async () => {
        const handle = document.getElementById('auth-input-handle').value.trim() || (isGoogle ? 'player@gmail.com' : 'wechat_user');
        const name = document.getElementById('auth-input-name').value.trim() || handle.split('@')[0];
        if (this.serverOnline) {
          try {
            const res = await this.apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ provider, handle, displayName: name }) });
            this.authToken = res.token;
            localStorage.setItem('mini_civ_token', res.token);
            await this.refreshServerSaves();
            this.saveAccount({ id: String(res.user.id), provider, handle: res.user.handle, name: res.user.display_name });
            document.getElementById('auth-modal').classList.add('hidden');
            return;
          } catch (err) { alert(err.message); return; }
        }
        const accId = `${provider}_${handle.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
        this.saveAccount({ id: accId, provider, handle, name });
        document.getElementById('auth-modal').classList.add('hidden');
      };
    }
    document.getElementById('auth-modal').classList.remove('hidden');
  }

  renderTitleScreen() {
    document.getElementById('title-screen').classList.remove('hidden');
    document.getElementById('setup-screen').classList.add('hidden');
    this.renderAuthBar();

    const loadBtn = document.getElementById('btn-title-load');
    const infoBox = document.getElementById('title-save-info');

    if (this.cloudUser) {
      if (this.cloudSaves.length > 0) {
        const latest = this.cloudSaves[0];
        loadBtn.disabled = false;
        infoBox.innerHTML = `<strong>☁️ Google 雲端存檔（共 ${this.cloudSaves.length} 筆）：</strong><br/>最新：${latest.civ_icon} ${latest.slot_name}（${latest.civ_name}）・ 第 ${latest.turn} 回合（${latest.year_str}）`;
      } else {
        loadBtn.disabled = true;
        infoBox.textContent = '此 Google 帳號尚無雲端存檔，開始遊戲後點擊頂部「💾 存檔」即可同步至雲端！';
      }
      return;
    }

    if (this.serverOnline && this.authToken) {
      if (this.serverSaves.length > 0) {
        const latest = this.serverSaves[0];
        loadBtn.disabled = false;
        infoBox.innerHTML = `<strong>🗄️ SQLite 資料庫存檔（共 ${this.serverSaves.length} 筆）：</strong><br/>最新：${latest.civ_icon} ${latest.slot_name}（${latest.civ_name}）・ 第 ${latest.turn} 回合（${latest.year_str}）`;
      } else {
        loadBtn.disabled = true;
        infoBox.textContent = '此帳號在 SQLite 資料庫尚無存檔記錄，請點擊「開始新遊戲」！';
      }
      return;
    }

    const accId = this.currentAccount ? this.currentAccount.id : null;
    const saveInfo = GameEngine.getSaveSummary(accId);
    if (saveInfo) {
      loadBtn.disabled = false;
      infoBox.innerHTML = `<strong>最近存檔：</strong>${saveInfo.civIcon || '🏛️'} ${saveInfo.playerName}（${saveInfo.civName}）・ 第 ${saveInfo.turn} 回合（${saveInfo.year}）・ ${saveInfo.cities} 座城市<br/><span style="font-size:11px;color:#64748b">儲存時間：${saveInfo.savedAt}</span>`;
    } else {
      loadBtn.disabled = true;
      infoBox.textContent = '目前帳號尚無存檔記錄，請點擊「開始新遊戲」開啟您的帝國征程！';
    }
  }

  async openSetupScreen() {
    await BuildingLoader.ensureLoaded();
    document.getElementById('title-screen').classList.add('hidden');
    document.getElementById('setup-screen').classList.remove('hidden');
    document.getElementById('input-player-name').value = this.setupDraft.playerName;

    this.renderSetupPills('opt-map-size', Object.values(GAME_DATA.MAP_SIZES), 'mapSize');
    this.renderSetupPills('opt-difficulty', Object.values(GAME_DATA.DIFFICULTIES), 'difficulty');
    this.renderSetupPills('opt-game-speed', Object.values(GAME_DATA.GAME_SPEEDS), 'gameSpeed');
    this.renderCivSelector();
  }

  renderSetupPills(containerId, items, draftKey) {
    const el = document.getElementById(containerId);
    el.innerHTML = '';
    for (const item of items) {
      const btn = document.createElement('div');
      btn.className = `opt-pill ${this.setupDraft[draftKey] === item.id ? 'active' : ''}`;
      btn.innerHTML = `<div class="opt-pill-title">${item.name}</div><div class="opt-pill-desc">${item.desc}</div>`;
      btn.onclick = () => {
        this.setupDraft[draftKey] = item.id;
        this.renderSetupPills(containerId, items, draftKey);
      };
      el.appendChild(btn);
    }
  }

  renderCivSelector() {
    const grid = document.getElementById('opt-civ-list');
    grid.innerHTML = '';
    for (const civ of GAME_DATA.CIVS) {
      const card = document.createElement('div');
      card.className = `civ-option-card ${this.setupDraft.civId === civ.id ? 'active' : ''}`;
      card.style.borderColor = this.setupDraft.civId === civ.id ? civ.borderColor : '';
      card.innerHTML = `<div class="civ-option-icon">${civ.icon}</div><div class="civ-option-name">${civ.name}</div>`;
      card.onclick = () => {
        this.setupDraft.civId = civ.id;
        this.renderCivSelector();
      };
      grid.appendChild(card);
    }

    const selCiv = GAME_DATA.CIVS.find(c => c.id === this.setupDraft.civId) || GAME_DATA.CIVS[0];
    const uu = GAME_DATA.UNITS[selCiv.uniqueUnitId];
    const ub = GAME_DATA.BUILDINGS[selCiv.uniqueBuildingId];
    const detail = document.getElementById('setup-civ-detail');
    detail.innerHTML = `
      <div class="civ-detail-title">
        <span>${selCiv.icon} ${selCiv.name}</span>
        <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${selCiv.color}"></span>
      </div>
      <div class="civ-detail-summary">${selCiv.summary}</div>
      <div class="civ-detail-box">
        <strong>✨ 文明優勢 — ${selCiv.bonusTitle}</strong><br/>
        ${selCiv.bonusDesc}
      </div>
      <div class="civ-detail-box uu">
        <strong>⚔️ 特殊兵種 — ${uu.icon} ${uu.name}</strong>
        （近戰 ${uu.strength}${uu.ranged ? ` / 遠程 ${uu.ranged} / 射程 ${uu.range}` : ''} / 移動 ${uu.move}）<br/>
        ${uu.desc}
      </div>
      ${ub ? `<div class="civ-detail-box" style="border-left-color:#4ade80;">
        <strong style="color:#86efac;">🏛️ 特色建築（每城可建）— ${ub.icon} ${ub.name}</strong><br/>
        ${ub.desc}
      </div>` : ''}
    `;
  }

  async launchNewGameFromSetup() {
    await BuildingLoader.ensureLoaded();
    this.setupDraft.playerName = document.getElementById('input-player-name').value.trim() || '開國君主';
    document.getElementById('setup-screen').classList.add('hidden');
    document.getElementById('title-screen').classList.add('hidden');

    this.game.newGame(this.setupDraft);
    this.clearSelection();
    const settler = this.game.units.find(u => u.civId === 'player' && u.typeId === 'settler');
    if (settler) {
      this.renderer.centerOnTile(settler.col, settler.row);
      this.selectUnit(settler);
    }
    this.refreshAllUI();
    window.AudioManager?.syncWithGame(this.game);
    this.refreshAudioUI();
  }

  async loadSavedGameAndEnter() {
    await BuildingLoader.ensureLoaded();
    const accId = this.currentAccount ? this.currentAccount.id : null;
    if (this.game.loadFromStorage(accId)) {
      document.getElementById('title-screen').classList.add('hidden');
      document.getElementById('setup-screen').classList.add('hidden');
      this.clearSelection();
      this.game.addLog('📂 已成功讀取存檔，歡迎回到您的帝國！', 'good');
      this.refreshAllUI();
      this.centerOnPlayer();
      window.AudioManager?.syncWithGame(this.game);
      this.refreshAudioUI();
    } else {
      alert('尚未找到任何存檔記錄！');
    }
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    if (document.getElementById('title-screen').classList.contains('hidden') &&
        document.getElementById('setup-screen').classList.contains('hidden')) {
      const panSpeed = (460 / this.renderer.zoom) * dt;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) this.renderer.camY -= panSpeed;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) this.renderer.camY += panSpeed;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) this.renderer.camX -= panSpeed;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) this.renderer.camX += panSpeed;
    }

    this.renderer.render(dt);
    requestAnimationFrame((t) => this.loop(t));
  }

  // ------------------------------------------
  // 事件綁定
  // ------------------------------------------
  bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());

    // 主選單與設定按鈕
    document.getElementById('btn-title-new').addEventListener('click', () => this.openSetupScreen());
    document.getElementById('btn-title-load').addEventListener('click', () => this.openSavesModal('load'));
    document.getElementById('btn-setup-back').addEventListener('click', () => this.renderTitleScreen());
    document.getElementById('btn-start-match').addEventListener('click', () => this.launchNewGameFromSetup());

    // 地圖滑鼠事件
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.isDragging = true;
        this.dragMoved = false;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.camStartX = this.renderer.camX;
        this.camStartY = this.renderer.camY;
      }
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;

      if (this.isDragging) {
        const dx = e.clientX - this.dragStartX, dy = e.clientY - this.dragStartY;
        if (Math.hypot(dx, dy) > 5) this.dragMoved = true;
        this.renderer.camX = this.camStartX - dx / this.renderer.zoom;
        this.renderer.camY = this.camStartY - dy / this.renderer.zoom;
        return;
      }

      if (e.target === this.canvas) {
        const tilePos = this.renderer.screenToTile(sx, sy);
        this.renderer.hoverTile = tilePos;
        this.updateTooltip(tilePos, e.clientX, e.clientY);
      } else {
        this.renderer.hoverTile = null;
        document.getElementById('tile-tooltip').classList.add('hidden');
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.isDragging) {
        this.isDragging = false;
        if (!this.dragMoved && e.target === this.canvas) {
          const rect = this.canvas.getBoundingClientRect();
          const tilePos = this.renderer.screenToTile(e.clientX - rect.left, e.clientY - rect.top);
          if (tilePos) this.handleLeftClick(tilePos.col, tilePos.row);
        }
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const tilePos = this.renderer.screenToTile(e.clientX - rect.left, e.clientY - rect.top);
      if (tilePos) this.handleRightClick(tilePos.col, tilePos.row);
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.renderer.zoom = Math.max(0.55, Math.min(1.8, this.renderer.zoom * factor));
    }, { passive: false });

    this.minimap.addEventListener('mousedown', (e) => {
      const rect = this.minimap.getBoundingClientRect();
      const col = Math.floor(((e.clientX - rect.left) / rect.width) * this.game.width);
      const row = Math.floor(((e.clientY - rect.top) / rect.height) * this.game.height);
      this.renderer.centerOnTile(Math.max(0, Math.min(this.game.width - 1, col)), Math.max(0, Math.min(this.game.height - 1, row)));
    });

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      this.keysDown.add(e.code);
      if (!document.getElementById('title-screen').classList.contains('hidden') ||
          !document.getElementById('setup-screen').classList.contains('hidden')) return;

      if (e.code === 'Tab') { e.preventDefault(); this.selectNextActiveUnit(); }
      else if (e.code === 'Enter' || e.code === 'Space') {
        if (document.querySelector('.modal:not(.hidden)')) return;
        e.preventDefault();
        this.handleEndTurn();
      } else if (e.code === 'KeyT') this.openTechModal();
      else if (e.code === 'Escape') { this.buyTileMode = false; this.closeAllModals(); this.syncRendererSelection(); }
    });
    window.addEventListener('keyup', (e) => this.keysDown.delete(e.code));

    // 頂部功能按鈕
    document.getElementById('btn-open-tech').addEventListener('click', () => this.openTechModal());
    document.getElementById('btn-tech-bar').addEventListener('click', () => this.openTechModal());
    document.getElementById('btn-open-nation').addEventListener('click', () => this.openNationModal());
    document.getElementById('btn-cities-bar').addEventListener('click', () => this.openNationModal());
    document.getElementById('btn-open-policies').addEventListener('click', () => this.openPoliciesModal());
    document.getElementById('btn-open-officials').addEventListener('click', () => this.openOfficialsModal());
    document.getElementById('btn-open-trade').addEventListener('click', () => this.openTradeModal());
    document.getElementById('btn-open-society').addEventListener('click', () => this.openSocietyModal());
    document.getElementById('btn-society-bar').addEventListener('click', () => this.openSocietyModal());
    document.getElementById('btn-next-unit').addEventListener('click', () => this.selectNextActiveUnit());
    document.getElementById('btn-end-turn').addEventListener('click', () => this.handleEndTurn());
    document.getElementById('btn-close-panel').addEventListener('click', () => this.clearSelection());
    document.getElementById('btn-help').addEventListener('click', () => this.openHelpModal('basics'));
    document.querySelectorAll('#help-tabs button').forEach(b => {
      b.addEventListener('click', () => this.openHelpModal(b.dataset.helpTab));
    });
    document.getElementById('btn-back-title').addEventListener('click', () => {
      if (confirm('要返回主選單嗎？（建議先點擊「存檔」保留進度）')) this.renderTitleScreen();
    });
    document.getElementById('btn-save').addEventListener('click', () => this.openSavesModal('save'));
    document.getElementById('btn-load').addEventListener('click', () => this.openSavesModal('load'));
    this.bindAudioControls();

    document.getElementById('btn-zoom-in').addEventListener('click', () => { this.renderer.zoom = Math.min(1.8, this.renderer.zoom * 1.15); });
    document.getElementById('btn-zoom-out').addEventListener('click', () => { this.renderer.zoom = Math.max(0.55, this.renderer.zoom * 0.85); });
    document.getElementById('btn-center-capital').addEventListener('click', () => this.centerOnPlayer());

    document.querySelectorAll('.modal-close').forEach(btn => {
      btn.addEventListener('click', () => document.getElementById(btn.dataset.close).classList.add('hidden'));
    });

    document.getElementById('btn-continue-play').addEventListener('click', () => {
      this.game.continueAfterWin = true;
      document.getElementById('gameover-modal').classList.add('hidden');
    });
    document.getElementById('btn-restart-from-end').addEventListener('click', () => {
      document.getElementById('gameover-modal').classList.add('hidden');
      this.renderTitleScreen();
    });
  }

  centerOnPlayer() {
    const cap = this.game.cities.find(c => c.civId === 'player');
    if (cap) this.renderer.centerOnTile(cap.col, cap.row);
    else {
      const u = this.game.units.find(u => u.civId === 'player');
      if (u) this.renderer.centerOnTile(u.col, u.row);
    }
  }

  // ------------------------------------------
  // 地圖點擊與操作
  // ------------------------------------------
  handleLeftClick(col, row) {
    const tile = this.game.getTile(col, row);
    if (!tile || !tile.explored['player']) return;

    if (this.buyTileMode && this.selectedCityId) {
      const city = this.game.getCityById(this.selectedCityId);
      if (city && this.game.buyCityTile(city, col, row)) {
        this.buyTileMode = false;
        this.refreshAllUI();
        return;
      }
      this.buyTileMode = false;
      this.syncRendererSelection();
    }

    if (this.selectedUnitId) {
      const unit = this.game.getUnitById(this.selectedUnitId);
      if (unit && unit.civId === 'player') {
        if (this.renderer.attackTargets.some(t => t.col === col && t.row === row)) {
          this.performUnitAttack(unit, col, row); return;
        }
        if (this.renderer.reachableMap.has(Hex.key(col, row))) {
          const friendlyHere = this.game.getUnitsAt(col, row).filter(u => u.civId === 'player');
          if (friendlyHere.length === 0) { this.performUnitMove(unit, col, row); return; }
        }
      }
    }

    if (this.selectedCityId) {
      const city = this.game.getCityById(this.selectedCityId);
      if (city && city.civId === 'player' && this.renderer.attackTargets.some(t => t.col === col && t.row === row)) {
        this.game.cityRangedAttack(city, col, row);
        this.refreshAllUI();
        return;
      }
    }

    const playerUnits = this.game.getUnitsAt(col, row).filter(u => u.civId === 'player');
    const city = this.game.getCityAt(col, row);

    if (playerUnits.length > 0) {
      if (this.selectedUnitId && playerUnits.some(u => u.id === this.selectedUnitId)) {
        const idx = playerUnits.findIndex(u => u.id === this.selectedUnitId);
        if (playerUnits.length > 1) { this.selectUnit(playerUnits[(idx + 1) % playerUnits.length]); return; }
        else if (city && city.civId === 'player') { this.selectCity(city); return; }
      }
      this.selectUnit(playerUnits[0]);
      return;
    }

    if (city && city.civId === 'player') { this.selectCity(city); return; }

    this.selectedUnitId = null;
    this.selectedCityId = null;
    this.selectedTile = { col, row };
    this.refreshAllUI();
  }

  handleRightClick(col, row) {
    if (this.buyTileMode) { this.buyTileMode = false; this.syncRendererSelection(); return; }
    if (this.selectedUnitId) {
      const unit = this.game.getUnitById(this.selectedUnitId);
      if (!unit || unit.civId !== 'player') return;
      if (this.renderer.attackTargets.some(t => t.col === col && t.row === row)) { this.performUnitAttack(unit, col, row); return; }
      if (this.renderer.reachableMap.has(Hex.key(col, row))) { this.performUnitMove(unit, col, row); return; }
    }
    if (this.selectedCityId) {
      const city = this.game.getCityById(this.selectedCityId);
      if (city && city.civId === 'player' && this.renderer.attackTargets.some(t => t.col === col && t.row === row)) {
        this.game.cityRangedAttack(city, col, row);
        this.refreshAllUI();
      }
    }
  }

  performUnitMove(unit, col, row) {
    if (this.game.moveUnit(unit, col, row)) {
      this.selectedTile = { col: unit.col, row: unit.row };
      this.refreshAllUI();
    }
  }

  performUnitAttack(unit, col, row) {
    const def = GAME_DATA.UNITS[unit.typeId];
    const ok = def.category === 'ranged' ? this.game.rangedAttack(unit, col, row) : this.game.meleeAttack(unit, col, row);
    if (ok) {
      if (!this.game.getUnitById(unit.id)) this.selectedUnitId = null;
      else this.selectedTile = { col: unit.col, row: unit.row };
      this.refreshAllUI();
      this.checkAndShowGameOver();
    }
  }

  selectUnit(unit) {
    this.buyTileMode = false; this.selectedUnitId = unit.id; this.selectedCityId = null;
    this.selectedTile = { col: unit.col, row: unit.row }; this.refreshAllUI();
  }

  selectCity(city) {
    this.buyTileMode = false; this.selectedUnitId = null; this.selectedCityId = city.id;
    this.selectedTile = { col: city.col, row: city.row }; this.refreshAllUI();
  }

  clearSelection() {
    this.buyTileMode = false; this.selectedUnitId = null; this.selectedCityId = null; this.selectedTile = null;
    this.refreshAllUI();
  }

  selectNextActiveUnit() {
    const actives = this.game.units.filter(u => u.civId === 'player' && u.moves > 0 && !u.skipped);
    if (actives.length === 0) {
      this.game.addLog('目前所有單位皆已完成本回合行動！', 'info');
      this.renderLog();
      return;
    }
    const idx = actives.findIndex(u => u.id === this.selectedUnitId);
    const next = actives[(idx + 1) % actives.length];
    this.renderer.centerOnTile(next.col, next.row);
    this.selectUnit(next);
  }

  handleEndTurn() {
    const player = this.game.civs['player'];
    const availTechs = Object.keys(GAME_DATA.TECHS).filter(t => this.game.canResearchTech('player', t));
    if (!player.currentTech && availTechs.length > 0 && this.game.cities.some(c => c.civId === 'player')) {
      this.openTechModal();
      this.game.addLog('💡 請先選擇一項要研發的科技！', 'tech');
      this.renderLog();
      return;
    }

    this.buyTileMode = false;
    this.game.endTurn();
    if (this.selectedUnitId && !this.game.getUnitById(this.selectedUnitId)) this.selectedUnitId = null;
    if (this.selectedCityId && !this.game.getCityById(this.selectedCityId)) this.selectedCityId = null;
    this.refreshAllUI();

    // 若本回合有聖人降臨，彈出通知！
    if (this.game.pendingSaintEvent) {
      const s = this.game.pendingSaintEvent;
      this.game.pendingSaintEvent = null;
      this.showSaintArrivalModal(s);
    } else if (this.game.pendingRandomEvent) {
      const ev = this.game.pendingRandomEvent;
      this.game.pendingRandomEvent = null;
      this.showRandomEventModal(ev);
    }
    this.checkAndShowGameOver();
  }

  // ------------------------------------------
  // 介面刷新
  // ------------------------------------------
  refreshAllUI() {
    if (!this.game.civs['player']) return;
    this.syncRendererSelection();
    this.renderTopBar();
    this.renderSelectionPanel();
    this.renderLog();
    this.renderEndTurnButton();
  }

  syncRendererSelection() {
    this.renderer.selectedTile = this.selectedTile;
    this.renderer.selectedUnitId = this.selectedUnitId;
    this.renderer.selectedCityId = this.selectedCityId;
    this.renderer.reachableMap = new Map();
    this.renderer.attackTargets = [];
    this.renderer.buyableTiles = [];
    this.renderer.cityWorkedKeys = new Set();

    if (this.selectedUnitId) {
      const unit = this.game.getUnitById(this.selectedUnitId);
      if (unit && unit.civId === 'player') {
        this.renderer.reachableMap = this.game.getReachableTiles(unit);
        const def = GAME_DATA.UNITS[unit.typeId];
        this.renderer.attackTargets = def.category === 'ranged' ? this.game.getRangedTargets(unit) : this.game.getMeleeTargets(unit);
      }
    } else if (this.selectedCityId) {
      const city = this.game.getCityById(this.selectedCityId);
      if (city && city.civId === 'player') {
        const cy = this.game.getCityYields(city);
        for (const wt of cy.workedTiles) this.renderer.cityWorkedKeys.add(Hex.key(wt.col, wt.row));
        if (this.buyTileMode) this.renderer.buyableTiles = this.game.getExpandableTiles(city);
        else this.renderer.attackTargets = this.game.getCityRangedTargets(city);
      }
    }
  }

  renderTopBar() {
    const civ = this.game.civs['player'];
    const y = this.game.getCivYields('player');

    document.getElementById('player-civ-dot').style.background = civ.color;
    document.getElementById('player-civ-name').textContent = `${civ.icon} ${civ.leaderName}・${civ.name}`;

    document.getElementById('stat-gold').textContent = civ.gold;
    const goldDeltaEl = document.getElementById('stat-gold-delta');
    goldDeltaEl.textContent = `(${y.gold >= 0 ? '+' : ''}${y.gold})`;
    goldDeltaEl.className = y.gold >= 0 ? 'stat-delta' : 'stat-delta negative';

    document.getElementById('stat-science').textContent = `+${y.science}`;
    document.getElementById('stat-culture').textContent = `+${y.culture}`;
    document.getElementById('stat-saint-chance').textContent = `🌟 ${this.game.getSaintChance('player')}%`;
    document.getElementById('stat-cities').textContent = `${y.cityCount} 城 / ${y.totalPop} 人口`;

    const techLabel = document.getElementById('current-tech-label');
    if (civ.currentTech) {
      const t = GAME_DATA.TECHS[civ.currentTech];
      const cost = this.game.getScaledCost(t.cost);
      const prog = civ.techProgress[civ.currentTech] || 0;
      const turns = Math.max(1, Math.ceil((cost - prog) / y.science));
      techLabel.textContent = `${t.name} (${turns}回)`;
    } else {
      techLabel.textContent = '⚠ 選擇科技';
    }

    const eraName = GAME_DATA.ERAS[this.game.getWorldEra()]?.name || '遠古時代';
    document.getElementById('turn-number').textContent = `第 ${this.game.turn} 回合 ・ ${eraName}`;
    document.getElementById('turn-year').textContent = `${this.game.getYearString()} (${this.game.getTimeScaleLabel()})`;
  }

  renderEndTurnButton() {
    const btn = document.getElementById('btn-end-turn');
    const main = document.getElementById('end-turn-text');
    const sub = document.getElementById('end-turn-sub');
    const activeUnits = this.game.units.filter(u => u.civId === 'player' && u.moves > 0 && !u.skipped).length;
    if (activeUnits > 0) {
      btn.classList.remove('ready'); main.textContent = '結束回合'; sub.textContent = `尚有 ${activeUnits} 支單位可行動 (Tab)`;
    } else {
      btn.classList.add('ready'); main.textContent = '▶ 下一回合'; sub.textContent = '所有單位已行動 (Enter)';
    }
  }

  renderLog() {
    const list = document.getElementById('log-list');
    list.innerHTML = this.game.logs.slice(0, 14).map(l => `<div class="log-entry ${l.type}"><strong>[R${l.turn}]</strong> ${l.text}</div>`).join('');
  }

  renderSelectionPanel() {
    const panel = document.getElementById('selection-panel');
    const title = document.getElementById('sel-title');
    const subtitle = document.getElementById('sel-subtitle');
    const body = document.getElementById('sel-body');
    const actions = document.getElementById('sel-actions');

    if (this.selectedUnitId) {
      const unit = this.game.getUnitById(this.selectedUnitId);
      if (unit) { this.renderUnitPanel(unit, title, subtitle, body, actions); panel.classList.remove('hidden'); return; }
    }
    if (this.selectedCityId) {
      const city = this.game.getCityById(this.selectedCityId);
      if (city) { this.renderCityPanel(city, title, subtitle, body, actions); panel.classList.remove('hidden'); return; }
    }
    if (this.selectedTile) {
      const tile = this.game.getTile(this.selectedTile.col, this.selectedTile.row);
      if (tile && tile.explored['player']) { this.renderTilePanel(tile, title, subtitle, body, actions); panel.classList.remove('hidden'); return; }
    }
    panel.classList.add('hidden');
  }

  renderUnitPanel(unit, title, subtitle, body, actions) {
    const def = GAME_DATA.UNITS[unit.typeId];
    const civ = this.game.civs[unit.civId];
    const isMil = def.category !== 'civilian';
    const st = this.game.getUnitCombatStats(unit);

    title.textContent = unit.heroName ? `🦸 ${unit.heroName} (${def.name})` : `${def.icon} ${def.name}`;
    const stanceText = unit.stance === 'garrison' ? ' ・ 🏰 城市駐守中' : unit.stance === 'fortify' ? ' ・ 🛡️ 防衛紮營中' : '';
    subtitle.textContent = isMil ? `${civ.name} ・ ${st.rankName}${stanceText}${st.nearHeroAura ? ' (✨英雄鼓舞)' : ''}` : `${civ.name} ・ ${def.desc}`;

    let statsHtml = `
      <div class="progress-row">
        <div class="progress-label"><span>❤️ 生命力</span><span>${unit.hp} / ${unit.maxHp} (恢復 +${st.healRate}/回)</span></div>
        <div class="progress-bar"><div class="progress-fill fill-hp" style="width:${(unit.hp / unit.maxHp) * 100}%"></div></div>
      </div>
    `;
    if (isMil) {
      const xpPct = st.rank >= 5 ? 100 : Math.min(100, Math.round((st.xp / st.nextXp) * 100));
      statsHtml += `
        <div class="progress-row">
          <div class="progress-label"><span>🎖️ 經驗值 (${st.rankName})</span><span>${st.rank >= 5 ? 'MAX 傳奇英雄' : `${st.xp} / ${st.nextXp} XP`}</span></div>
          <div class="progress-bar"><div class="progress-fill fill-prod" style="width:${xpPct}%"></div></div>
        </div>
        <div class="stats-grid">
          <div class="stat-box"><span>⚔️ 攻擊力</span><strong>${st.atk}</strong></div>
          <div class="stat-box"><span>🛡️ 防禦力</span><strong>${st.def}</strong></div>
          <div class="stat-box"><span>🎯 攻擊範圍</span><strong>${st.range} 格</strong></div>
          <div class="stat-box"><span>🥾 移動速度</span><strong>${unit.moves} / ${st.move}</strong></div>
          <div class="stat-box"><span>💥 額外破甲</span><strong>${st.armorPierce}%</strong></div>
          <div class="stat-box"><span>🔥 士氣</span><strong style="color:${st.morale >= 150 ? '#fde047' : '#86efac'}">${st.morale}%</strong></div>
        </div>
      `;
    } else {
      statsHtml += `<div class="stats-grid"><div class="stat-box"><span>🥾 移動速度</span><strong>${unit.moves} / ${unit.maxMoves}</strong></div>`;
      if (this.game.isWorkerUnit(unit)) {
        statsHtml += `<div class="stat-box"><span>剩餘建造次數</span><strong>${def.infiniteCharges ? '∞ 永久不消失' : `🔨 ${unit.charges} 次`}</strong></div>`;
      }
      if (unit.typeId === 'diplomat') statsHtml += `<div class="stat-box"><span>剩餘外交任務</span><strong>🤝 ${unit.charges} 次</strong></div>`;
      statsHtml += `</div>`;
    }
    body.innerHTML = statsHtml;

    actions.innerHTML = '';
    if (unit.civId !== 'player') return;

    // === 完整軍事單位命令列：攻擊 / 轟炸 / 城市駐守 / 防衛 / 解除駐守 ===
    if (isMil) {
      if (unit.stance) {
        const wakeBtn = document.createElement('button');
        wakeBtn.className = 'action-btn info-btn';
        wakeBtn.textContent = unit.stance === 'garrison' ? '🥾 解除駐守（準備移動）' : '🥾 解除防衛（準備移動）';
        wakeBtn.onclick = () => { this.game.clearUnitStance(unit); this.refreshAllUI(); };
        actions.appendChild(wakeBtn);
      }

      if (def.category === 'ranged') {
        const rTargets = this.game.getRangedTargets(unit);
        if (rTargets.length > 0) {
          const bombBtn = document.createElement('button');
          bombBtn.className = 'action-btn combat';
          bombBtn.textContent = `💣 遠程轟炸 (${rTargets.length}目標)`;
          bombBtn.onclick = () => { this.performUnitAttack(unit, rTargets[0].col, rTargets[0].row); };
          actions.appendChild(bombBtn);
        }
      } else {
        const mTargets = this.game.getMeleeTargets(unit);
        if (mTargets.length > 0) {
          const atkBtn = document.createElement('button');
          atkBtn.className = 'action-btn combat';
          atkBtn.textContent = `⚔️ 攻擊目標 (${mTargets.length})`;
          atkBtn.onclick = () => { this.performUnitAttack(unit, mTargets[0].col, mTargets[0].row); };
          actions.appendChild(atkBtn);
        }
      }

      const cityHere = this.game.getCityAt(unit.col, unit.row);
      if (cityHere && cityHere.civId === unit.civId && unit.stance !== 'garrison') {
        const garBtn = document.createElement('button');
        garBtn.className = 'action-btn highlight';
        garBtn.textContent = '🏰 駐守城市 (+城防/+45%防)';
        garBtn.onclick = () => { this.game.setUnitGarrison(unit); this.refreshAllUI(); };
        actions.appendChild(garBtn);
      }

      if (unit.moves > 0 && unit.stance !== 'fortify' && unit.stance !== 'garrison') {
        const fortBtn = document.createElement('button');
        fortBtn.className = 'action-btn';
        fortBtn.textContent = '🛡️ 防衛 (+35%防)';
        fortBtn.onclick = () => { this.game.setUnitFortify(unit); this.refreshAllUI(); };
        actions.appendChild(fortBtn);
      }

      const upg = this.game.canUpgradeUnit(unit);
      if (upg.targetDef) {
        const upgBtn = document.createElement('button');
        upgBtn.className = `action-btn ${upg.ok ? 'highlight' : ''}`;
        upgBtn.textContent = `⬆ 升級為 ${upg.targetDef.icon}${upg.targetDef.name} (🪙${upg.cost})`;
        upgBtn.disabled = !upg.ok;
        upgBtn.title = upg.ok ? '保留經驗與軍階，換裝為更高階兵種！' : upg.reason;
        upgBtn.onclick = () => { this.game.upgradeUnitClass(unit); this.refreshAllUI(); };
        actions.appendChild(upgBtn);
      }
    }

    // 商隊 / 海上商船：建立自動貿易線路
    if (def.isTrader) {
      if (unit.tradeRouteId) {
        const route = this.game.tradeRoutes.find(r => r.id === unit.tradeRouteId);
        if (route) {
          const c1 = this.game.getCityById(route.fromCityId);
          const c2 = this.game.getCityById(route.toCityId);
          body.innerHTML += `<div style="background:rgba(217,119,6,0.18);border:1px solid #f59e0b;border-radius:8px;padding:8px 10px;font-size:12.5px;margin-top:6px;">
            <strong>🔄 自動貿易執行中</strong><br/>
            路線：${c1?.name || '?'} ⇄ ${c2?.name || '?'}<br/>
            方式：${route.transportLabel} ・ 收益：<strong>+${route.goldPerTurn} 金/回</strong>
          </div>`;
          const cancelBtn = document.createElement('button');
          cancelBtn.className = 'action-btn combat';
          cancelBtn.textContent = '❌ 取消此貿易路線';
          cancelBtn.onclick = () => { this.game.cancelTradeRoute(route.id); this.refreshAllUI(); };
          actions.appendChild(cancelBtn);
        }
      } else {
        const cand = this.game.getTradeCandidates(unit);
        if (!cand.origin) {
          body.innerHTML += `<div style="color:#fca5a5;font-size:12px;margin-top:6px;">⚠ 必須先在城市建造「🏪 市場」才能開啟貿易線路！</div>`;
        } else if (cand.targets.length === 0) {
          body.innerHTML += `<div style="color:#94a3b8;font-size:12px;margin-top:6px;">💡 目前沒有可連通的目標城市（海上商船需兩座沿海城市且水域相連）。</div>`;
        } else {
          const listWrap = document.createElement('div');
          listWrap.style.cssText = 'margin-top:6px;';
          listWrap.innerHTML = `<div class="prod-section-title">${def.tradeMode === 'sea' ? '⛵ 建立海上航路' : '🐫 建立陸上貿易線路'}（出發：${cand.origin.name}）</div>`;
          for (const t of cand.targets.slice(0, 6)) {
            const btn = document.createElement('button');
            btn.className = 'action-btn highlight';
            btn.style.cssText = 'width:100%;margin-bottom:5px;text-align:left;';
            const tag = t.city.civId !== 'player' ? ` [${this.game.civs[t.city.civId].name}]` : '';
            btn.textContent = `→ ${t.city.name}${tag} (+${t.goldPerTurn}金/回 ・ ${t.transportLabel})`;
            btn.onclick = () => { this.game.establishTradeRoute(unit, t.city.id); this.refreshAllUI(); };
            listWrap.appendChild(btn);
          }
          body.appendChild(listWrap);
        }
      }
    }

    // 外交官：外交訪問他國城市
    if (unit.typeId === 'diplomat') {
      const dipTargets = this.game.getDiplomatTargets(unit);
      if (dipTargets.length === 0 && unit.moves > 0) {
        const hint = document.createElement('div');
        hint.style.cssText = 'width:100%;font-size:12px;color:#94a3b8;margin-bottom:4px;';
        hint.textContent = '💡 請將外交官移動到他國城市相鄰格，即可執行「外交訪問」。';
        actions.appendChild(hint);
      }
      for (const tc of dipTargets) {
        const btn = document.createElement('button');
        btn.className = 'action-btn highlight';
        btn.textContent = `🤝 外交訪問「${tc.name}」`;
        btn.onclick = () => {
          this.game.executeDiplomatMission(unit, tc);
          if (!this.game.getUnitById(unit.id)) this.selectedUnitId = null;
          this.refreshAllUI();
        };
        actions.appendChild(btn);
      }
    }

    if (unit.typeId === 'settler') {
      const check = this.game.canFoundCityAt(unit.col, unit.row);
      const btn = document.createElement('button');
      btn.className = 'action-btn highlight';
      btn.textContent = '🏙️ 建立城市';
      btn.disabled = !check.ok || unit.moves <= 0;
      btn.title = check.ok ? '在此地建立新城市' : check.reason;
      btn.onclick = () => { const c = this.game.foundCity(unit); if (c) this.selectCity(c); };
      actions.appendChild(btn);
    }

    if (this.game.isWorkerUnit(unit)) {
      const wActs = this.game.getAvailableWorkerActions(unit);
      if (wActs.length === 0 && unit.moves > 0) {
        const hint = document.createElement('div');
        hint.style.cssText = 'width:100%;font-size:12px;color:#94a3b8;margin-bottom:4px;';
        hint.textContent = '💡 請將工人移至我方領土的草原、平原、丘陵或森林格以建造改良。';
        actions.appendChild(hint);
      }
      for (const act of wActs) {
        const btn = document.createElement('button');
        btn.className = 'action-btn highlight';
        btn.textContent = act.label;
        btn.title = act.desc;
        btn.onclick = () => {
          this.game.executeWorkerAction(unit, act.type, act.id);
          if (!this.game.getUnitById(unit.id)) this.selectedUnitId = null;
          this.refreshAllUI();
        };
        actions.appendChild(btn);
      }
    }

    if (unit.moves > 0 && !unit.stance) {
      const btn = document.createElement('button');
      btn.className = 'action-btn'; btn.textContent = unit.hp < unit.maxHp ? '💚 休息回血' : '💤 休息待命';
      btn.onclick = () => {
        if (unit.hp < unit.maxHp) this.game.healUnit(unit);
        else { unit.skipped = true; this.selectNextActiveUnit(); }
        this.refreshAllUI();
      };
      actions.appendChild(btn);
    }
  }

  renderCityPanel(city, title, subtitle, body, actions) {
    const cy = this.game.getCityYields(city);
    const m = cy.metrics;
    const foodNeed = this.game.getCityFoodNeeded(city);
    const borderNeed = this.game.getCityBorderCost(city);
    const ownedCount = this.game.getCityTiles(city).length;
    const civ = this.game.civs[city.civId];

    title.textContent = `${city.isCapital ? '★ 首都・' : city.isSubCapital ? '☆ 副都・' : '🏛️ '}${city.name}`;
    subtitle.innerHTML = `人口 ${city.pop}/${m.popCap} ・ 擁擠 ${m.crowding}% ・ <span style="color:${m.socialColor};font-weight:700">${m.socialIcon} ${m.socialState}</span>`;

    // 雙軌進度：工業生產 & 人員糧食生產
    let prodHtml = '尚未排程工業項目', prodPct = 0;
    if (city.prodItem) {
      const def = city.prodItem.kind === 'unit' ? GAME_DATA.UNITS[city.prodItem.id] : GAME_DATA.BUILDINGS[city.prodItem.id];
      const cost = this.game.getItemProductionCost(city.civId, city.prodItem.kind, city.prodItem.id);
      const turns = Math.max(1, Math.ceil((cost - city.prodProgress) / Math.max(1, cy.prod)));
      prodHtml = `${def.icon} ${def.name} (${turns} 回)`;
      prodPct = Math.min(100, (city.prodProgress / cost) * 100);
    }

    let popHtml = `🌱 人口成長中 (${city.food}/${foodNeed})`, popPct = Math.min(100, (city.food / foodNeed) * 100);
    if (city.popProdItem) {
      const uDef = GAME_DATA.UNITS[city.popProdItem.id];
      const cost = this.game.getItemProductionCost(city.civId, 'unit', uDef.id);
      const turns = Math.max(1, Math.ceil((cost - (city.popProdProgress || 0)) / Math.max(1, cy.foodNet)));
      popHtml = `🌾 訓練人員：${uDef.icon} ${uDef.name} (${turns} 回)`;
      popPct = Math.min(100, ((city.popProdProgress || 0) / cost) * 100);
    }

    const cityMaxHp = this.game.getCityMaxHp(city);
    const warBanner = m.unrestTurns > 0
      ? `<div style="background:rgba(185,28,28,0.28);border:1px solid #ef4444;border-radius:7px;padding:5px 8px;font-size:11.5px;color:#fecaca;margin-bottom:7px;">🔥 <strong>淪陷動亂中（剩 ${m.unrestTurns} 回合）</strong>：全產出減半！派軍「駐守」可加倍平息動亂。</div>`
      : m.underWar
        ? `<div style="background:rgba(217,119,6,0.25);border:1px solid #f59e0b;border-radius:7px;padding:5px 8px;font-size:11.5px;color:#fde68a;margin-bottom:7px;">⚔️ <strong>城市處於戰爭狀態</strong>：人口自然增長大幅減少 (-60%)！</div>`
        : '';

    body.innerHTML = `
      ${warBanner}
      <div class="progress-row">
        <div class="progress-label"><span>❤️ 城市耐久 HP (${city.hp} / ${cityMaxHp})</span><span>防禦 🛡${this.game.getCityDefense(city)}${m.garrisonUnit ? ' (🏰已駐守)' : ''}</span></div>
        <div class="progress-bar"><div class="progress-fill fill-hp" style="width:${Math.min(100, (city.hp / cityMaxHp) * 100)}%"></div></div>
      </div>
      <div class="stats-grid">
        <div class="stat-box"><span>🌾 每回糧食 (淨)</span><strong style="color:#86efac;">+${cy.foodNet}/回 (總${cy.food})</strong></div>
        <div class="stat-box"><span>⚒️ 每回工業值</span><strong style="color:#fde047;">+${cy.prod}/回</strong></div>
        <div class="stat-box"><span>🔬 每回科技值</span><strong style="color:#7dd3fc;">+${cy.science}/回</strong></div>
        <div class="stat-box"><span>🪙 金幣 / 🏛️ 文化</span><strong>+${cy.gold} / +${cy.culture}/回</strong></div>
        <div class="stat-box"><span>❤️ 忠誠 / 🛡️ 治安</span><strong>${m.loyalty} / ${m.order}</strong></div>
        <div class="stat-box"><span>⚖️ 民主 / 🌫️ 污染</span><strong>${m.democracy} / ${m.pollution}%</strong></div>
      </div>

      <div class="progress-row">
        <div class="progress-label"><span>${popHtml}</span><span>${m.underWar ? '⚔️戰時 -60%' : `人口上限 ${m.popCap}`}</span></div>
        <div class="progress-bar"><div class="progress-fill fill-food" style="width:${popPct}%"></div></div>
      </div>
      <div class="progress-row">
        <div class="progress-label"><span>⚒️ 工業生產：${prodHtml}</span><span>${city.prodItem ? `${city.prodProgress}/${this.game.getItemProductionCost(city.civId, city.prodItem.kind, city.prodItem.id)}` : ''}</span></div>
        <div class="progress-bar"><div class="progress-fill fill-prod" style="width:${prodPct}%"></div></div>
      </div>
      <div class="progress-row">
        <div class="progress-label"><span>城市範圍擴張 (${city.culture}/${borderNeed})</span><span>文化邊界</span></div>
        <div class="progress-bar"><div class="progress-fill fill-culture" style="width:${Math.min(100, (city.culture / borderNeed) * 100)}%"></div></div>
      </div>
    `;

    const buildable = this.game.getBuildableItems(city);
    const prodContainer = document.createElement('div');

    // 若正在訓練人員，提供一鍵切回「增長人口」按鈕
    if (city.popProdItem) {
      const stopPopBtn = document.createElement('button');
      stopPopBtn.className = 'action-btn';
      stopPopBtn.style.cssText = 'width:100%;margin-bottom:6px;';
      stopPopBtn.textContent = '🌱 停止人員訓練 → 將糧食改為增長人口';
      stopPopBtn.onclick = () => { this.game.setCityPopProduction(city, null); this.refreshAllUI(); };
      prodContainer.appendChild(stopPopBtn);
    }

    const renderGroup = (heading, items, kind, isPopQueue = false) => {
      if (items.length === 0) return;
      const h = document.createElement('div');
      h.className = 'prod-section-title'; h.textContent = heading;
      prodContainer.appendChild(h);
      const list = document.createElement('div');
      list.className = 'prod-list';
      for (const item of items) {
        const isActive = isPopQueue
          ? (city.popProdItem && city.popProdItem.id === item.id)
          : (city.prodItem && city.prodItem.kind === kind && city.prodItem.id === item.id);
        const cost = this.game.getItemProductionCost(city.civId, kind, item.id);
        const goldCost = this.game.getScaledCost(item.goldCost);
        const rate = isPopQueue ? Math.max(1, cy.foodNet) : Math.max(1, cy.prod);
        const progress = isActive ? (isPopQueue ? (city.popProdProgress || 0) : (city.prodProgress || 0)) : 0;
        const remaining = Math.max(1, cost - progress);
        const turns = Math.max(1, Math.ceil(remaining / rate));
        const row = document.createElement('div');
        row.className = `prod-item ${isActive ? 'active' : ''}`;
        row.innerHTML = `
          <div class="prod-item-left">
            <div class="prod-item-name">${item.icon} ${item.name}${isActive ? ' <span style="color:#fde047;font-size:11px;">(建造中)</span>' : ''}</div>
            <div class="prod-item-desc">${item.desc}</div>
          </div>
          <div class="prod-item-right">
            <span class="prod-turns">${isActive ? '剩' : ''}${isPopQueue ? '🌾' : '⚒️'}${turns}回</span>
            ${!item.isVictory ? `<button class="buy-gold-btn" ${civ.gold < goldCost ? 'disabled' : ''}>🪙${goldCost}</button>` : ''}
          </div>
        `;
        row.addEventListener('click', (e) => {
          if (e.target.classList.contains('buy-gold-btn')) {
            e.stopPropagation();
            this.game.buyCityItem(city, kind, item.id);
            this.refreshAllUI();
            return;
          }
          if (isPopQueue) this.game.setCityPopProduction(city, item.id);
          else this.game.setCityProduction(city, kind, item.id);
          this.refreshAllUI();
        });
        list.appendChild(row);
      }
      prodContainer.appendChild(list);
    };

    renderGroup('🌾 人員生產（消耗糧食，空閒時自動增長人口）', buildable.popUnits, 'unit', true);
    renderGroup('🚜 工業載具製造（消耗工業值）', buildable.indUnits, 'unit', false);
    renderGroup('🏛️ 工業建築工程（消耗工業值）', buildable.buildings, 'building', false);

    // 若本城有機場，顯示商業航線開通區塊！
    if (city.buildings.includes('airport')) {
      const airCands = this.game.getAirRouteCandidates(city);
      const ah = document.createElement('div');
      ah.className = 'prod-section-title';
      ah.textContent = `✈️ 機場商業航線（可開通 ${airCands.length} 條）`;
      prodContainer.appendChild(ah);
      for (const ac of airCands.slice(0, 4)) {
        const ab = document.createElement('button');
        ab.className = 'action-btn info-btn';
        ab.style.cssText = 'width:100%;margin-bottom:4px;text-align:left;';
        const tag = ac.city.civId !== 'player' ? ` [${this.game.civs[ac.city.civId].name}]` : '';
        ab.textContent = `✈️ 開通航線 → ${ac.city.name}${tag} (+${ac.goldPerTurn} 金/回)`;
        ab.onclick = () => { this.game.establishAirRoute(city, ac.city.id); this.refreshAllUI(); };
        prodContainer.appendChild(ab);
      }
    }
    body.appendChild(prodContainer);

    actions.innerHTML = '';
    // 城市建築概況圖與治理數據按鈕
    const detailBtn = document.createElement('button');
    detailBtn.className = 'action-btn info-btn';
    detailBtn.textContent = '📊 城市建築概況圖與數據';
    detailBtn.onclick = () => this.openCityDetailModal(city);
    actions.appendChild(detailBtn);

    const expandable = this.game.getExpandableTiles(city);
    const buyBtn = document.createElement('button');
    buyBtn.className = `action-btn ${this.buyTileMode ? 'highlight' : ''}`;
    buyBtn.textContent = this.buyTileMode ? '❌ 取消購買地塊' : '🗺️ 購買領土 (45~70金)';
    buyBtn.disabled = expandable.length === 0;
    buyBtn.onclick = () => { this.buyTileMode = !this.buyTileMode; this.syncRendererSelection(); this.renderSelectionPanel(); };
    actions.appendChild(buyBtn);

    // 副都升格按鈕（非首都且非副都）
    if (!city.isCapital && !city.isSubCapital) {
      const subCheck = this.game.canPromoteSubCapital(city);
      const subBtn = document.createElement('button');
      subBtn.className = `action-btn ${subCheck.ok ? 'highlight' : ''}`;
      subBtn.textContent = subCheck.ok ? '👑 升格為帝國副都！' : '👑 副都條件未滿';
      subBtn.disabled = !subCheck.ok;
      subBtn.title = subCheck.checks.map(c => `${c.ok ? '✓' : '✗'} ${c.label}`).join('\n');
      subBtn.onclick = () => { this.game.promoteToSubCapital(city); this.refreshAllUI(); };
      actions.appendChild(subBtn);
    }

    // 若城內有我方軍事單位尚未駐守，直接在城市面板提供「🏰 令城內軍隊駐守」按鈕！
    const milInCity = this.game.getUnitsAt(city.col, city.row).find(u => u.civId === city.civId && GAME_DATA.UNITS[u.typeId].category !== 'civilian');
    if (milInCity && milInCity.stance !== 'garrison') {
      const garCityBtn = document.createElement('button');
      garCityBtn.className = 'action-btn highlight';
      garCityBtn.textContent = `🏰 令 ${GAME_DATA.UNITS[milInCity.typeId].name} 駐守本城`;
      garCityBtn.onclick = () => { this.game.setUnitGarrison(milInCity); this.refreshAllUI(); };
      actions.appendChild(garCityBtn);
    }

    const targets = this.game.getCityRangedTargets(city);
    if (targets.length > 0) {
      const fireBtn = document.createElement('button');
      fireBtn.className = 'action-btn combat';
      fireBtn.textContent = `🎯 城防砲火開火 (${targets.length})`;
      fireBtn.onclick = () => { this.game.cityRangedAttack(city, targets[0].col, targets[0].row); this.refreshAllUI(); };
      actions.appendChild(fireBtn);
    }
  }

  renderTilePanel(tile, title, subtitle, body, actions) {
    const tDef = GAME_DATA.TERRAINS[tile.terrain];
    const y = this.game.getTileYield(tile, tile.owner);
    const ownerName = tile.owner && this.game.civs[tile.owner] ? this.game.civs[tile.owner].name : '無主地塊';
    title.textContent = `🗺️ ${tDef.name} (${tile.col}, ${tile.row})`;
    subtitle.textContent = `歸屬：${ownerName}${tile.road ? ' ・ 有道路' : ''}`;
    body.innerHTML = `
      <div class="stats-grid">
        <div class="stat-box"><span>🌾 食物</span><strong>${y.food}</strong></div>
        <div class="stat-box"><span>⚒️ 生產力</span><strong>${y.prod}</strong></div>
        <div class="stat-box"><span>🪙 金幣</span><strong>${y.gold}</strong></div>
        <div class="stat-box"><span>🛡️ 防禦加成</span><strong>+${Math.round(tDef.defense * 100)}%</strong></div>
      </div>
      <div style="font-size:12.5px;color:#cbd5e1;line-height:1.5;">
        ${tile.resource ? `<div>資源：${GAME_DATA.RESOURCES[tile.resource].icon} <strong>${GAME_DATA.RESOURCES[tile.resource].name}</strong></div>` : ''}
        ${tile.improvement ? `<div>改良設施：${GAME_DATA.IMPROVEMENTS[tile.improvement].icon} <strong>${GAME_DATA.IMPROVEMENTS[tile.improvement].name}</strong></div>` : ''}
        <div>移動消耗：${tDef.passable ? (tile.road ? '0.5 (道路)' : tDef.moveCost) : '不可通行'}</div>
      </div>
    `;
    actions.innerHTML = '';
  }

  updateTooltip(tilePos, mx, my) {
    const tip = document.getElementById('tile-tooltip');
    if (!tilePos) { tip.classList.add('hidden'); return; }
    const tile = this.game.getTile(tilePos.col, tilePos.row);
    if (!tile || !tile.explored['player']) { tip.classList.add('hidden'); return; }

    const tDef = GAME_DATA.TERRAINS[tile.terrain];
    const y = this.game.getTileYield(tile, tile.owner);
    const ownerStr = tile.owner && this.game.civs[tile.owner] ? this.game.civs[tile.owner].name : '無主地';
    let html = `<strong>${tDef.name}</strong> <span style="color:#94a3b8">(${ownerStr})</span><br/>🌾${y.food} ⚒️${y.prod} 🪙${y.gold}${y.culture ? ` 🏛️${y.culture}` : ''}`;
    if (tile.resource) { const r = GAME_DATA.RESOURCES[tile.resource]; html += `<br/>資源：${r.icon} ${r.name}`; }
    if (tile.improvement) { const imp = GAME_DATA.IMPROVEMENTS[tile.improvement]; html += `<br/>改良：${imp.icon} ${imp.name}`; }
    const rl = tile.roadLevel || (tile.road ? 1 : 0);
    const roadStr = rl >= 3 ? '🚄 高鐵' : rl === 2 ? '🚂 鐵路' : rl === 1 ? '🛤️ 道路' : '';
    if (roadStr) html += `<br/>${roadStr}`;
    for (const u of this.game.getUnitsAt(tile.col, tile.row).filter(u => u.civId === 'player' || tile.visible['player'])) {
      const ud = GAME_DATA.UNITS[u.typeId];
      html += `<br/><span style="color:#93c5fd">${ud.icon} ${this.game.civs[u.civId].name} ${ud.name} (HP ${u.hp})</span>`;
    }
    tip.innerHTML = html;
    tip.style.left = `${Math.min(window.innerWidth - 250, mx + 16)}px`;
    tip.style.top = `${Math.min(window.innerHeight - 130, my + 16)}px`;
    tip.classList.remove('hidden');
  }

  // ------------------------------------------
  // 城市建築概況圖與 7 大治理數據視窗
  // ------------------------------------------
  openCityDetailModal(city) {
    const modal = document.getElementById('city-detail-modal');
    const cy = this.game.getCityYields(city);
    const m = cy.metrics;
    const foodNeed = this.game.getCityFoodNeeded(city);
    const borderNeed = this.game.getCityBorderCost(city);
    const civ = this.game.civs[city.civId];

    document.getElementById('city-detail-title').textContent = `${city.isCapital ? '★ ' : '🏙️ '}${city.name} — 城市概況與治理數據`;
    document.getElementById('city-detail-subtitle').textContent = `領土 ${this.game.getCityTiles(city).length} 格 ・ 防禦 🛡${this.game.getCityDefense(city)} ・ 建築 ${city.buildings.length} 座`;
    document.getElementById('skyline-caption').textContent = `${city.name}建築全景（人口 ${city.pop} ・ ${m.socialIcon} ${m.socialState}）`;

    const skyCanvas = document.getElementById('city-skyline-canvas');
    CitySkylineRenderer.render(skyCanvas, this.game, city);

    const policies = [
      { id: 'balanced',     name: '⚖️ 均衡施政', desc: '各項指標穩定平衡' },
      { id: 'civic_forum',  name: '🗣️ 公民論壇', desc: '+民主傾向、+2文化、治安 -5' },
      { id: 'martial_law',  name: '🛡️ 戒嚴維穩', desc: '+14治安、+威權傾向、文化 -1' },
      { id: 'tax_festival', name: '🎉 慶典減稅', desc: '+12忠誠、+1食物、金幣 -2' }
    ];

    const builtHtml = city.buildings.length > 0
      ? city.buildings.map(id => `<span class="b-chip">${GAME_DATA.BUILDINGS[id].icon} ${GAME_DATA.BUILDINGS[id].name}</span>`).join('')
      : '<span style="color:#94a3b8;font-size:12px;">尚未建造任何進階建築（目前僅有基礎市政廳與民宅）</span>';

    const dash = document.getElementById('city-metrics-dashboard');
    dash.innerHTML = `
      <div class="metrics-grid">
        <div class="metric-card">
          <div class="metric-title"><span>👥 人口上限與出生率</span><span>👶 出生率 ${m.birthRate}‰</span></div>
          <div class="metric-value">${city.pop} / ${m.popCap} 萬 <span style="font-size:12.5px;color:#86efac;">(壽命 ${m.lifespan} 歲)</span></div>
          <div class="progress-bar"><div class="progress-fill fill-food" style="width:${Math.min(100, (city.food / foodNeed) * 100)}%"></div></div>
          <div class="metric-sub" style="margin-top:4px;">${city.pop >= m.popCap ? '⚠ 已達人口上限' : `成長 ${city.food}/${foodNeed}`} ・ 失業 ${m.unemployedPop}萬 ・ 幸福 😊 ${m.happiness}/100</div>
        </div>

        <div class="metric-card">
          <div class="metric-title"><span>🏙️ 擁擠度與環境污染</span><span>擁擠 ${m.crowding}% ・ 🌫️污染 ${m.pollution}%</span></div>
          <div class="metric-value" style="color:${m.pollution >= 60 ? '#f87171' : m.pollution >= 35 ? '#fb923c' : '#4ade80'}">忠誠 ${m.loyalty} / 100</div>
          <div class="progress-bar"><div class="progress-fill fill-loyalty" style="width:${m.loyalty}%"></div></div>
          <div class="metric-sub" style="margin-top:4px;">${m.pollutionPenalty > 0 ? `⚠ 污染扣幸福 -${m.pollutionPenalty}（建垃圾/污水處理廠改善）` : '🌿 環境潔淨優良'} ・ 奢侈品幸福 +${m.luxuryHappyBonus}</div>
        </div>

        <div class="metric-card">
          <div class="metric-title"><span>🎭 社會狀態</span><span>整體產出 ${Math.round(m.outputMult * 100)}%</span></div>
          <div class="metric-value" style="color:${m.socialColor}">${m.socialIcon} ${m.socialState}</div>
          <div class="metric-sub">綜合忠誠與治安評定，影響全城產出效率</div>
        </div>

        <div class="metric-card">
          <div class="metric-title"><span>💰 城市經濟</span><span>生產力 +${cy.prod}</span></div>
          <div class="metric-value" style="color:#fde047">+${cy.gold} 金/回</div>
          <div class="metric-sub">科研 +${cy.science} ・ ${civ.ideology ? `受「${GAME_DATA.IDEOLOGIES[civ.ideology].name}」加成` : '尚未採行意識形態'}</div>
        </div>

        <div class="metric-card">
          <div class="metric-title"><span>🛡️ 社會治安</span><span>${m.hasGarrison ? '✓ 有軍隊駐防 (+12)' : '無駐軍'}</span></div>
          <div class="metric-value" style="color:${m.order >= 65 ? '#38bdf8' : m.order < 40 ? '#f87171' : '#fde047'}">${m.order} / 100</div>
          <div class="progress-bar"><div class="progress-fill fill-order" style="width:${m.order}%"></div></div>
          <div class="metric-sub" style="margin-top:4px;">兵營、法院、城牆與駐軍可大幅提升治安</div>
        </div>

        <div class="metric-card">
          <div class="metric-title"><span>🏛️ 文化進度</span><span>擴張 ${city.culture}/${borderNeed}</span></div>
          <div class="metric-value" style="color:#e879f9">+${cy.culture} 文/回</div>
          <div class="progress-bar"><div class="progress-fill fill-culture" style="width:${Math.min(100, (city.culture / borderNeed) * 100)}%"></div></div>
          <div class="metric-sub" style="margin-top:4px;">${civ.religion ? `國教「${GAME_DATA.RELIGIONS[civ.religion].name}」加持中` : '研發神秘主義可創立國教加速文化'}</div>
        </div>
      </div>

      <div class="tug-card">
        <div class="tug-header">
          <span>⚖️ 民主與威權拉扯：${m.demoLabel}（目前 ${m.democracy} → 趨勢目標 ${m.demoTarget}）</span>
          <span style="font-size:12px;color:#fde68a">${m.demoEffect}</span>
        </div>
        <div class="tug-bar-wrap">
          <div class="tug-target" style="left:${m.demoTarget}%" title="趨勢目標 ${m.demoTarget}"></div>
          <div class="tug-marker" style="left:${m.democracy}%" title="目前民主度 ${m.democracy}"></div>
        </div>
        <div class="tug-labels">
          <span>👑 強權集中 (偏生產與治安)</span>
          <span>⚖️ 權力制衡</span>
          <span>🗽 公民民主 (偏文化、科研與聖人)</span>
        </div>
        <div class="policy-row" id="city-policy-row">
          ${policies.map(p => `
            <button class="policy-btn ${city.policy === p.id ? 'active' : ''}" data-policy="${p.id}">
              <strong>${p.name}</strong>
              <span>${p.desc}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div style="background:rgba(30,41,59,0.55);border-radius:10px;padding:10px 12px;border:1px solid rgba(148,163,184,0.2);">
        <div style="font-size:12.5px;font-weight:700;color:#e5c158;">🏗️ 本城已建成建築地標（共 ${city.buildings.length} 座）：</div>
        <div class="building-chips">${builtHtml}</div>
      </div>
    `;

    dash.querySelectorAll('.policy-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        city.policy = btn.dataset.policy;
        this.openCityDetailModal(city);
        this.refreshAllUI();
      });
    });

    modal.classList.remove('hidden');
  }

  // ------------------------------------------
  // 國家總覽面板（人口、出生率、失業、文化、世界遺產、軍隊明細）
  // ------------------------------------------
  openNationModal() {
    const modal = document.getElementById('nation-modal');
    const ov = this.game.getNationOverview('player');
    document.getElementById('nation-modal-title').textContent = `${ov.civ.icon} ${ov.civ.name} — 國家總覽面板`;
    document.getElementById('nation-modal-status').textContent = `領袖：${ov.civ.leaderName} ・ 第 ${this.game.turn} 回合 (${this.game.getYearString()})`;

    const wondersHtml = ov.worldWonders.length > 0
      ? ov.worldWonders.map(w => `
          <span class="b-chip" style="${w.isMine ? 'border-color:#4ade80;color:#86efac;' : 'opacity:0.75;'}">
            ${w.icon} ${w.name}（${w.civName}・${w.cityName} R${w.turn}）
          </span>`).join('')
      : '<span style="color:#94a3b8;font-size:12px;">全球尚未建成任何世界遺產（奇觀）。</span>';

    const milHtml = ov.militaryUnits.length > 0
      ? ov.militaryUnits.map(({ unit, def, stats }) => `
          <div class="official-row" style="padding:7px 10px;">
            <div>
              <strong style="color:${stats.isHero ? '#fde047' : '#f8fafc'};">${unit.heroName ? `🦸 ${unit.heroName}` : `${def.icon} ${def.name}`}</strong>
              <span style="font-size:11px;color:#7dd3fc;"> [${stats.rankName}]</span>
              ${unit.stance === 'garrison' ? '<span style="font-size:11px;color:#fde047;"> 🏰駐守</span>' : unit.stance === 'fortify' ? '<span style="font-size:11px;color:#38bdf8;"> 🛡️防衛</span>' : ''}
              <div style="font-size:11.5px;color:#cbd5e1;">攻 ${stats.atk} ・ 防 ${stats.def} ・ 破甲 ${stats.armorPierce}% ・ 士氣 ${stats.morale}% ・ HP ${unit.hp}/${unit.maxHp}</div>
            </div>
            <button class="top-btn" data-locate-unit="${unit.id}">📍 定位</button>
          </div>`).join('')
      : '<div style="color:#94a3b8;font-size:12.5px;padding:8px 0;">目前尚無作戰軍隊。</div>';

    const citiesHtml = ov.cityRows.length > 0
      ? ov.cityRows.map(({ city, cy, m }) => `
          <div class="official-row" style="padding:7px 10px;">
            <div>
              <strong>${city.isCapital ? '★ ' : city.isSubCapital ? '☆ ' : '🏛️ '}${city.name}</strong>
              <span style="font-size:11.5px;color:${m.socialColor};"> ${m.socialIcon}${m.socialState}</span>
              <div style="font-size:11.5px;color:#cbd5e1;">人口 ${city.pop}/${m.popCap}萬 ・ 👶出生率 ${m.birthRate}‰ ・ 壽命 ${m.lifespan}歲 ・ 失業 ${m.unemployedPop}萬 ・ 🌾+${cy.foodNet} ⚒️+${cy.prod} 🔬+${cy.science}</div>
            </div>
            <button class="top-btn" data-locate-city="${city.id}">📍 查看</button>
          </div>`).join('')
      : '<div style="color:#94a3b8;font-size:12.5px;padding:8px 0;">尚未建立城市。</div>';

    const body = document.getElementById('nation-modal-body');
    body.innerHTML = `
      <div class="metrics-grid">
        <div class="metric-card">
          <div class="metric-title"><span>👥 全國總人口</span><span>${ov.cityRows.length} 座城市</span></div>
          <div class="metric-value">${ov.totalPop} 萬人</div>
          <div class="metric-sub">平均壽命：${ov.avgLifespan} 歲（長壽可大幅抵禦天災減員）</div>
        </div>
        <div class="metric-card">
          <div class="metric-title"><span>👶 全國平均出生率</span><span>人口繁衍指標</span></div>
          <div class="metric-value" style="color:#86efac;">${ov.avgBirthRate} ‰</div>
          <div class="metric-sub">受幸福感、擁擠度、醫院、社福與和平狀態影響</div>
        </div>
        <div class="metric-card">
          <div class="metric-title"><span>💼 全國失業人口</span><span>失業率 ${ov.unemploymentRate}%</span></div>
          <div class="metric-value" style="color:${ov.totalUnemployed > 0 ? '#fb923c' : '#4ade80'};">${ov.totalUnemployed} 萬人</div>
          <div class="metric-sub">擴張領土、建造城市建築或頒布 UBI 可解決失業</div>
        </div>
        <div class="metric-card">
          <div class="metric-title"><span>🏛️ 帝國總文化值</span><span>每回 +${ov.culturePerTurn}</span></div>
          <div class="metric-value" style="color:#e879f9;">${ov.totalCulture}</div>
          <div class="metric-sub">累計文明文化底蘊與影響力</div>
        </div>
        <div class="metric-card">
          <div class="metric-title"><span>🏆 世界遺產（奇觀）</span><span>我方擁有 ${ov.myWonders.length} 座</span></div>
          <div class="metric-value" style="color:#fde047;">${ov.myWonders.length} / ${ov.worldWonders.length}</div>
          <div class="metric-sub">全球已建成奇觀總數 ${ov.worldWonders.length} 座</div>
        </div>
        <div class="metric-card">
          <div class="metric-title"><span>⚔️ 國家總軍力</span><span>軍費維護 -${ov.yields.upkeep}金/回</span></div>
          <div class="metric-value" style="color:#7dd3fc;">${ov.militaryUnits.length} 支部隊</div>
          <div class="metric-sub">含傳奇英雄 ${(ov.civ.heroes || []).length} 位</div>
        </div>
      </div>

      <div style="background:rgba(30,41,59,0.55);border-radius:10px;padding:10px 12px;border:1px solid rgba(212,175,55,0.3);margin-bottom:12px;">
        <div style="font-size:12.5px;font-weight:700;color:#fde68a;margin-bottom:6px;">🏆 世界遺產名錄（綠色為我方擁有）：</div>
        <div class="building-chips">${wondersHtml}</div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div>
          <div class="prod-section-title" style="margin-top:0;">⚔️ 軍隊明細（${ov.militaryUnits.length} 支）</div>
          ${milHtml}
        </div>
        <div>
          <div class="prod-section-title" style="margin-top:0;">🏙️ 城市人口與出生率總覽（${ov.cityRows.length} 城）</div>
          ${citiesHtml}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-locate-unit]').forEach(btn => {
      btn.onclick = () => {
        const u = this.game.getUnitById(Number(btn.dataset.locateUnit));
        if (u) { modal.classList.add('hidden'); this.renderer.centerOnTile(u.col, u.row); this.selectUnit(u); }
      };
    });
    body.querySelectorAll('[data-locate-city]').forEach(btn => {
      btn.onclick = () => {
        const c = this.game.getCityById(Number(btn.dataset.locateCity));
        if (c) { modal.classList.add('hidden'); this.renderer.centerOnTile(c.col, c.row); this.selectCity(c); }
      };
    });

    modal.classList.remove('hidden');
  }

  openOfficialsModal() {
    const modal = document.getElementById('officials-modal');
    const civ = this.game.civs['player'];
    const candidates = this.game.getOfficialCandidates('player');
    const myCities = this.game.cities.filter(c => c.civId === 'player');
    document.getElementById('officials-modal-status').textContent = `可用人才：${candidates.length} 位（聖人 ${civ.saints.length} ・ 英雄 ${(civ.heroes || []).length}）`;

    const buildSelect = (currentVal, dataAttr) => `
      <select class="official-select" ${dataAttr}>
        <option value="">-- 暫缺（未任命） --</option>
        ${candidates.map(p => `<option value="${p.id}" ${currentVal === p.id ? 'selected' : ''}>${p.icon} ${p.name} [${p.kind}]</option>`).join('')}
      </select>
    `;

    const rolesHtml = GAME_DATA.OFFICIAL_ROLES.map(r => `
      <div class="official-row">
        <div>
          <div style="font-weight:700;font-size:13.5px;color:#fde68a;">${r.name} <span style="font-size:11px;color:#94a3b8;">[${r.group}]</span></div>
          <div style="font-size:11.5px;color:#cbd5e1;">${r.desc}</div>
        </div>
        ${buildSelect(civ.officials?.[r.id] || '', `data-role-id="${r.id}"`)}
      </div>
    `).join('');

    const govsHtml = myCities.length > 0 ? myCities.map(c => `
      <div class="official-row">
        <div>
          <div style="font-weight:700;font-size:13.5px;color:#7dd3fc;">🏙️ ${c.name} 城主</div>
          <div style="font-size:11.5px;color:#cbd5e1;">任命城主可讓該城全產出 +18%、忠誠 +12！</div>
        </div>
        ${buildSelect(c.governorId || '', `data-city-gov="${c.id}"`)}
      </div>
    `).join('') : '<div style="color:#94a3b8;font-size:12.5px;">尚未建立城市。</div>';

    const body = document.getElementById('officials-modal-body');
    body.innerHTML = `
      <div style="display:grid;grid-template-columns:1.15fr 0.85fr;gap:14px;">
        <div>
          <div class="prod-section-title" style="margin-top:0;">🏛️ 中央內閣官員（君主 / 大將軍 / 行政總理及各部長）</div>
          ${rolesHtml}
        </div>
        <div>
          <div class="prod-section-title" style="margin-top:0;">🏙️ 地方城主任命</div>
          ${govsHtml}
          <div style="margin-top:12px;background:rgba(30,41,59,0.65);border-radius:9px;padding:10px;font-size:12px;color:#cbd5e1;line-height:1.5;">
            💡 <strong>如何獲得更多優秀官員？</strong><br/>
            1. 興建神殿、學校、學院、大學提高<strong>聖人誕生機率</strong>。<br/>
            2. 讓軍隊多參與戰鬥累積經驗，晉升為 <strong>🌟 傳奇英雄</strong> 後即可出任大將軍或城主！
          </div>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-role-id]').forEach(sel => {
      sel.addEventListener('change', () => {
        this.game.assignOfficial('player', sel.dataset.roleId, sel.value);
        this.openOfficialsModal();
        this.refreshAllUI();
      });
    });
    body.querySelectorAll('[data-city-gov]').forEach(sel => {
      sel.addEventListener('change', () => {
        this.game.assignCityGovernor(Number(sel.dataset.cityGov), sel.value);
        this.openOfficialsModal();
        this.refreshAllUI();
      });
    });
    modal.classList.remove('hidden');
  }

  showRandomEventModal(ev) {
    document.getElementById('event-modal-title').textContent = `${ev.icon} 歷史事件：${ev.name}`;
    document.getElementById('event-modal-body').innerHTML = `
      <div style="font-size:52px;margin-bottom:8px;">${ev.icon}</div>
      <div style="font-size:14px;font-weight:700;color:${ev.type === 'good' ? '#4ade80' : '#f87171'};margin-bottom:10px;">
        ${ev.type === 'good' ? '✨ 帝國吉兆（正面事件）' : '⚠️ 國家危機（負面事件）'}
      </div>
      <div style="background:rgba(30,41,59,0.8);border:1px solid ${ev.type === 'good' ? '#4ade80' : '#f87171'};border-radius:10px;padding:12px;color:#f1f5f9;">
        ${ev.desc}
      </div>
    `;
    document.getElementById('event-modal').classList.remove('hidden');
  }

  async openHelpModal(tab = 'basics') {
    await BuildingLoader.ensureLoaded();
    document.querySelectorAll('#help-tabs button').forEach(b => {
      b.className = b.dataset.helpTab === tab ? 'top-btn primary' : 'top-btn';
    });
    const body = document.getElementById('help-modal-body');

    if (tab === 'basics') {
      body.innerHTML = `
        <div class="help-section"><h4>🗺️ 基本操作與左右環球循環</h4>
          <ul>
            <li><strong>地圖左右無縫循環</strong>：往東或往西拖曳即可環繞地球一圈，跨界行軍與跨海貿易皆無縫連通！</li>
            <li><strong>左鍵 / 右鍵</strong>：選取單位或城市，點擊高亮格或右鍵直接移動/攻擊；滾輪縮放、Tab 切換下個單位、Enter 結束回合。</li>
            <li><strong>雙軌生產</strong>：人員單位消耗「糧食」（空閒時自動增長人口）；建築與載具消耗「工業值」，兩條線同步運作！</li>
          </ul>
        </div>
        <div class="help-section"><h4>🎖️ 英雄、官員內閣與隨機事件</h4>
          <ul>
            <li><strong>雙軌軍隊升級</strong>：戰鬥累積經驗晉升「老兵→精銳→超級士兵→🌟 傳奇英雄」（英雄士氣 ×2 並鼓舞周圍 2 格友軍）；科技解鎖後亦可直接換裝升階兵種！</li>
            <li><strong>官員內閣</strong>：誕生聖人或英雄後，可至頂部「🎖️ 官員」任命為君主、大將軍、行政總理、各部部長或城主。</li>
            <li><strong>隨機事件</strong>：隨難度提升會遇到股市暴跌、乾旱、大水或五穀豐登、淘金熱等歷史事件。</li>
          </ul>
        </div>`;
    } else if (tab === 'terrains') {
      body.innerHTML = `<div class="pedia-grid">${Object.values(GAME_DATA.TERRAINS).map(t => `
        <div class="pedia-card">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
            <span style="display:inline-block;width:16px;height:16px;border-radius:4px;background:${t.color};border:1px solid #fff;"></span>
            <strong>${t.name}</strong>
          </div>
          <div>產出：🌾${t.food} ⚒️${t.prod} 🪙${t.gold} ・ 移動消耗：${t.passable ? t.moveCost : (t.naval ? '船艦可航行' : '不可通行')} ・ 防禦 +${Math.round(t.defense * 100)}%</div>
          <div style="color:#94a3b8;font-size:11.5px;margin-top:3px;">${t.desc || ''}</div>
        </div>`).join('')}</div>`;
    } else if (tab === 'resources') {
      const renderCat = (cat, heading) => `
        <div class="prod-section-title">${heading}</div>
        <div class="pedia-grid">${Object.values(GAME_DATA.RESOURCES).filter(r => r.cat === cat).map(r => `
          <div class="pedia-card"><strong>${r.icon} ${r.name}</strong>：🌾+${r.food} ⚒️+${r.prod} 🪙+${r.gold}${r.culture ? ` 🏛️+${r.culture}` : ''}</div>
        `).join('')}</div>`;
      body.innerHTML = renderCat('bonus', '🌾 加成資源（強化地塊產出，近海魚群/螃蟹可建漁船！）')
        + renderCat('luxury', '💎 奢侈品資源（每種全國 +4 幸福，建立貿易路線可互相分享！）')
        + renderCat('strategic', '⚡ 戰略資源（重要軍工與能源物資，建立貿易路線可互相分享！）');
    } else if (tab === 'units') {
      body.innerHTML = `<div class="pedia-grid">${Object.values(GAME_DATA.UNITS).map(u => `
        <div class="pedia-card">
          <strong>${u.icon} ${u.name}</strong> <span style="color:#7dd3fc;font-size:11px;">[${u.prodType === 'industry' ? '工業生產' : '糧食人員'}]</span><br/>
          攻 ${u.ranged || u.strength} ・ 防 ${u.defense || u.strength} ・ 破甲 ${u.armorPierce || 0}% ・ 移 ${u.move} ・ 射程 ${u.range || 1}<br/>
          <span style="color:#94a3b8;font-size:11.5px;">${u.desc}</span>
        </div>`).join('')}</div>`;
    } else if (tab === 'buildings') {
      body.innerHTML = `<div class="pedia-grid">${Object.values(GAME_DATA.BUILDINGS).map(b => `
        <div class="pedia-card" style="${b.isWonder ? 'border-color:#fde047;' : b.uniqueFor ? 'border-color:#4ade80;' : ''}">
          <strong>${b.icon} ${b.name}</strong> ${b.isWonder ? '<span style="color:#fde047;font-size:11px;">[全球唯一奇觀]</span>' : b.uniqueFor ? '<span style="color:#86efac;font-size:11px;">[文明特色建築]</span>' : ''}<br/>
          <span style="color:#cbd5e1;font-size:11.5px;">${b.desc}</span>
        </div>`).join('')}</div>`;
    }
    document.getElementById('help-modal').classList.remove('hidden');
  }

  openPoliciesModal() {
    const modal = document.getElementById('policies-modal');
    const civ = this.game.civs['player'];
    const active = civ.activePolicies || [];
    document.getElementById('policies-modal-status').textContent = `已啟用制度：${active.length} / ${Object.keys(GAME_DATA.POLICIES).length}`;

    const cardsHtml = Object.values(GAME_DATA.POLICIES).map(p => {
      const isOn = active.includes(p.id);
      const canUse = isOn || this.game.canUnlockPolicy('player', p.id);
      const reqList = [];
      if (p.reqEra !== undefined) reqList.push(`進入${GAME_DATA.ERAS[p.reqEra]?.name || '現代'}`);
      if (p.reqTechs) reqList.push(...p.reqTechs.map(t => GAME_DATA.TECHS[t]?.name || t));
      if (p.reqPolicies) reqList.push(...p.reqPolicies.map(pid => `制度「${GAME_DATA.POLICIES[pid]?.name || pid}」`));
      return `
        <div class="choice-card ${isOn ? 'selected' : ''} ${!canUse ? 'disabled' : ''}" data-policy-id="${p.id}">
          <div class="choice-card-title" style="display:flex;justify-content:space-between;align-items:center;">
            <span>${p.icon} ${p.name} <span style="font-size:11px;color:#94a3b8;">[${p.era}]</span></span>
            <span style="font-size:11.5px;color:${isOn ? '#4ade80' : canUse ? '#fde047' : '#94a3b8'}">${isOn ? '✓ 實施中（點擊停用）' : canUse ? '＋ 點擊頒布' : '🔒 未解鎖'}</span>
          </div>
          <div class="choice-card-desc">${p.desc}</div>
          <div style="font-size:11px;color:#7dd3fc;margin-top:4px;">解鎖條件：${reqList.join(' + ')}</div>
        </div>
      `;
    }).join('');

    const body = document.getElementById('policies-modal-body');
    body.innerHTML = `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;">${cardsHtml}</div>`;
    body.querySelectorAll('[data-policy-id]').forEach(el => {
      el.addEventListener('click', () => {
        if (this.game.togglePolicy('player', el.dataset.policyId)) {
          this.openPoliciesModal();
          this.refreshAllUI();
        }
      });
    });
    modal.classList.remove('hidden');
  }

  openTradeModal() {
    const modal = document.getElementById('trade-modal');
    const myRoutes = this.game.tradeRoutes.filter(r => r.civId === 'player');
    const myAir = this.game.airRoutes.filter(r => r.civId === 'player');
    const totalGold = this.game.getCivTradeGold('player') + this.game.getCivAirGold('player');
    document.getElementById('trade-modal-status').textContent = `陸海貿易 ${myRoutes.length} 條 ・ 商業航線 ${myAir.length} 條 ・ 總收益 +${totalGold} 金/回`;

    const body = document.getElementById('trade-modal-body');
    const rowsHtml = myRoutes.length > 0
      ? myRoutes.map(r => {
          const c1 = this.game.getCityById(r.fromCityId), c2 = this.game.getCityById(r.toCityId);
          return `<div class="choice-card selected" style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div class="choice-card-title">${r.mode === 'sea' ? '⛵ 海運' : '🐫 陸運'}：${c1?.name || '?'} ⇄ ${c2?.name || '?'}</div>
              <div class="choice-card-desc">${r.transportLabel} ・ 每回合收益 <strong style="color:#fde047">+${r.goldPerTurn} 金幣</strong>（雙城幸福 +5）</div>
            </div>
            <button class="top-btn danger" data-cancel-route="${r.id}">中止</button>
          </div>`;
        }).join('')
      : `<div style="color:#94a3b8;padding:8px 0;">尚無進行中的陸海自動貿易路線（需先建造「🏪 市場」並訓練商隊/商船）。</div>`;

    const airHtml = myAir.length > 0
      ? myAir.map(r => {
          const c1 = this.game.getCityById(r.fromCityId), c2 = this.game.getCityById(r.toCityId);
          return `<div class="choice-card selected" style="display:flex;justify-content:space-between;align-items:center;border-color:#38bdf8;">
            <div>
              <div class="choice-card-title">✈️ 商業航線：${c1?.name || '?'} ✈ ${c2?.name || '?'}</div>
              <div class="choice-card-desc">高空定期航班 ・ 每回合收益 <strong style="color:#fde047">+${r.goldPerTurn} 金幣</strong></div>
            </div>
            <button class="top-btn danger" data-cancel-air="${r.id}">停飛</button>
          </div>`;
        }).join('')
      : `<div style="color:#94a3b8;padding:8px 0;">尚無商業航空航線（研發「飛機」並建造「✈️ 國際機場」後可在城市面板直接開通！）。</div>`;

    const resInfo = this.game.getCivResources('player');
    const sharedHtml = resInfo.shared.length > 0
      ? resInfo.shared.map(id => `${GAME_DATA.RESOURCES[id]?.icon || ''}${GAME_DATA.RESOURCES[id]?.name || id}`).join('、')
      : '尚無（與他國建立貿易或航空路線即可自動分享對方的奢侈品與戰略資源！）';

    body.innerHTML = `
      <div style="background:rgba(30,41,59,0.65);border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:12.5px;color:#cbd5e1;line-height:1.55;">
        <strong>💡 收益倍率加成：</strong>
        ${this.game.hasTech('player', 'currency') ? '✅ 貨幣科技 (×1.5)' : '⬜ 貨幣科技 (×1.5)'} ・
        🚂 鐵路 (×4) ・ 🚄 高鐵 (×8) ・
        ${this.game.cities.some(c => c.civId === 'player' && c.buildings.includes('stock_exch')) ? '✅ 股票交易所 (+20%)' : '⬜ 股票交易所 (+20%)'}<br/>
        <strong>🤝 貿易分享獲得資源：</strong><span style="color:#86efac;">${sharedHtml}</span>（全國奢侈品共 ${resInfo.luxuryCount} 種，幸福 +${Math.min(28, resInfo.luxuryCount * 4)}）
      </div>
      <div class="prod-section-title">🐫 陸運商隊 & ⛵ 海上商船路線</div>
      ${rowsHtml}
      <div class="prod-section-title" style="margin-top:12px;">✈️ 國際商業航空航線</div>
      ${airHtml}
    `;

    body.querySelectorAll('[data-cancel-route]').forEach(btn => {
      btn.addEventListener('click', () => { this.game.cancelTradeRoute(Number(btn.dataset.cancelRoute)); this.openTradeModal(); this.refreshAllUI(); });
    });
    body.querySelectorAll('[data-cancel-air]').forEach(btn => {
      btn.addEventListener('click', () => { this.game.cancelAirRoute(Number(btn.dataset.cancelAir)); this.openTradeModal(); this.refreshAllUI(); });
    });
    modal.classList.remove('hidden');
  }

  // ------------------------------------------
  // 宗教、意識形態與聖人視窗
  // ------------------------------------------
  openSocietyModal() {
    const modal = document.getElementById('society-modal');
    const civ = this.game.civs['player'];
    const saintChance = this.game.getSaintChance('player');
    const canRel = this.game.canChooseReligion('player');
    const canIdeo = this.game.canChooseIdeology('player');

    document.getElementById('society-modal-status').textContent = `每回合聖人出現機率：🌟 ${saintChance}% ・ 已誕生聖人：${civ.saints.length} 位`;

    const relHtml = Object.values(GAME_DATA.RELIGIONS).map(r => `
      <div class="choice-card ${civ.religion === r.id ? 'selected' : ''} ${!canRel ? 'disabled' : ''}" data-rel="${r.id}">
        <div class="choice-card-title">${r.icon} ${r.name} ${civ.religion === r.id ? '✓ (目前國教)' : ''}</div>
        <div class="choice-card-desc">${r.desc}</div>
      </div>
    `).join('');

    const ideoHtml = Object.values(GAME_DATA.IDEOLOGIES).map(id => `
      <div class="choice-card ${civ.ideology === id.id ? 'selected' : ''} ${!canIdeo ? 'disabled' : ''}" data-ideo="${id.id}">
        <div class="choice-card-title">${id.icon} ${id.name} ${civ.ideology === id.id ? '✓ (現行體制)' : ''}</div>
        <div class="choice-card-desc">${id.desc}</div>
      </div>
    `).join('');

    const saintsHtml = civ.saints.length > 0
      ? civ.saints.map(s => `
          <div class="choice-card selected">
            <div class="choice-card-title">${s.icon} ${s.name} <span style="font-size:11px;color:#94a3b8">(第 ${s.turn} 回合)</span></div>
            <div class="choice-card-desc">${s.title} — ${s.desc}</div>
          </div>
        `).join('')
      : `<div style="color:#94a3b8;font-size:12.5px;padding:8px 0;">尚無聖人降臨。建造<strong>神殿、圖書館、哲學學院、大教堂、大劇院、大學</strong>或研發哲學/神學，皆可大幅提高每回合聖人誕生機率！</div>`;

    const body = document.getElementById('society-modal-body');
    body.innerHTML = `
      <div class="society-grid">
        <div class="society-col">
          <h3>🕊️ 宗教信仰 ${canRel ? '<span style="font-size:11px;color:#4ade80">(已解鎖)</span>' : '<span style="font-size:11px;color:#f87171">(需研發神秘主義)</span>'}</h3>
          ${relHtml}
        </div>
        <div class="society-col">
          <h3>🗽 意識形態 ${canIdeo ? '<span style="font-size:11px;color:#4ade80">(已解鎖)</span>' : '<span style="font-size:11px;color:#f87171">(需研發印刷術)</span>'}</h3>
          ${ideoHtml}
        </div>
        <div class="society-col">
          <h3>🌟 聖人殿堂 (目前 ${saintChance}% / 回合)</h3>
          <div style="font-size:12px;color:#fde68a;margin-bottom:8px;">每次未誕生將微幅累積保底機率，已誕生聖人永久造福帝國！</div>
          ${saintsHtml}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-rel]').forEach(el => {
      el.addEventListener('click', () => {
        if (!canRel) return;
        this.game.setReligion('player', el.dataset.rel);
        this.openSocietyModal();
        this.refreshAllUI();
      });
    });

    body.querySelectorAll('[data-ideo]').forEach(el => {
      el.addEventListener('click', () => {
        if (!canIdeo) return;
        this.game.setIdeology('player', el.dataset.ideo);
        this.openSocietyModal();
        this.refreshAllUI();
      });
    });

    modal.classList.remove('hidden');
  }

  showSaintArrivalModal(saint) {
    document.getElementById('saint-modal-body').innerHTML = `
      <div style="font-size:52px;margin-bottom:8px;">${saint.icon}</div>
      <h3 style="color:#fde047;font-size:22px;margin-bottom:4px;">${saint.name}</h3>
      <div style="color:#7dd3fc;font-size:13px;margin-bottom:12px;">${saint.title}</div>
      <div style="background:rgba(30,41,59,0.8);border:1px solid rgba(212,175,55,0.4);border-radius:10px;padding:12px;color:#f1f5f9;">
        ${saint.desc}
      </div>
    `;
    document.getElementById('saint-modal').classList.remove('hidden');
  }

  // ------------------------------------------
  // 5 時代 22 項科技樹視窗
  // ------------------------------------------
  openTechModal() {
    const modal = document.getElementById('tech-modal');
    const colsWrap = document.getElementById('tech-columns');
    const statusEl = document.getElementById('tech-modal-status');
    const civ = this.game.civs['player'];
    const yields = this.game.getCivYields('player');

    statusEl.textContent = `科研產出：+${yields.science}/回 ・ 已完成 ${civ.techs.length} / ${Object.keys(GAME_DATA.TECHS).length}`;
    colsWrap.innerHTML = '';

    for (const era of GAME_DATA.ERAS) {
      const col = document.createElement('div');
      col.className = 'era-column';
      const stepLabel = era.baseYears >= 1 ? `${era.baseYears}年/回` : era.baseYears === 0.5 ? '半年/回' : '1季/回';
      col.innerHTML = `<div class="era-header">${era.name}<div style="font-size:10.5px;color:#94a3b8;font-weight:500;">刻度約 ${stepLabel}</div></div>`;

      // 按主題軌道 (track) 排序，大幅減少跨線交錯！
      const eraTechs = Object.values(GAME_DATA.TECHS)
        .filter(t => t.era === era.id)
        .sort((a, b) => (a.track ?? 2) - (b.track ?? 2));

      for (const tech of eraTechs) {
        const researched = civ.techs.includes(tech.id);
        const researching = civ.currentTech === tech.id;
        const avail = this.game.canResearchTech('player', tech.id);
        const scaledCost = this.game.getScaledCost(tech.cost);
        const prog = civ.techProgress[tech.id] || 0;
        const turns = Math.max(1, Math.ceil((scaledCost - prog) / yields.science));
        const prereqNames = tech.prereqs.map(p => GAME_DATA.TECHS[p]?.name || p).join(' + ');

        const node = document.createElement('div');
        node.className = `tech-node ${researched ? 'researched' : researching ? 'researching' : avail ? 'available' : 'locked'}`;
        node.dataset.techId = tech.id;
        node.innerHTML = `
          <div class="tech-node-top">
            <span class="tech-name">${tech.name}</span>
            <span class="tech-cost">${researched ? '✓ 已完成' : `${turns}回 (${prog}/${scaledCost})`}</span>
          </div>
          <div class="tech-unlocks">解鎖：${tech.unlocksText}</div>
          ${prereqNames ? `<div class="tech-prereq-tag">前置：${prereqNames}</div>` : ''}
          ${researching ? `<div class="tech-status-badge" style="color:#38bdf8">🔬 研發中...</div>` : ''}
        `;
        node.addEventListener('mouseenter', () => this.highlightTechPath(tech.id));
        node.addEventListener('mouseleave', () => this.highlightTechPath(null));

        if (avail && !researched) {
          node.addEventListener('click', () => {
            civ.currentTech = tech.id;
            this.game.addLog(`開始研發科技：【${tech.name}】`, 'tech');
            this.openTechModal();
            this.renderTopBar();
            this.renderLog();
          });
        }
        col.appendChild(node);
      }
      colsWrap.appendChild(col);
    }

    modal.classList.remove('hidden');
    requestAnimationFrame(() => this.drawTechLines());
  }

  highlightTechPath(focusId) {
    const wrap = document.getElementById('tech-tree-canvas-wrap');
    const nodes = wrap.querySelectorAll('.tech-node');
    const paths = wrap.querySelectorAll('#tech-lines-svg path');

    if (!focusId) {
      nodes.forEach(n => n.classList.remove('dimmed', 'prereq-hl', 'next-hl'));
      paths.forEach(p => {
        p.style.opacity = p.dataset.active === '1' ? '0.65' : '0.22';
        p.setAttribute('stroke-width', p.dataset.active === '1' ? '2.0' : '1.2');
        p.setAttribute('stroke', p.dataset.active === '1' ? '#4ade80' : '#94a3b8');
      });
      return;
    }

    const focusTech = GAME_DATA.TECHS[focusId];
    const prereqSet = new Set(focusTech.prereqs);
    const nextSet = new Set(Object.values(GAME_DATA.TECHS).filter(t => t.prereqs.includes(focusId)).map(t => t.id));

    nodes.forEach(n => {
      const id = n.dataset.techId;
      n.classList.remove('dimmed', 'prereq-hl', 'next-hl');
      if (id === focusId) return;
      if (prereqSet.has(id)) n.classList.add('prereq-hl');
      else if (nextSet.has(id)) n.classList.add('next-hl');
      else n.classList.add('dimmed');
    });

    paths.forEach(p => {
      const from = p.dataset.from, to = p.dataset.to;
      if (to === focusId) {
        p.style.opacity = '1'; p.setAttribute('stroke', '#f59e0b'); p.setAttribute('stroke-width', '3.2');
      } else if (from === focusId) {
        p.style.opacity = '1'; p.setAttribute('stroke', '#38bdf8'); p.setAttribute('stroke-width', '3.2');
      } else {
        p.style.opacity = '0.08'; p.setAttribute('stroke-width', '1');
      }
    });
  }

  drawTechLines() {
    const svg = document.getElementById('tech-lines-svg');
    const wrap = document.getElementById('tech-tree-canvas-wrap');
    const wrapRect = wrap.getBoundingClientRect();
    const civ = this.game.civs['player'];
    svg.innerHTML = `
      <defs>
        <marker id="tech-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" />
        </marker>
      </defs>
    `;

    for (const tech of Object.values(GAME_DATA.TECHS)) {
      const targetEl = wrap.querySelector(`.tech-node[data-tech-id="${tech.id}"]`);
      if (!targetEl) continue;
      const tRect = targetEl.getBoundingClientRect();
      const x2 = tRect.left - wrapRect.left;
      const y2 = tRect.top - wrapRect.top + tRect.height / 2;

      for (const preId of tech.prereqs) {
        const preEl = wrap.querySelector(`.tech-node[data-tech-id="${preId}"]`);
        if (!preEl) continue;
        const pRect = preEl.getBoundingClientRect();
        const x1 = pRect.right - wrapRect.left;
        const y1 = pRect.top - wrapRect.top + pRect.height / 2;
        const cx = (x1 + x2) / 2;

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2 - 2} ${y2}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('marker-end', 'url(#tech-arrow)');
        const activeLine = civ.techs.includes(preId);
        path.dataset.from = preId;
        path.dataset.to = tech.id;
        path.dataset.active = activeLine ? '1' : '0';
        path.setAttribute('stroke', activeLine ? '#4ade80' : '#94a3b8');
        path.setAttribute('stroke-width', activeLine ? '2.0' : '1.2');
        path.style.opacity = activeLine ? '0.65' : '0.22';
        svg.appendChild(path);
      }
    }
  }

  bindAudioControls() {
    const am = window.AudioManager;
    if (!am) return;
    const btnAudio = document.getElementById('btn-audio');
    const pop = document.getElementById('audio-popover');
    const btnClose = document.getElementById('btn-close-audio');
    const chkBgm = document.getElementById('chk-bgm-enabled');
    const chkSfx = document.getElementById('chk-sfx-enabled');
    const rngBgm = document.getElementById('rng-bgm-vol');
    const rngSfx = document.getElementById('rng-sfx-vol');
    const selTrack = document.getElementById('sel-bgm-track');

    if (btnAudio && pop) {
      btnAudio.addEventListener('click', (e) => {
        e.stopPropagation();
        pop.classList.toggle('hidden');
        this.refreshAudioUI();
      });
      document.addEventListener('click', (e) => {
        if (!pop.classList.contains('hidden') && !pop.contains(e.target) && e.target !== btnAudio) {
          pop.classList.add('hidden');
        }
      });
    }
    if (btnClose && pop) {
      btnClose.addEventListener('click', () => pop.classList.add('hidden'));
    }
    if (chkBgm) {
      chkBgm.addEventListener('change', () => {
        am.setBgmEnabled(chkBgm.checked);
        this.refreshAudioUI();
      });
    }
    if (chkSfx) {
      chkSfx.addEventListener('change', () => {
        am.setSfxEnabled(chkSfx.checked);
        this.refreshAudioUI();
      });
    }
    if (rngBgm) {
      rngBgm.addEventListener('input', () => {
        am.setBgmVolume(Number(rngBgm.value) / 100);
        this.refreshAudioUI();
      });
    }
    if (rngSfx) {
      rngSfx.addEventListener('input', () => {
        am.setSfxVolume(Number(rngSfx.value) / 100);
        this.refreshAudioUI();
      });
      rngSfx.addEventListener('change', () => am.playSfx('select'));
    }
    if (selTrack) {
      selTrack.addEventListener('change', () => {
        am.setBgmMode(selTrack.value);
        if (selTrack.value === 'auto') am.syncWithGame(this.game);
        this.refreshAudioUI();
      });
    }

    // 輕量全域按鈕點擊音效
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      if (btn.id === 'btn-end-turn') return; // endTurn 已有戰鼓音效
      am.playSfx('click');
      if (am.unlocked && am.bgmEnabled) this.refreshAudioUI();
    });

    this.refreshAudioUI();
  }

  refreshAudioUI() {
    const am = window.AudioManager;
    if (!am) return;
    const btnAudio = document.getElementById('btn-audio');
    const chkBgm = document.getElementById('chk-bgm-enabled');
    const chkSfx = document.getElementById('chk-sfx-enabled');
    const rngBgm = document.getElementById('rng-bgm-vol');
    const rngSfx = document.getElementById('rng-sfx-vol');
    const valBgm = document.getElementById('val-bgm-vol');
    const valSfx = document.getElementById('val-sfx-vol');
    const selTrack = document.getElementById('sel-bgm-track');
    const nowPlaying = document.getElementById('audio-now-playing');

    const bgmPct = Math.round(am.bgmVolume * 100);
    const sfxPct = Math.round(am.sfxVolume * 100);
    if (chkBgm) chkBgm.checked = am.bgmEnabled;
    if (chkSfx) chkSfx.checked = am.sfxEnabled;
    if (rngBgm) rngBgm.value = String(bgmPct);
    if (rngSfx) rngSfx.value = String(sfxPct);
    if (valBgm) valBgm.textContent = `${bgmPct}%`;
    if (valSfx) valSfx.textContent = `${sfxPct}%`;
    if (selTrack) selTrack.value = am.bgmMode;
    if (btnAudio) {
      const muted = !am.bgmEnabled && !am.sfxEnabled;
      btnAudio.textContent = muted ? '🔇 靜音' : (am.bgmEnabled ? '🔊 音效' : '🔉 僅音效');
    }
    if (nowPlaying) {
      if (!am.bgmEnabled) {
        nowPlaying.textContent = '♪ 背景音樂已關閉';
      } else {
        const meta = am.getTrackMeta(am.currentTrackId || am.desiredTrackId);
        nowPlaying.textContent = am.unlocked ? `♪ 播放中：${meta.name}` : `♪ 待命：${meta.name}（點擊畫面啟動）`;
      }
    }
  }

  closeAllModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
  }

  checkAndShowGameOver() {
    if (!this.game.winner || this.game.continueAfterWin) return;
    const modal = document.getElementById('gameover-modal');
    const title = document.getElementById('gameover-title');
    const body = document.getElementById('gameover-body');
    const civ = this.game.civs['player'];

    if (this.game.winner === 'player') {
      if (this.game.victoryType === 'science') {
        title.textContent = '🚀 科技勝利！';
        body.innerHTML = `<p>恭喜 <strong>${civ.leaderName}</strong>！<strong>${civ.name}</strong> 於第 ${this.game.turn} 回合（${this.game.getYearString()}）成功發射星際太空船！</p>`;
      } else {
        title.textContent = '🏆 征服勝利！';
        body.innerHTML = `<p>恭喜 <strong>${civ.leaderName}</strong>！<strong>${civ.name}</strong> 於第 ${this.game.turn} 回合（${this.game.getYearString()}）統一整個大陸，成就霸業！</p>`;
      }
    } else {
      title.textContent = '💀 帝國覆滅';
      body.innerHTML = `<p>很遺憾，所有城市與移民團皆已失守。歡迎返回主選單重新開啟新的征程！</p>`;
    }
    modal.classList.remove('hidden');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.gameUI = new GameUI();
});
