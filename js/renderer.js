// ==========================================
// 微文明：帝國崛起 — 地圖、小地圖與城市建築概況圖渲染器
// ==========================================

class MapRenderer {
  constructor(canvas, minimapCanvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimap = minimapCanvas;
    this.mctx = minimapCanvas.getContext('2d');
    // 離屏小地圖快取（僅在探索/領土變更時重繪，60FPS 零負擔！）
    this.minimapCache = document.createElement('canvas');
    this.minimapCache.width = minimapCanvas.width;
    this.minimapCache.height = minimapCanvas.height;
    this.mcctx = this.minimapCache.getContext('2d');
    this.game = game;

    this.hexSize = GAME_DATA.HEX_SIZE;
    this.camX = 0;
    this.camY = 0;
    this.zoom = 1.0;

    this.selectedTile = null;
    this.selectedUnitId = null;
    this.selectedCityId = null;
    this.hoverTile = null;
    this.reachableMap = new Map();
    this.attackTargets = [];
    this.buyableTiles = [];
    this.cityWorkedKeys = new Set();

    this.time = 0;
    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = rect.width;
    this.viewH = rect.height;
  }

  centerOnTile(col, row) {
    const p = Hex.offsetToPixel(col, row, this.hexSize);
    this.camX = p.x;
    this.camY = p.y;
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.viewW / 2) / this.zoom + this.camX,
      y: (sy - this.viewH / 2) / this.zoom + this.camY
    };
  }

  getMapPixelWidth() {
    return this.game.width * this.hexSize * Hex.SQRT3;
  }

  screenToTile(sx, sy) {
    const w = this.screenToWorld(sx, sy);
    const off = Hex.pixelToOffset(w.x, w.y, this.hexSize);
    if (off.row < 0 || off.row >= this.game.height) return null;
    return { col: Hex.wrapCol(off.col, this.game.width), row: off.row };
  }

  render(dt) {
    this.time += dt;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    ctx.fillStyle = '#071c3a';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    if (!this.game.tiles || this.game.tiles.length === 0) return;

    // 水平鏡頭自動無縫循環
    const mapW = this.getMapPixelWidth();
    if (mapW > 0) {
      this.camX = ((this.camX % mapW) + mapW) % mapW;
    }

    // 繪製主地圖及左右無縫循環副本（搭配視錐體剔除：只畫螢幕範圍內的地塊！）
    const pad = this.hexSize * 2.2;
    const worldLeft = this.camX - (this.viewW / 2) / this.zoom - pad;
    const worldRight = this.camX + (this.viewW / 2) / this.zoom + pad;
    const worldTop = this.camY - (this.viewH / 2) / this.zoom - pad;
    const worldBottom = this.camY + (this.viewH / 2) / this.zoom + pad;

    const minRow = Math.max(0, Math.floor(worldTop / (this.hexSize * 1.5)) - 1);
    const maxRow = Math.min(this.game.height - 1, Math.ceil(worldBottom / (this.hexSize * 1.5)) + 1);
    const colW = this.hexSize * Hex.SQRT3;

    for (const shiftX of [-mapW, 0, mapW]) {
      const localLeft = worldLeft - shiftX;
      const localRight = worldRight - shiftX;
      if (localRight < -colW || localLeft > mapW + colW) continue;

      const minCol = Math.max(0, Math.floor(localLeft / colW) - 1);
      const maxCol = Math.min(this.game.width - 1, Math.ceil(localRight / colW) + 1);
      const bounds = { minRow, maxRow, minCol, maxCol };

      ctx.save();
      ctx.translate(this.viewW / 2, this.viewH / 2);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.camX + shiftX, -this.camY);

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          this.drawTile(ctx, this.game.tiles[r][c]);
        }
      }
      this.drawRoads(ctx, bounds);
      this.drawTradeRoutes(ctx);
      this.drawAirRoutes(ctx);
      this.drawTerritoryBorders(ctx, bounds);
      this.drawOverlays(ctx);
      this.drawUnits(ctx);
      this.drawCities(ctx);
      this.drawFloatingTexts(ctx, dt);
      ctx.restore();
    }
    this.renderMinimap();
  }

  traceHex(ctx, cx, cy, size) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const pt = Hex.getCorner(cx, cy, size, i);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
  }

  drawTile(ctx, tile) {
    const { x, y } = Hex.offsetToPixel(tile.col, tile.row, this.hexSize);
    const explored = !!tile.explored['player'];
    const visible = !!tile.visible['player'];

    this.traceHex(ctx, x, y, this.hexSize + 0.4);
    if (!explored) {
      ctx.fillStyle = '#0a1426';
      ctx.fill();
      ctx.strokeStyle = 'rgba(30, 58, 95, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      return;
    }

    const tDef = GAME_DATA.TERRAINS[tile.terrain];
    ctx.fillStyle = tDef.color;
    ctx.fill();
    this.drawTerrainDetail(ctx, x, y, tile.terrain, tDef);

    if (tile.owner) {
      const civ = this.game.civs[tile.owner];
      if (civ) {
        ctx.fillStyle = civ.fillTint;
        this.traceHex(ctx, x, y, this.hexSize);
        ctx.fill();
      }
    }

    this.traceHex(ctx, x, y, this.hexSize);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (tile.resource && !this.game.getCityAt(tile.col, tile.row)) {
      const res = GAME_DATA.RESOURCES[tile.resource];
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.arc(x - 14, y - 12, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(res.icon, x - 14, y - 11);
    }

    if (tile.improvement) {
      const imp = GAME_DATA.IMPROVEMENTS[tile.improvement];
      ctx.fillStyle = 'rgba(20, 83, 45, 0.85)';
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x + 14, y + 12, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(imp.icon, x + 14, y + 13);
    }

    if (!visible) {
      this.traceHex(ctx, x, y, this.hexSize + 0.4);
      ctx.fillStyle = 'rgba(6, 12, 24, 0.52)';
      ctx.fill();
    }
  }

  drawTerrainDetail(ctx, x, y, terrain, tDef) {
    ctx.save();
    if (terrain === 'forest') {
      ctx.fillStyle = tDef.accent;
      for (const [ox, oy] of [[-11, -5], [9, -7], [0, 8], [-10, 10], [11, 7]]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy - 9);
        ctx.lineTo(x + ox - 6, y + oy + 3);
        ctx.lineTo(x + ox + 6, y + oy + 3);
        ctx.closePath();
        ctx.fill();
      }
    } else if (terrain === 'hills') {
      ctx.fillStyle = tDef.accent;
      ctx.beginPath();
      ctx.arc(x - 7, y + 6, 11, Math.PI, 0);
      ctx.arc(x + 9, y + 8, 9, Math.PI, 0);
      ctx.fill();
    } else if (terrain === 'mountain') {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x - 18, y + 14);
      ctx.lineTo(x + 18, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x - 6, y - 8);
      ctx.lineTo(x, y - 11);
      ctx.lineTo(x + 6, y - 8);
      ctx.closePath();
      ctx.fill();
    } else if (terrain === 'ocean' || terrain === 'coast') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 4);
      ctx.quadraticCurveTo(x - 5, y - 8, x, y - 4);
      ctx.quadraticCurveTo(x + 5, y, x + 10, y - 4);
      ctx.stroke();
    } else if (terrain === 'desert') {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 13, y + 6);
      ctx.quadraticCurveTo(x, y - 4, x + 13, y + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawRoads(ctx, bounds) {
    ctx.save();
    ctx.lineCap = 'round';
    const r0 = bounds ? bounds.minRow : 0, r1 = bounds ? bounds.maxRow : this.game.height - 1;
    const c0 = bounds ? bounds.minCol : 0, c1 = bounds ? bounds.maxCol : this.game.width - 1;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const t = this.game.tiles[r][c];
        const rl = t.roadLevel || (t.road ? 1 : 0);
        if (rl <= 0 || !t.explored['player']) continue;
        const p1 = Hex.offsetToPixel(c, r, this.hexSize);
        let connected = false;
        for (const n of Hex.getNeighbors(c, r, this.game.width, this.game.height)) {
          const nt = this.game.tiles[n.row][n.col];
          const nrl = nt.roadLevel || (nt.road ? 1 : 0);
          if (nrl > 0 && nt.explored['player']) {
            connected = true;
            const p2 = Hex.offsetToPixel(n.col, n.row, this.hexSize);
            const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
            const segLv = Math.min(rl, nrl);
            if (segLv >= 3) {
              // 🚄 高鐵雙線亮藍軌道
              ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 6.5; ctx.setLineDash([]);
              ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(mx, my); ctx.stroke();
              ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2.2; ctx.setLineDash([6, 4]);
              ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(mx, my); ctx.stroke();
            } else if (segLv === 2) {
              // 🚂 鐵路鋼軌＋枕木
              ctx.strokeStyle = '#334155'; ctx.lineWidth = 5.5; ctx.setLineDash([]);
              ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(mx, my); ctx.stroke();
              ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
              ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(mx, my); ctx.stroke();
            } else {
              ctx.strokeStyle = '#d6c7a1'; ctx.lineWidth = 3.8; ctx.setLineDash([]);
              ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(mx, my); ctx.stroke();
            }
          }
        }
        if (!connected) {
          ctx.fillStyle = rl >= 3 ? '#38bdf8' : rl === 2 ? '#94a3b8' : '#d6c7a1';
          ctx.beginPath(); ctx.arc(p1.x, p1.y, 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  drawTradeRoutes(ctx) {
    if (!this.game.tradeRoutes || this.game.tradeRoutes.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const dashOffset = -(this.time * 28);
    for (const route of this.game.tradeRoutes) {
      if (route.civId !== 'player') continue;
      if (!route.path || route.path.length < 2) continue;
      ctx.beginPath();
      route.path.forEach((p, idx) => {
        const px = Hex.offsetToPixel(p.col, p.row, this.hexSize);
        if (idx === 0) ctx.moveTo(px.x, px.y);
        else ctx.lineTo(px.x, px.y);
      });
      ctx.strokeStyle = route.mode === 'sea' ? 'rgba(56, 189, 248, 0.72)' : 'rgba(250, 204, 21, 0.75)';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = dashOffset;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  drawAirRoutes(ctx) {
    if (!this.game.airRoutes || this.game.airRoutes.length === 0) return;
    ctx.save();
    for (const route of this.game.airRoutes) {
      if (route.civId !== 'player') continue;
      const c1 = this.game.getCityById(route.fromCityId);
      const c2 = this.game.getCityById(route.toCityId);
      if (!c1 || !c2) continue;
      const p1 = Hex.offsetToPixel(c1.col, c1.row, this.hexSize);
      const p2 = Hex.offsetToPixel(c2.col, c2.row, this.hexSize);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2 - Math.min(90, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.25);

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(mx, my, p2.x, p2.y);
      ctx.stroke();

      // 動態飛行的商業客機圖示
      const t = (this.time * 0.22 + route.id * 0.37) % 1;
      const u = 1 - t;
      const ax = u * u * p1.x + 2 * u * t * mx + t * t * p2.x;
      const ay = u * u * p1.y + 2 * u * t * my + t * t * p2.y;
      ctx.setLineDash([]);
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✈️', ax, ay);
    }
    ctx.restore();
  }

  drawTerritoryBorders(ctx, bounds) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const r0 = bounds ? bounds.minRow : 0, r1 = bounds ? bounds.maxRow : this.game.height - 1;
    const c0 = bounds ? bounds.minCol : 0, c1 = bounds ? bounds.maxCol : this.game.width - 1;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const tile = this.game.tiles[r][c];
        if (!tile.owner || !tile.explored['player']) continue;
        const civ = this.game.civs[tile.owner];
        if (!civ) continue;
        const { x, y } = Hex.offsetToPixel(c, r, this.hexSize);
        for (let dir = 0; dir < 6; dir++) {
          const n = Hex.getNeighborInDir(c, r, dir);
          const nt = this.game.getTile(n.col, n.row);
          if (!nt || nt.owner !== tile.owner) {
            const p1 = Hex.getCorner(x, y, this.hexSize - 1.5, dir);
            const p2 = Hex.getCorner(x, y, this.hexSize - 1.5, (dir + 1) % 6);
            ctx.strokeStyle = civ.borderColor;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  drawOverlays(ctx) {
    for (const key of this.cityWorkedKeys) {
      const [c, r] = key.split(',').map(Number);
      const { x, y } = Hex.offsetToPixel(c, r, this.hexSize);
      ctx.save();
      this.traceHex(ctx, x, y, this.hexSize - 3);
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.restore();
    }

    for (const info of this.reachableMap.values()) {
      const { x, y } = Hex.offsetToPixel(info.col, info.row, this.hexSize);
      this.traceHex(ctx, x, y, this.hexSize - 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const pulse = 0.55 + 0.35 * Math.sin(this.time * 6);
    for (const tgt of this.attackTargets) {
      const { x, y } = Hex.offsetToPixel(tgt.col, tgt.row, this.hexSize);
      this.traceHex(ctx, x, y, this.hexSize - 2);
      ctx.fillStyle = `rgba(239, 68, 68, ${0.22 + pulse * 0.15})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(248, 113, 113, ${pulse})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    for (const item of this.buyableTiles) {
      const { x, y } = Hex.offsetToPixel(item.tile.col, item.tile.row, this.hexSize);
      this.traceHex(ctx, x, y, this.hexSize - 2);
      ctx.fillStyle = 'rgba(234, 179, 8, 0.25)';
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(x - 22, y - 10, 44, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🪙${item.cost}`, x, y + 1);
    }

    if (this.hoverTile) {
      const { x, y } = Hex.offsetToPixel(this.hoverTile.col, this.hoverTile.row, this.hexSize);
      this.traceHex(ctx, x, y, this.hexSize - 1);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (this.selectedTile) {
      const { x, y } = Hex.offsetToPixel(this.selectedTile.col, this.selectedTile.row, this.hexSize);
      this.traceHex(ctx, x, y, this.hexSize - 1);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  drawUnits(ctx) {
    const byTile = new Map();
    for (const u of this.game.units) {
      const tile = this.game.getTile(u.col, u.row);
      if (u.civId !== 'player' && !tile.visible['player']) continue;
      const k = Hex.key(u.col, u.row);
      if (!byTile.has(k)) byTile.set(k, []);
      byTile.get(k).push(u);
    }
    for (const list of byTile.values()) {
      list.sort((a, b) => (a.id === this.selectedUnitId ? 1 : b.id === this.selectedUnitId ? -1 : 0));
      list.forEach((u, idx) => {
        const stacked = list.length > 1;
        this.drawSingleUnit(ctx, u, stacked ? (idx === 0 ? -9 : 9) : 0, stacked ? (idx === 0 ? 5 : -5) : 0);
      });
    }
  }

  drawSingleUnit(ctx, unit, ox, oy) {
    const { x, y } = Hex.offsetToPixel(unit.col, unit.row, this.hexSize);
    const ux = x + ox, uy = y + oy;
    const civ = this.game.civs[unit.civId];
    const def = GAME_DATA.UNITS[unit.typeId];
    const isSelected = unit.id === this.selectedUnitId;
    const isPop = def.prodType !== 'industry';
    const isMil = def.category !== 'civilian';

    ctx.save();

    // 地面立體陰影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(ux, uy + 15, 15, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 選中金色脈動光環
    if (isSelected) {
      const rPulse = 22 + Math.sin(this.time * 5) * 1.5;
      ctx.beginPath();
      ctx.arc(ux, uy, rPulse, 0, Math.PI * 2);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // 依兵種繪製不同外框：軍事用「尖底紋章盾牌」、平民用「雙環金邊圓徽」、工業載具用「六角裝甲徽」
    const grad = ctx.createRadialGradient(ux - 5, uy - 7, 2, ux, uy, 20);
    grad.addColorStop(0, civ.borderColor);
    grad.addColorStop(1, civ.color);
    ctx.fillStyle = grad;
    ctx.strokeStyle = isSelected ? '#fde047' : '#f8fafc';
    ctx.lineWidth = 2;

    if (!isPop) {
      // 工業載具/船艦/飛機：六角裝甲徽章
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 6;
        const px = ux + Math.cos(ang) * 17;
        const py = uy + Math.sin(ang) * 17;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (isMil) {
      // 軍事人員：古典紋章盾牌
      ctx.beginPath();
      ctx.moveTo(ux - 15, uy - 14);
      ctx.lineTo(ux + 15, uy - 14);
      ctx.lineTo(ux + 15, uy + 1);
      ctx.quadraticCurveTo(ux + 15, uy + 14, ux, uy + 18);
      ctx.quadraticCurveTo(ux - 15, uy + 14, ux - 15, uy + 1);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // 內部細金邊
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      // 平民人員：雙環金邊圓徽
      ctx.beginPath();
      ctx.arc(ux, uy, 16.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.arc(ux, uy, 13.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 人員單位繪製精細手繪角色剪影與裝備；工業載具保留清晰圖示
    if (isPop) {
      this.drawPersonnelSprite(ctx, ux, uy, unit.typeId, civ);
    } else {
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.icon, ux, uy + 1);
    }

    // 放大時於下方顯示精巧兵種名牌
    if (this.zoom >= 0.95) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.roundRect(ux - 22, uy + 17, 44, 12, 4);
      ctx.fill();
      ctx.fillStyle = '#f1f5f9';
      ctx.font = 'bold 8.5px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.name.slice(0, 4), ux, uy + 23.5);
    }

    // 精緻分段血條（受損時顯示於徽章上方）
    if (unit.hp < unit.maxHp) {
      const bw = 30, bx = ux - bw / 2, by = uy - 22;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
      const ratio = unit.hp / unit.maxHp;
      ctx.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#eab308' : '#ef4444';
      ctx.fillRect(bx, by, bw * ratio, 4);
    }

    // 英雄金色光環 & 軍階星標
    const rank = unit.rank || 1;
    if (rank >= 5) {
      const hr = 22 + Math.sin(this.time * 4) * 2;
      ctx.beginPath();
      ctx.arc(ux, uy, hr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    if (rank >= 2 && isMil) {
      ctx.fillStyle = rank >= 5 ? '#facc15' : '#fde68a';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(rank >= 5 ? '👑' : '★'.repeat(rank - 1), ux - 16, uy - 17);
    }

    // 駐守 / 防衛姿態標記
    if (unit.stance === 'garrison' || unit.stance === 'fortify') {
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(unit.stance === 'garrison' ? '🏰' : '🛡️', ux + 18, uy - 17);
    }

    // 可行動綠點指示
    if (unit.civId === 'player' && unit.moves > 0 && !unit.skipped && !unit.tradeRouteId) {
      ctx.beginPath();
      ctx.arc(ux + 13, uy - 13, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#4ade80';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 繪製細緻的人員角色細節（頭盔/帽飾、鎧甲服裝、手持武器與工具）
  drawPersonnelSprite(ctx, x, y, typeId, civ) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 騎馬系單位：繪製戰馬身軀＋騎士
    if (typeId === 'horseman' || typeId === 'knight' || typeId === 'keshik') {
      ctx.fillStyle = typeId === 'knight' ? '#cbd5e1' : '#92400e';
      ctx.beginPath();
      ctx.ellipse(x, y + 5, 9, 4.5, 0, 0, Math.PI * 2); // 馬身
      ctx.fill();
      ctx.strokeStyle = '#451a03'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 8); ctx.lineTo(x - 7, y + 12);
      ctx.moveTo(x + 6, y + 8); ctx.lineTo(x + 7, y + 12);
      ctx.stroke();
      // 馬頸與頭
      ctx.fillStyle = typeId === 'knight' ? '#e2e8f0' : '#78350f';
      ctx.beginPath(); ctx.moveTo(x + 5, y + 3); ctx.lineTo(x + 10, y - 3); ctx.lineTo(x + 12, y - 1); ctx.lineTo(x + 7, y + 5); ctx.closePath(); ctx.fill();
      // 騎士上身與頭盔
      ctx.fillStyle = '#1e293b'; ctx.fillRect(x - 4, y - 4, 7, 7);
      ctx.fillStyle = typeId === 'knight' ? '#f8fafc' : '#fde68a';
      ctx.beginPath(); ctx.arc(x - 0.5, y - 7, 3.6, 0, Math.PI * 2); ctx.fill();
      // 武器：騎士長槍 / 怯薛彎弓
      if (typeId === 'keshik') {
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(x + 4, y - 3, 6, -1.1, 1.1); ctx.stroke();
      } else {
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(x - 5, y + 2); ctx.lineTo(x + 9, y - 12); ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // 移民團：蓬車＋紅旗
    if (typeId === 'settler') {
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath(); ctx.arc(x - 1, y + 2, 8, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#92400e'; ctx.fillRect(x - 9, y + 2, 16, 4);
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.arc(x - 5, y + 7, 2.8, 0, Math.PI * 2); ctx.arc(x + 4, y + 7, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x + 7, y + 3); ctx.lineTo(x + 7, y - 10); ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.moveTo(x + 7, y - 10); ctx.lineTo(x + 13, y - 7.5); ctx.lineTo(x + 7, y - 5); ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }

    // 陸上商隊：馱貨駱駝
    if (typeId === 'caravan') {
      ctx.fillStyle = '#d97706';
      ctx.beginPath(); ctx.ellipse(x, y + 4, 8.5, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x - 1, y, 4.2, Math.PI, 0); ctx.fill(); // 駝峰
      ctx.fillStyle = '#fde047'; ctx.fillRect(x - 4, y - 1, 7, 4.5); // 金貨包
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(x + 6, y + 2); ctx.lineTo(x + 10, y - 5); ctx.lineTo(x + 12, y - 4); ctx.stroke();
      ctx.restore();
      return;
    }

    // 通用人形骨架：雙腳、身體服裝、頭部
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(x - 2.5, y + 5); ctx.lineTo(x - 3.5, y + 11); ctx.moveTo(x + 2.5, y + 5); ctx.lineTo(x + 3.5, y + 11); ctx.stroke();

    // 身軀鎧甲／制服
    ctx.fillStyle = (typeId === 'worker') ? '#f59e0b' : (typeId === 'diplomat') ? '#f8fafc' : '#1e293b';
    ctx.beginPath();
    ctx.roundRect(x - 5, y - 3, 10, 9.5, 3);
    ctx.fill();
    // 胸甲高光
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x - 3, y - 1.5, 6, 4);

    // 頭部（膚色）
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(x, y - 7, 4.1, 0, Math.PI * 2); ctx.fill();

    // 依兵種繪製特色頭飾與手持武器／工具
    if (typeId === 'worker') {
      // 工人安全帽 + 十字鎬
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(x, y - 8.2, 4.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(x - 5.5, y - 8.2, 11, 1.8);
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 4, y + 5); ctx.lineTo(x + 10, y - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 7, y - 8); ctx.lineTo(x + 12.5, y - 3.5); ctx.stroke();
    } else if (typeId === 'archer' || typeId === 'chu_ko_nu') {
      // 弓箭手/諸葛連弩：頭巾＋滿弓/連弩
      ctx.fillStyle = '#15803d';
      ctx.beginPath(); ctx.arc(x, y - 8.5, 4.2, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + 6, y, 7, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + 2, y); ctx.lineTo(x + 12, y); ctx.stroke();
    } else if (typeId === 'spearman' || typeId === 'hoplite' || typeId === 'immortal') {
      // 長槍兵/希臘重裝/不死軍：紅纓頭盔 + 長矛 + 圓盾
      ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(x, y - 8, 4.4, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#ef4444'; ctx.fillRect(x - 1.2, y - 13.5, 2.4, 4); // 紅纓
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 6, y + 9); ctx.lineTo(x + 10, y - 12); ctx.stroke();
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(x - 5.5, y + 1, 4.2, 0, Math.PI * 2); ctx.fill();
    } else if (typeId === 'musketman') {
      // 火槍兵：軍帽 + 長桿火槍
      ctx.fillStyle = '#0f172a'; ctx.fillRect(x - 6, y - 10.5, 12, 2.5); ctx.fillRect(x - 3.5, y - 13.5, 7, 3.5);
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x - 2, y + 3); ctx.lineTo(x + 11, y - 5); ctx.stroke();
    } else if (typeId === 'scout' || typeId === 'explorer') {
      // 偵察兵/探險者：寬簷探險帽 + 望遠鏡/披風
      ctx.fillStyle = '#78350f'; ctx.fillRect(x - 7, y - 10, 14, 2);
      ctx.beginPath(); ctx.arc(x, y - 10, 4, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 4, y - 2); ctx.lineTo(x + 11, y - 6); ctx.stroke();
    } else if (typeId === 'diplomat') {
      // 外交官：禮帽 + 金色國書卷軸
      ctx.fillStyle = '#1e293b'; ctx.fillRect(x - 5.5, y - 10, 11, 2); ctx.fillRect(x - 3.5, y - 14, 7, 4.5);
      ctx.fillStyle = '#fef08a'; ctx.fillRect(x + 5, y - 3, 5.5, 7);
    } else {
      // 戰士/劍士/羅馬軍團：鐵盔 + 閃亮長劍 + 盾牌
      ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(x, y - 8, 4.4, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x + 5, y + 3); ctx.lineTo(x + 11, y - 9); ctx.stroke();
      ctx.fillStyle = civ.borderColor; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2;
      ctx.fillRect(x - 9.5, y - 3, 5.5, 8); ctx.strokeRect(x - 9.5, y - 3, 5.5, 8);
    }

    ctx.restore();
  }

  drawCities(ctx) {
    for (const city of this.game.cities) {
      const tile = this.game.getTile(city.col, city.row);
      if (city.civId !== 'player' && !tile.explored['player']) continue;
      const { x, y } = Hex.offsetToPixel(city.col, city.row, this.hexSize);
      const civ = this.game.civs[city.civId];
      const isSelected = city.id === this.selectedCityId;

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.arc(x, y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#facc15' : civ.borderColor;
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.stroke();

      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(city.buildings.includes('walls') ? '🏰' : '🏛️', x, y + 1);

      const unrestTag = city.unrestTurns > 0 ? '🔥' : '';
      const label = `${unrestTag}${city.isCapital ? '★ ' : city.isSubCapital ? '☆ ' : ''}${city.name}`;
      ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
      const boxW = Math.max(76, ctx.measureText(label).width + 44);
      const boxH = 22, bx = x - boxW / 2, by = y - 40;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = isSelected ? '#facc15' : civ.borderColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = civ.color;
      ctx.beginPath();
      ctx.arc(bx + 12, by + boxH / 2, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(city.pop, bx + 12, by + boxH / 2 + 0.5);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, bx + 25, by + boxH / 2 + 1);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`🛡${this.game.getCityDefense(city)}`, bx + boxW - 5, by + boxH / 2 + 1);

      if (city.hp < city.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.fillRect(bx + 2, by - 6, boxW - 4, 4);
        ctx.fillStyle = city.hp > 50 ? '#22c55e' : '#ef4444';
        ctx.fillRect(bx + 2, by - 6, (boxW - 4) * (city.hp / city.maxHp), 4);
      }
      ctx.restore();
    }
  }

  drawFloatingTexts(ctx, dt) {
    for (let i = this.game.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.game.floatingTexts[i];
      ft.life -= dt * 0.85;
      if (ft.life <= 0) { this.game.floatingTexts.splice(i, 1); continue; }
      const { x, y } = Hex.offsetToPixel(ft.col, ft.row, this.hexSize);
      const lift = (1 - ft.life) * 34;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.4);
      ctx.font = 'bold 15px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, x, y - 16 - lift);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, x, y - 16 - lift);
      ctx.restore();
    }
  }

  renderMinimap() {
    const mctx = this.mctx;
    const mw = this.minimap.width, mh = this.minimap.height;

    // 僅在地形探索或領土變動時重繪離屏小地圖快取
    if (this.game.minimapDirty) {
      const cctx = this.mcctx;
      cctx.clearRect(0, 0, mw, mh);
      cctx.fillStyle = '#061326';
      cctx.fillRect(0, 0, mw, mh);

      const cellW = mw / this.game.width, cellH = mh / this.game.height;
      for (let r = 0; r < this.game.height; r++) {
        for (let c = 0; c < this.game.width; c++) {
          const t = this.game.tiles[r][c];
          if (!t.explored['player']) continue;
          cctx.fillStyle = t.owner && this.game.civs[t.owner] ? this.game.civs[t.owner].color : GAME_DATA.TERRAINS[t.terrain].color;
          cctx.fillRect(c * cellW, r * cellH, cellW + 0.6, cellH + 0.6);
        }
      }
      for (const city of this.game.cities) {
        if (city.civId !== 'player' && !this.game.getTile(city.col, city.row).explored['player']) continue;
        cctx.fillStyle = '#ffffff';
        cctx.fillRect(city.col * cellW + 1, city.row * cellH + 1, Math.max(3, cellW - 1), Math.max(3, cellH - 1));
      }
      this.game.minimapDirty = false;
    }

    mctx.clearRect(0, 0, mw, mh);
    mctx.drawImage(this.minimapCache, 0, 0);

    const topLeft = this.screenToWorld(0, 0);
    const botRight = this.screenToWorld(this.viewW, this.viewH);
    const maxW = this.game.width * this.hexSize * Hex.SQRT3;
    const maxH = this.game.height * this.hexSize * 1.5;
    mctx.strokeStyle = '#facc15';
    mctx.lineWidth = 1.5;
    mctx.strokeRect((topLeft.x / maxW) * mw, (topLeft.y / maxH) * mh, ((botRight.x - topLeft.x) / maxW) * mw, ((botRight.y - topLeft.y) / maxH) * mh);
  }
}

// ==========================================
// 動態「城市建築概況圖」繪製器
// ==========================================
const CitySkylineRenderer = {
  render(canvas, game, city) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const civ = game.civs[city.civId];
    const metrics = game.getCityMetrics(city);
    const groundY = h - 46;

    // 1. 依社會狀態繪製天空漸層
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    if (metrics.socialState === '黃金繁榮') {
      sky.addColorStop(0, '#1e3a8a'); sky.addColorStop(0.55, '#6366f1'); sky.addColorStop(1, '#f59e0b');
    } else if (metrics.socialState === '社會動盪') {
      sky.addColorStop(0, '#1f1218'); sky.addColorStop(0.6, '#5c1d28'); sky.addColorStop(1, '#9a3412');
    } else {
      sky.addColorStop(0, '#0f172a'); sky.addColorStop(0.55, '#1d4ed8'); sky.addColorStop(1, '#38bdf8');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, groundY);

    // 太陽 / 月亮光暈
    ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
    ctx.beginPath(); ctx.arc(w - 130, 56, 38, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(w - 130, 56, 18, 0, Math.PI * 2); ctx.fill();

    // 2. 遠山剪影
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(120, groundY - 65); ctx.lineTo(260, groundY - 25);
    ctx.lineTo(420, groundY - 82); ctx.lineTo(590, groundY - 30);
    ctx.lineTo(750, groundY - 72); ctx.lineTo(w, groundY - 28);
    ctx.lineTo(w, groundY); ctx.closePath(); ctx.fill();

    // 3. 大地與護城河 / 道路
    const groundGrad = ctx.createLinearGradient(0, groundY, 0, h);
    groundGrad.addColorStop(0, '#3f6212');
    groundGrad.addColorStop(1, '#1a2e05');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, groundY, w, h - groundY);

    // 4. 民宅群（依人口規模成長）
    const houseCount = Math.min(18, 3 + city.pop * 2);
    for (let i = 0; i < houseCount; i++) {
      const hx = 48 + i * ((w - 110) / houseCount);
      const hw = 24 + (i % 3) * 8;
      const hh = 22 + (city.pop >= 5 ? 18 : 6) + (i % 4) * 9;
      ctx.fillStyle = i % 2 === 0 ? '#475569' : '#64748b';
      ctx.fillRect(hx, groundY - hh, hw, hh);
      // 屋頂
      ctx.fillStyle = civ.color;
      ctx.beginPath();
      ctx.moveTo(hx - 3, groundY - hh);
      ctx.lineTo(hx + hw / 2, groundY - hh - 10);
      ctx.lineTo(hx + hw + 3, groundY - hh);
      ctx.closePath();
      ctx.fill();
      // 燈火窗戶
      ctx.fillStyle = '#fde047';
      ctx.fillRect(hx + 5, groundY - hh + 6, 4, 4);
      if (hw > 26) ctx.fillRect(hx + hw - 10, groundY - hh + 6, 4, 4);
    }

    // 5. 核心市政廳 / 皇宮（正中央）
    const cx = w / 2;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 38, groundY - 70, 76, 70);
    ctx.fillStyle = civ.color;
    ctx.beginPath();
    ctx.moveTo(cx - 46, groundY - 70);
    ctx.lineTo(cx, groundY - 98);
    ctx.lineTo(cx + 46, groundY - 70);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(city.isCapital ? `★ ${city.name}皇宮` : `${city.name}市政廳`, cx, groundY + 18);

    // 6. 依城市實際已建成的建築物，逐一繪製特色地標！
    const slots = [
      { id: 'monument',   x: 110, h: 78, draw: (x) => this.drawMonument(ctx, x, groundY) },
      { id: 'granary',        x: 175, h: 48, draw: (x) => this.drawDome(ctx, x, groundY, '#b45309', '糧倉') },
      { id: 'aqueduct',       x: 155, h: 42, draw: (x) => this.drawBlock(ctx, x, groundY, 44, 28, '#0284c7', '🚰水渠') },
      { id: 'research_inst',  x: 445, h: 66, draw: (x) => this.drawPillars(ctx, x, groundY, '#06b6d4', '🔬研究院') },
      { id: 'carbon_tower',   x: 705, h: 80, draw: (x) => this.drawSpire(ctx, x, groundY, '#10b981', '🌿碳捕捉') },
      { id: 'waste_plant',    x: 920, h: 52, draw: (x) => this.drawBlock(ctx, x, groundY, 40, 38, '#15803d', '♻️垃圾廠') },
      { id: 'sewage_plant',   x: 68,  h: 48, draw: (x) => this.drawDome(ctx, x, groundY, '#0284c7', '🚰污水廠') },
      { id: 'great_library',  x: 390, h: 92, draw: (x) => this.drawPillars(ctx, x, groundY, '#eab308', '🏛️大圖書館') },
      { id: 'pyramids',       x: 260, h: 88, draw: (x) => this.drawSpire(ctx, x, groundY, '#d97706', '🔺金字塔') },
      { id: 'hanging_gardens',x: 225, h: 72, draw: (x) => this.drawBlock(ctx, x, groundY, 50, 56, '#16a34a', '🌿空中花園') },
      { id: 'colosseum',      x: 565, h: 70, draw: (x) => this.drawDome(ctx, x, groundY, '#b45309', '🏟️競技場') },
      { id: 'eiffel_tower',   x: 740, h: 112,draw: (x) => this.drawSpire(ctx, x, groundY, '#94a3b8', '🗼鐵塔') },
      { id: 'iss_wonder',     x: 490, h: 110,draw: (x) => this.drawSpire(ctx, x, groundY, '#38bdf8', '🛰️太空站') },
      { id: 'shuyuan',        x: 332, h: 62, draw: (x) => this.drawShrine(ctx, x, groundY, '#b91c1c') },
      { id: 'roman_bath',     x: 525, h: 52, draw: (x) => this.drawDome(ctx, x, groundY, '#0284c7', '🛁大浴場') },
      { id: 'caravanserai',   x: 635, h: 58, draw: (x) => this.drawDome(ctx, x, groundY, '#a855f7', '🕌絲路驛站') },
      { id: 'acropolis',      x: 465, h: 74, draw: (x) => this.drawPillars(ctx, x, groundY, '#06b6d4', '🏛️衛城劇場') },
      { id: 'ger_stable',     x: 192, h: 46, draw: (x) => this.drawDome(ctx, x, groundY, '#d97706', '🏇大馬場') },
      { id: 'shrine',     x: 240, h: 64, draw: (x) => this.drawShrine(ctx, x, groundY, '#dc2626') },
      { id: 'barracks',   x: 305, h: 55, draw: (x) => this.drawBlock(ctx, x, groundY, 44, 48, '#7f1d1d', '⚔️兵營') },
      { id: 'library',        x: 375, h: 62, draw: (x) => this.drawPillars(ctx, x, groundY, '#0284c7', '📚圖書館') },
      { id: 'primary_school', x: 350, h: 48, draw: (x) => this.drawBlock(ctx, x, groundY, 36, 38, '#22c55e', '🏫初校') },
      { id: 'middle_school',  x: 400, h: 58, draw: (x) => this.drawBlock(ctx, x, groundY, 38, 48, '#0ea5e9', '🏫中校') },
      { id: 'assembly_factory', x: 870, h: 76, draw: (x) => this.drawFactory(ctx, x, groundY) },
      { id: 'airport',        x: 24,  h: 64, draw: (x) => this.drawSpire(ctx, x + 28, groundY, '#38bdf8', '✈️機場') },
      { id: 'market',     x: 585, h: 44, draw: (x) => this.drawBlock(ctx, x, groundY, 48, 38, '#d97706', '🏪市場') },
      { id: 'courthouse', x: 650, h: 66, draw: (x) => this.drawPillars(ctx, x, groundY, '#eab308', '⚖️法院') },
      { id: 'academy',    x: 718, h: 72, draw: (x) => this.drawDome(ctx, x, groundY, '#0891b2', '學院') },
      { id: 'dam',            x: 130, h: 46, draw: (x) => this.drawBlock(ctx, x, groundY, 52, 36, '#0284c7', '🌊水壩') },
      { id: 'commerce_center',x: 610, h: 74, draw: (x) => this.drawBlock(ctx, x, groundY, 44, 68, '#0ea5e9', '🏢商業中心') },
      { id: 'hospital',       x: 278, h: 64, draw: (x) => this.drawBlock(ctx, x, groundY, 44, 54, '#e11d48', '🏥醫院') },
      { id: 'refinery',       x: 932, h: 74, draw: (x) => this.drawFactory(ctx, x, groundY) },
      { id: 'public_bus',     x: 162, h: 36, draw: (x) => this.drawBlock(ctx, x, groundY, 40, 26, '#16a34a', '🚌公車') },
      { id: 'subway',         x: 506, h: 42, draw: (x) => this.drawDome(ctx, x, groundY, '#2563eb', '🚇捷運') },
      { id: 'solar_plant',    x: 96,  h: 44, draw: (x) => this.drawBlock(ctx, x, groundY, 46, 30, '#eab308', '☀️太陽能') },
      { id: 'observatory',    x: 142, h: 66, draw: (x) => this.drawDome(ctx, x, groundY, '#6366f1', '🔭天文台') },
      { id: 'cathedral',    x: 785, h: 95, draw: (x) => this.drawSpire(ctx, x, groundY, '#a855f7', '⛪大教堂') },
      { id: 'bank',         x: 850, h: 70, draw: (x) => this.drawBlock(ctx, x, groundY, 44, 62, '#ca8a04', '🏦銀行') },
      { id: 'stock_exch',   x: 880, h: 78, draw: (x) => this.drawBlock(ctx, x, groundY, 38, 72, '#0284c7', '📈證交所') },
      { id: 'theater',      x: 205, h: 60, draw: (x) => this.drawDome(ctx, x, groundY, '#db2777', '🎭劇院') },
      { id: 'parliament',   x: 540, h: 86, draw: (x) => this.drawSpire(ctx, x, groundY, '#2563eb', '🏛️議會') },
      { id: 'university',   x: 425, h: 82, draw: (x) => this.drawSpire(ctx, x, groundY, '#0d9488', '🎓大學') },
      { id: 'factory',      x: 905, h: 86, draw: (x) => this.drawFactory(ctx, x, groundY) },
      { id: 'hydro_plant',  x: 80,  h: 52, draw: (x) => this.drawBlock(ctx, x, groundY, 48, 42, '#0ea5e9', '💧水力廠') },
      { id: 'hsr_hub',      x: 618, h: 52, draw: (x) => this.drawDome(ctx, x, groundY, '#38bdf8', '🚄高鐵站') },
      { id: 'sports_center',x: 342, h: 56, draw: (x) => this.drawDome(ctx, x, groundY, '#16a34a', '🏟️體育中心') },
      { id: 'nuclear_plant',x: 820, h: 74, draw: (x) => this.drawDome(ctx, x, groundY, '#eab308', '☢️核電廠') },
      { id: 'ai_center',    x: 468, h: 98, draw: (x) => this.drawSpire(ctx, x, groundY, '#06b6d4', '🧠AI超算') },
      { id: 'robot_factory',x: 750, h: 66, draw: (x) => this.drawBlock(ctx, x, groundY, 44, 58, '#4f46e5', '🤖機器人廠') },
      { id: 'fusion_plant', x: 685, h: 84, draw: (x) => this.drawDome(ctx, x, groundY, '#f59e0b', '⚡核聚變') },
      { id: 'spaceship',    x: 46,  h: 115, draw: (x) => this.drawRocket(ctx, x, groundY) }
    ];

    for (const s of slots) {
      if (city.buildings.includes(s.id)) s.draw(s.x);
    }

    // 7. 城牆（若有建造，繪製於前景底部）
    if (city.buildings.includes('walls')) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(16, groundY - 20, w - 32, 20);
      for (let bx = 20; bx < w - 26; bx += 22) {
        ctx.fillRect(bx, groundY - 28, 12, 8);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('🏰 堅固城牆防線', 26, groundY + 18);
    }
  },

  drawMonument(ctx, x, gy) {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(x, gy - 82); ctx.lineTo(x - 10, gy); ctx.lineTo(x + 10, gy); ctx.closePath(); ctx.fill();
    this.label(ctx, '🗿紀念碑', x, gy - 88);
  },
  drawDome(ctx, x, gy, color, text) {
    ctx.fillStyle = color;
    ctx.fillRect(x - 18, gy - 32, 36, 32);
    ctx.beginPath(); ctx.arc(x, gy - 32, 18, Math.PI, 0); ctx.fill();
    this.label(ctx, text, x, gy - 55);
  },
  drawShrine(ctx, x, gy, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - 16, gy - 44, 6, 44);
    ctx.fillRect(x + 10, gy - 44, 6, 44);
    ctx.fillRect(x - 24, gy - 50, 48, 8);
    ctx.fillRect(x - 20, gy - 36, 40, 5);
    this.label(ctx, '⛩️神殿', x, gy - 58);
  },
  drawBlock(ctx, x, gy, bw, bh, color, text) {
    ctx.fillStyle = color;
    ctx.fillRect(x - bw / 2, gy - bh, bw, bh);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x - bw / 2 + 6, gy - bh + 8, 6, 8);
    ctx.fillRect(x + bw / 2 - 12, gy - bh + 8, 6, 8);
    this.label(ctx, text, x, gy - bh - 8);
  },
  drawPillars(ctx, x, gy, color, text) {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x - 22, gy - 48, 44, 48);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x - 26, gy - 48); ctx.lineTo(x, gy - 66); ctx.lineTo(x + 26, gy - 48); ctx.closePath(); ctx.fill();
    this.label(ctx, text, x, gy - 72);
  },
  drawSpire(ctx, x, gy, color, text) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x - 20, gy - 56, 40, 56);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x - 14, gy - 56); ctx.lineTo(x, gy - 94); ctx.lineTo(x + 14, gy - 56); ctx.closePath(); ctx.fill();
    this.label(ctx, text, x, gy - 100);
  },
  drawFactory(ctx, x, gy) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 24, gy - 46, 48, 46);
    ctx.fillRect(x + 8, gy - 84, 10, 40);
    ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.beginPath(); ctx.arc(x + 16, gy - 92, 9, 0, Math.PI * 2); ctx.arc(x + 26, gy - 102, 12, 0, Math.PI * 2); ctx.fill();
    this.label(ctx, '🏭工廠', x, gy - 52);
  },
  drawRocket(ctx, x, gy) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x - 9, gy - 96, 18, 86);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.moveTo(x - 9, gy - 96); ctx.lineTo(x, gy - 118); ctx.lineTo(x + 9, gy - 96); ctx.closePath(); ctx.fill();
    this.label(ctx, '🚀太空船', x, gy - 124);
  },
  label(ctx, text, x, y) {
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 11px "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y);
  }
};
