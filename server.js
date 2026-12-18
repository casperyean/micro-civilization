// ==========================================
// 微文明：帝國崛起 — 本機零依賴遊戲伺服器與 SQLite API
// 啟動方式：node server.js  (或雙擊 start_game.bat)
// ==========================================

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.mp3':  'audio/mpeg',
  '.ogg':  'audio/ogg',
  '.wav':  'audio/wav'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('請求內容過大'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new Error('JSON 格式錯誤')); }
    });
    req.on('error', reject);
  });
}

function getAuthToken(req) {
  const auth = req.headers['authorization'] || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return null;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS'
    });
    res.end();
    return;
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  try {
    // === 健康檢查 ===
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, db: 'sqlite', dbPath: db.DB_PATH });
    }

    // === 帳號管理 API ===
    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = db.registerLocalUser(body.handle, body.password, body.displayName);
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = (body.provider === 'google' || body.provider === 'wechat')
        ? db.loginOrCreateExternalUser(body.provider, body.handle, body.displayName)
        : db.loginLocalUser(body.handle, body.password);
      return sendJson(res, 200, { ok: true, ...result });
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = db.getUserByToken(getAuthToken(req));
      if (!user) return sendJson(res, 401, { ok: false, error: '尚未登入或連線已過期' });
      return sendJson(res, 200, { ok: true, user });
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      db.logoutSession(getAuthToken(req));
      return sendJson(res, 200, { ok: true });
    }

    // === 存檔管理 API（需登入） ===
    if (pathname === '/api/saves' && req.method === 'GET') {
      const user = db.getUserByToken(getAuthToken(req));
      if (!user) return sendJson(res, 401, { ok: false, error: '請先登入帳號' });
      return sendJson(res, 200, { ok: true, saves: db.listSaves(user.id) });
    }

    if (pathname === '/api/saves' && req.method === 'POST') {
      const user = db.getUserByToken(getAuthToken(req));
      if (!user) return sendJson(res, 401, { ok: false, error: '請先登入帳號' });
      const body = await readJsonBody(req);
      const saved = db.upsertSave(user.id, body.slotName, body.summary || {}, body.payload || {});
      return sendJson(res, 200, { ok: true, save: saved });
    }

    const saveMatch = pathname.match(/^\/api\/saves\/(\d+)$/);
    if (saveMatch && req.method === 'GET') {
      const user = db.getUserByToken(getAuthToken(req));
      if (!user) return sendJson(res, 401, { ok: false, error: '請先登入帳號' });
      const row = db.getSaveById(user.id, saveMatch[1]);
      if (!row) return sendJson(res, 404, { ok: false, error: '找不到此存檔' });
      return sendJson(res, 200, { ok: true, save: row });
    }

    if (saveMatch && req.method === 'DELETE') {
      const user = db.getUserByToken(getAuthToken(req));
      if (!user) return sendJson(res, 401, { ok: false, error: '請先登入帳號' });
      const deleted = db.deleteSaveById(user.id, saveMatch[1]);
      return sendJson(res, 200, { ok: true, deleted });
    }

    // === 靜態檔案服務（安全限制在專案目錄內） ===
    const relPath = pathname === '/' ? '/index.html' : pathname;
    const safePath = path.normalize(path.join(ROOT, relPath));
    if (!safePath.startsWith(ROOT) || safePath.includes(`${path.sep}data${path.sep}`) || safePath.endsWith('db.js') || safePath.endsWith('server.js')) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
      const ext = path.extname(safePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(safePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not Found');
    }
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message || '伺服器處理錯誤' });
  }
});

if (require.main === module) {
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`==============================================`);
    console.log(`🏛️  微文明：帝國崛起 — 本機 SQLite 伺服器已啟動`);
    console.log(`🌐  遊戲網址：http://localhost:${PORT}`);
    console.log(`💾  資料庫檔：${db.DB_PATH}`);
    console.log(`==============================================`);
  });
}

module.exports = { server };
