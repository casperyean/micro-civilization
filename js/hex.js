// ==========================================
// 六角格 (Pointy-Top Odd-R) 座標與左右無縫循環數學工具
// ==========================================

const Hex = {
  SQRT3: Math.sqrt(3),

  AXIAL_DIRS: [
    { q: 1, r: 0 },   // 0: 東
    { q: 0, r: 1 },   // 1: 東南
    { q: -1, r: 1 },  // 2: 西南
    { q: -1, r: 0 },  // 3: 西
    { q: 0, r: -1 },  // 4: 西北
    { q: 1, r: -1 }   // 5: 東北
  ],

  wrapCol(col, width) {
    return ((col % width) + width) % width;
  },

  offsetToAxial(col, row) {
    const q = col - ((row - (row & 1)) >> 1);
    const r = row;
    return { q, r };
  },

  axialToOffset(q, r) {
    const col = q + ((r - (r & 1)) >> 1);
    const row = r;
    return { col, row };
  },

  offsetToPixel(col, row, size) {
    const x = size * this.SQRT3 * (col + 0.5 * (row & 1));
    const y = size * 1.5 * row;
    return { x, y };
  },

  pixelToOffset(x, y, size) {
    const q = ((this.SQRT3 / 3) * x - (1 / 3) * y) / size;
    const r = ((2 / 3) * y) / size;
    const rounded = this.axialRound(q, r);
    return this.axialToOffset(rounded.q, rounded.r);
  },

  axialRound(fq, fr) {
    const fs = -fq - fr;
    let q = Math.round(fq), r = Math.round(fr), s = Math.round(fs);
    const qDiff = Math.abs(q - fq), rDiff = Math.abs(r - fr), sDiff = Math.abs(s - fs);
    if (qDiff > rDiff && qDiff > sDiff) q = -r - s;
    else if (rDiff > sDiff) r = -q - s;
    return { q, r };
  },

  rawDistance(c1, r1, c2, r2) {
    const a = this.offsetToAxial(c1, r1);
    const b = this.offsetToAxial(c2, r2);
    return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
  },

  // 支援地圖左右無縫循環的最短六角距離
  distance(c1, r1, c2, r2, width = 0) {
    let d = this.rawDistance(c1, r1, c2, r2);
    if (width > 0) {
      d = Math.min(d, this.rawDistance(c1, r1, c2 + width, r2), this.rawDistance(c1, r1, c2 - width, r2));
    }
    return d;
  },

  getNeighborInDir(col, row, dirIdx, width = 0) {
    const a = this.offsetToAxial(col, row);
    const d = this.AXIAL_DIRS[dirIdx];
    const off = this.axialToOffset(a.q + d.q, a.r + d.r);
    if (width > 0) off.col = this.wrapCol(off.col, width);
    return off;
  },

  getNeighbors(col, row, width, height) {
    const res = [];
    for (let i = 0; i < 6; i++) {
      const n = this.getNeighborInDir(col, row, i, width);
      if (n.row >= 0 && n.row < height) {
        res.push({ col: n.col, row: n.row, dir: i });
      }
    }
    return res;
  },

  getTilesInRange(col, row, radius, width, height) {
    const res = [];
    const seen = new Set();
    const center = this.offsetToAxial(col, row);
    for (let dq = -radius; dq <= radius; dq++) {
      const r1 = Math.max(-radius, -dq - radius);
      const r2 = Math.min(radius, -dq + radius);
      for (let dr = r1; dr <= r2; dr++) {
        const off = this.axialToOffset(center.q + dq, center.r + dr);
        if (off.row >= 0 && off.row < height) {
          const wc = this.wrapCol(off.col, width);
          const k = this.key(wc, off.row);
          if (!seen.has(k)) {
            seen.add(k);
            res.push({ col: wc, row: off.row });
          }
        }
      }
    }
    return res;
  },

  getCorner(cx, cy, size, i) {
    const angleRad = ((60 * i - 30) * Math.PI) / 180;
    return { x: cx + size * Math.cos(angleRad), y: cy + size * Math.sin(angleRad) };
  },

  key(col, row) { return `${col},${row}`; }
};
