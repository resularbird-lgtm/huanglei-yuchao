/* ============================================================
   map.js — 网格、阻挡、BFS 流场、寻路虚线
   ============================================================ */
(function (H) {
  const D = H.DATA;
  const W = 32, Hh = 18, T = 50;

  const MapState = {
    W, H: Hh, T,
    cells: [],
    flow: null,
    version: 0,
    goals: [],

    reset() {
      this.cells = [];
      this.goals = [];
      for (let y = 0; y < Hh; y++) {
        const row = [];
        for (let x = 0; x < W; x++) {
          const ch = (D.MAP[y] || '')[x] || '.';
          if (ch === '#') row.push({ t: 'wall', obj: null });
          else if (ch === 'S') { row.push({ t: 'stele', obj: null }); }
          else row.push({ t: 'ground', obj: null });
        }
        this.cells.push(row);
      }
      // 古碑四周 8 格为目标
      const around = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        if (this.cells[y][x].t === 'stele') {
          for (const [dx, dy] of around) {
            const nx = x + dx, ny = y + dy;
            if (this.inBounds(nx, ny) && this.cells[ny][nx].t !== 'stele') this.goals.push([nx, ny]);
          }
        }
      }
      this.computeFlow();
    },

    inBounds(x, y) { return x >= 0 && y >= 0 && x < W && y < Hh; },
    cell(x, y) { return this.inBounds(x, y) ? this.cells[y][x] : null; },
    at(px, py) { return this.cell(Math.floor(px / T), Math.floor(py / T)); },
    cx(px) { return Math.floor(px / T); },
    cy(py) { return Math.floor(py / T); },
    center(cx, cy) { return { x: cx * T + T / 2, y: cy * T + T / 2 }; },

    isBlocking(c) {
      if (!c) return true;
      if (c.t !== 'ground') return true;
      if (c.obj && c.obj.blocks) return true;
      return false;
    },
    isPassable(x, y) {
      const c = this.cell(x, y);
      return !this.isBlocking(c);
    },
    canBuild(x, y) {
      const c = this.cell(x, y);
      if (!c || c.t !== 'ground' || c.obj) return false;
      if (y <= 0) return false; // 最上排留给兽群入场
      return true;
    },

    setObj(x, y, obj) {
      const c = this.cell(x, y);
      if (!c) return;
      c.obj = obj;
      this.computeFlow();
    },
    clearObj(x, y) {
      const c = this.cell(x, y);
      if (!c) return;
      c.obj = null;
      this.computeFlow();
    },

    /* ------- BFS 流场：从古碑四周向外扩散 ------- */
    computeFlow() {
      const W2 = W, H2 = Hh;
      const flow = new Float32Array(W2 * H2).fill(Infinity);
      const q = new Int32Array(W2 * H2 * 2);
      let head = 0, tail = 0;
      for (const [x, y] of this.goals) {
        if (this.isPassable(x, y)) { flow[y * W2 + x] = 0; q[tail++] = x; q[tail++] = y; }
      }
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      while (head < tail) {
        const x = q[head++], y = q[head++];
        const d = flow[y * W2 + x];
        for (const [dx, dy] of dirs) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W2 || ny >= H2) continue;
          if (!this.isPassable(nx, ny)) continue;
          const diag = dx !== 0 && dy !== 0 ? 1.4142 : 1;
          const nd = d + diag;
          if (nd < flow[ny * W2 + nx] - 1e-6) {
            flow[ny * W2 + nx] = nd;
            q[tail++] = nx; q[tail++] = ny;
          }
        }
      }
      this.flow = flow;
      this.version++;
    },

    distAt(x, y) {
      if (!this.flow || x < 0 || y < 0 || x >= W || y >= Hh) return Infinity;
      return this.flow[y * W + x];
    },

    bestNeighbor(x, y) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      let best = null, bd = this.distAt(x, y);
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy;
        if (!this.isPassable(nx, ny)) continue;
        const d = this.distAt(nx, ny);
        if (d < bd - 1e-6) { bd = d; best = [nx, ny]; }
      }
      return best;
    },

    /* 从某格回溯到古碑的路径（画虚线用） */
    tracePath(x, y, maxLen) {
      const pts = [];
      let guard = 0;
      while (guard++ < (maxLen || 90)) {
        pts.push(this.center(x, y));
        const d = this.distAt(x, y);
        if (!isFinite(d) || d <= 0) break;
        const nb = this.bestNeighbor(x, y);
        if (!nb) break;
        x = nb[0]; y = nb[1];
      }
      return pts;
    },

    /* 找离某点最近的墙格（无路可走时啃墙用） */
    nearestWall(px, py) {
      let best = null, bd = 1e9;
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const c = this.cells[y][x];
        if (c.t === 'ground' && c.obj && c.obj.kind === 'wall') {
          const d = (x * T + 25 - px) ** 2 + (y * T + 25 - py) ** 2;
          if (d < bd) { bd = d; best = c.obj; }
        }
      }
      return best;
    },

    isFullyBlocked() {
      for (const sx of D.SPAWNS) if (isFinite(this.distAt(sx, 0))) return false;
      return true;
    }
  };

  H.MapState = MapState;
})(window.H = window.H || {});
