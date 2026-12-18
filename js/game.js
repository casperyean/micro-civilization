// ==========================================
// 微文明：帝國崛起 — 貿易・交通・都會完全版核心引擎
// ==========================================

class GameEngine {
  constructor() {
    this.settings = {
      playerName: '開國君主',
      civId: 'china',
      mapSize: 'medium',
      difficulty: 'normal',
      gameSpeed: 'standard'
    };
    this.width = 26;
    this.height = 18;
    this.tiles = [];
    this.civs = {};
    this.cities = [];
    this.units = [];
    this.tradeRoutes = []; // 自動貿易線路（陸運商隊 & 海運商船）
    this.airRoutes = [];   // 商業航空航線（機場間客貨運）
    this.builtWonders = {}; // 全球唯一世界奇觀紀錄 { wonderId: { civId, cityName, turn } }
    this.turn = 1;
    this.currentYear = -4000;
    this.nextId = 1;
    this.logs = [];
    this.floatingTexts = [];
    this.winner = null;
    this.victoryType = null;
    this.continueAfterWin = false;
    this.pendingSaintEvent = null;
    this.pendingRandomEvent = null;
    this._visibleSets = {};    // 增量視野追蹤，避免每步掃描整張大地圖
    this.minimapDirty = true;  // 小地圖快取髒旗標
  }

  newGame(options = {}) {
    this.settings = {
      playerName: (options.playerName || '開國君主').trim() || '開國君主',
      civId: options.civId || 'china',
      mapSize: options.mapSize || 'medium',
      difficulty: options.difficulty || 'normal',
      gameSpeed: options.gameSpeed || 'standard'
    };

    const mapCfg = GAME_DATA.MAP_SIZES[this.settings.mapSize] || GAME_DATA.MAP_SIZES.medium;
    const diffCfg = GAME_DATA.DIFFICULTIES[this.settings.difficulty] || GAME_DATA.DIFFICULTIES.normal;
    this.width = mapCfg.width;
    this.height = mapCfg.height;

    this.turn = 1;
    this.currentYear = -4000;
    this.nextId = 1;
    this.cities = [];
    this.units = [];
    this.tradeRoutes = [];
    this.airRoutes = [];
    this.builtWonders = {};
    this.logs = [];
    this.floatingTexts = [];
    this.winner = null;
    this.victoryType = null;
    this.continueAfterWin = false;
    this.pendingSaintEvent = null;
    this.pendingRandomEvent = null;
    this._visibleSets = {};    // 增量視野追蹤，避免每步掃描整張大地圖
    this.minimapDirty = true;  // 小地圖快取髒旗標

    this.civs = {};
    const playerTemplate = GAME_DATA.CIVS.find(c => c.id === this.settings.civId) || GAME_DATA.CIVS[0];
    this.civs['player'] = this.createCivState('player', playerTemplate, false, diffCfg.startGold, this.settings.playerName);

    const otherTemplates = GAME_DATA.CIVS.filter(c => c.id !== playerTemplate.id);
    for (let i = otherTemplates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [otherTemplates[i], otherTemplates[j]] = [otherTemplates[j], otherTemplates[i]];
    }
    for (const tpl of otherTemplates.slice(0, mapCfg.aiCount)) {
      this.civs[tpl.id] = this.createCivState(tpl.id, tpl, true, 65, tpl.name);
    }

    this.generateMap();
    this.spawnInitialCivs(diffCfg.aiBonusWarrior);
    this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    }

    this.addLog(`👑 ${this.settings.playerName} 統帥【${playerTemplate.name}】踏上歷史舞台！請先以移民團建城並選擇科技。`, 'good');
  }

  createCivState(id, tpl, isAI, startGold, leaderName) {
    return {
      id, templateId: tpl.id, name: tpl.name, leaderName, icon: tpl.icon, isAI,
      color: tpl.color, borderColor: tpl.borderColor, fillTint: tpl.fillTint,
      cityNames: [...tpl.cityNames], cityNameIdx: 0,
      gold: startGold,
      techs: ['agriculture'],
      currentTech: isAI ? 'mining' : null,
      techProgress: {},
      religion: null, ideology: null,
      activePolicies: [], // 啟用中的制度／政策列表
      saints: [], saintPity: 0, saintCultureBonus: 0,
      totalCulture: 0, // 帝國累計總文化值
      heroes: [], // 晉升為英雄的傳奇將領
      officials: { monarch: 'founder', general: null, premier: null, min_justice: null, min_edu: null, min_agri: null, min_prod: null },
      alive: true
    };
  }

  getSpeedCfg() { return GAME_DATA.GAME_SPEEDS[this.settings.gameSpeed] || GAME_DATA.GAME_SPEEDS.standard; }
  getDiffCfg()  { return GAME_DATA.DIFFICULTIES[this.settings.difficulty] || GAME_DATA.DIFFICULTIES.normal; }

  getScaledCost(baseCost) {
    return Math.max(5, Math.round(baseCost * this.getSpeedCfg().costMult));
  }

  getItemProductionCost(civId, kind, id) {
    const def = kind === 'unit' ? GAME_DATA.UNITS[id] : GAME_DATA.BUILDINGS[id];
    if (!def) return 9999;
    let cost = this.getScaledCost(def.cost);
    if (kind === 'building' && id === 'spaceship') {
      if (this.hasTech(civId, 'reusable_rockets')) cost = Math.max(30, Math.round(cost * 0.55));
      if (this.hasPolicy(civId, 'space_treaty')) cost = Math.max(25, Math.round(cost * 0.85));
      if (this.builtWonders['iss_wonder']?.civId === civId) cost = Math.max(20, Math.round(cost * 0.80));
    }
    return cost;
  }

  hasPolicy(civId, policyId) {
    const civ = this.civs[civId];
    return civ && Array.isArray(civ.activePolicies) && civ.activePolicies.includes(policyId);
  }

  canUnlockPolicy(civId, policyId) {
    const civ = this.civs[civId];
    const p = GAME_DATA.POLICIES[policyId];
    if (!civ || !p) return false;
    if (p.reqEra !== undefined && this.getCivEra(civId) < p.reqEra) return false;
    if (p.reqTechs && !p.reqTechs.every(t => this.hasTech(civId, t))) return false;
    if (p.reqPolicies && !p.reqPolicies.every(pid => this.hasPolicy(civId, pid))) return false;
    return true;
  }

  togglePolicy(civId, policyId) {
    const civ = this.civs[civId];
    const p = GAME_DATA.POLICIES[policyId];
    if (!civ || !p) return false;
    if (!Array.isArray(civ.activePolicies)) civ.activePolicies = [];
    if (civ.activePolicies.includes(policyId)) {
      civ.activePolicies = civ.activePolicies.filter(id => id !== policyId);
      if (civId === 'player') this.addLog(`📜 已停用制度政策：【${p.name}】。`, 'warn');
      return true;
    }
    if (!this.canUnlockPolicy(civId, policyId)) return false;
    civ.activePolicies.push(policyId);
    if (civId === 'player') this.addLog(`📜 正式頒布制度政策：【${p.icon} ${p.name}】！`, 'tech');
    return true;
  }

  getCivEra(civId) {
    const civ = this.civs[civId];
    if (!civ) return 0;
    let maxEra = 0;
    for (const tId of civ.techs) {
      const td = GAME_DATA.TECHS[tId];
      if (td && td.era > maxEra) maxEra = td.era;
    }
    return maxEra;
  }

  getWorldEra() {
    let maxEra = 0;
    for (const cid of Object.keys(this.civs)) maxEra = Math.max(maxEra, this.getCivEra(cid));
    return maxEra;
  }

  getCurrentYearsPerTurn() {
    const era = this.getWorldEra();
    const eraDef = GAME_DATA.ERAS[era] || GAME_DATA.ERAS[0];
    const raw = eraDef.baseYears * (this.getSpeedCfg().timeMult || 1.0);
    if (raw >= 1) return Math.max(1, Math.round(raw));
    if (raw >= 0.35) return 0.5;
    return 0.25;
  }

  getTimeScaleLabel() {
    const step = this.getCurrentYearsPerTurn();
    if (step >= 1) return `${step}年/回`;
    if (step === 0.5) return '半年/回';
    return '1季/回';
  }

  // ------------------------------------------
  // 程序化地圖生成（保留豐富海岸與群島以利海上貿易）
  // ------------------------------------------
  generateMap() {
    this.tiles = [];
    const seed1 = Math.random() * 1000;
    const seed2 = Math.random() * 1000;

    const hash = (x, y, s) => {
      const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
      return n - Math.floor(n);
    };

    const smoothNoise = (x, y, scale, s) => {
      const gx = x / scale, gy = y / scale;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const fx = gx - x0, fy = gy - y0;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      return hash(x0, y0, s) * (1 - u) * (1 - v)
           + hash(x0 + 1, y0, s) * u * (1 - v)
           + hash(x0, y0 + 1, s) * (1 - u) * v
           + hash(x0 + 1, y0 + 1, s) * u * v;
    };

    for (let r = 0; r < this.height; r++) {
      const rowArr = [];
      for (let c = 0; c < this.width; c++) {
        // 僅在南北極衰減，東西向無縫環繞形成多座自然大陸與海洋
        const ny = (r / (this.height - 1)) * 2 - 1;
        const polarFalloff = Math.max(0, 1 - ny * ny * 1.05);
        const angle = (c / this.width) * Math.PI * 2;
        const cx = Math.cos(angle) * (this.width / (Math.PI * 2));
        const cz = Math.sin(angle) * (this.width / (Math.PI * 2));

        const scale1 = Math.max(5.5, this.width / 8.5);
        const e1 = smoothNoise(cx + 50, r + cz * 0.35, scale1, seed1);
        const e2 = smoothNoise(c, r, 3.2, seed1 + 31) * 0.38;
        const elevation = (e1 * 0.72 + e2 * 0.28) * 0.78 + polarFalloff * 0.36;
        const moisture = smoothNoise(c, r, Math.max(4.5, this.width / 10), seed2);

        let terrain = 'ocean';
        if (elevation < 0.36) terrain = 'ocean';
        else if (elevation < 0.45) terrain = 'coast';
        else if (elevation > 0.87) terrain = 'mountain';
        else if (elevation > 0.74) terrain = 'hills';
        else {
          if (moisture > 0.62) terrain = 'forest';
          else if (moisture > 0.41) terrain = 'grassland';
          else if (moisture > 0.23) terrain = 'plains';
          else terrain = 'desert';
        }

        rowArr.push({
          col: c, row: r, terrain,
          resource: null, improvement: null,
          road: false, roadLevel: 0, // 0=無, 1=道路, 2=鐵路, 3=高鐵
          owner: null, cityId: null,
          explored: {}, visible: {},
          ruinLooted: false
        });
      }
      this.tiles.push(rowArr);
    }

    for (let r = 0; r < this.height; r++) {
      for (let c = 0; c < this.width; c++) {
        const t = this.tiles[r][c];
        if (t.terrain === 'ocean') {
          const ns = Hex.getNeighbors(c, r, this.width, this.height);
          if (ns.some(n => GAME_DATA.TERRAINS[this.tiles[n.row][n.col].terrain].passable)) t.terrain = 'coast';
        }
      }
    }

    const resKeys = Object.keys(GAME_DATA.RESOURCES);
    for (let r = 0; r < this.height; r++) {
      for (let c = 0; c < this.width; c++) {
        const t = this.tiles[r][c];
        if (Math.random() < 0.14) {
          const cands = resKeys.filter(k => GAME_DATA.RESOURCES[k].terrains.includes(t.terrain));
          if (cands.length > 0) t.resource = cands[Math.floor(Math.random() * cands.length)];
        }
      }
    }
  }

  spawnInitialCivs(aiBonusWarrior = 0) {
    const candidates = [];
    for (let r = 2; r < this.height - 2; r++) {
      for (let c = 2; c < this.width - 2; c++) {
        const t = this.tiles[r][c];
        if (t.terrain === 'grassland' || t.terrain === 'plains') {
          const ns = Hex.getNeighbors(c, r, this.width, this.height);
          const landCount = ns.filter(n => GAME_DATA.TERRAINS[this.tiles[n.row][n.col].terrain].passable).length;
          if (landCount >= 4) candidates.push({ col: c, row: r });
        }
      }
    }

    const chosen = [];
    for (const civ of Object.values(this.civs)) {
      let best = null, bestScore = -1;
      for (const cand of candidates) {
        let minDist = 999;
        for (const ch of chosen) minDist = Math.min(minDist, Hex.distance(cand.col, cand.row, ch.col, ch.row));
        const score = chosen.length === 0 ? Math.random() : minDist + Math.random() * 1.5;
        if (score > bestScore) { bestScore = score; best = cand; }
      }
      if (!best) {
        best = { col: Math.floor(this.width / 2), row: Math.floor(this.height / 2) };
        this.tiles[best.row][best.col].terrain = 'grassland';
      }
      chosen.push(best);

      this.createUnit(civ.id, 'settler', best.col, best.row);
      this.createUnit(civ.id, 'warrior', best.col, best.row);

      const ns = Hex.getNeighbors(best.col, best.row, this.width, this.height)
        .filter(n => GAME_DATA.TERRAINS[this.tiles[n.row][n.col].terrain].passable);
      if (ns.length > 0) this.createUnit(civ.id, 'worker', ns[0].col, ns[0].row);
      else this.createUnit(civ.id, 'worker', best.col, best.row);

      if (civ.isAI && aiBonusWarrior > 0) {
        for (let k = 0; k < aiBonusWarrior && k + 1 < ns.length; k++) {
          this.createUnit(civ.id, 'warrior', ns[k + 1].col, ns[k + 1].row);
        }
      }
    }
  }

  // ------------------------------------------
  // 基礎查詢
  // ------------------------------------------
  getTile(col, row) {
    if (row < 0 || row >= this.height) return null;
    const wc = Hex.wrapCol(col, this.width);
    return this.tiles[row][wc];
  }
  getUnitsAt(col, row) { return this.units.filter(u => u.col === col && u.row === row); }
  getCityAt(col, row)  { return this.cities.find(c => c.col === col && c.row === row) || null; }
  getCityById(id)      { return this.cities.find(c => c.id === id) || null; }
  getUnitById(id)      { return this.units.find(u => u.id === id) || null; }

  isCoastalCity(city) {
    return Hex.getNeighbors(city.col, city.row, this.width, this.height)
      .some(n => GAME_DATA.TERRAINS[this.tiles[n.row][n.col].terrain].naval);
  }

  hasTech(civId, techId) {
    if (!techId) return true;
    const civ = this.civs[civId];
    return civ ? civ.techs.includes(techId) : false;
  }

  canResearchTech(civId, techId) {
    const civ = this.civs[civId];
    const tech = GAME_DATA.TECHS[techId];
    if (!civ || !tech || civ.techs.includes(techId)) return false;
    return tech.prereqs.every(p => civ.techs.includes(p));
  }

  getTileYield(tile, civId) {
    const base = GAME_DATA.TERRAINS[tile.terrain];
    const civ = civId ? this.civs[civId] : null;
    let food = base.food, prod = base.prod, gold = base.gold, science = 0, culture = 0;
    if (tile.terrain === 'coast' && civId && this.hasTech(civId, 'sailing')) food += 1;

    if (tile.resource) {
      const res = GAME_DATA.RESOURCES[tile.resource];
      food += res.food; prod += res.prod; gold += res.gold; culture += res.culture || 0;
      if (tile.resource === 'horses' && civId && this.hasTech(civId, 'animal_husbandry')) prod += 1;
    }

    if (tile.improvement) {
      const imp = GAME_DATA.IMPROVEMENTS[tile.improvement];
      food += imp.food; prod += imp.prod; gold += imp.gold;
      if (tile.improvement === 'farm') {
        if (civId && this.hasTech(civId, 'irrigation')) food += 1;
        if (civId && this.hasTech(civId, 'feudalism')) food += 1;
        if (civId && this.hasTech(civId, 'chem_fertilizer')) food += 2;
        if (civ && civ.templateId === 'china') food += 1;
      }
      if (tile.improvement === 'mine') {
        if (tile.resource === 'iron' || tile.resource === 'gold' || tile.resource === 'gems') prod += 1;
        if (civId && this.hasTech(civId, 'blast_furnace')) prod += 1;
        if (civId && this.hasTech(civId, 'steelmaking')) prod += 1;
      }
      if (tile.improvement === 'trading_post') {
        if (civId && this.hasTech(civId, 'accounting')) gold += 1;
        if (civId && this.hasTech(civId, 'economics')) gold += 1;
        if (civ && civ.templateId === 'persia') gold += 2;
      }
    }

    const city = this.getCityAt(tile.col, tile.row);
    if (city) { food = Math.max(food, 2); prod = Math.max(prod, 2); gold = Math.max(gold, 1); }
    return { food, prod, gold, science, culture };
  }

  // ------------------------------------------
  // 單位建立、陸海移動與探險/外交
  // ------------------------------------------
  createUnit(civId, typeId, col, row) {
    const civ = this.civs[civId];
    const def = GAME_DATA.UNITS[typeId];
    let maxMoves = def.move;
    if (civ && civ.templateId === 'mongol' && def.isCavalry) maxMoves += 1;
    if (civ && def.category !== 'civilian' && this.hasTech(civId, 'combustion')) maxMoves += 1;
    let charges = def.charges || 0;
    if (civ && civ.templateId === 'china' && typeId === 'worker') charges += 1;

    const unit = {
      id: this.nextId++,
      civId, typeId, col, row,
      hp: 100, maxHp: 100,
      moves: maxMoves, maxMoves,
      attacked: false, charges, skipped: false,
      stance: null, // null | 'fortify' (防衛) | 'garrison' (城市駐守)
      tradeRouteId: null,
      xp: 0, rank: 1, heroName: null // 1=新兵, 2=老兵, 3=精銳, 4=超級士兵, 5=英雄
    };
    this.units.push(unit);
    return unit;
  }

  // 取得軍隊完整屬性（含攻擊、防禦、射程、移速、破甲、生命、恢復力、士氣、軍階、英雄光環與大將軍加成）
  getUnitCombatStats(unit) {
    const def = GAME_DATA.UNITS[unit.typeId];
    const civ = this.civs[unit.civId];
    const rank = unit.rank || 1;
    const rankNames = ['', '新兵', '老兵', '精銳士兵', '超級士兵', '🌟 傳奇英雄'];
    const rankMults = [1, 1.0, 1.12, 1.25, 1.42, 1.65];
    const rankPierce = [0, 0, 4, 10, 20, 32];
    const rankHeal = [0, 0, 2, 4, 8, 14];
    const xpThresholds = [0, 40, 100, 180, 280, 999];

    let mult = rankMults[rank] || 1;
    if (civ && civ.templateId === 'mongol') mult *= 1.15;
    if (civ && civ.officials?.general) mult *= 1.18; // 大將軍加成

    // 檢查周圍 2 格是否有我方英雄光環
    let nearHeroAura = false;
    if (rank < 5) {
      nearHeroAura = this.units.some(u => u.id !== unit.id && u.civId === unit.civId && (u.rank || 1) >= 5 && Hex.distance(unit.col, unit.row, u.col, u.row, this.width) <= 2);
    }

    let morale = 100;
    if (civ && civ.officials?.general) morale += 15;
    if (nearHeroAura) morale += 25;
    if (rank >= 5) morale *= 2; // 英雄士氣 × 2！

    const baseAtk = def.ranged > 0 ? def.ranged : (def.strength || 0);
    let baseDef = def.defense || def.strength || 0;
    // 防衛 (+35% 防禦) 與 城市駐守 (+45% 防禦) 大幅強化軍隊防衛！
    const stanceDefMult = unit.stance === 'garrison' ? 1.45 : unit.stance === 'fortify' ? 1.35 : 1.0;
    const moraleMult = 0.75 + (morale / 400); // 100%->1.0, 200%->1.25

    return {
      atk: Math.round(baseAtk * mult * moraleMult),
      def: Math.round(baseDef * mult * moraleMult * stanceDefMult),
      range: def.range || (def.category === 'military' ? 1 : 0),
      move: unit.maxMoves,
      armorPierce: (def.armorPierce || 0) + (rankPierce[rank] || 0),
      healRate: (def.healRate || 12) + (rankHeal[rank] || 0) + (unit.stance === 'garrison' ? 8 : unit.stance === 'fortify' ? 4 : 0),
      morale,
      stance: unit.stance || null,
      rank,
      rankName: rankNames[rank] || '新兵',
      isHero: rank >= 5,
      nearHeroAura,
      xp: unit.xp || 0,
      nextXp: xpThresholds[rank] || 999
    };
  }

  // 單位指令：防衛（原地紮營增加防禦）與 城市駐守（駐防我方城市大幅提升城防與軍隊防禦）
  setUnitFortify(unit) {
    const def = GAME_DATA.UNITS[unit.typeId];
    if (def.category === 'civilian' || unit.moves <= 0) return false;
    unit.stance = 'fortify';
    unit.moves = 0;
    unit.skipped = true;
    this.spawnFloatText(unit.col, unit.row, '🛡️ 防衛 (+35%防)', '#38bdf8');
    return true;
  }

  setUnitGarrison(unit) {
    const def = GAME_DATA.UNITS[unit.typeId];
    const city = this.getCityAt(unit.col, unit.row);
    if (def.category === 'civilian' || !city || city.civId !== unit.civId) return false;
    unit.stance = 'garrison';
    unit.moves = 0;
    unit.skipped = true;
    this.spawnFloatText(unit.col, unit.row, '🏰 城市駐守！', '#fde047');
    if (unit.civId === 'player') {
      this.addLog(`🏰 ${def.name} 正式駐守「${city.name}」，城市防衛與軍隊防禦大幅提升！`, 'good');
    }
    return true;
  }

  clearUnitStance(unit) {
    unit.stance = null;
    unit.skipped = false;
  }

  grantUnitXP(unit, amount) {
    if (!unit || !this.getUnitById(unit.id)) return;
    const def = GAME_DATA.UNITS[unit.typeId];
    if (def.category === 'civilian') return;
    unit.xp = (unit.xp || 0) + amount;
    const thresholds = [0, 40, 100, 180, 280];
    const oldRank = unit.rank || 1;
    let newRank = oldRank;
    for (let r = 2; r <= 5; r++) {
      if (unit.xp >= thresholds[r - 1]) newRank = r;
    }
    if (newRank > oldRank) {
      unit.rank = newRank;
      unit.hp = Math.min(unit.maxHp, unit.hp + 25);
      const rankNames = ['', '新兵', '老兵', '精銳士兵', '超級士兵', '🌟 傳奇英雄'];
      this.spawnFloatText(unit.col, unit.row, `⬆ 晉升 ${rankNames[newRank]}!`, '#fde047');
      if (newRank === 5 && !unit.heroName) {
        const heroNames = ['破陣統帥・韓信', '常勝將軍・霍去病', '鐵血戰神・列奧尼達', '獅心王・理查', '不敗名將・岳飛', '征服者・亞歷山大'];
        const civ = this.civs[unit.civId];
        unit.heroName = heroNames[(civ.heroes?.length || 0) % heroNames.length];
        if (!civ.heroes) civ.heroes = [];
        civ.heroes.push({ id: `hero_${unit.id}`, name: unit.heroName, icon: '🦸', title: `${def.name}傳奇英雄` });
        if (unit.civId === 'player') {
          this.addLog(`🦸 超級士兵蛻變為傳奇英雄【${unit.heroName}】！士氣 ×2、激勵周圍軍隊，且可於官員內閣任職！`, 'good');
        }
      } else if (unit.civId === 'player') {
        this.addLog(`🎖️ 我方 ${def.name} 累積實戰經驗，晉升為【${rankNames[newRank]}】！`, 'good');
      }
    }
  }

  // 兵種進階升級（例如 戰士 → 劍士 → 火槍兵）
  canUpgradeUnit(unit) {
    const def = GAME_DATA.UNITS[unit.typeId];
    if (!def || !def.upgradesTo) return { ok: false };
    const targetId = this.resolveCivUnit(unit.civId, def.upgradesTo);
    const targetDef = GAME_DATA.UNITS[targetId];
    if (!targetDef || !this.hasTech(unit.civId, targetDef.reqTech)) return { ok: false };
    const tile = this.getTile(unit.col, unit.row);
    const cost = def.upgradeCost || 90;
    const civ = this.civs[unit.civId];
    return {
      ok: tile.owner === unit.civId && civ.gold >= cost && unit.moves > 0,
      targetDef, cost,
      reason: tile.owner !== unit.civId ? '需在我方領土內升級' : civ.gold < cost ? `需要 ${cost} 金幣` : ''
    };
  }

  upgradeUnitClass(unit) {
    const check = this.canUpgradeUnit(unit);
    if (!check.ok) return false;
    const civ = this.civs[unit.civId];
    civ.gold -= check.cost;
    unit.typeId = check.targetDef.id;
    unit.maxMoves = check.targetDef.move + (this.hasTech(unit.civId, 'combustion') ? 1 : 0);
    unit.moves = 0;
    unit.hp = unit.maxHp;
    this.spawnFloatText(unit.col, unit.row, `⬆ 升級為 ${check.targetDef.name}`, '#38bdf8');
    if (unit.civId === 'player') this.addLog(`⚔️ 部隊換裝升級為【${check.targetDef.name}】（保留軍階與經驗）！`, 'good');
    return true;
  }

  // 官員候選名單（開國名臣 + 所有聖人 + 所有英雄）
  getOfficialCandidates(civId) {
    const civ = this.civs[civId];
    if (!civ) return [];
    const list = [{ id: 'founder', name: `${civ.leaderName}（開國君主）`, icon: '👑', kind: '開國領袖' }];
    for (const s of (civ.saints || [])) list.push({ id: `saint_${s.id}`, name: s.name, icon: s.icon, kind: '🌟 聖人' });
    for (const h of (civ.heroes || [])) list.push({ id: h.id, name: h.name, icon: h.icon, kind: '🦸 英雄' });
    return list;
  }

  assignOfficial(civId, roleId, personId) {
    const civ = this.civs[civId];
    if (!civ) return false;
    if (!civ.officials) civ.officials = {};
    // 若此人已擔任其他內閣職位，先卸任舊職
    if (personId) {
      for (const k of Object.keys(civ.officials)) {
        if (civ.officials[k] === personId) civ.officials[k] = null;
      }
    }
    civ.officials[roleId] = personId || null;
    return true;
  }

  assignCityGovernor(cityId, personId) {
    const city = this.getCityById(cityId);
    if (!city) return false;
    if (personId) {
      for (const c of this.cities) if (c.governorId === personId) c.governorId = null;
    }
    city.governorId = personId || null;
    return true;
  }

  // 取得文明擁有的全部資源（含透過貿易路線分享的他國奢侈品與戰略資源！）
  getCivResources(civId) {
    const own = new Set(), shared = new Set();
    for (let r = 0; r < this.height; r++) {
      for (let c = 0; c < this.width; c++) {
        const t = this.tiles[r][c];
        if (t.owner === civId && t.resource) own.add(t.resource);
      }
    }
    // 貿易夥伴資源分享
    const partnerCivs = new Set();
    for (const rt of [...this.tradeRoutes, ...this.airRoutes]) {
      const c1 = this.getCityById(rt.fromCityId), c2 = this.getCityById(rt.toCityId);
      if (!c1 || !c2) continue;
      if (c1.civId === civId && c2.civId !== civId) partnerCivs.add(c2.civId);
      if (c2.civId === civId && c1.civId !== civId) partnerCivs.add(c1.civId);
    }
    for (const pCiv of partnerCivs) {
      for (let r = 0; r < this.height; r++) {
        for (let c = 0; c < this.width; c++) {
          const t = this.tiles[r][c];
          if (t.owner === pCiv && t.resource) {
            const cat = GAME_DATA.RESOURCES[t.resource]?.cat;
            if ((cat === 'luxury' || cat === 'strategic') && !own.has(t.resource)) shared.add(t.resource);
          }
        }
      }
    }
    const all = new Set([...own, ...shared]);
    const luxuryCount = [...all].filter(id => GAME_DATA.RESOURCES[id]?.cat === 'luxury').length;
    return { own: [...own], shared: [...shared], all: [...all], luxuryCount };
  }

  canUnitEnterTile(unit, col, row, ignoreEnemyUnits = false) {
    const tile = this.getTile(col, row);
    if (!tile) return false;
    const terrain = GAME_DATA.TERRAINS[tile.terrain];
    const def = GAME_DATA.UNITS[unit.typeId];
    const city = this.getCityAt(col, row);

    if (def.naval) {
      const okWater = terrain.naval || (city && city.civId === unit.civId);
      if (!okWater) return false;
    } else if (def.amphibious) {
      if (!terrain.passable && !terrain.naval) return false;
    } else if (this.isWorkerUnit(unit) && tile.terrain === 'coast' && tile.owner === unit.civId && this.hasTech(unit.civId, 'sailing')) {
      // 工人/工程車可進入我方近海建造漁船！
    } else {
      if (!terrain.passable) return false;
    }

    if (city && city.civId !== unit.civId) return false;

    const unitsThere = this.getUnitsAt(col, row);
    for (const other of unitsThere) {
      if (other.id === unit.id) continue;
      // 執行自動貿易路線的商隊/商船不阻擋其他單位通行
      if (other.tradeRouteId || unit.tradeRouteId) continue;
      if (other.civId !== unit.civId) {
        if (!ignoreEnemyUnits) return false;
      } else {
        const otherDef = GAME_DATA.UNITS[other.typeId];
        if ((def.category === 'civilian') === (otherDef.category === 'civilian')) return false;
      }
    }
    return true;
  }

  getMoveCost(unit, toTile) {
    const def = GAME_DATA.UNITS[unit.typeId];
    if (def.naval || def.amphibious) return 1;
    const rl = toTile.roadLevel || (toTile.road ? 1 : 0);
    if (rl >= 3) return 0.2;
    if (rl === 2) return 0.3;
    if (rl === 1) return this.hasTech(unit.civId, 'road_building') ? 0.4 : 0.5;
    if (def.ignoreTerrain) return 1;
    return GAME_DATA.TERRAINS[toTile.terrain].moveCost;
  }

  getReachableTiles(unit) {
    const reachable = new Map();
    if (unit.moves <= 0 || unit.tradeRouteId) return reachable;

    const startKey = Hex.key(unit.col, unit.row);
    const dist = new Map([[startKey, 0]]);
    const queue = [{ col: unit.col, row: unit.row, cost: 0 }];

    while (queue.length > 0) {
      queue.sort((a, b) => a.cost - b.cost);
      const curr = queue.shift();
      const currKey = Hex.key(curr.col, curr.row);
      if (curr.cost > dist.get(currKey)) continue;

      for (const n of Hex.getNeighbors(curr.col, curr.row, this.width, this.height)) {
        const nTile = this.getTile(n.col, n.row);
        if (!this.canUnitEnterTile(unit, n.col, n.row)) continue;

        let stepCost = this.getMoveCost(unit, nTile);
        let newCost = curr.cost + stepCost;
        if (curr.cost === 0 && newCost > unit.moves && unit.moves > 0) newCost = unit.moves;
        if (newCost > unit.moves + 0.001) continue;

        const nKey = Hex.key(n.col, n.row);
        if (!dist.has(nKey) || newCost < dist.get(nKey)) {
          dist.set(nKey, newCost);
          reachable.set(nKey, { col: n.col, row: n.row, cost: newCost, parent: currKey });
          queue.push({ col: n.col, row: n.row, cost: newCost });
        }
      }
    }
    return reachable;
  }

  getMeleeTargets(unit) {
    const def = GAME_DATA.UNITS[unit.typeId];
    if (def.category !== 'military' || unit.moves <= 0 || unit.attacked) return [];
    const targets = [];
    for (const n of Hex.getNeighbors(unit.col, unit.row, this.width, this.height)) {
      const enemyCity = this.getCityAt(n.col, n.row);
      const enemies = this.getUnitsAt(n.col, n.row).filter(u => u.civId !== unit.civId);
      if ((enemyCity && enemyCity.civId !== unit.civId) || enemies.length > 0) targets.push({ col: n.col, row: n.row });
    }
    return targets;
  }

  getRangedTargets(unit) {
    const def = GAME_DATA.UNITS[unit.typeId];
    if (def.category !== 'ranged' || unit.moves <= 0 || unit.attacked) return [];
    const targets = [];
    for (const pos of Hex.getTilesInRange(unit.col, unit.row, def.range, this.width, this.height)) {
      if (pos.col === unit.col && pos.row === unit.row) continue;
      if (!this.getTile(pos.col, pos.row).visible[unit.civId]) continue;
      const enemyCity = this.getCityAt(pos.col, pos.row);
      const enemies = this.getUnitsAt(pos.col, pos.row).filter(u => u.civId !== unit.civId);
      if ((enemyCity && enemyCity.civId !== unit.civId) || enemies.length > 0) targets.push({ col: pos.col, row: pos.row });
    }
    return targets;
  }

  moveUnit(unit, targetCol, targetRow) {
    const reachable = this.getReachableTiles(unit);
    const info = reachable.get(Hex.key(targetCol, targetRow));
    if (!info) return false;

    const prevExploredCount = this.countExplored(unit.civId);
    unit.col = targetCol;
    unit.row = targetRow;
    unit.moves = Math.max(0, +(unit.moves - info.cost).toFixed(2));
    unit.skipped = false;
    unit.stance = null; // 移動即解除駐守或防衛狀態
    this.recalcVisibility(unit.civId);
    if (unit.civId === 'player') this.playSfx('move');

    // 探險者探索獎勵
    const def = GAME_DATA.UNITS[unit.typeId];
    if (def.isExplorer && unit.civId === 'player') {
      const newlyRevealed = this.countExplored(unit.civId) - prevExploredCount;
      const tile = this.getTile(targetCol, targetRow);
      if (newlyRevealed > 0 && !tile.ruinLooted && Math.random() < 0.25) {
        tile.ruinLooted = true;
        if (Math.random() < 0.5) {
          const gold = 30 + Math.floor(Math.random() * 35);
          this.civs['player'].gold += gold;
          this.spawnFloatText(targetCol, targetRow, `🗺️ 發現寶藏 +${gold}金`, '#fde047');
          this.addLog(`🗺️ 探險者在未知疆域發現古文明遺跡，獲得 ${gold} 金幣！`, 'good');
        } else {
          const sci = 24 + Math.floor(Math.random() * 26);
          this.grantInstantScience('player', sci);
          this.spawnFloatText(targetCol, targetRow, `🗺️ 探險發現 +${sci}科研`, '#38bdf8');
          this.addLog(`🗺️ 探險者記錄新奇地貌與生態，帶來 +${sci} 科研進度！`, 'tech');
        }
      }
    }
    return true;
  }

  countExplored(civId) {
    let n = 0;
    for (let r = 0; r < this.height; r++)
      for (let c = 0; c < this.width; c++)
        if (this.tiles[r][c].explored[civId]) n++;
    return n;
  }

  // 外交官行動：造訪鄰近他國城市
  getDiplomatTargets(unit) {
    if (unit.typeId !== 'diplomat' || unit.moves <= 0 || unit.charges <= 0) return [];
    const res = [];
    for (const n of Hex.getNeighbors(unit.col, unit.row, this.width, this.height)) {
      const city = this.getCityAt(n.col, n.row);
      if (city && city.civId !== unit.civId) res.push(city);
    }
    return res;
  }

  executeDiplomatMission(unit, targetCity) {
    if (!targetCity || unit.typeId !== 'diplomat' || unit.moves <= 0 || unit.charges <= 0) return false;
    if (Hex.distance(unit.col, unit.row, targetCity.col, targetCity.row) !== 1) return false;

    const civ = this.civs[unit.civId];
    const goldGain = 45 + targetCity.pop * 5;
    const cultGain = 22 + targetCity.pop * 3;
    civ.gold += goldGain;
    const cap = this.cities.find(c => c.civId === unit.civId && c.isCapital) || this.cities.find(c => c.civId === unit.civId);
    if (cap) cap.culture += cultGain;
    unit.charges--;
    unit.moves = 0;
    this.spawnFloatText(targetCity.col, targetCity.row, `🤝 外交 +${goldGain}金 +${cultGain}文`, '#7dd3fc');
    if (unit.civId === 'player') {
      this.addLog(`🤝 外交官訪問 ${this.civs[targetCity.civId].name}「${targetCity.name}」，簽署友好協定獲得 +${goldGain} 金幣、+${cultGain} 文化！`, 'good');
    }
    if (unit.charges <= 0) {
      this.removeUnit(unit.id);
      if (unit.civId === 'player') this.addLog('外交官圓滿完成三次出使任務並載譽歸國。', 'info');
    }
    return true;
  }

  // ------------------------------------------
  // 貿易系統（陸上商隊 + 海上商船自動貿易路線）
  // ------------------------------------------
  // A* 啟發式尋路（加入距離估算與節點上限，確保 108x68 巨圖貿易尋路 < 2ms！）
  findTradePath(fromCity, toCity, mode) {
    const startKey = Hex.key(fromCity.col, fromCity.row);
    const goalKey = Hex.key(toCity.col, toCity.row);
    const dist = new Map([[startKey, 0]]);
    const parent = new Map();
    const queue = [{ col: fromCity.col, row: fromCity.row, g: 0, f: Hex.distance(fromCity.col, fromCity.row, toCity.col, toCity.row, this.width) }];
    let visited = 0;
    const maxNodes = 1600;

    while (queue.length > 0 && visited < maxNodes) {
      let bestIdx = 0;
      for (let i = 1; i < queue.length; i++) if (queue[i].f < queue[bestIdx].f) bestIdx = i;
      const curr = queue.splice(bestIdx, 1)[0];
      const ck = Hex.key(curr.col, curr.row);
      if (ck === goalKey) break;
      if (curr.g > dist.get(ck)) continue;
      visited++;

      for (const n of Hex.getNeighbors(curr.col, curr.row, this.width, this.height)) {
        const nk = Hex.key(n.col, n.row);
        const nt = this.getTile(n.col, n.row);
        const tDef = GAME_DATA.TERRAINS[nt.terrain];
        const isEndpoint = (nk === goalKey);

        let stepCost = 999;
        if (mode === 'land') {
          if (!tDef.passable) continue;
          const rl = nt.roadLevel || (nt.road ? 1 : 0);
          stepCost = rl >= 3 ? 0.2 : rl === 2 ? 0.3 : rl === 1 ? 0.5 : tDef.moveCost;
        } else {
          if (!tDef.naval && !isEndpoint) continue;
          stepCost = 1;
        }

        const ng = curr.g + stepCost;
        if (!dist.has(nk) || ng < dist.get(nk)) {
          dist.set(nk, ng);
          parent.set(nk, ck);
          const h = Hex.distance(n.col, n.row, toCity.col, toCity.row, this.width) * 0.5;
          queue.push({ col: n.col, row: n.row, g: ng, f: ng + h });
        }
      }
    }

    if (!parent.has(goalKey)) return null;
    const path = [];
    let cur = goalKey;
    while (cur) {
      const [col, row] = cur.split(',').map(Number);
      path.push({ col, row });
      cur = parent.get(cur);
    }
    path.reverse();
    return path;
  }

  evaluateTradeRouteYield(civId, fromCity, toCity, unitTypeId, path) {
    const civ = this.civs[civId];
    const uDef = GAME_DATA.UNITS[unitTypeId];
    const prosperity = fromCity.pop + toCity.pop + (fromCity.buildings.length + toCity.buildings.length) * 0.65;
    const dist = Math.max(2, path.length - 1);
    let gold = 3 + prosperity * 0.85 + dist * 0.45;
    let transportLabel = '普通道路';
    let transportMult = 1.0;

    if (uDef.tradeMode === 'land') {
      const inner = path.slice(1, -1);
      const total = Math.max(1, inner.length);
      const hsrCount = inner.filter(p => (this.getTile(p.col, p.row).roadLevel || 0) >= 3).length;
      const railCount = inner.filter(p => (this.getTile(p.col, p.row).roadLevel || 0) >= 2).length;
      if (hsrCount / total >= 0.5) {
        transportMult = 8.0; transportLabel = '🚄 高鐵專線 (×8)';
      } else if (railCount / total >= 0.5) {
        transportMult = 4.0; transportLabel = '🚂 鐵路專線 (×4)';
      } else if (railCount > 0) {
        transportMult = 2.0; transportLabel = '🛤️ 部分鐵路 (×2)';
      }
    } else {
      transportMult = uDef.tradeMult || 1.3;
      transportLabel = `${uDef.icon} ${uDef.name} (×${transportMult})`;
    }

    gold *= transportMult;
    if (uDef.tradeMode === 'land' && this.hasTech(civId, 'road_building')) gold *= 1.15;
    if (uDef.tradeMode === 'sea' && this.hasTech(civId, 'compass')) gold *= 1.20;
    if (this.hasTech(civId, 'currency')) gold *= 1.5; // 貨幣科技 ×1.5
    if (this.hasTech(civId, 'economics')) gold *= 1.15;
    if (this.hasTech(civId, 'internet')) gold *= 1.20;
    if (this.hasTech(civId, 'gps')) gold *= 1.15;
    if (this.hasTech(civId, 'digital_payment')) gold *= 1.25;
    if (this.hasTech(civId, 'auto_logistics')) gold *= 1.35;
    for (const pid of (civ.activePolicies || [])) {
      const p = GAME_DATA.POLICIES[pid];
      if (p && p.tradeMult) gold *= p.tradeMult;
    }
    if (civ.religion && GAME_DATA.RELIGIONS[civ.religion]?.tradeMult) {
      gold *= GAME_DATA.RELIGIONS[civ.religion].tradeMult;
    }
    if (this.cities.some(c => c.civId === civId && c.buildings.includes('stock_exch'))) {
      gold *= 1.20; // 股票交易所全國貿易 +20%
    }
    if (toCity.civId !== civId) gold *= 1.25; // 跨國貿易加成

    return { goldPerTurn: Math.max(2, Math.round(gold)), transportLabel, transportMult };
  }

  getTradeCandidates(unit) {
    const def = GAME_DATA.UNITS[unit.typeId];
    if (!def.isTrader || unit.tradeRouteId) return { origin: null, targets: [] };

    // 找出發城（優先單位所在/鄰近有市場的我方城市）
    const myMarketCities = this.cities.filter(c => c.civId === unit.civId && c.buildings.includes('market'));
    if (myMarketCities.length === 0) return { origin: null, targets: [] };

    myMarketCities.sort((a, b) => Hex.distance(unit.col, unit.row, a.col, a.row) - Hex.distance(unit.col, unit.row, b.col, b.row));
    const origin = myMarketCities[0];
    if (def.tradeMode === 'sea' && !this.isCoastalCity(origin)) return { origin, targets: [] };

    const targets = [];
    for (const c of this.cities) {
      if (c.id === origin.id) continue;
      if (c.civId !== unit.civId && !this.getTile(c.col, c.row).explored[unit.civId]) continue;
      if (def.tradeMode === 'sea' && !this.isCoastalCity(c)) continue;
      const path = this.findTradePath(origin, c, def.tradeMode);
      if (!path) continue;
      const evalRes = this.evaluateTradeRouteYield(unit.civId, origin, c, unit.typeId, path);
      targets.push({ city: c, path, ...evalRes });
    }
    targets.sort((a, b) => b.goldPerTurn - a.goldPerTurn);
    return { origin, targets };
  }

  establishTradeRoute(unit, targetCityId) {
    const { origin, targets } = this.getTradeCandidates(unit);
    const match = targets.find(t => t.city.id === targetCityId);
    if (!origin || !match) return null;

    const def = GAME_DATA.UNITS[unit.typeId];
    const route = {
      id: this.nextId++,
      civId: unit.civId,
      unitId: unit.id,
      unitTypeId: unit.typeId,
      mode: def.tradeMode,
      fromCityId: origin.id,
      toCityId: match.city.id,
      path: match.path,
      pathIdx: 0,
      dir: 1,
      goldPerTurn: match.goldPerTurn,
      transportLabel: match.transportLabel
    };
    this.tradeRoutes.push(route);
    unit.tradeRouteId = route.id;
    unit.col = origin.col;
    unit.row = origin.row;
    unit.moves = 0;

    if (unit.civId === 'player') {
      this.addLog(`🐫 建立貿易線路：「${origin.name}」⇄「${match.city.name}」(${route.transportLabel}，每回合 +${route.goldPerTurn} 金幣，雙城幸福度提升！)`, 'good');
    }
    return route;
  }

  cancelTradeRoute(routeId) {
    const route = this.tradeRoutes.find(r => r.id === routeId);
    if (!route) return;
    const unit = this.getUnitById(route.unitId);
    if (unit) unit.tradeRouteId = null;
    this.tradeRoutes = this.tradeRoutes.filter(r => r.id !== routeId);
  }

  getCityTradeCount(cityId) {
    return this.tradeRoutes.filter(r => r.fromCityId === cityId || r.toCityId === cityId).length;
  }

  processTradeRoutes(civId) {
    const civ = this.civs[civId];
    for (let i = this.tradeRoutes.length - 1; i >= 0; i--) {
      const r = this.tradeRoutes[i];
      if (r.civId !== civId) continue;
      const unit = this.getUnitById(r.unitId);
      const c1 = this.getCityById(r.fromCityId);
      const c2 = this.getCityById(r.toCityId);
      if (!unit || !c1 || !c2) {
        this.tradeRoutes.splice(i, 1);
        continue;
      }

      // 即時重算路徑與收益（若工人剛升級了鐵路/高鐵，立刻反映 ×4 / ×8 收益與加速！）
      const newPath = this.findTradePath(c1, c2, r.mode);
      if (newPath) r.path = newPath;
      const evalRes = this.evaluateTradeRouteYield(civId, c1, c2, unit.typeId, r.path);
      r.goldPerTurn = evalRes.goldPerTurn;
      r.transportLabel = evalRes.transportLabel;
      civ.gold += r.goldPerTurn;

      // 自動沿路線來回移動（鐵路/高鐵提升每回合推進格數！）
      const speedSteps = r.mode === 'land'
        ? (evalRes.transportMult >= 8 ? 5 : evalRes.transportMult >= 4 ? 3 : 2)
        : Math.max(2, GAME_DATA.UNITS[unit.typeId].move - 1);

      for (let s = 0; s < speedSteps; s++) {
        r.pathIdx += r.dir;
        if (r.pathIdx >= r.path.length - 1) { r.pathIdx = r.path.length - 1; r.dir = -1; }
        else if (r.pathIdx <= 0) { r.pathIdx = 0; r.dir = 1; }
      }
      const pos = r.path[Math.max(0, Math.min(r.path.length - 1, r.pathIdx))];
      unit.col = pos.col;
      unit.row = pos.row;
    }
  }

  getCivTradeGold(civId) {
    return this.tradeRoutes.filter(r => r.civId === civId).reduce((sum, r) => sum + r.goldPerTurn, 0);
  }

  // ------------------------------------------
  // 商業航空航線系統（飛機解鎖機場後開通）
  // ------------------------------------------
  getAirRouteCandidates(fromCity) {
    if (!fromCity || !fromCity.buildings.includes('airport')) return [];
    const existingCount = this.airRoutes.filter(r => r.fromCityId === fromCity.id).length;
    if (existingCount >= 2) return [];

    const res = [];
    for (const c of this.cities) {
      if (c.id === fromCity.id) continue;
      if (this.airRoutes.some(r => (r.fromCityId === fromCity.id && r.toCityId === c.id) || (r.fromCityId === c.id && r.toCityId === fromCity.id))) continue;
      if (c.civId === fromCity.civId) {
        if (!c.buildings.includes('airport')) continue; // 國內航線需雙方皆有機場
      } else {
        if (!this.getTile(c.col, c.row).explored[fromCity.civId]) continue;
      }
      const goldPerTurn = this.evaluateAirRouteGold(fromCity.civId, fromCity, c);
      res.push({ city: c, goldPerTurn, hasDestAirport: c.buildings.includes('airport') });
    }
    res.sort((a, b) => b.goldPerTurn - a.goldPerTurn);
    return res;
  }

  evaluateAirRouteGold(civId, c1, c2) {
    const dist = Math.max(3, Hex.distance(c1.col, c1.row, c2.col, c2.row));
    let gold = 14 + (c1.pop + c2.pop) * 1.6 + dist * 1.25;
    if (c2.buildings.includes('airport')) gold *= 1.35;
    if (c2.civId !== civId) gold *= 1.30;
    if (this.hasTech(civId, 'currency')) gold *= 1.5;
    if (this.hasTech(civId, 'economics')) gold *= 1.15;
    if (this.cities.some(c => c.civId === civId && c.buildings.includes('stock_exch'))) gold *= 1.20;
    return Math.max(10, Math.round(gold));
  }

  establishAirRoute(fromCity, toCityId) {
    const cands = this.getAirRouteCandidates(fromCity);
    const match = cands.find(x => x.city.id === toCityId);
    if (!match) return null;
    const route = {
      id: this.nextId++,
      civId: fromCity.civId,
      fromCityId: fromCity.id,
      toCityId: match.city.id,
      goldPerTurn: match.goldPerTurn
    };
    this.airRoutes.push(route);
    if (fromCity.civId === 'player') {
      this.addLog(`✈️ 開通商業航線：「${fromCity.name}」✈「${match.city.name}」，每回合創收 +${route.goldPerTurn} 金幣！`, 'good');
    }
    return route;
  }

  cancelAirRoute(routeId) {
    this.airRoutes = this.airRoutes.filter(r => r.id !== routeId);
  }

  getCivAirGold(civId) {
    let total = 0;
    for (let i = this.airRoutes.length - 1; i >= 0; i--) {
      const r = this.airRoutes[i];
      if (r.civId !== civId) continue;
      const c1 = this.getCityById(r.fromCityId), c2 = this.getCityById(r.toCityId);
      if (!c1 || !c2 || c1.civId !== civId) { this.airRoutes.splice(i, 1); continue; }
      r.goldPerTurn = this.evaluateAirRouteGold(civId, c1, c2);
      total += r.goldPerTurn;
    }
    return total;
  }

  // ------------------------------------------
  // 戰鬥系統
  // ------------------------------------------
  getUnitStrengthMult(civId) {
    const civ = this.civs[civId];
    return civ && civ.templateId === 'mongol' ? 1.15 : 1.0;
  }

  meleeAttack(attacker, targetCol, targetRow) {
    const atkDef = GAME_DATA.UNITS[attacker.typeId];
    if (atkDef.category !== 'military' || attacker.moves <= 0 || attacker.attacked) return false;
    if (Hex.distance(attacker.col, attacker.row, targetCol, targetRow, this.width) !== 1) return false;

    const targetTile = this.getTile(targetCol, targetRow);
    const enemyCity = this.getCityAt(targetCol, targetRow);
    const enemies = this.getUnitsAt(targetCol, targetRow).filter(u => u.civId !== attacker.civId);
    const aStats = this.getUnitCombatStats(attacker);
    if (attacker.civId === 'player' || enemyCity?.civId === 'player' || enemies.some(e => e.civId === 'player')) {
      this.playSfx('attack_melee');
    }

    if (enemyCity && enemyCity.civId !== attacker.civId) {
      const cityDef = Math.max(6, this.getCityDefense(enemyCity) * (1 - aStats.armorPierce / 200));
      const atkStr = aStats.atk * (0.5 + 0.5 * (attacker.hp / 100));
      const dmgToCity = Math.max(10, Math.round(28 * (atkStr / cityDef)));
      const dmgToAtk = Math.max(6, Math.round(20 * (cityDef / Math.max(8, atkStr))));
      enemyCity.hp = Math.max(0, enemyCity.hp - dmgToCity);
      enemyCity.damagedTurns = 2;
      this.spawnFloatText(targetCol, targetRow, `-${dmgToCity}`, '#f87171');
      this.grantUnitXP(attacker, 35);
      if (enemyCity.hp <= 0) {
        for (const e of enemies) this.removeUnit(e.id);
        this.captureCity(enemyCity, attacker.civId);
        attacker.col = targetCol; attacker.row = targetRow; attacker.moves = 0; attacker.attacked = true;
        this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    } this.checkVictory();
        return true;
      } else {
        attacker.hp = Math.max(0, attacker.hp - dmgToAtk);
        this.spawnFloatText(attacker.col, attacker.row, `-${dmgToAtk}`, '#fbbf24');
        attacker.moves = 0; attacker.attacked = true;
        if (attacker.hp <= 0) {
          this.addLog(`${this.civs[attacker.civId].name} 的 ${atkDef.name} 在攻城戰中陣亡！`, 'bad');
          this.removeUnit(attacker.id);
        }
        this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    }
        return true;
      }
    }

    if (enemies.length === 0) return false;
    const defender = enemies.find(u => GAME_DATA.UNITS[u.typeId].category !== 'civilian') || enemies[0];
    const defDef = GAME_DATA.UNITS[defender.typeId];

    if (defDef.category === 'civilian') {
      if (defender.tradeRouteId) this.cancelTradeRoute(defender.tradeRouteId);
      if (defender.typeId === 'worker') {
        defender.civId = attacker.civId; defender.moves = 0;
        this.addLog(`${this.civs[attacker.civId].name} 俘虜了敵方工人！`, 'good');
      } else {
        this.removeUnit(defender.id);
        this.addLog(`${this.civs[attacker.civId].name} 擊潰了敵方 ${defDef.name}！`, 'warn');
      }
      attacker.moves = Math.max(0, attacker.moves - 1); attacker.attacked = true;
      this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    }
      return true;
    }

    const dStats = this.getUnitCombatStats(defender);
    let atkStr = aStats.atk * (0.5 + 0.5 * (attacker.hp / 100));
    let defStr = dStats.def * (0.5 + 0.5 * (defender.hp / 100)) * (1 + GAME_DATA.TERRAINS[targetTile.terrain].defense);
    // 額外破甲抵銷部分敵方防禦
    defStr = Math.max(4, defStr * (1 - aStats.armorPierce / 200));
    if (atkDef.antiCavalry && defDef.isCavalry) atkStr *= 1.35;
    if (defDef.antiCavalry && atkDef.isCavalry) defStr *= 1.35;

    const dmgToDef = Math.max(10, Math.round(30 * (atkStr / Math.max(5, defStr))));
    const dmgToAtk = Math.max(5, Math.round(24 * (defStr / Math.max(5, atkStr))));
    defender.hp = Math.max(0, defender.hp - dmgToDef);
    this.spawnFloatText(targetCol, targetRow, `-${dmgToDef}`, '#f87171');
    this.grantUnitXP(attacker, defender.hp <= 0 ? 45 : 28);
    if (defender.hp > 0) this.grantUnitXP(defender, 20);

    if (defender.hp <= 0) {
      this.removeUnit(defender.id);
      if (attacker.civId === 'player' || defender.civId === 'player') {
        this.addLog(`${this.civs[attacker.civId].name} 的 ${atkDef.name} 擊敗了 ${this.civs[defender.civId].name} 的 ${defDef.name}！`, attacker.civId === 'player' ? 'good' : 'bad');
      }
      if (this.canUnitEnterTile(attacker, targetCol, targetRow)) { attacker.col = targetCol; attacker.row = targetRow; }
    } else {
      attacker.hp = Math.max(0, attacker.hp - dmgToAtk);
      this.spawnFloatText(attacker.col, attacker.row, `-${dmgToAtk}`, '#fbbf24');
      if (attacker.hp <= 0) {
        this.removeUnit(attacker.id);
        if (attacker.civId === 'player' || defender.civId === 'player') {
          this.addLog(`${this.civs[attacker.civId].name} 的 ${atkDef.name} 戰敗陣亡！`, 'bad');
        }
      }
    }

    attacker.moves = 0; attacker.attacked = true;
    this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    } this.checkVictory();
    return true;
  }

  rangedAttack(attacker, targetCol, targetRow) {
    const atkDef = GAME_DATA.UNITS[attacker.typeId];
    if (atkDef.category !== 'ranged' || attacker.moves <= 0 || attacker.attacked) return false;
    const dist = Hex.distance(attacker.col, attacker.row, targetCol, targetRow, this.width);
    if (dist < 1 || dist > atkDef.range) return false;

    const targetTile = this.getTile(targetCol, targetRow);
    const enemyCity = this.getCityAt(targetCol, targetRow);
    const enemies = this.getUnitsAt(targetCol, targetRow).filter(u => u.civId !== attacker.civId);
    const aStats = this.getUnitCombatStats(attacker);
    const atkStr = aStats.atk * (0.55 + 0.45 * (attacker.hp / 100));
    if (attacker.civId === 'player' || enemyCity?.civId === 'player' || enemies.some(e => e.civId === 'player')) {
      this.playSfx('attack_ranged');
    }

    if (enemyCity && enemyCity.civId !== attacker.civId) {
      const cityDef = Math.max(6, this.getCityDefense(enemyCity) * (1 - aStats.armorPierce / 200));
      let dmg = Math.max(8, Math.round(24 * (atkStr / cityDef)));
      if (atkDef.siegeBonus) dmg = Math.round(dmg * 1.5);
      enemyCity.hp = Math.max(1, enemyCity.hp - dmg);
      enemyCity.damagedTurns = 2;
      this.spawnFloatText(targetCol, targetRow, `-${dmg}`, '#fb923c');
      this.grantUnitXP(attacker, 30);
      attacker.moves = 0; attacker.attacked = true;
      return true;
    }

    if (enemies.length === 0) return false;
    const defender = enemies.find(u => GAME_DATA.UNITS[u.typeId].category !== 'civilian') || enemies[0];
    const defDef = GAME_DATA.UNITS[defender.typeId];
    const dStats = this.getUnitCombatStats(defender);
    const defStr = Math.max(4, dStats.def * (1 + GAME_DATA.TERRAINS[targetTile.terrain].defense) * (1 - aStats.armorPierce / 200));
    const dmg = Math.max(10, Math.round(26 * (atkStr / defStr)));
    defender.hp = Math.max(0, defender.hp - dmg);
    this.spawnFloatText(targetCol, targetRow, `-${dmg}`, '#fb923c');
    this.grantUnitXP(attacker, defender.hp <= 0 ? 40 : 25);
    if (defender.hp <= 0) {
      if (defender.tradeRouteId) this.cancelTradeRoute(defender.tradeRouteId);
      this.removeUnit(defender.id);
      if (attacker.civId === 'player' || defender.civId === 'player') {
        this.addLog(`${this.civs[attacker.civId].name} 的 ${atkDef.name} 遠程殲滅了敵方 ${defDef.name}！`, attacker.civId === 'player' ? 'good' : 'bad');
      }
    }
    attacker.moves = 0; attacker.attacked = true;
    this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    }
    return true;
  }

  cityRangedAttack(city, targetCol, targetRow) {
    if (city.attacked) return false;
    const dist = Hex.distance(city.col, city.row, targetCol, targetRow);
    if (dist < 1 || dist > 2) return false;
    const enemies = this.getUnitsAt(targetCol, targetRow).filter(u => u.civId !== city.civId);
    if (enemies.length === 0) return false;
    const defender = enemies.find(u => GAME_DATA.UNITS[u.typeId].category !== 'civilian') || enemies[0];
    const defDef = GAME_DATA.UNITS[defender.typeId];
    const dmg = Math.max(10, Math.round(22 * (this.getCityDefense(city) / Math.max(6, defDef.strength || 6))));
    defender.hp = Math.max(0, defender.hp - dmg);
    this.spawnFloatText(targetCol, targetRow, `-${dmg}`, '#facc15');
    city.attacked = true;
    if (defender.hp <= 0) {
      if (defender.tradeRouteId) this.cancelTradeRoute(defender.tradeRouteId);
      this.removeUnit(defender.id);
      if (city.civId === 'player' || defender.civId === 'player') {
        this.addLog(`${city.name} 城防砲火擊毀了敵方 ${defDef.name}！`, city.civId === 'player' ? 'good' : 'bad');
      }
    }
    this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    }
    return true;
  }

  getCityRangedTargets(city) {
    if (city.attacked) return [];
    const targets = [];
    for (const pos of Hex.getTilesInRange(city.col, city.row, 2, this.width, this.height)) {
      if (pos.col === city.col && pos.row === city.row) continue;
      if (!this.getTile(pos.col, pos.row).visible[city.civId]) continue;
      if (this.getUnitsAt(pos.col, pos.row).some(u => u.civId !== city.civId)) targets.push({ col: pos.col, row: pos.row });
    }
    return targets;
  }

  healUnit(unit) {
    if (unit.moves <= 0 || unit.hp >= unit.maxHp) return false;
    const baseHeal = this.getUnitCombatStats(unit).healRate || 15;
    const healAmt = this.getTile(unit.col, unit.row).owner === unit.civId ? Math.round(baseHeal * 1.35) : baseHeal;
    unit.hp = Math.min(unit.maxHp, unit.hp + healAmt);
    unit.moves = 0; unit.skipped = true;
    this.spawnFloatText(unit.col, unit.row, `+${healAmt} HP`, '#4ade80');
    return true;
  }

  removeUnit(unitId) {
    this.tradeRoutes = this.tradeRoutes.filter(r => r.unitId !== unitId);
    this.units = this.units.filter(u => u.id !== unitId);
  }

  // ------------------------------------------
  // 城市建立、副都、擁擠度、人口上限與治理
  // ------------------------------------------
  canFoundCityAt(col, row) {
    const tile = this.getTile(col, row);
    if (!tile) return { ok: false, reason: '無效地塊' };
    if (!GAME_DATA.TERRAINS[tile.terrain].passable) return { ok: false, reason: '不可在此地形建城' };
    if (tile.owner !== null) return { ok: false, reason: '此地塊已屬於現有領土' };
    for (const c of this.cities) {
      if (Hex.distance(col, row, c.col, c.row) < 3) return { ok: false, reason: '距離現有城市過近（需間隔至少 3 格）' };
    }
    return { ok: true };
  }

  foundCity(settler) {
    if (settler.typeId !== 'settler' || !this.canFoundCityAt(settler.col, settler.row).ok) return null;
    const civ = this.civs[settler.civId];
    const name = civ.cityNames[civ.cityNameIdx] || `${civ.name}新城 ${civ.cityNameIdx + 1}`;
    civ.cityNameIdx++;

    const initBuildings = civ.templateId === 'rome' ? ['monument'] : [];
    const isCapital = this.cities.filter(c => c.civId === settler.civId).length === 0;
    const initMaxHp = isCapital ? 120 : 100;
    const city = {
      id: this.nextId++,
      civId: settler.civId, name, col: settler.col, row: settler.row,
      pop: 1, food: 0, culture: 0, borderLevel: 1, hp: initMaxHp, maxHp: initMaxHp,
      buildings: initBuildings,
      prodItem: { kind: 'building', id: 'monument' }, prodProgress: 0, // 工業生產佇列
      popProdItem: null, popProdProgress: 0,                           // 人員糧食生產佇列 (null=增長人口)
      attacked: false,
      unrestTurns: 0,  // 城市淪陷後的動亂回合數
      damagedTurns: 0, // 最近遭受攻擊的戰時倒數
      isCapital,
      isSubCapital: false,
      democracy: civ.templateId === 'greece' ? 56 : 42,
      loyaltyBonusTemp: 0, orderBonusTemp: 0,
      policy: 'balanced'
    };

    this.cities.push(city);
    this.removeUnit(settler.id);

    for (const pos of Hex.getTilesInRange(city.col, city.row, 1, this.width, this.height)) {
      const t = this.getTile(pos.col, pos.row);
      if (!t.owner) { t.owner = city.civId; t.cityId = city.id; }
    }
    const ct = this.getTile(city.col, city.row);
    ct.owner = city.civId; ct.cityId = city.id; ct.road = true; ct.roadLevel = 1; ct.improvement = null;

    this.recalcVisibility(city.civId);
    if (city.civId === 'player') {
      this.addLog(`🏙️ 建立新城市「${city.name}」，劃定初始城市範圍！`, 'good');
      this.playSfx('city_found');
    }
    else this.addLog(`${civ.name} 建立了城市「${city.name}」。`, 'warn');
    return city;
  }

  captureCity(city, newCivId) {
    const oldCiv = this.civs[city.civId], newCiv = this.civs[newCivId];
    city.civId = newCivId; city.hp = Math.round((city.maxHp || 100) * 0.45); city.pop = Math.max(1, city.pop - 1);
    city.prodProgress = 0; city.prodItem = { kind: 'building', id: 'monument' };
    city.popProdItem = null; city.popProdProgress = 0;
    city.loyaltyBonusTemp = -22; city.orderBonusTemp = -18;
    city.unrestTurns = 5; // 城市淪陷引發 5 回合動亂！
    city.isSubCapital = false;
    if (newCiv.templateId === 'mongol') newCiv.gold += 80;
    for (let r = 0; r < this.height; r++)
      for (let c = 0; c < this.width; c++)
        if (this.tiles[r][c].cityId === city.id) this.tiles[r][c].owner = newCivId;
    this.minimapDirty = true;
    this.addLog(`🔥 ${newCiv.name} 攻陷了 ${oldCiv.name} 的城市「${city.name}」！城內爆發 5 回合動亂（派軍駐守可加速平息）！`, newCivId === 'player' ? 'warn' : 'bad');
  }

  getCityPopCap(city) {
    let cap = 8;
    if (this.hasTech(city.civId, 'architecture')) cap += 5;
    if (this.hasTech(city.civId, 'adv_architecture')) cap += 12;
    if (this.hasTech(city.civId, 'nanomaterials')) cap += 6;
    for (const bId of city.buildings) cap += (GAME_DATA.BUILDINGS[bId]?.popCapBonus || 0);
    return cap;
  }

  // 檢查是否符合設立「副都」的條件
  canPromoteSubCapital(city) {
    const myCities = this.cities.filter(c => c.civId === city.civId);
    const hasSub = myCities.some(c => c.isSubCapital);
    const m = this.getCityMetrics(city);
    const checks = [
      { label: '非首都且尚未設立副都', ok: !city.isCapital && !city.isSubCapital && !hasSub },
      { label: `帝國共有至少 8 座城市 (目前 ${myCities.length}/8)`, ok: myCities.length >= 8 },
      { label: '本城已建造「市場」與「商業中心」', ok: city.buildings.includes('market') && city.buildings.includes('commerce_center') },
      { label: `幸福度 ≥ 75 (目前 ${m.happiness}) 且 人口 ≥ 6 (目前 ${city.pop})`, ok: m.happiness >= 75 && city.pop >= 6 }
    ];
    return { ok: checks.every(c => c.ok), checks };
  }

  promoteToSubCapital(city) {
    const check = this.canPromoteSubCapital(city);
    if (!check.ok) return false;
    city.isSubCapital = true;
    city.loyaltyBonusTemp = 15;
    this.addLog(`👑 「${city.name}」正式升格為帝國【副都】，現可建造股票交易所並帶動全國經濟！`, 'good');
    return true;
  }

  getCityTiles(city) {
    const owned = [];
    for (let r = 0; r < this.height; r++)
      for (let c = 0; c < this.width; c++)
        if (this.tiles[r][c].cityId === city.id && this.tiles[r][c].owner === city.civId) owned.push(this.tiles[r][c]);
    return owned;
  }

  getExpandableTiles(city) {
    const owned = this.getCityTiles(city);
    const seen = new Set(), result = [];
    for (const t of owned) {
      for (const n of Hex.getNeighbors(t.col, t.row, this.width, this.height)) {
        const key = Hex.key(n.col, n.row);
        if (seen.has(key)) continue;
        seen.add(key);
        const nt = this.getTile(n.col, n.row);
        if (nt.owner !== null) continue;
        const dist = Hex.distance(city.col, city.row, n.col, n.row);
        if (dist <= 3) result.push({ tile: nt, dist, cost: dist <= 2 ? 45 : 70 });
      }
    }
    return result;
  }

  expandCityBorder(city) {
    const candidates = this.getExpandableTiles(city);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      const sc = (it) => {
        const y = this.getTileYield(it.tile, city.civId);
        return (y.food * 2 + y.prod * 2 + y.gold + y.culture * 2) - it.dist * 2.5 + (it.tile.resource ? 4 : 0) + (GAME_DATA.TERRAINS[it.tile.terrain].passable ? 0 : -4);
      };
      return sc(b) - sc(a);
    });
    const pick = candidates[0].tile;
    pick.owner = city.civId; pick.cityId = city.id; city.borderLevel++;
    this.recalcVisibility(city.civId);
    if (city.civId === 'player') this.addLog(`🗺️ 「${city.name}」文化擴張，城市範圍新增了一塊領土！`, 'good');
    return pick;
  }

  buyCityTile(city, col, row) {
    const civ = this.civs[city.civId];
    const match = this.getExpandableTiles(city).find(e => e.tile.col === col && e.tile.row === row);
    if (!match || civ.gold < match.cost) return false;
    civ.gold -= match.cost; match.tile.owner = city.civId; match.tile.cityId = city.id;
    this.recalcVisibility(city.civId);
    this.addLog(`🪙 「${city.name}」花費 ${match.cost} 金幣擴張了城市領土！`, 'good');
    return true;
  }

  getCityMaxHp(city) {
    return 100 + (city.buildings.includes('walls') ? 60 : 0) + (city.isCapital ? 20 : 0);
  }

  getCityGarrisonUnit(city) {
    return this.getUnitsAt(city.col, city.row).find(u => u.civId === city.civId && u.stance === 'garrison' && GAME_DATA.UNITS[u.typeId].category !== 'civilian') || null;
  }

  isCityUnderWar(city) {
    if ((city.damagedTurns || 0) > 0) return true;
    return this.units.some(u => u.civId !== city.civId && GAME_DATA.UNITS[u.typeId].category !== 'civilian' && Hex.distance(city.col, city.row, u.col, u.row, this.width) <= 3);
  }

  getCityDefense(city) {
    let def = 10 + city.pop * 2;
    for (const bId of city.buildings) def += GAME_DATA.BUILDINGS[bId]?.defense || 0;
    const gar = this.getCityGarrisonUnit(city);
    if (gar) {
      // 城市駐守軍隊大幅提高城市防衛力！
      def += 8 + Math.round(this.getUnitCombatStats(gar).def * 0.5);
    }
    return def;
  }
  getCityFoodNeeded(city)  { return Math.round((15 + city.pop * 12) * this.getSpeedCfg().costMult); }
  getCityBorderCost(city)  { return Math.round((12 + city.borderLevel * 10) * this.getSpeedCfg().costMult); }

  // 計算完整城市指標（含擁擠度、人口上限、壽命、幸福感、忠誠、治安、民主拉扯、社會狀態）
  getCityMetrics(city) {
    const civ = this.civs[city.civId];
    const rel = civ.religion ? GAME_DATA.RELIGIONS[civ.religion] : null;
    const ideo = civ.ideology ? GAME_DATA.IDEOLOGIES[civ.ideology] : null;
    const popCap = this.getCityPopCap(city);

    // 1. 擁擠度 (0~100) 與 城市污染度 (0~100)
    const off = civ.officials || {};
    let crowding = Math.round((city.pop / Math.max(4, popCap)) * 82 + Math.max(0, city.pop - 3) * 4);
    if (this.hasTech(city.civId, 'public_health')) crowding -= 12;
    if (this.hasTech(city.civId, 'autonomous_car')) crowding -= 10;
    if (this.hasTech(city.civId, 'auto_logistics')) crowding -= 12;
    if (off.premier) crowding -= 6;
    for (const bId of city.buildings) crowding -= (GAME_DATA.BUILDINGS[bId]?.crowdReduce || 0);
    crowding = Math.max(0, Math.min(100, Math.round(crowding)));
    const crowdPenalty = crowding > 50 ? Math.round((crowding - 50) * 0.65) : 0;

    // 污染度計算：工廠/流水線/煉油/核電/擁擠/化肥增加污染；垃圾處理廠/污水處理廠/碳捕捉/綠能/ESG減少污染
    let pollution = Math.round(crowding * 0.28);
    if (city.buildings.includes('factory')) pollution += 18;
    if (city.buildings.includes('assembly_factory')) pollution += 22;
    if (city.buildings.includes('refinery')) pollution += 16;
    if (city.buildings.includes('nuclear_plant')) pollution += 8;
    if (this.hasTech(city.civId, 'chem_fertilizer')) pollution += 10;
    if (this.hasTech(city.civId, 'combustion')) pollution += 8;
    for (const bId of city.buildings) pollution += (GAME_DATA.BUILDINGS[bId]?.pollutionDelta || 0);
    if (city.buildings.includes('carbon_tower')) pollution -= 28;
    if (city.buildings.includes('solar_plant')) pollution -= 8;
    if (city.buildings.includes('hydro_plant')) pollution -= 5;
    if (this.hasPolicy(city.civId, 'esg_governance')) pollution -= 10;
    if (this.hasPolicy(city.civId, 'climate_accord')) pollution -= 15;
    pollution = Math.max(0, Math.min(100, Math.round(pollution)));
    const pollutionPenalty = pollution > 30 ? Math.round((pollution - 30) * 0.45) : 0;

    // 制度政策加總
    let polOrder = 0, polLoyalty = 0, polHappy = 0, polLifespan = 0, polDemo = 0;
    for (const pid of (civ.activePolicies || [])) {
      const p = GAME_DATA.POLICIES[pid];
      if (!p) continue;
      polOrder += (p.order || 0);
      polLoyalty += (p.loyalty || 0);
      polHappy += (p.happiness || 0);
      polLifespan += (p.lifespan || 0);
      polDemo += (p.demoShift || 0);
    }

    // 2. 治安 (0~100)
    let order = 68 + polOrder + (off.min_justice ? 14 : 0);
    const hasGarrison = this.getUnitsAt(city.col, city.row).some(u => u.civId === city.civId && GAME_DATA.UNITS[u.typeId].category !== 'civilian');
    if (hasGarrison) order += 12;
    if (civ.templateId === 'rome') order += 6;
    if (this.hasTech(city.civId, 'social_media')) order -= 5;
    if (this.hasTech(city.civId, 'cybersecurity')) order += 10;
    if (this.hasTech(city.civId, 'autonomous_car')) order -= 3;
    if (this.hasTech(city.civId, 'quantum_computing')) order += 8;
    for (const bId of city.buildings) order += (GAME_DATA.BUILDINGS[bId]?.order || 0);
    if (rel) order += rel.orderBonus;
    if (ideo) order += ideo.orderBonus;
    order -= Math.round(crowdPenalty * 0.4);
    if (city.policy === 'martial_law') order += 14;
    if (city.policy === 'civic_forum') order -= 5;
    if (city.democracy < 35) order += 6;
    order += (city.orderBonusTemp || 0);
    order = Math.max(5, Math.min(100, Math.round(order)));

    // 3. 民主拉扯 (0~100)
    let demoTarget = (civ.templateId === 'greece' ? 62 : 45) + polDemo;
    for (const tId of civ.techs) if (GAME_DATA.TECHS[tId]?.demoShift) demoTarget += GAME_DATA.TECHS[tId].demoShift;
    for (const bId of city.buildings) demoTarget += (GAME_DATA.BUILDINGS[bId]?.demoShift || 0);
    if (rel) demoTarget += rel.demoShift;
    if (ideo) demoTarget = Math.round(demoTarget * 0.45 + ideo.demoTarget * 0.55);
    if (city.policy === 'civic_forum') demoTarget += 16;
    if (city.policy === 'martial_law') demoTarget -= 18;
    demoTarget = Math.max(5, Math.min(98, Math.round(demoTarget)));

    const demo = Math.max(0, Math.min(100, Math.round(city.democracy)));
    let demoLabel = '權力制衡', demoEffect = '治安與科研文化均衡發展';
    if (demo < 25) { demoLabel = '強權集中'; demoEffect = '生產 +10%、治安 +6（科研文化 -6%）'; }
    else if (demo < 42) { demoLabel = '威權偏重'; demoEffect = '生產 +5%、治安 +4'; }
    else if (demo >= 78) { demoLabel = '高度民主'; demoEffect = '文化 +15%、科研 +12%、聖人機率提升'; }
    else if (demo >= 58) { demoLabel = '議會共和'; demoEffect = '文化 +8%、科研 +6%'; }

    // 4. 平均壽命與幸福感（納入奢侈品資源、貿易分享資源與污染扣分！）
    const era = this.getCivEra(city.civId);
    const resInfo = this.getCivResources(city.civId);
    const luxuryHappyBonus = Math.min(28, resInfo.luxuryCount * 4);
    let lifespan = 36 + era * 4 + polLifespan + (off.min_agri ? 3 : 0) - Math.round(pollutionPenalty * 0.4);
    let happiness = 58 + polHappy + luxuryHappyBonus - pollutionPenalty;
    for (const bId of city.buildings) {
      const b = GAME_DATA.BUILDINGS[bId];
      lifespan += (b?.lifespan || 0);
      happiness += (b?.happiness || 0);
    }
    if (this.hasTech(city.civId, 'public_health')) { lifespan += 6; happiness += 6; }
    if (this.hasTech(city.civId, 'medicine')) lifespan += 8;
    if (this.hasTech(city.civId, 'biotech')) lifespan += 8;
    if (this.hasTech(city.civId, 'gene_engineering')) lifespan += 12;
    if (this.hasTech(city.civId, 'carbon_capture')) { lifespan += 5; happiness += 10; }
    if (this.hasTech(city.civId, 'chem_fertilizer')) happiness -= 3;
    if (this.hasTech(city.civId, 'sports_science')) { lifespan += 12; happiness += 14; }
    if (rel && rel.id === 'christianity') happiness += 4;
    if (rel && rel.id === 'islam') happiness += 4;
    if (rel && rel.id === 'buddhism') happiness += 5;

    const tradeCount = this.getCityTradeCount(city.id);
    const tradeHappyBonus = Math.min(15, tradeCount * 5);
    happiness += tradeHappyBonus;
    happiness -= crowdPenalty;

    if (city.policy === 'tax_festival') happiness += 10;
    if (city.policy === 'martial_law') happiness -= 8;
    happiness += Math.round((order - 60) * 0.22);
    lifespan = Math.max(28, Math.min(130, Math.round(lifespan)));
    happiness = Math.max(5, Math.min(100, Math.round(happiness)));

    // 5. 忠誠度 (0~100)
    let loyalty = 72 + polLoyalty + (off.monarch ? 10 : 0) + (off.min_justice ? 6 : 0) + (city.governorId ? 12 : 0);
    if (city.isCapital) loyalty += 14;
    else if (city.isSubCapital) loyalty += 12;
    else {
      const cap = this.cities.find(c => c.civId === city.civId && (c.isCapital || c.isSubCapital));
      if (cap) loyalty -= Math.min(18, Hex.distance(city.col, city.row, cap.col, cap.row) * 2);
    }
    if (civ.templateId === 'persia') loyalty += 8;
    if (this.hasTech(city.civId, 'telegraph')) loyalty += 6;
    if (this.hasTech(city.civId, 'cybersecurity')) loyalty += 6;
    if (this.hasTech(city.civId, 'gene_engineering')) loyalty -= 4;
    for (const bId of city.buildings) loyalty += (GAME_DATA.BUILDINGS[bId]?.loyalty || 0);
    if (rel) loyalty += rel.loyaltyBonus;
    if (ideo) loyalty += ideo.loyaltyBonus;
    if (city.policy === 'tax_festival') loyalty += 12;
    loyalty += Math.round((order - 60) * 0.28) + Math.round((happiness - 60) * 0.26) + (city.loyaltyBonusTemp || 0);
    loyalty = Math.max(10, Math.min(100, Math.round(loyalty)));

    // 6. 社會狀態（若處於淪陷動亂，強制進入動亂且產出減半！）
    const underWar = this.isCityUnderWar(city);
    const unrestTurns = city.unrestTurns || 0;
    const garrisonUnit = this.getCityGarrisonUnit(city);
    let socialState = '穩定發展', socialColor = '#38bdf8', socialIcon = '⚖️', outputMult = 1.0;
    if (unrestTurns > 0) {
      socialState = `淪陷動亂 (${unrestTurns}回)`; socialColor = '#ef4444'; socialIcon = '🔥'; outputMult = 0.50;
    } else if (loyalty >= 84 && order >= 74 && happiness >= 72) { socialState = '黃金繁榮'; socialColor = '#facc15'; socialIcon = '🌟'; outputMult = 1.15; }
    else if (loyalty >= 70 && order >= 60 && happiness >= 58) { socialState = '安居樂業'; socialColor = '#4ade80'; socialIcon = '😊'; outputMult = 1.06; }
    else if (loyalty < 38 || order < 35 || happiness < 30) { socialState = '社會動盪'; socialColor = '#f87171'; socialIcon = '🔥'; outputMult = 0.75; }
    else if (loyalty < 54 || order < 48 || happiness < 45) { socialState = '暗流湧動'; socialColor = '#fb923c'; socialIcon = '⚠️'; outputMult = 0.88; }

    // 7. 城市出生率 (‰ 千分比) 與 失業人口計算
    const workedMax = Math.max(1, this.getCityTiles(city).length - 1);
    const buildingJobs = city.buildings.length * 1; // 每座城市建築提供 1 萬個就業崗位
    const autoJobLoss = (this.hasTech(city.civId, 'robotics') ? 1 : 0) + (this.hasTech(city.civId, 'ai_tech') ? 1 : 0);
    const totalJobs = Math.max(1, workedMax + buildingJobs - autoJobLoss);
    const unemployedPop = Math.max(0, city.pop - totalJobs);
    if (unemployedPop > 0 && !this.hasPolicy(city.civId, 'ubi')) {
      happiness = Math.max(5, happiness - Math.min(15, unemployedPop * 3));
    }

    let birthRate = 16.0; // 基準千分之 16 (16‰)
    birthRate += (happiness - 55) * 0.16;
    birthRate -= Math.max(0, crowding - 45) * 0.18;
    if (city.buildings.includes('hospital')) birthRate += 2.0;
    if (city.buildings.includes('granary')) birthRate += 1.5;
    if (this.hasPolicy(city.civId, 'social_welfare')) birthRate += 2.5;
    if (this.hasPolicy(city.civId, 'ubi')) birthRate += 3.0;
    if (underWar) birthRate *= 0.45; // 戰時出生率大減
    birthRate = Math.max(2.0, Math.min(36.0, +birthRate.toFixed(1)));

    return {
      popCap, crowding, crowdPenalty, pollution, pollutionPenalty, luxuryHappyBonus, tradeCount, tradeHappyBonus,
      birthRate, unemployedPop, totalJobs,
      order, loyalty, lifespan, happiness, democracy: demo, demoTarget, demoLabel, demoEffect,
      socialState, socialColor, socialIcon, outputMult, hasGarrison, garrisonUnit, underWar, unrestTurns
    };
  }

  getCityYields(city) {
    const civ = this.civs[city.civId];
    const rel = civ.religion ? GAME_DATA.RELIGIONS[civ.religion] : null;
    const ideo = civ.ideology ? GAME_DATA.IDEOLOGIES[civ.ideology] : null;
    const metrics = this.getCityMetrics(city);

    const owned = this.getCityTiles(city);
    const center = this.getTile(city.col, city.row);
    const others = owned.filter(t => !(t.col === city.col && t.row === city.row));
    others.sort((a, b) => {
      const ya = this.getTileYield(a, city.civId), yb = this.getTileYield(b, city.civId);
      return (yb.food * 1.4 + yb.prod * 1.3 + yb.gold + yb.culture) - (ya.food * 1.4 + ya.prod * 1.3 + ya.gold + ya.culture);
    });
    const worked = [center, ...others.slice(0, city.pop)];

    let food = 0, prod = 1, gold = 1, science = 2 + city.pop, culture = 1;
    if (city.isCapital) { prod += 1; gold += 2; science += 2; culture += 1; }
    if (city.isSubCapital) { prod += 1; gold += 3; science += 1; culture += 2; }

    for (const t of worked) {
      const y = this.getTileYield(t, city.civId);
      food += y.food; prod += y.prod; gold += y.gold; science += y.science; culture += y.culture;
    }
    for (const bId of city.buildings) {
      const b = GAME_DATA.BUILDINGS[bId];
      if (!b) continue;
      food += b.food; prod += b.prod; gold += b.gold; science += b.science; culture += b.culture;
      if (bId === 'market' && civ.templateId === 'persia') gold += 2;
    }

    if (rel) { food += rel.foodBonus; gold += rel.goldBonus; culture *= rel.cultureMult; }
    if (ideo) { culture *= ideo.cultureMult; science *= ideo.scienceMult; prod *= ideo.prodMult; gold *= ideo.goldMult; }

    if (this.hasTech(city.civId, 'trade')) gold *= 1.10;
    if (this.hasTech(city.civId, 'economics')) gold *= 1.15;
    if (this.hasTech(city.civId, 'mathematics')) { prod *= 1.08; science *= 1.08; }
    if (this.hasTech(city.civId, 'university_tech')) science *= 1.10;
    if (this.hasTech(city.civId, 'scientific_method')) science *= 1.12;
    if (this.hasTech(city.civId, 'chemistry')) prod *= 1.08;
    if (this.hasTech(city.civId, 'blast_furnace')) prod *= 1.10;
    if (this.hasTech(city.civId, 'combustion')) prod *= 1.10;
    if (this.hasTech(city.civId, 'electricity')) prod *= 1.08;
    if (this.hasTech(city.civId, 'assembly_line')) prod *= 1.15;
    if (this.hasTech(city.civId, 'railroad')) prod *= 1.12;
    if (this.hasTech(city.civId, 'physics')) science *= 1.12;
    if (this.hasTech(city.civId, 'semiconductor')) { science *= 1.10; gold *= 1.10; }
    if (this.hasTech(city.civId, 'computer')) { science *= 1.15; prod *= 1.15; gold *= 1.10; }
    if (this.hasTech(city.civId, 'internet')) science *= 1.15;
    if (this.hasTech(city.civId, 'digital_payment')) gold *= 1.15;
    if (this.hasTech(city.civId, 'social_media')) { culture *= 1.22; gold *= 1.10; }
    if (this.hasTech(city.civId, 'autonomous_car')) gold *= 1.12;
    if (this.hasTech(city.civId, 'drones')) food += 1;
    if (this.hasTech(city.civId, 'biotech')) food *= 1.10;
    if (this.hasTech(city.civId, 'gene_engineering')) food *= 1.20;
    if (this.hasTech(city.civId, 'nanomaterials')) prod *= 1.18;
    if (this.hasTech(city.civId, 'quantum_computing')) science *= 1.25;
    if (this.hasTech(city.civId, 'auto_research')) science *= 1.35;
    if (this.hasTech(city.civId, 'asteroid_mining')) { prod *= 1.25; gold *= 1.30; }
    if (this.hasTech(city.civId, 'interstellar_comm')) { science *= 1.25; culture *= 1.20; }
    if (this.hasTech(city.civId, 'reusable_rockets')) science *= 1.10;
    if (this.hasTech(city.civId, 'printing_press')) culture *= 1.15;

    // 制度政策與官員內閣倍率
    for (const pid of (civ.activePolicies || [])) {
      const p = GAME_DATA.POLICIES[pid];
      if (!p) continue;
      culture *= (p.cultureMult || 1);
      gold *= (p.goldMult || 1);
      prod *= (p.prodMult || 1);
      science *= (p.sciMult || 1);
    }
    const off = civ.officials || {};
    if (off.monarch) culture *= 1.12;
    if (off.premier) { gold *= 1.12; prod *= 1.12; }
    if (off.min_edu) science *= 1.16;
    if (off.min_agri) food += 3;
    if (off.min_prod) prod *= 1.18;
    if (city.governorId) { prod *= 1.18; gold *= 1.18; science *= 1.18; culture *= 1.18; }
    if (civ.templateId === 'persia') culture *= 1.12;
    if (civ.templateId === 'greece') science *= 1.20;
    culture += (civ.saintCultureBonus || 0);

    if (metrics.democracy < 25) { prod *= 1.10; science *= 0.94; culture *= 0.94; }
    else if (metrics.democracy < 42) { prod *= 1.05; }
    else if (metrics.democracy >= 78) { culture *= 1.15; science *= 1.12; }
    else if (metrics.democracy >= 58) { culture *= 1.08; science *= 1.06; }

    if (city.policy === 'civic_forum') culture += 2;
    if (city.policy === 'martial_law') culture = Math.max(1, culture - 1);
    if (city.policy === 'tax_festival') { food += 1; gold = Math.max(0, gold - 2); }

    const mult = metrics.outputMult * (civ.isAI ? this.getDiffCfg().aiMult : 1.0);
    prod = Math.max(1, Math.round(prod * mult));
    gold = Math.max(0, Math.round(gold * mult));
    science = Math.max(1, Math.round(science * mult));
    culture = Math.max(1, Math.round(culture * mult));
    const foodNet = Math.round(food) - Math.floor(city.pop * 1.5);
    return { food: Math.round(food), foodNet, prod, gold, science, culture, workedTiles: worked, metrics };
  }

  getCivYields(civId) {
    const civ = this.civs[civId];
    let gold = 0, science = 0, culture = 0, totalPop = 0, cityCount = 0;
    for (const c of this.cities) {
      if (c.civId !== civId) continue;
      cityCount++; totalPop += c.pop;
      const y = this.getCityYields(c);
      gold += y.gold; science += y.science; culture += y.culture;
    }
    const tradeGold = this.getCivTradeGold(civId);
    const airGold = this.getCivAirGold(civId);
    const milUnits = this.units.filter(u => u.civId === civId && GAME_DATA.UNITS[u.typeId].category !== 'civilian').length;
    let upkeep = Math.max(0, milUnits - 2);
    if (civ && civ.templateId === 'rome') upkeep = Math.floor(upkeep * 0.5);
    if (this.hasTech(civId, 'accounting')) upkeep = Math.floor(upkeep * 0.85);
    // 制度政策每城財政維護費 + 道路維護
    let policyUpkeep = 0;
    for (const pid of (civ?.activePolicies || [])) {
      policyUpkeep += (GAME_DATA.POLICIES[pid]?.cityUpkeep || 0) * cityCount;
    }
    if (this.hasTech(civId, 'road_building')) policyUpkeep += Math.max(1, Math.floor(cityCount * 0.5));
    upkeep += policyUpkeep;
    return { gold: gold + tradeGold + airGold - upkeep, tradeGold, airGold, upkeep, science: Math.max(1, science), culture, totalPop, cityCount };
  }

  // 國家總覽數據彙整（全國人口、平均出生率、失業人口、總文化值、世界遺產、軍隊明細）
  getNationOverview(civId) {
    const civ = this.civs[civId];
    const myCities = this.cities.filter(c => c.civId === civId);
    const yields = this.getCivYields(civId);
    let totalPop = 0, totalUnemployed = 0, sumBirth = 0, sumLifespan = 0;
    const cityRows = [];

    for (const c of myCities) {
      const cy = this.getCityYields(c);
      const m = cy.metrics;
      totalPop += c.pop;
      totalUnemployed += m.unemployedPop;
      sumBirth += m.birthRate;
      sumLifespan += m.lifespan;
      cityRows.push({ city: c, cy, m });
    }

    const avgBirthRate = myCities.length > 0 ? +(sumBirth / myCities.length).toFixed(1) : 0;
    const avgLifespan = myCities.length > 0 ? Math.round(sumLifespan / myCities.length) : 36;
    const unemploymentRate = totalPop > 0 ? +((totalUnemployed / totalPop) * 100).toFixed(1) : 0;

    // 軍隊明細
    const militaryUnits = this.units
      .filter(u => u.civId === civId && GAME_DATA.UNITS[u.typeId].category !== 'civilian')
      .map(u => ({ unit: u, def: GAME_DATA.UNITS[u.typeId], stats: this.getUnitCombatStats(u) }));

    // 世界遺產（我方與全球奇觀）
    const myWonders = [];
    const worldWonders = [];
    for (const [wId, info] of Object.entries(this.builtWonders || {})) {
      const b = GAME_DATA.BUILDINGS[wId];
      if (!b) continue;
      const entry = { id: wId, name: b.name, icon: b.icon, civName: this.civs[info.civId]?.name || info.civId, cityName: info.cityName, turn: info.turn, isMine: info.civId === civId };
      worldWonders.push(entry);
      if (info.civId === civId) myWonders.push(entry);
    }

    return {
      civ, yields, totalPop, totalUnemployed, unemploymentRate,
      avgBirthRate, avgLifespan,
      totalCulture: civ.totalCulture || 0,
      culturePerTurn: yields.culture,
      militaryUnits, myWonders, worldWonders, cityRows
    };
  }

  // ------------------------------------------
  // 聖人、宗教與意識形態
  // ------------------------------------------
  getSaintChance(civId) {
    const civ = this.civs[civId];
    if (!civ) return 0;
    const myCities = this.cities.filter(c => c.civId === civId);
    if (myCities.length === 0) return 0;
    let chance = 1.5;
    if (civ.templateId === 'china') chance += 2.0;
    if (civ.templateId === 'greece') chance += 3.5;
    for (const tId of civ.techs) if (GAME_DATA.TECHS[tId]?.saintBonus) chance += GAME_DATA.TECHS[tId].saintBonus;
    for (const c of myCities) {
      for (const bId of c.buildings) chance += (GAME_DATA.BUILDINGS[bId]?.saintChance || 0);
      if (c.democracy >= 70) chance += 1.0;
    }
    if (civ.religion) chance += GAME_DATA.RELIGIONS[civ.religion].saintBonus;
    if (civ.ideology) chance += GAME_DATA.IDEOLOGIES[civ.ideology].saintBonus;
    for (const pid of (civ.activePolicies || [])) chance += (GAME_DATA.POLICIES[pid]?.saintBonus || 0);
    chance += (civ.saintPity || 0) * 0.8;
    return Math.min(35, +chance.toFixed(1));
  }

  canChooseReligion(civId) {
    const civ = this.civs[civId];
    if (!civ) return false;
    return this.hasTech(civId, 'mysticism') || civ.saints.some(s => s.id === 'buddha' || s.id === 'augustine');
  }
  canChooseIdeology(civId) { return this.hasTech(civId, 'printing_press') || this.hasTech(civId, 'constitutionalism'); }

  setReligion(civId, relId) {
    const civ = this.civs[civId];
    if (!civ || !GAME_DATA.RELIGIONS[relId] || !this.canChooseReligion(civId)) return false;
    civ.religion = relId;
    const rel = GAME_DATA.RELIGIONS[relId];
    if (civId === 'player') this.addLog(`🕊️ 帝國正式確立國教：【${rel.icon} ${rel.name}】！`, 'tech');
    return true;
  }

  setIdeology(civId, ideoId) {
    const civ = this.civs[civId];
    if (!civ || !GAME_DATA.IDEOLOGIES[ideoId] || !this.canChooseIdeology(civId)) return false;
    civ.ideology = ideoId;
    const ideo = GAME_DATA.IDEOLOGIES[ideoId];
    if (civId === 'player') this.addLog(`🏛️ 國家採行全新意識形態：【${ideo.icon} ${ideo.name}】！`, 'tech');
    return true;
  }

  trySpawnSaint(civId) {
    const civ = this.civs[civId];
    const remaining = GAME_DATA.SAINTS.filter(s => !civ.saints.some(owned => owned.id === s.id));
    if (remaining.length === 0) return;
    if (Math.random() * 100 < this.getSaintChance(civId)) {
      const saint = remaining[Math.floor(Math.random() * remaining.length)];
      civ.saints.push({ ...saint, turn: this.turn });
      civ.saintPity = 0;
      this.applySaintBlessing(civId, saint);
      if (civId === 'player') {
        this.pendingSaintEvent = saint;
        this.addLog(`🌟 聖人降臨！【${saint.name}】(${saint.title}) 現身於帝國！`, 'good');
      }
    } else {
      civ.saintPity = (civ.saintPity || 0) + 1;
    }
  }

  applySaintBlessing(civId, saint) {
    const civ = this.civs[civId];
    const myCities = this.cities.filter(c => c.civId === civId);
    switch (saint.effectType) {
      case 'culture_loyalty':
        civ.saintCultureBonus += 2;
        for (const c of myCities) { c.culture += 40; c.loyaltyBonusTemp = Math.min(20, (c.loyaltyBonusTemp || 0) + 15); }
        break;
      case 'christian_grace':
        for (const c of myCities) { c.culture += 45; c.loyaltyBonusTemp = Math.min(20, (c.loyaltyBonusTemp || 0) + 18); c.orderBonusTemp = Math.min(20, (c.orderBonusTemp || 0) + 14); }
        break;
      case 'islamic_wisdom':
        civ.gold += 140; this.grantInstantScience(civId, 90);
        for (const c of myCities) c.loyaltyBonusTemp = Math.min(20, (c.loyaltyBonusTemp || 0) + 12);
        break;
      case 'military':
        for (const u of this.units.filter(u => u.civId === civId)) u.hp = u.maxHp;
        for (const c of myCities) c.orderBonusTemp = Math.min(20, (c.orderBonusTemp || 0) + 10);
        if (myCities.length > 0) {
          const cap = myCities.find(c => c.isCapital) || myCities[0];
          const unitType = this.hasTech(civId, 'iron_working') ? this.resolveCivUnit(civId, 'swordsman') : this.resolveCivUnit(civId, 'spearman');
          const pos = this.findSpawnPosNearCity(cap, unitType);
          if (pos) this.createUnit(civId, unitType, pos.col, pos.row);
        }
        break;
      case 'religion_peace':
        for (const c of myCities) { c.orderBonusTemp = Math.min(20, (c.orderBonusTemp || 0) + 18); c.loyaltyBonusTemp = Math.min(20, (c.loyaltyBonusTemp || 0) + 15); this.expandCityBorder(c); }
        break;
      case 'science_boost':
        this.grantInstantScience(civId, 75);
        for (const c of myCities) c.democracy = Math.min(100, c.democracy + 12);
        break;
      case 'science_huge':
        this.grantInstantScience(civId, 120);
        break;
      case 'economy_order':
        civ.gold += 180;
        for (const c of myCities) { c.orderBonusTemp = Math.min(20, (c.orderBonusTemp || 0) + 15); c.prodProgress += 25; }
        break;
      case 'renaissance':
        civ.gold += 110; this.grantInstantScience(civId, 65);
        for (const c of myCities) c.culture += 55;
        break;
    }
  }

  grantInstantScience(civId, amount) {
    const civ = this.civs[civId];
    if (!civ.currentTech) {
      const avail = Object.keys(GAME_DATA.TECHS).filter(t => this.canResearchTech(civId, t));
      if (avail.length > 0) civ.currentTech = avail[0];
    }
    if (civ.currentTech) civ.techProgress[civ.currentTech] = (civ.techProgress[civ.currentTech] || 0) + amount;
  }

  resolveCivUnit(civId, baseUnitId) {
    const civ = this.civs[civId];
    if (!civ) return baseUnitId;
    const unique = Object.values(GAME_DATA.UNITS).find(u => u.uniqueFor === civ.templateId && u.replaces === baseUnitId);
    return unique ? unique.id : baseUnitId;
  }

  // ------------------------------------------
  // 工人改良與道路→鐵路→高鐵施工升級
  // ------------------------------------------
  isWorkerUnit(unit) {
    if (!unit) return false;
    return unit.typeId === 'worker' || !!GAME_DATA.UNITS[unit.typeId]?.isWorker;
  }

  getAvailableWorkerActions(worker) {
    if (!this.isWorkerUnit(worker) || worker.moves <= 0) return [];
    const uDef = GAME_DATA.UNITS[worker.typeId];
    if (!uDef.infiniteCharges && worker.charges <= 0) return [];
    const tile = this.getTile(worker.col, worker.row);
    const actions = [];
    const isCityCenter = !!this.getCityAt(worker.col, worker.row);

    if (!isCityCenter && (tile.owner === worker.civId || tile.owner === null)) {
      for (const imp of Object.values(GAME_DATA.IMPROVEMENTS)) {
        if (!this.hasTech(worker.civId, imp.reqTech)) continue;
        if (!imp.validTerrains.includes(tile.terrain)) continue;
        if (tile.improvement === imp.id) continue;
        actions.push({ type: 'improvement', id: imp.id, label: `${imp.icon} 建造${imp.name}`, desc: imp.desc });
      }
    }

    if (GAME_DATA.TERRAINS[tile.terrain].passable) {
      const rl = tile.roadLevel || (tile.road ? 1 : 0);
      if (rl === 0 && this.hasTech(worker.civId, 'wheel')) {
        actions.push({ type: 'road', id: 'road_1', label: '🛤️ 鋪設道路', desc: '移動消耗降為 0.5' });
      } else if (rl === 1 && this.hasTech(worker.civId, 'railroad')) {
        actions.push({ type: 'road', id: 'road_2', label: '🚂 施工升級鐵路', desc: '移動 0.3，商隊貿易收益 ×4！' });
      } else if (rl === 2 && this.hasTech(worker.civId, 'high_speed_rail')) {
        actions.push({ type: 'road', id: 'road_3', label: '🚄 施工升級高鐵', desc: '移動 0.2，商隊貿易收益 ×8！' });
      }
    }
    return actions;
  }

  executeWorkerAction(worker, actionType, actionId) {
    const valid = this.getAvailableWorkerActions(worker).find(a => a.type === actionType && a.id === actionId);
    if (!valid) return false;
    const tile = this.getTile(worker.col, worker.row);

    if (actionType === 'improvement') {
      tile.improvement = actionId;
      const imp = GAME_DATA.IMPROVEMENTS[actionId];
      this.spawnFloatText(worker.col, worker.row, `建成 ${imp.name}`, '#86efac');
      if (worker.civId === 'player') this.addLog(`工人在地塊建成了「${imp.name}」！`, 'good');
    } else if (actionType === 'road') {
      const targetLv = actionId === 'road_3' ? 3 : actionId === 'road_2' ? 2 : 1;
      tile.road = true;
      tile.roadLevel = targetLv;
      const labels = { 1: '鋪設道路', 2: '升級鐵路', 3: '升級高鐵' };
      this.spawnFloatText(worker.col, worker.row, labels[targetLv], targetLv === 3 ? '#38bdf8' : '#fde047');
      if (worker.civId === 'player') this.addLog(`工人完成施工：【${labels[targetLv]}】！`, 'good');
    }

    const uDef = GAME_DATA.UNITS[worker.typeId];
    worker.moves = 0;
    if (!uDef.infiniteCharges) {
      worker.charges--;
      if (worker.charges <= 0) {
        this.removeUnit(worker.id);
        if (worker.civId === 'player') this.addLog('工人已完成所有建造任務並光榮退役。', 'warn');
      }
    }
    return true;
  }

  // ------------------------------------------
  // 城市生產與金幣速購（檢查市場/煉油廠/沿海/首都副都限制）
  // ------------------------------------------
  getBuildableItems(city) {
    const civ = this.civs[city.civId];
    const coastal = this.isCoastalCity(city);
    const replacedSet = new Set();
    for (const u of Object.values(GAME_DATA.UNITS)) {
      if (u.uniqueFor === civ.templateId && u.replaces) replacedSet.add(u.replaces);
    }

    const units = [], popUnits = [], indUnits = [];
    for (const u of Object.values(GAME_DATA.UNITS)) {
      if (u.uniqueFor && u.uniqueFor !== civ.templateId) continue;
      if (replacedSet.has(u.id)) continue;
      if (u.replacedByTech && this.hasTech(city.civId, u.replacedByTech)) continue; // 如煉鋼後工程車取代工人
      if (!this.hasTech(city.civId, u.reqTech)) continue;
      if (u.requiresCoast && !coastal) continue;
      if (u.reqBuilding && !city.buildings.includes(u.reqBuilding)) continue;
      units.push(u);
      if (u.prodType === 'industry') indUnits.push(u);
      else popUnits.push(u);
    }

    const buildings = [];
    for (const b of Object.values(GAME_DATA.BUILDINGS)) {
      if (city.buildings.includes(b.id)) continue;
      if (b.uniqueFor && b.uniqueFor !== civ.templateId) continue; // 各文明專屬特色建築（每個城都能建！）
      if (b.isWonder && this.builtWonders[b.id]) continue;         // 全球唯一奇觀已被建造！
      if (!this.hasTech(city.civId, b.reqTech)) continue;
      if (b.capitalOnly && !city.isCapital && !city.isSubCapital) continue;
      buildings.push(b);
    }
    return { units, popUnits, indUnits, buildings };
  }

  setCityProduction(city, kind, id) {
    if (city.prodItem && city.prodItem.kind === kind && city.prodItem.id === id) return;
    city.prodItem = { kind, id };
    city.prodProgress = 0;
  }

  // 人員糧食生產佇列（傳 null 表示停止人員訓練，將糧食用於增長人口）
  setCityPopProduction(city, unitId) {
    if (!unitId) {
      city.popProdItem = null;
      city.popProdProgress = 0;
      return;
    }
    if (city.popProdItem && city.popProdItem.id === unitId) return;
    city.popProdItem = { id: unitId };
    city.popProdProgress = 0;
  }

  buyCityItem(city, kind, id) {
    const civ = this.civs[city.civId];
    if (kind === 'unit') {
      const def = GAME_DATA.UNITS[id];
      const goldCost = this.getScaledCost(def.goldCost);
      if (!def || civ.gold < goldCost) return false;
      const spawnPos = this.findSpawnPosNearCity(city, id);
      if (!spawnPos) {
        if (city.civId === 'player') this.addLog('城市周圍沒有空位可部署新單位！', 'bad');
        return false;
      }
      civ.gold -= goldCost;
      const u = this.createUnit(city.civId, id, spawnPos.col, spawnPos.row);
      u.moves = 0;
      this.recalcVisibility(city.civId);
      if (city.civId === 'player') {
        this.addLog(`「${city.name}」花費 ${goldCost} 金幣立即徵召了 ${def.name}！`, 'good');
        this.playSfx('gold');
      }
      return true;
    } else {
      const def = GAME_DATA.BUILDINGS[id];
      const goldCost = this.getScaledCost(def.goldCost);
      if (!def || def.isVictory || city.buildings.includes(id) || civ.gold < goldCost) return false;
      if (def.capitalOnly && !city.isCapital && !city.isSubCapital) return false;
      civ.gold -= goldCost;
      city.buildings.push(id);
      if (city.prodItem && city.prodItem.kind === 'building' && city.prodItem.id === id) { city.prodItem = null; city.prodProgress = 0; }
      if (city.civId === 'player') {
        this.addLog(`「${city.name}」花費 ${goldCost} 金幣建成了 ${def.name}！`, 'good');
        this.playSfx('gold');
      }
      return true;
    }
  }

  findSpawnPosNearCity(city, unitTypeId) {
    const dummy = { id: -1, civId: city.civId, typeId: unitTypeId };
    if (this.canUnitEnterTile(dummy, city.col, city.row)) return { col: city.col, row: city.row };
    for (const n of Hex.getNeighbors(city.col, city.row, this.width, this.height)) {
      if (this.canUnitEnterTile(dummy, n.col, n.row)) return n;
    }
    return null;
  }

  // ------------------------------------------
  // 增量戰爭迷霧（僅清除上次可見格，巨圖零卡頓！）
  // ------------------------------------------
  recalcVisibility(civId) {
    if (!this._visibleSets) this._visibleSets = {};
    const prevSet = this._visibleSets[civId];
    if (prevSet) {
      for (const key of prevSet) {
        const [c, r] = key.split(',').map(Number);
        if (this.tiles[r]?.[c]) this.tiles[r][c].visible[civId] = false;
      }
    } else {
      for (let r = 0; r < this.height; r++)
        for (let c = 0; c < this.width; c++) this.tiles[r][c].visible[civId] = false;
    }

    const nextSet = new Set();
    const reveal = (col, row, radius) => {
      for (const p of Hex.getTilesInRange(col, row, radius, this.width, this.height)) {
        const t = this.tiles[p.row][p.col];
        t.visible[civId] = true;
        t.explored[civId] = true;
        nextSet.add(Hex.key(p.col, p.row));
      }
    };

    // 城市周圍領土視野（直接從城市出發，免掃全圖！）
    for (const city of this.cities) {
      if (city.civId !== civId) continue;
      reveal(city.col, city.row, 3);
    }

    const hasAH = this.hasTech(civId, 'animal_husbandry');
    const hasTelegraph = this.hasTech(civId, 'telegraph');
    const hasSat = this.hasTech(civId, 'satellite');
    if (hasSat) {
      for (let r = 0; r < this.height; r++)
        for (let c = 0; c < this.width; c++) this.tiles[r][c].explored[civId] = true;
    }
    for (const u of this.units) {
      if (u.civId !== civId) continue;
      let vis = GAME_DATA.UNITS[u.typeId].vision || 2;
      if (u.typeId === 'scout' && hasAH) vis += 1;
      if (hasTelegraph && GAME_DATA.UNITS[u.typeId].category !== 'civilian') vis += 1;
      if (hasSat) vis += 2;
      reveal(u.col, u.row, vis);
    }
    this._visibleSets[civId] = nextSet;
    if (civId === 'player') this.minimapDirty = true;
  }

  recalcAllVisibility() {
    for (const cid of Object.keys(this.civs)) this.recalcVisibility(cid);
  }

  // ------------------------------------------
  // 回合結算與 AI
  // ------------------------------------------
  endTurn() {
    this.playSfx('turn_end');
    this.processCivTurn('player');
    for (const civ of Object.values(this.civs)) {
      if (!civ.isAI || !civ.alive) continue;
      this.runAITurn(civ.id);
      this.processCivTurn(civ.id);
    }

    this.turn++;
    this.currentYear = +(this.currentYear + this.getCurrentYearsPerTurn()).toFixed(4);
    for (const u of this.units) {
      const def = GAME_DATA.UNITS[u.typeId];
      u.moves = u.tradeRouteId ? 0 : u.maxMoves;
      u.attacked = false;
      // 維持駐守或防衛姿態並自動休整回血
      if (u.stance === 'garrison' || u.stance === 'fortify') {
        u.skipped = true;
        if (u.hp < u.maxHp) {
          const h = u.stance === 'garrison' ? 16 : 10;
          u.hp = Math.min(u.maxHp, u.hp + h);
        }
      } else {
        u.skipped = false;
      }
      if (def.autoHeal && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + def.autoHeal);
    }
    for (const c of this.cities) {
      c.attacked = false;
      c.maxHp = this.getCityMaxHp(c);
      if (c.damagedTurns > 0) c.damagedTurns--;
      if (c.hp < c.maxHp) c.hp = Math.min(c.maxHp, c.hp + (this.getCityGarrisonUnit(c) ? 16 : 10));
      // 淪陷動亂倒數（駐守軍隊可加速平息動亂！）
      if (c.unrestTurns > 0) {
        c.unrestTurns = Math.max(0, c.unrestTurns - (this.getCityGarrisonUnit(c) ? 2 : 1));
        if (c.unrestTurns === 0 && c.civId === 'player') {
          this.addLog(`🕊️ 「${c.name}」已平息動亂，恢復正常秩序與生產！`, 'good');
        }
      }
      if (c.loyaltyBonusTemp > 0) c.loyaltyBonusTemp = Math.max(0, c.loyaltyBonusTemp - 1);
      else if (c.loyaltyBonusTemp < 0) c.loyaltyBonusTemp = Math.min(0, c.loyaltyBonusTemp + 2);
      if (c.orderBonusTemp > 0) c.orderBonusTemp = Math.max(0, c.orderBonusTemp - 1);
    }

    this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    }
    this.tryTriggerRandomEvent();
    this.checkVictory();
  }

  // 歷史隨機事件（依難度調整負面事件機率：簡單25% / 普通45% / 困難65% / 神級80%）
  tryTriggerRandomEvent() {
    if (this.turn < 4 || this.turn % 5 !== 0) return;
    if (Math.random() > 0.65) return;
    const playerCities = this.cities.filter(c => c.civId === 'player');
    if (playerCities.length === 0) return;

    const badProbMap = { easy: 0.25, normal: 0.45, hard: 0.65, deity: 0.80 };
    const isBad = Math.random() < (badProbMap[this.settings.difficulty] ?? 0.45);
    const pool = GAME_DATA.EVENTS.filter(e => e.type === (isBad ? 'bad' : 'good'));
    if (pool.length === 0) return;
    const ev = pool[Math.floor(Math.random() * pool.length)];
    const civ = this.civs['player'];

    switch (ev.effect) {
      case 'stock_crash':
        civ.gold = Math.max(0, Math.round(civ.gold * 0.78));
        for (const c of playerCities) c.loyaltyBonusTemp = Math.max(-15, (c.loyaltyBonusTemp || 0) - 8);
        break;
      case 'drought': {
        let totalDeaths = 0;
        for (const c of playerCities) {
          const hasGranary = c.buildings.includes('granary');
          const m = this.getCityMetrics(c);
          // 糧倉保留更多存糧，且大幅降低旱災人口死亡數；壽命越長越不易減員！
          c.food = Math.floor(c.food * (hasGranary ? 0.78 : 0.40));
          const deathRisk = Math.max(0.05, (hasGranary ? 0.12 : 0.55) * Math.max(0.25, 1 - (m.lifespan - 35) / 95));
          if (c.pop > 1 && Math.random() < deathRisk) {
            c.pop--;
            totalDeaths++;
          }
        }
        if (totalDeaths > 0) this.addLog(`☀️ 旱災造成 ${totalDeaths} 萬人口罹難（建造糧倉與提升壽命可顯著減少災損）！`, 'bad');
        else this.addLog(`🌾 憑藉糧倉儲糧與高平均壽命，帝國成功撐過旱災、零人口減損！`, 'good');
        break;
      }
      case 'flood': {
        let totalDeaths = 0;
        civ.gold = Math.max(0, civ.gold - 55);
        for (const c of playerCities) {
          const hasGranary = c.buildings.includes('granary');
          const hasDam = c.buildings.includes('dam');
          const m = this.getCityMetrics(c);
          const deathRisk = Math.max(0.02, (hasDam ? 0.05 : hasGranary ? 0.15 : 0.50) * Math.max(0.25, 1 - (m.lifespan - 35) / 95));
          if (c.pop > 1 && Math.random() < deathRisk) {
            c.pop--;
            totalDeaths++;
          }
        }
        if (totalDeaths > 0) this.addLog(`🌊 特大洪水導致 ${totalDeaths} 萬人口失蹤罹難（水壩、糧倉與高壽命可減少傷亡）！`, 'bad');
        break;
      }
      case 'epidemic':
        for (const c of playerCities) {
          const mitigated = c.buildings.includes('hospital') || this.hasTech('player', 'public_health');
          c.orderBonusTemp = Math.max(-15, (c.orderBonusTemp || 0) - (mitigated ? 4 : 10));
          c.loyaltyBonusTemp = Math.max(-15, (c.loyaltyBonusTemp || 0) - (mitigated ? 4 : 10));
        }
        break;
      case 'strike':
        for (const c of playerCities) c.prodProgress = Math.max(0, c.prodProgress - 12);
        break;
      case 'bumper_crop':
        for (const c of playerCities) c.food += 18;
        break;
      case 'gold_rush':
        civ.gold += 120;
        break;
      case 'renaissance_ev':
        for (const c of playerCities) { c.culture += 30; c.loyaltyBonusTemp = Math.min(20, (c.loyaltyBonusTemp || 0) + 8); }
        break;
      case 'eureka':
        this.grantInstantScience('player', 45);
        break;
      case 'festival':
        for (const c of playerCities) {
          c.loyaltyBonusTemp = Math.min(20, (c.loyaltyBonusTemp || 0) + 12);
          c.orderBonusTemp = Math.min(20, (c.orderBonusTemp || 0) + 10);
        }
        break;
    }

    this.pendingRandomEvent = ev;
    this.addLog(`${ev.icon} 歷史事件【${ev.name}】：${ev.desc}`, ev.type === 'good' ? 'good' : 'bad');
  }

  processCivTurn(civId) {
    const civ = this.civs[civId];
    const yields = this.getCivYields(civId);
    // 城市與維護淨金幣（貿易路線金幣在 processTradeRoutes 中加）
    civ.gold = Math.max(0, civ.gold + (yields.gold - yields.tradeGold));
    this.processTradeRoutes(civId);

    if (civ.currentTech) {
      const tech = GAME_DATA.TECHS[civ.currentTech];
      const techCost = this.getScaledCost(tech.cost);
      civ.techProgress[civ.currentTech] = (civ.techProgress[civ.currentTech] || 0) + yields.science;
      if (civ.techProgress[civ.currentTech] >= techCost) {
        civ.techs.push(civ.currentTech);
        if (civId === 'player') {
          this.addLog(`🔬 科技研發完成：【${tech.name}】！解鎖：${tech.unlocksText}`, 'tech');
          this.playSfx('tech_complete');
        }
        civ.currentTech = null;
      }
    }

    this.trySpawnSaint(civId);

    for (const city of this.cities) {
      if (city.civId !== civId) continue;
      const cy = this.getCityYields(city);

      const diff = cy.metrics.demoTarget - city.democracy;
      if (Math.abs(diff) > 0) {
        city.democracy = Math.max(0, Math.min(100, city.democracy + Math.sign(diff) * Math.min(Math.abs(diff), 3)));
      }

      // === 雙軌生產 A：糧食人員生產（完成後餘額自動溢出增長人口！） + 出生率影響成長 + 長壽保護人口 ===
      const birthMult = Math.max(0.55, Math.min(1.65, cy.metrics.birthRate / 16.0));
      const growthRate = (cy.metrics.underWar ? 0.40 : 1.0) * birthMult;
      let surplusFoodForPop = 0;

      if (city.popProdItem) {
        const uDef = GAME_DATA.UNITS[city.popProdItem.id];
        const reqFood = uDef ? this.getItemProductionCost(civId, 'unit', uDef.id) : 9999;
        const foodInput = Math.max(1, cy.foodNet);
        city.popProdProgress += foodInput;
        if (uDef && city.popProdProgress >= reqFood) {
          const pos = this.findSpawnPosNearCity(city, uDef.id);
          if (pos) {
            surplusFoodForPop = Math.max(0, city.popProdProgress - reqFood); // 溢出的糧食餘額給城市長人口！
            this.createUnit(civId, uDef.id, pos.col, pos.row);
            city.popProdProgress = 0;
            city.popProdItem = null;
            if (civId === 'player') {
              const extraMsg = surplusFoodForPop > 0 ? `，餘糧 +${surplusFoodForPop} 已自動投入人口成長` : '';
              this.addLog(`🌾 「${city.name}」人員訓練完成：${uDef.name}${extraMsg}！`, 'good');
            }
          }
        }
      } else {
        surplusFoodForPop = cy.foodNet;
      }

      if (surplusFoodForPop > 0 && city.pop < cy.metrics.popCap) {
        const foodGain = Math.max(1, Math.round(surplusFoodForPop * growthRate));
        city.food += foodGain;
        const foodNeed = this.getCityFoodNeeded(city);
        if (city.food >= foodNeed) {
          city.food -= foodNeed;
          city.pop++;
          if (civId === 'player') this.addLog(`🏙️ 「${city.name}」人口成長至 ${city.pop} 萬！`, 'good');
        }
      } else if (surplusFoodForPop < 0 && city.pop > 1) {
        // 缺糧時：平均壽命越長，人口越不容易減少！
        const survivalResist = Math.min(0.85, Math.max(0, (cy.metrics.lifespan - 35) / 80));
        city.food += surplusFoodForPop;
        if (city.food < 0) {
          city.food = 0;
          if (Math.random() > survivalResist) {
            city.pop--;
            if (civId === 'player') this.addLog(`⚠️ 「${city.name}」因嚴重缺糧人口降至 ${city.pop} 萬！`, 'bad');
          }
        }
      }

      city.culture += cy.culture;
      civ.totalCulture = (civ.totalCulture || 0) + cy.culture;
      const borderNeed = this.getCityBorderCost(city);
      if (city.culture >= borderNeed) {
        city.culture -= borderNeed;
        this.expandCityBorder(city);
      }

      // === 雙軌生產 B：工業生產（建築與機械載具） ===
      if (city.prodItem) {
        city.prodProgress += cy.prod;
        const def = city.prodItem.kind === 'unit' ? GAME_DATA.UNITS[city.prodItem.id] : GAME_DATA.BUILDINGS[city.prodItem.id];
        const reqCost = def ? this.getItemProductionCost(civId, city.prodItem.kind, city.prodItem.id) : 9999;

        if (def && city.prodProgress >= reqCost) {
          if (city.prodItem.kind === 'unit') {
            const pos = this.findSpawnPosNearCity(city, def.id);
            if (pos) {
              this.createUnit(civId, def.id, pos.col, pos.row);
              city.prodProgress = 0;
              city.prodItem = null;
              if (civId === 'player') this.addLog(`⚒️ 「${city.name}」工業製造完成：${def.name}！`, 'good');
            }
          } else {
            city.buildings.push(def.id);
            city.prodProgress = 0;
            city.prodItem = null;
            if (def.isWonder) {
              this.builtWonders[def.id] = { civId, cityName: city.name, turn: this.turn };
              this.addLog(`🏆 世界奇觀誕生！${civ.name} 於「${city.name}」建成全球唯一的【${def.icon} ${def.name}】！`, civId === 'player' ? 'good' : 'warn');
              if (civId === 'player') this.playSfx('wonder_complete');
              if (def.id === 'great_library') {
                const availT = Object.keys(GAME_DATA.TECHS).filter(t => this.canResearchTech(civId, t));
                if (availT.length > 0) {
                  const pick = availT[Math.floor(Math.random() * availT.length)];
                  civ.techs.push(pick);
                  if (civId === 'player') this.addLog(`🏛️ 大圖書館奇蹟：免費獲得科技【${GAME_DATA.TECHS[pick].name}】！`, 'tech');
                }
              } else if (def.id === 'pyramids') {
                const pos = this.findSpawnPosNearCity(city, 'worker');
                if (pos) this.createUnit(civId, 'worker', pos.col, pos.row);
              }
            } else if (civId === 'player') {
              this.addLog(`🏛️ 「${city.name}」建成建築：${def.name}！`, 'good');
              this.playSfx('build_complete');
            }
            if (def.isVictory) { this.winner = civId; this.victoryType = 'science'; }
          }
        }
      }
    }
  }

  runAITurn(civId) {
    const civ = this.civs[civId];
    if (!civ.currentTech) {
      const avail = Object.keys(GAME_DATA.TECHS).filter(t => this.canResearchTech(civId, t));
      if (avail.length > 0) { avail.sort((a, b) => GAME_DATA.TECHS[a].cost - GAME_DATA.TECHS[b].cost); civ.currentTech = avail[0]; }
    }
    if (!civ.religion && this.canChooseReligion(civId)) {
      const keys = Object.keys(GAME_DATA.RELIGIONS);
      civ.religion = keys[Math.floor(Math.random() * keys.length)];
    }
    if (!civ.ideology && this.canChooseIdeology(civId)) {
      const keys = Object.keys(GAME_DATA.IDEOLOGIES);
      civ.ideology = keys[Math.floor(Math.random() * keys.length)];
    }

    const myCities = this.cities.filter(c => c.civId === civId);
    const myUnits = this.units.filter(u => u.civId === civId);

    for (const city of myCities) {
      const targets = this.getCityRangedTargets(city);
      if (targets.length > 0) this.cityRangedAttack(city, targets[0].col, targets[0].row);
      if (!city.prodItem) {
        const buildable = this.getBuildableItems(city);
        if (buildable.buildings.length > 0) city.prodItem = { kind: 'building', id: buildable.buildings[0].id };
        else if (buildable.indUnits.length > 0) city.prodItem = { kind: 'unit', id: buildable.indUnits[0].id };
      }
      if (!city.popProdItem && city.pop >= 2 && Math.random() < 0.45) {
        const workers = myUnits.filter(u => this.isWorkerUnit(u)).length;
        const settlers = myUnits.filter(u => u.typeId === 'settler').length;
        const buildable = this.getBuildableItems(city);
        if (myCities.length < 4 && settlers === 0 && Math.random() < 0.45) city.popProdItem = { id: 'settler' };
        else if (workers < myCities.length && buildable.popUnits.some(u => u.id === 'worker')) city.popProdItem = { id: 'worker' };
        else {
          const mil = buildable.popUnits.filter(u => u.category !== 'civilian');
          mil.sort((a, b) => (b.strength + b.ranged) - (a.strength + a.ranged));
          if (mil[0]) city.popProdItem = { id: mil[0].id };
        }
      }
    }

    for (const unit of [...myUnits]) {
      if (!this.getUnitById(unit.id) || unit.tradeRouteId) continue;
      const def = GAME_DATA.UNITS[unit.typeId];
      if (def.isTrader) {
        const cand = this.getTradeCandidates(unit);
        if (cand.targets.length > 0) this.establishTradeRoute(unit, cand.targets[0].city.id);
        continue;
      }
      if (unit.typeId === 'settler') {
        if (this.canFoundCityAt(unit.col, unit.row).ok) { this.foundCity(unit); continue; }
        const reach = Array.from(this.getReachableTiles(unit).values());
        const goodSpot = reach.find(p => this.canFoundCityAt(p.col, p.row).ok);
        if (goodSpot) { this.moveUnit(unit, goodSpot.col, goodSpot.row); if (this.canFoundCityAt(unit.col, unit.row).ok) this.foundCity(unit); }
        else if (reach.length > 0) { const rnd = reach[Math.floor(Math.random() * reach.length)]; this.moveUnit(unit, rnd.col, rnd.row); }
        continue;
      }
      if (unit.typeId === 'worker') {
        const acts = this.getAvailableWorkerActions(unit);
        if (acts.length > 0) { this.executeWorkerAction(unit, acts[0].type, acts[0].id); continue; }
        const reach = Array.from(this.getReachableTiles(unit).values());
        const targetTile = reach.find(p => { const t = this.getTile(p.col, p.row); return t.owner === civId && !t.improvement && !this.getCityAt(p.col, p.row); });
        if (targetTile) this.moveUnit(unit, targetTile.col, targetTile.row);
        else if (reach.length > 0) { const rnd = reach[Math.floor(Math.random() * reach.length)]; this.moveUnit(unit, rnd.col, rnd.row); }
        continue;
      }
      if (def.category === 'civilian') continue;
      if (unit.hp < 35) { this.healUnit(unit); continue; }

      if (def.category === 'ranged') {
        const rt = this.getRangedTargets(unit);
        if (rt.length > 0) { this.rangedAttack(unit, rt[0].col, rt[0].row); continue; }
      } else {
        const mt = this.getMeleeTargets(unit);
        if (mt.length > 0) { this.meleeAttack(unit, mt[0].col, mt[0].row); continue; }
      }

      const enemies = [
        ...this.units.filter(u => u.civId !== civId && this.getTile(u.col, u.row).visible[civId]),
        ...this.cities.filter(c => c.civId !== civId && this.getTile(c.col, c.row).visible[civId])
      ];
      const reach = Array.from(this.getReachableTiles(unit).values());
      if (reach.length === 0) continue;

      if (enemies.length > 0) {
        enemies.sort((a, b) => Hex.distance(unit.col, unit.row, a.col, a.row) - Hex.distance(unit.col, unit.row, b.col, b.row));
        const nearest = enemies[0];
        reach.sort((a, b) => Hex.distance(a.col, a.row, nearest.col, nearest.row) - Hex.distance(b.col, b.row, nearest.col, nearest.row));
        this.moveUnit(unit, reach[0].col, reach[0].row);
        if (def.category === 'ranged') { const rt = this.getRangedTargets(unit); if (rt.length > 0) this.rangedAttack(unit, rt[0].col, rt[0].row); }
        else { const mt = this.getMeleeTargets(unit); if (mt.length > 0) this.meleeAttack(unit, mt[0].col, mt[0].row); }
      } else {
        const rnd = reach[Math.floor(Math.random() * reach.length)];
        this.moveUnit(unit, rnd.col, rnd.row);
      }
    }
  }

  // ------------------------------------------
  // 勝負判定、年份、日誌與存讀檔
  // ------------------------------------------
  checkVictory() {
    if (this.winner && this.continueAfterWin) return;
    for (const civ of Object.values(this.civs)) {
      civ.alive = this.cities.some(c => c.civId === civ.id) || this.units.some(u => u.civId === civ.id && u.typeId === 'settler');
    }
    if (!this.civs['player'].alive) { this.winner = 'ai'; this.victoryType = 'defeat'; this.playSfx('defeat'); return; }
    if (Object.values(this.civs).filter(c => c.isAI && c.alive).length === 0) { this.winner = 'player'; this.victoryType = 'conquest'; this.playSfx('victory'); }
  }

  playSfx(type) {
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.playSfx(type);
    }
  }

  addLog(text, type = 'info') {
    this.logs.unshift({ turn: this.turn, text, type });
    if (this.logs.length > 60) this.logs.pop();
  }
  spawnFloatText(col, row, text, color = '#fff') {
    this.floatingTexts.push({ col, row, text, color, life: 1.0 });
  }

  getYearString() {
    const yr = Math.floor(this.currentYear);
    if (yr < 0) return `西元前 ${Math.abs(yr)} 年`;
    const step = this.getCurrentYearsPerTurn();
    const frac = this.currentYear - yr;
    if (step === 0.5) return `西元 ${yr} 年 ${frac < 0.5 ? '上半年' : '下半年'}`;
    if (step === 0.25) return `西元 ${yr} 年 ${['春', '夏', '秋', '冬'][Math.min(3, Math.floor(frac * 4))]}`;
    return `西元 ${yr} 年`;
  }

  static getSaveKey(accountId) {
    return accountId ? `mini_civ_save_${accountId}` : 'mini_civ_save_v2';
  }

  // 壓縮序列化地圖格（7,344 格巨圖存檔體積縮減 92%+，絕不超爆 localStorage！）
  packTiles() {
    const tKeys = Object.keys(GAME_DATA.TERRAINS);
    const rKeys = Object.keys(GAME_DATA.RESOURCES);
    const iKeys = Object.keys(GAME_DATA.IMPROVEMENTS);
    const cKeys = Object.keys(this.civs);
    const flat = [];
    for (let r = 0; r < this.height; r++) {
      for (let c = 0; c < this.width; c++) {
        const t = this.tiles[r][c];
        let expMask = 0;
        for (let i = 0; i < cKeys.length; i++) if (t.explored[cKeys[i]]) expMask |= (1 << i);
        flat.push([
          tKeys.indexOf(t.terrain),
          t.resource ? rKeys.indexOf(t.resource) : -1,
          t.improvement ? iKeys.indexOf(t.improvement) : -1,
          t.roadLevel || (t.road ? 1 : 0),
          t.owner ? cKeys.indexOf(t.owner) : -1,
          t.cityId || 0,
          expMask,
          t.ruinLooted ? 1 : 0
        ]);
      }
    }
    return { tKeys, rKeys, iKeys, cKeys, flat };
  }

  unpackTiles(packed) {
    const { tKeys, rKeys, iKeys, cKeys, flat } = packed;
    this.tiles = [];
    let idx = 0;
    for (let r = 0; r < this.height; r++) {
      const rowArr = [];
      for (let c = 0; c < this.width; c++) {
        const [ti, ri, ii, rl, oi, cid, expMask, loot] = flat[idx++];
        const explored = {};
        for (let i = 0; i < cKeys.length; i++) if (expMask & (1 << i)) explored[cKeys[i]] = true;
        rowArr.push({
          col: c, row: r,
          terrain: tKeys[ti] || 'ocean',
          resource: ri >= 0 ? rKeys[ri] : null,
          improvement: ii >= 0 ? iKeys[ii] : null,
          road: rl > 0, roadLevel: rl,
          owner: oi >= 0 ? cKeys[oi] : null,
          cityId: cid || null,
          explored, visible: {},
          ruinLooted: !!loot
        });
      }
      this.tiles.push(rowArr);
    }
  }

  exportSaveData() {
    const p = this.civs['player'];
    return {
      version: 5, savedAt: new Date().toLocaleString('zh-TW'),
      summary: { playerName: this.settings.playerName, civName: p.name, civIcon: p.icon, turn: this.turn, year: this.getYearString(), cities: this.cities.filter(c => c.civId === 'player').length },
      settings: this.settings, width: this.width, height: this.height,
      turn: this.turn, currentYear: this.currentYear, nextId: this.nextId,
      packedTiles: this.packTiles(),
      civs: this.civs, cities: this.cities, units: this.units,
      tradeRoutes: this.tradeRoutes, airRoutes: this.airRoutes, builtWonders: this.builtWonders,
      logs: this.logs, winner: this.winner, victoryType: this.victoryType, continueAfterWin: this.continueAfterWin
    };
  }

  importSaveData(data) {
    if (!data || !data.settings) return false;
    this.settings = data.settings; this.width = data.width; this.height = data.height;
    this.turn = data.turn; this.currentYear = typeof data.currentYear === 'number' ? data.currentYear : -4000 + (data.turn - 1) * 40;
    this.nextId = data.nextId; this.civs = data.civs;
    this.cities = data.cities; this.units = data.units;
    if (data.packedTiles) this.unpackTiles(data.packedTiles);
    else this.tiles = data.tiles;
    this.tradeRoutes = data.tradeRoutes || []; this.airRoutes = data.airRoutes || [];
    this.builtWonders = data.builtWonders || {};
    this.logs = data.logs || []; this.winner = data.winner || null;
    this.victoryType = data.victoryType || null; this.continueAfterWin = data.continueAfterWin || false;
    this.floatingTexts = []; this.pendingSaintEvent = null; this.pendingRandomEvent = null;
    this._visibleSets = {};
    this.recalcAllVisibility();
    if (typeof window !== 'undefined' && window.AudioManager) {
      window.AudioManager.syncWithGame(this);
    }
    this.minimapDirty = true;
    return true;
  }

  saveToStorage(accountId = null) {
    const data = this.exportSaveData();
    localStorage.setItem(GameEngine.getSaveKey(accountId), JSON.stringify(data));
  }

  static getSaveSummary(accountId = null) {
    const raw = localStorage.getItem(GameEngine.getSaveKey(accountId)) || localStorage.getItem('mini_civ_save_v2');
    if (!raw) return null;
    try { const data = JSON.parse(raw); return { ...data.summary, savedAt: data.savedAt }; } catch { return null; }
  }

  loadFromStorage(accountId = null) {
    const raw = localStorage.getItem(GameEngine.getSaveKey(accountId)) || localStorage.getItem('mini_civ_save_v2');
    if (!raw) return false;
    try { return this.importSaveData(JSON.parse(raw)); } catch { return false; }
  }
}
