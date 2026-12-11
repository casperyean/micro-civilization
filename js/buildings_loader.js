// ==========================================
// 建築資料按需載入器 (On-Demand Building Loader)
// 支援 http:// 與 file:// 雙模式，用到建築資料時自動動態載入並快取！
// ==========================================

const BuildingLoader = {
  _loaded: false,
  _promise: null,

  loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('無法載入建築資料檔：' + src));
      document.head.appendChild(s);
    });
  },

  async ensureLoaded() {
    if (this._loaded) return GAME_DATA.BUILDINGS;
    if (this._promise) return this._promise;

    this._promise = (async () => {
      const tasks = [];
      if (!window.STANDARD_BUILDINGS_DATA) tasks.push(this.loadScript('js/buildings_standard.js'));
      if (!window.UNIQUE_BUILDINGS_DATA) tasks.push(this.loadScript('js/buildings_unique.js'));
      if (tasks.length > 0) await Promise.all(tasks);

      GAME_DATA.BUILDINGS = {
        ...(window.STANDARD_BUILDINGS_DATA || {}),
        ...(window.UNIQUE_BUILDINGS_DATA || {})
      };
      this._loaded = true;
      return GAME_DATA.BUILDINGS;
    })();

    return this._promise;
  }
};
