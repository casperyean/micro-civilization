// ==========================================
// 微文明：帝國崛起 — 本機 SQLite 資料庫模組 (Node 24 內建 node:sqlite)
// 資料庫檔案位置：D:\SourceCode\Games\001\data\game.db
// ==========================================

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'game.db');
const db = new DatabaseSync(DB_PATH);

// 啟用 WAL 模式與外鍵約束，確保斷電/異常關閉時存檔不損毀
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT NOT NULL DEFAULT 'local',   -- 'local' | 'google' | 'wechat'
    handle TEXT NOT NULL,                     -- 帳號 / Email / 微信號
    display_name TEXT NOT NULL,               -- 遊戲內領袖顯示名稱
    password_hash TEXT,                       -- scrypt 雜湊（第三方登入可為 NULL）
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    last_login_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(provider, handle)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS saves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    slot_name TEXT NOT NULL DEFAULT '自動存檔',
    player_name TEXT NOT NULL,
    civ_name TEXT NOT NULL,
    civ_icon TEXT NOT NULL DEFAULT '🏛️',
    turn INTEGER NOT NULL DEFAULT 1,
    year_str TEXT NOT NULL DEFAULT '',
    cities_count INTEGER NOT NULL DEFAULT 0,
    map_size TEXT NOT NULL DEFAULT 'medium',
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, slot_name)
  );
`);

// ------------------------------------------
// 密碼安全雜湊工具 (scrypt + 隨機鹽)
// ------------------------------------------
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  db.prepare("UPDATE users SET last_login_at = datetime('now', 'localtime') WHERE id = ?").run(userId);
  return token;
}

// ------------------------------------------
// 帳號管理 API 函式
// ------------------------------------------
function registerLocalUser(handle, password, displayName) {
  const cleanHandle = String(handle || '').trim().toLowerCase();
  const cleanName = String(displayName || '').trim() || cleanHandle;
  if (!cleanHandle || cleanHandle.length < 3) throw new Error('帳號長度至少需 3 個字元');
  if (!password || password.length < 4) throw new Error('密碼長度至少需 4 個字元');

  const existing = db.prepare("SELECT id FROM users WHERE provider = 'local' AND handle = ?").get(cleanHandle);
  if (existing) throw new Error('此帳號已被註冊，請直接登入或更換帳號名稱');

  const pwHash = hashPassword(password);
  const res = db.prepare("INSERT INTO users (provider, handle, display_name, password_hash) VALUES ('local', ?, ?, ?)")
    .run(cleanHandle, cleanName, pwHash);
  const userId = Number(res.lastInsertRowid);
  const token = createSession(userId);
  const user = db.prepare('SELECT id, provider, handle, display_name, created_at FROM users WHERE id = ?').get(userId);
  return { user, token };
}

function loginLocalUser(handle, password) {
  const cleanHandle = String(handle || '').trim().toLowerCase();
  const row = db.prepare("SELECT * FROM users WHERE provider = 'local' AND handle = ?").get(cleanHandle);
  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new Error('帳號或密碼錯誤');
  }
  const token = createSession(row.id);
  return {
    user: { id: row.id, provider: row.provider, handle: row.handle, display_name: row.display_name, created_at: row.created_at },
    token
  };
}

// 第三方帳號（Google / 微信）本機綁定或登入（未來接上正式 OAuth 後直接呼叫此函式即可）
function loginOrCreateExternalUser(provider, handle, displayName) {
  if (!['google', 'wechat'].includes(provider)) throw new Error('不支援的登入來源');
  const cleanHandle = String(handle || '').trim().toLowerCase();
  const cleanName = String(displayName || '').trim() || cleanHandle.split('@')[0];
  if (!cleanHandle) throw new Error('請輸入帳號識別名稱');

  let row = db.prepare('SELECT * FROM users WHERE provider = ? AND handle = ?').get(provider, cleanHandle);
  if (!row) {
    const res = db.prepare('INSERT INTO users (provider, handle, display_name) VALUES (?, ?, ?)').run(provider, cleanHandle, cleanName);
    row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(res.lastInsertRowid));
  } else if (cleanName && cleanName !== row.display_name) {
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(cleanName, row.id);
    row.display_name = cleanName;
  }
  const token = createSession(row.id);
  return {
    user: { id: row.id, provider: row.provider, handle: row.handle, display_name: row.display_name, created_at: row.created_at },
    token
  };
}

function getUserByToken(token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.provider, u.handle, u.display_name, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { id: row.id, provider: row.provider, handle: row.handle, display_name: row.display_name, created_at: row.created_at };
}

function logoutSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

// ------------------------------------------
// 存檔管理 API 函式（支援每位玩家多槽位存檔！）
// ------------------------------------------
function listSaves(userId) {
  return db.prepare(`
    SELECT id, slot_name, player_name, civ_name, civ_icon, turn, year_str, cities_count, map_size, updated_at,
           length(payload_json) AS size_bytes
    FROM saves
    WHERE user_id = ?
    ORDER BY updated_at DESC
  `).all(userId);
}

function upsertSave(userId, slotName, summary, payloadObj) {
  const cleanSlot = String(slotName || '快速存檔').trim().slice(0, 32) || '快速存檔';
  const payloadJson = JSON.stringify(payloadObj);
  db.prepare(`
    INSERT INTO saves (user_id, slot_name, player_name, civ_name, civ_icon, turn, year_str, cities_count, map_size, payload_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))
    ON CONFLICT(user_id, slot_name) DO UPDATE SET
      player_name = excluded.player_name,
      civ_name = excluded.civ_name,
      civ_icon = excluded.civ_icon,
      turn = excluded.turn,
      year_str = excluded.year_str,
      cities_count = excluded.cities_count,
      map_size = excluded.map_size,
      payload_json = excluded.payload_json,
      updated_at = datetime('now', 'localtime')
  `).run(
    userId,
    cleanSlot,
    summary.playerName || '君主',
    summary.civName || '帝國',
    summary.civIcon || '🏛️',
    summary.turn || 1,
    summary.year || '',
    summary.cities || 0,
    payloadObj.settings?.mapSize || 'medium',
    payloadJson
  );
  return db.prepare('SELECT id, slot_name, player_name, civ_name, civ_icon, turn, year_str, cities_count, map_size, updated_at FROM saves WHERE user_id = ? AND slot_name = ?').get(userId, cleanSlot);
}

function getSaveById(userId, saveId) {
  const row = db.prepare('SELECT * FROM saves WHERE id = ? AND user_id = ?').get(Number(saveId), userId);
  if (!row) return null;
  return {
    id: row.id,
    slot_name: row.slot_name,
    updated_at: row.updated_at,
    payload: JSON.parse(row.payload_json)
  };
}

function deleteSaveById(userId, saveId) {
  const res = db.prepare('DELETE FROM saves WHERE id = ? AND user_id = ?').run(Number(saveId), userId);
  return res.changes > 0;
}

module.exports = {
  DB_PATH,
  registerLocalUser,
  loginLocalUser,
  loginOrCreateExternalUser,
  getUserByToken,
  logoutSession,
  listSaves,
  upsertSave,
  getSaveById,
  deleteSaveById
};
