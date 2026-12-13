/* ============================================================
   render.js — Canvas 战场绘制（像素保真 + 2.5D 光影）
   ============================================================ */
(function (H) {
  const D = H.DATA, M = H.MapState, G = H.Game;
  const T = 50;
  const TAU = Math.PI * 2;

  const R = {
    cv: null, ctx: null, dpr: 1, W: 1600, H: 900,
    bg: null, fog: 0, t: 0,

    init(canvas) {
      this.cv = canvas;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = this.W * this.dpr;
      canvas.height = this.H * this.dpr;
      this.ctx = canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;
    },

    /* ---------- 工具 ---------- */
    img(name) { return H.Assets.images[name] || null; },

    /* 离屏染色：把精灵画到临时画布上再 source-atop 上色，
       避免直接在主画布用 source-atop（会把背景整块染色） */
    tintSprite(sp, w, h, color) {
      if (!this._tc) {
        this._tc = document.createElement('canvas');
        this._tc.width = 512; this._tc.height = 512;
        this._tx = this._tc.getContext('2d');
      }
      const c = this._tx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, 512, 512);
      const k = Math.min(512 / Math.max(1, w), 512 / Math.max(1, h));
      const tw = w * k, th = h * k;
      c.imageSmoothingEnabled = false;
      c.drawImage(sp, 0, 0, tw, th);
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = color;
      c.fillRect(0, 0, tw, th);
      c.globalCompositeOperation = 'source-over';
      return { cv: this._tc, w: tw, h: th };
    },
    roundRect(x, y, w, h, r) {
      const c = this.ctx; c.beginPath();
      c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
      c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
    },

    /* ---------- 主绘制 ---------- */
    draw(dt) {
      const c = this.ctx;
      this.t += dt;
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.clearRect(0, 0, this.W, this.H);
      if (G.screenShake > 0.01) {
        const s = G.screenShake * 7;
        c.translate((Math.random() - .5) * s, (Math.random() - .5) * s);
      }

      this.drawBackground();
      this.drawGrain();
      this.drawFlowPath();
      this.drawGrid();
      this.drawTutorialMarks();
      this.drawTraps();
      this.drawCorpses();
      this.drawZones();
      this.drawWalls();
      this.drawStele();
      this.drawEntities();
      this.drawProjectiles();
      this.drawEffects();
      this.drawParticles();
      this.drawFloats();
      this.drawGhost();
      this.drawAtmosphere();

      if (G.flash > 0) {
        c.fillStyle = `rgba(217,56,41,${G.flash * 0.14})`;
        c.fillRect(-20, -20, this.W + 40, this.H + 40);
      }
    },

    drawBackground() {
      const c = this.ctx;
      if (!this.bg) {
        const im = this.img('battlefield');
        if (im) this.bg = im;
      }
      if (this.bg) c.drawImage(this.bg, 0, 0, this.W, this.H);
      else { c.fillStyle = '#10161a'; c.fillRect(0, 0, this.W, this.H); }
      // 压暗 + 顶部暖光
      const g = c.createLinearGradient(0, 0, 0, this.H);
      g.addColorStop(0, 'rgba(6,9,12,.55)');
      g.addColorStop(.45, 'rgba(6,9,12,.18)');
      g.addColorStop(1, 'rgba(6,9,12,.62)');
      c.fillStyle = g; c.fillRect(0, 0, this.W, this.H);
      const rad = c.createRadialGradient(1000, 700, 40, 1000, 700, 460);
      rad.addColorStop(0, 'rgba(56,232,216,.10)');
      rad.addColorStop(1, 'rgba(56,232,216,0)');
      c.fillStyle = rad; c.fillRect(0, 0, this.W, this.H);
    },

    drawGrain() {
      const c = this.ctx;
      c.save();
      c.globalAlpha = 0.05;
      c.fillStyle = '#9fb0a8';
      for (let i = 0; i < 60; i++) {
        const x = (i * 37 + (this.t * 12 % 60)) % this.W;
        const y = (i * 91) % this.H;
        c.fillRect(x, y, 1, 1);
      }
      c.restore();
    },

    drawGrid() {
      const c = this.ctx;
      const build = !!G.selectedCmd;
      c.save();
      c.strokeStyle = 'rgba(200,220,215,.055)';
      c.lineWidth = 1;
      c.beginPath();
      for (let x = 0; x <= 32; x++) { c.moveTo(x * T + .5, 0); c.lineTo(x * T + .5, 900); }
      for (let y = 0; y <= 18; y++) { c.moveTo(0, y * T + .5); c.lineTo(1600, y * T + .5); }
      c.stroke();
      // 堡垒墙基线
      c.strokeStyle = 'rgba(217,56,41,.12)';
      c.setLineDash([6, 10]);
      c.beginPath(); c.moveTo(0, 9 * T); c.lineTo(1600, 9 * T); c.stroke();
      c.setLineDash([]);
      c.restore();

      if (build) {
        const cmd = G.selectedCmd;
        const hc = G.hoverCell;
        c.save();
        for (let y = 1; y < 18; y++) for (let x = 0; x < 32; x++) {
          if (!M.canBuild(x, y)) continue;
          c.fillStyle = 'rgba(56,232,216,.045)';
          c.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
        }
        if (hc.x >= 0 && hc.x < 32 && hc.y >= 0 && hc.y < 18) {
          const ok = cmd.type === 'build' ? M.canBuild(hc.x, hc.y) : cmd.type === 'trap' ? M.canBuild(hc.x, hc.y) : true;
          const isBuild = cmd.type === 'build' || cmd.type === 'trap';
          c.fillStyle = ok ? 'rgba(56,232,216,.18)' : 'rgba(217,56,41,.20)';
          c.fillRect(hc.x * T + 1, hc.y * T + 1, T - 2, T - 2);
          c.strokeStyle = ok ? 'rgba(56,232,216,.8)' : 'rgba(217,56,41,.8)';
          c.lineWidth = 2; c.strokeRect(hc.x * T + 2, hc.y * T + 2, T - 4, T - 4);
          if (cmd.type === 'area' || cmd.type === 'corpse') {
            c.beginPath();
            c.arc(hc.x * T + 25, hc.y * T + 25, (cmd.radius || 1.8) * T, 0, TAU);
            c.strokeStyle = 'rgba(56,232,216,.35)'; c.setLineDash([5, 7]); c.stroke(); c.setLineDash([]);
          }
          if (isBuild && ok && (cmd.build === 'crossbow' || cmd.build === 'cannon' || cmd.build === 'archer' || cmd.build === 'spear')) {
            const t = D.UNIT_TYPES[cmd.build];
            c.beginPath();
            c.arc(hc.x * T + 25, hc.y * T + 25, t.range * T, 0, TAU);
            c.fillStyle = 'rgba(56,232,216,.07)'; c.fill();
            c.strokeStyle = 'rgba(56,232,216,.35)'; c.setLineDash([5, 7]); c.stroke(); c.setLineDash([]);
          }
        }
        c.restore();
      }
    },

    drawTutorialMarks() {
      if (G.mode !== 'tutorial' || !G.tut || !G.tut.marks) return;
      const c = this.ctx;
      const steps = G.tut.steps;
      const mark = (m, done, label) => {
        if (done) return;
        const x = m.cx * T + 25, y = m.cy * T + 25;
        const p = 0.55 + Math.sin(this.t * 3) * 0.25;
        c.save();
        c.strokeStyle = `rgba(245,194,66,${p})`;
        c.lineWidth = 2;
        c.setLineDash([7, 6]);
        c.lineDashOffset = -this.t * 22;
        c.beginPath(); c.ellipse(x, y + 14, 27, 13, 0, 0, TAU); c.stroke();
        c.beginPath(); c.ellipse(x, y + 14, 20, 9, 0, 0, TAU); c.stroke();
        c.setLineDash([]);
        const g = c.createRadialGradient(x, y + 10, 2, x, y + 10, 40);
        g.addColorStop(0, 'rgba(245,194,66,.28)'); g.addColorStop(1, 'rgba(245,194,66,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y + 10, 40, 0, TAU); c.fill();
        c.font = '700 15px "Songti SC", serif';
        c.textAlign = 'center';
        c.fillStyle = 'rgba(255,235,190,.95)';
        c.fillText(label, x, y - 30);
        c.restore();
      };
      mark(G.tut.marks.spear, steps[1].count >= steps[1].need, '卒');
      mark(G.tut.marks.archer, steps[2].count >= steps[2].need, '弓');
    },

    drawFlowPath() {
      if (!M.flow) return;
      const c = this.ctx;
      const alpha = G.selectedCmd ? .5 : .16;
      c.save();
      c.strokeStyle = `rgba(120,220,255,${alpha})`;
      c.lineWidth = 2;
      c.setLineDash([9, 11]);
      c.lineDashOffset = -(this.t * 26) % 20;
      for (const sx of D.SPAWNS) {
        if (!isFinite(M.distAt(sx, 0))) continue;
        const pts = M.tracePath(sx, 0, 90);
        if (pts.length < 2) continue;
        c.beginPath();
        c.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          const p = pts[i - 1], q = pts[i];
          c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
        }
        c.stroke();
      }
      c.setLineDash([]);
      c.restore();
    },

    drawWalls() {
      const c = this.ctx;
      c.save();
      // 堡墙：只压一层墨色与顶线，保留背景石墙细节
      c.fillStyle = 'rgba(8,11,12,.26)';
      c.fillRect(0, 9 * T + 2, 1600, T - 4);
      c.strokeStyle = 'rgba(170,182,172,.16)';
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(0, 9 * T + 2.5); c.lineTo(1600, 9 * T + 2.5); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,.42)';
      c.beginPath(); c.moveTo(0, 9 * T + T - 2.5); c.lineTo(1600, 9 * T + T - 2.5); c.stroke();
      c.strokeStyle = 'rgba(140,150,142,.10)';
      for (let x = 0; x <= 32; x++) {
        c.beginPath(); c.moveTo(x * T + .5, 9 * T + 3); c.lineTo(x * T + .5, 9 * T + T - 3); c.stroke();
      }
      c.restore();
      for (let y = 0; y < 18; y++) for (let x = 0; x < 32; x++) {
        const cell = M.cells[y][x];
        const o = cell.obj;
        if (!o) continue;
        if (o.kind === 'wall') this.drawWallObj(o);
        else if (o.kind === 'gate') this.drawGate(o);
      }
    
    },

    drawWallObj(w) {
      const c = this.ctx;
      const hpF = Math.max(0, w.hp / w.maxHp);
      const x = w.cx * T, y = w.cy * T;
      const seed = w.cx * 31 + w.cy * 17;
      const wallAt = (cx) => {
        const cc = M.cell(cx, w.cy);
        return !!(cc && cc.obj && cc.obj.kind === 'wall');
      };
      const lx = wallAt(w.cx - 1) ? x : x + 4;
      const rx = wallAt(w.cx + 1) ? x + T : x + 46;
      c.save();
      c.fillStyle = 'rgba(0,0,0,.42)';
      c.beginPath(); c.ellipse(x + 25, y + 48, 26, 6, 0, 0, TAU); c.fill();

      // 墙体底色
      const g = c.createLinearGradient(0, y + 6, 0, y + 49);
      g.addColorStop(0, '#4a4a40');
      g.addColorStop(.5, '#33342c');
      g.addColorStop(1, '#191a15');
      c.fillStyle = g;
      c.fillRect(lx, y + 8, rx - lx, 41);

      // 碎石砌块
      const stoneW = [13, 17, 11, 15, 19, 12];
      let rowY = y + 9;
      for (let r = 0; r < 4; r++) {
        const h = r === 0 ? 11 : 9;
        let sx = lx + ((seed + r * 7) % 9) - 6;
        let i = 0;
        while (sx < rx) {
          const ww = stoneW[(seed + r * 3 + i) % stoneW.length];
          const tone = 58 + ((seed + r * 13 + i * 7) % 26);
          c.fillStyle = `rgb(${tone + 8},${tone + 5},${tone - 6})`;
          const x0 = Math.max(lx, sx), x1 = Math.min(rx, sx + ww - 2);
          if (x1 > x0) {
            c.fillRect(x0, rowY + 1, x1 - x0, h - 2);
            c.fillStyle = 'rgba(255,240,210,.10)';
            c.fillRect(x0, rowY + 1, x1 - x0, 1);
            c.fillStyle = 'rgba(0,0,0,.30)';
            c.fillRect(x0, rowY + h - 1, x1 - x0, 1);
          }
          sx += ww;
          i++;
        }
        rowY += h;
      }
      // 顶部压顶石
      c.fillStyle = '#6c6a5c';
      c.fillRect(lx, y + 5, rx - lx, 5);
      c.fillStyle = 'rgba(201,168,109,.45)';
      c.fillRect(lx, y + 5, rx - lx, 2);
      c.fillStyle = 'rgba(0,0,0,.35)';
      c.fillRect(lx, y + 10, rx - lx, 1);
      // 端头阴影
      if (!wallAt(w.cx - 1)) { c.fillStyle = 'rgba(6,5,3,.35)'; c.fillRect(x + 3, y + 6, 3, 42); }
      if (!wallAt(w.cx + 1)) { c.fillStyle = 'rgba(6,5,3,.35)'; c.fillRect(x + T - 6, y + 6, 3, 42); }
      // 灵纹
      const pulse = .16 + Math.sin(this.t * 2 + w.cx) * .07;
      c.fillStyle = `rgba(56,232,216,${pulse})`;
      c.fillRect(lx + 1, y + 46, (rx - lx) - 2, 2);
      if (hpF < .999) {
        c.fillStyle = 'rgba(0,0,0,.78)'; c.fillRect(x + 7, y + 2, T - 14, 4);
        c.fillStyle = hpF > .5 ? '#c9a86d' : '#d93829'; c.fillRect(x + 7, y + 2, (T - 14) * hpF, 4);
      }
      c.restore();
    
    },

    drawGate(g) {
      const c = this.ctx;
      const cx = g.cx * T + T / 2, y = g.cy * T;
      c.save();
      // 阴影
      c.fillStyle = 'rgba(0,0,0,.42)';
      c.beginPath(); c.ellipse(cx, y + 54, 58, 11, 0, 0, TAU); c.fill();
      // 两侧敌楼
      for (const side of [-1, 1]) {
        const bw = 22, bx = cx + side * 52 - bw / 2;
        const grad = c.createLinearGradient(bx, y - 6, bx, y + 52);
        grad.addColorStop(0, '#6a685c');
        grad.addColorStop(.35, '#4a4a41');
        grad.addColorStop(1, '#20221e');
        c.fillStyle = grad;
        c.fillRect(bx, y - 2, bw, 54);
        // 砖缝
        c.strokeStyle = 'rgba(12,14,12,.5)'; c.lineWidth = 1;
        for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(bx, y + i * 13); c.lineTo(bx + bw, y + i * 13); c.stroke(); }
        // 檐
        c.fillStyle = '#23251f';
        c.beginPath();
        c.moveTo(bx - 7, y - 2); c.lineTo(bx + bw + 7, y - 2);
        c.lineTo(bx + bw + 2, y - 12); c.lineTo(bx - 2, y - 12); c.closePath(); c.fill();
        c.fillStyle = 'rgba(201,168,109,.5)'; c.fillRect(bx - 7, y - 3, bw + 14, 2);
        // 灯
        const gl = .55 + Math.sin(this.t * 2 + side) * .15;
        c.fillStyle = `rgba(245,194,66,${gl})`;
        c.beginPath(); c.arc(cx + side * 34, y + 14, 2.6, 0, TAU); c.fill();
        const lg = c.createRadialGradient(cx + side * 34, y + 14, 1, cx + side * 34, y + 14, 26);
        lg.addColorStop(0, 'rgba(245,194,66,.30)'); lg.addColorStop(1, 'rgba(245,194,66,0)');
        c.fillStyle = lg; c.beginPath(); c.arc(cx + side * 34, y + 14, 26, 0, TAU); c.fill();
      }
      // 门楣与墙身
      c.fillStyle = '#33352d';
      c.fillRect(cx - 41, y - 2, 82, 14);
      c.fillStyle = 'rgba(201,168,109,.55)'; c.fillRect(cx - 41, y - 2, 82, 2);
      // 门洞
      c.fillStyle = 'rgba(3,6,7,.95)';
      c.fillRect(cx - 34, y + 10, 68, 42);
      c.strokeStyle = 'rgba(130,140,128,.35)'; c.lineWidth = 2;
      c.strokeRect(cx - 35, y + 8, 70, 44);
      if (g.closed) {
        // 门扇
        for (const side of [-1, 1]) {
          const x0 = cx + (side < 0 ? -34 : 0);
          const grad = c.createLinearGradient(x0, y + 10, x0, y + 52);
          grad.addColorStop(0, side < 0 ? '#7a6748' : '#6d5b40');
          grad.addColorStop(1, side < 0 ? '#3a2f1e' : '#332a1b');
          c.fillStyle = grad; c.fillRect(x0, y + 10, 34, 42);
          c.strokeStyle = 'rgba(16,11,6,.7)'; c.lineWidth = 1;
          c.strokeRect(x0 + .5, y + 10.5, 33, 41);
          c.fillStyle = '#c9a86d';
          for (let i = 0; i < 3; i++) c.fillRect(cx + (side < 0 ? -26 : 20), y + 16 + i * 11, 2.5, 2.5);
        }
        c.fillStyle = 'rgba(217,56,41,.16)'; c.fillRect(cx - 34, y + 10, 68, 42);
        c.strokeStyle = 'rgba(217,56,41,.55)'; c.lineWidth = 1.5;
        c.strokeRect(cx - 33, y + 11, 66, 40);
      } else {
        // 开闸：门扇收进两侧，露灵力通道
        const gl = .20 + Math.sin(this.t * 3) * .07;
        const grad = c.createLinearGradient(cx, y + 10, cx, y + 52);
        grad.addColorStop(0, `rgba(56,232,216,${gl * .5})`);
        grad.addColorStop(1, `rgba(56,232,216,${gl * 2.4})`);
        c.fillStyle = grad; c.fillRect(cx - 34, y + 10, 68, 42);
        c.strokeStyle = 'rgba(56,232,216,.55)'; c.lineWidth = 1;
        c.setLineDash([4, 5]); c.strokeRect(cx - 33.5, y + 10.5, 67, 41); c.setLineDash([]);
        c.fillStyle = '#6d5b40'; c.fillRect(cx - 34, y + 10, 7, 42); c.fillRect(cx + 27, y + 10, 7, 42);
        c.fillStyle = 'rgba(56,232,216,.5)';
        for (let i = 0; i < 5; i++) c.fillRect(cx - 20 + i * 10, y + 46, 3, 2);
      }
      // 匾额
      c.fillStyle = 'rgba(12,10,7,.9)'; c.fillRect(cx - 20, y - 1, 40, 11);
      c.strokeStyle = 'rgba(201,168,109,.7)'; c.strokeRect(cx - 20.5, y - 1.5, 41, 12);
      c.fillStyle = '#e9d3a4';
      c.font = '9px "Songti SC", serif';
      c.textAlign = 'center';
      c.fillText(g.closed ? '闭 闸' : '开 闸', cx, y + 7);
      c.restore();
    
    },

    drawStele() {
      const c = this.ctx;
      const sx = 20 * T, sy = 14 * T + 34;
      const t = this.t;
      c.save();
      // 地面光晕
      const g = c.createRadialGradient(sx, sy + 20, 10, sx, sy + 20, 150);
      g.addColorStop(0, 'rgba(56,232,216,.30)');
      g.addColorStop(.5, 'rgba(56,232,216,.10)');
      g.addColorStop(1, 'rgba(56,232,216,0)');
      c.fillStyle = g; c.beginPath(); c.ellipse(sx, sy + 30, 150, 78, 0, 0, TAU); c.fill();
      // 旋转法阵
      c.save();
      c.translate(sx, sy + 26); c.scale(1, .52);
      c.rotate(t * .18);
      c.strokeStyle = 'rgba(56,232,216,.55)'; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, 110, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(56,232,216,.28)';
      c.beginPath(); c.arc(0, 0, 128, 0, TAU); c.stroke();
      c.setLineDash([12, 16]);
      c.beginPath(); c.arc(0, 0, 96, 0, TAU); c.stroke();
      c.setLineDash([]);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU;
        c.fillStyle = 'rgba(56,232,216,.7)';
        c.fillRect(Math.cos(a) * 118 - 2, Math.sin(a) * 118 - 2, 4, 4);
      }
      c.restore();
      // 大罩
      if (G.time < G.stele.shieldUntil) {
        c.save();
        const p = .35 + Math.sin(t * 4) * .12;
        c.strokeStyle = `rgba(245,194,66,${p})`; c.lineWidth = 3;
        c.beginPath(); c.ellipse(sx, sy + 18, 150, 118, 0, 0, TAU); c.stroke();
        const gg = c.createRadialGradient(sx, sy, 20, sx, sy, 150);
        gg.addColorStop(0, 'rgba(245,194,66,0)');
        gg.addColorStop(.8, 'rgba(245,194,66,.06)');
        gg.addColorStop(1, 'rgba(245,194,66,.20)');
        c.fillStyle = gg; c.beginPath(); c.ellipse(sx, sy + 18, 150, 118, 0, 0, TAU); c.fill();
        c.restore();
      }
      // 碑体光柱
      const beam = c.createLinearGradient(sx, sy - 300, sx, sy + 40);
      beam.addColorStop(0, 'rgba(56,232,216,0)');
      beam.addColorStop(1, 'rgba(56,232,216,.10)');
      c.fillStyle = beam;
      c.fillRect(sx - 60, sy - 260, 120, 300);
      c.restore();
    },

    drawZones() {
      const c = this.ctx;
      for (const z of G.zones) {
        c.save();
        const a = Math.min(1, z.life / 1.2) * .5;
        const g = c.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
        g.addColorStop(0, `rgba(126,243,200,${a * .45})`);
        g.addColorStop(1, 'rgba(126,243,200,0)');
        c.fillStyle = g; c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.fill();
        c.strokeStyle = `rgba(126,243,200,${a * .5})`; c.setLineDash([4, 6]);
        c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.stroke();
        c.restore();
      }
    },

    drawTraps() {
      const c = this.ctx;
      for (const tr of G.traps) {
        c.save();
        c.translate(tr.x, tr.y);
        const a = Math.min(1, tr.life);
        c.strokeStyle = `rgba(201,168,109,${.5 * a})`;
        c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.stroke();
        c.fillStyle = `rgba(150,150,160,${.9 * a})`;
        for (let i = 0; i < 7; i++) {
          const ang = i / 7 * TAU + tr.x;
          const px = Math.cos(ang) * (6 + (i % 3) * 5), py = Math.sin(ang) * (4 + (i % 2) * 4);
          c.beginPath(); c.moveTo(px, py - 3); c.lineTo(px + 2, py + 2); c.lineTo(px - 2, py + 2); c.closePath(); c.fill();
        }
        c.restore();
      }
    },

    drawCorpses() {
      const c = this.ctx;
      for (const co of G.corpses) {
        const a = Math.min(1, co.t / 2);
        c.save();
        c.globalAlpha = a * .8;
        c.fillStyle = co.ally ? 'rgba(140,109,70,.5)' : 'rgba(60,20,18,.55)';
        c.beginPath(); c.ellipse(co.x, co.y + 6, 20, 9, 0, 0, TAU); c.fill();
        c.strokeStyle = co.ally ? 'rgba(201,168,109,.5)' : 'rgba(217,56,41,.5)';
        c.lineWidth = 1; c.beginPath(); c.ellipse(co.x, co.y + 6, 20, 9, 0, 0, TAU); c.stroke();
        if (!co.ally) {
          const p = .4 + Math.sin(this.t * 5 + co.x) * .2;
          c.fillStyle = `rgba(217,56,41,${p})`;
          c.beginPath(); c.arc(co.x, co.y + 2, 3, 0, TAU); c.fill();
          c.fillStyle = `rgba(217,56,41,${p * .4})`;
          c.beginPath(); c.arc(co.x, co.y + 2, 8, 0, TAU); c.fill();
        }
        c.restore();
      }
    },

    drawEntities() {
      const list = [];
      for (const u of G.units) list.push({ y: u.y, kind: 'unit', o: u });
      for (const e of G.enemies) list.push({ y: e.y, kind: 'enemy', o: e });
      list.sort((a, b) => a.y - b.y);
      for (const it of list) it.kind === 'unit' ? this.drawUnit(it.o) : this.drawEnemy(it.o);
    },

    unitSprite(u) { return this.img(u.type === 'spear' ? D.UNIT_TYPES.spear.tiers[u.tier].img : u.type === 'archer' ? D.UNIT_TYPES.archer.tiers[u.tier].img : D.UNIT_TYPES[u.type].tiers[0].img); },

    drawUnit(u) {
      const c = this.ctx;
      const sp = this.unitSprite(u);
      const t = D.UNIT_TYPES[u.type];
      const H0 = (u.type === 'spear' ? 74 : u.type === 'archer' ? 72 : u.type === 'crossbow' ? 70 : 66) * (u.type === 'spear' ? 1 + u.tier * 0.05 : 1);
      const bob = Math.sin(u.animT * 2.2) * 1.1;
      const lunge = u.swing > 0 ? Math.sin((1 - u.swing / 0.22) * Math.PI) * 5 : 0;
      c.save();
      // 影子
      c.fillStyle = 'rgba(0,0,0,.42)';
      c.beginPath(); c.ellipse(u.x, u.y + 23, 21, 8, 0, 0, TAU); c.fill();

      // 接敌面：四象限弧
      const q = u.faceQ || [false, false, false, false];
      const faces = u.faces || 1;
      c.lineWidth = 4;
      c.lineCap = 'butt';
      for (let i = 0; i < 4; i++) {
        const a0 = -Math.PI * .75 + i * Math.PI * .5 + .09;
        const a1 = a0 + Math.PI * .5 - .18;
        c.strokeStyle = q[i] ? 'rgba(255,86,64,.9)' : (faces <= 1 ? 'rgba(110,235,220,.42)' : 'rgba(110,235,220,.22)');
        c.beginPath(); c.ellipse(u.x, u.y + 23, 33, 16, 0, a0, a1); c.stroke();
      }

      // 外圈生命 / 内圈经验
      const hf = Math.max(0, u.hp / u.maxHp);
      const hpFrom = hf > .6 ? '#2fbf9c' : hf > .3 ? '#c9942c' : '#a32b21';
      const hpTo = hf > .6 ? '#8ef3c8' : hf > .3 ? '#ffdf9a' : '#ff7a5a';
      this.ringArc(u.x, u.y + 23, 27, 13, 4, hf, 'rgba(4,7,9,.6)', hpFrom, hpTo);
      const nx = t.expAt[u.tier + 1];
      const ef = nx ? Math.min(1, u.exp / nx) : 1;
      this.ringArc(u.x, u.y + 23, 19, 9, 3, ef, 'rgba(4,7,9,.55)', '#7a5310', '#f5c242');

      // 精灵
      if (sp) {
        const ratio = sp.width / sp.height;
        const h = H0;
        const w = h * ratio;
        c.save();
        c.translate(u.x + (u.facing < 0 ? -lunge : lunge), u.y + 22 + bob);
        if (u.facing < 0) c.scale(-1, 1);
        if (u.flash > 0) {
          const tn = this.tintSprite(sp, w, h, 'rgba(255,96,64,.5)');
          c.drawImage(tn.cv, 0, 0, tn.w, tn.h, -w / 2, -h, w, h);
        } else {
          c.drawImage(sp, -w / 2, -h, w, h);
        }
        c.restore();
      }
      if (G.selected === u) {
        c.strokeStyle = 'rgba(245,194,66,.95)'; c.lineWidth = 1.5;
        c.setLineDash([4, 4]); c.lineDashOffset = -this.t * 10;
        c.beginPath(); c.ellipse(u.x, u.y + 23, 36, 19, 0, 0, TAU); c.stroke();
        c.setLineDash([]);
      }
      if (u.tier > 0) {
        c.fillStyle = 'rgba(245,194,66,.95)';
        for (let i = 0; i < u.tier; i++) {
          c.beginPath(); c.arc(u.x - 6 + i * 6, u.y - 52, 2.2, 0, TAU); c.fill();
        }
      }
      c.restore();
    
    },

    ringArc(x, y, rx, ry, thick, pct, bg, from, to) {
      const c = this.ctx;
      c.save();
      c.lineWidth = thick;
      c.strokeStyle = bg;
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.stroke();
      if (pct > 0.001) {
        const grad = c.createLinearGradient(x - rx, y, x + rx, y);
        grad.addColorStop(0, from); grad.addColorStop(1, to);
        c.strokeStyle = grad;
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, pct));
        c.stroke();
      }
      c.restore();
    },

    drawEnemy(e) {
      const c = this.ctx;
      const t = D.ENEMY_TYPES[e.type];
      const sp = this.img(t.img);
      const h = 58 * (e.size || 1);
      const bob = Math.sin(this.t * 6 + e.wob) * (e.type === 'raven' ? 4 : 1.4);
      c.save();
      c.fillStyle = 'rgba(0,0,0,.35)';
      const shY = e.y + 16 * (e.size || 1) + (e.flying ? 30 : 0);
      c.beginPath(); c.ellipse(e.x, shY, 18 * (e.size || 1), 7 * (e.size || 1), 0, 0, TAU); c.fill();
      if (sp) {
        const ratio = sp.width / sp.height;
        const w = h * ratio;
        c.save();
        c.translate(e.x, e.y + 14 + bob);
        if (e.facing < 0) c.scale(-1, 1);
        if (e.flying) c.translate(0, -26);
        let tint = null;
        if (e.flash > 0) tint = 'rgba(255,250,235,.6)';
        else if (e.stun > 0) tint = 'rgba(224,198,255,.45)';
        else if (e.burnT > 0) tint = 'rgba(255,132,52,.32)';
        else if (e.slowT > 0) tint = 'rgba(120,220,255,.34)';
        if (tint) {
          const tn = this.tintSprite(sp, w, h, tint);
          c.drawImage(tn.cv, 0, 0, tn.w, tn.h, -w / 2, -h, w, h);
        } else {
          c.drawImage(sp, -w / 2, -h, w, h);
        }
        c.restore();
      }
      // 血条
      const hf = Math.max(0, e.hp / e.maxHp);
      const bw = 34 * (e.size || 1);
      c.fillStyle = 'rgba(0,0,0,.7)';
      c.fillRect(e.x - bw / 2 - 1, e.y - h - 14, bw + 2, 5);
      const col = hf > .5 ? '#c0392b' : hf > .25 ? '#d97a29' : '#e8433a';
      c.fillStyle = col;
      c.fillRect(e.x - bw / 2, e.y - h - 13, bw * hf, 3);
      if (e.armor > 0) {
        c.fillStyle = 'rgba(150,180,200,.75)';
        c.fillRect(e.x - bw / 2 - 4, e.y - h - 11, 2, 2);
      }
      if (t.boss) {
        c.strokeStyle = 'rgba(217,56,41,.6)'; c.lineWidth = 1;
        c.strokeRect(e.x - bw / 2 - 2, e.y - h - 16, bw + 4, 9);
      }
      c.restore();
    },

    drawProjectiles() {
      const c = this.ctx;
      for (const p of G.projectiles) {
        c.save();
        if (p.kind === 'arrow' || p.kind === 'bolt') {
          const a = p.ang || 0;
          c.translate(p.x, p.y); c.rotate(a);
          c.strokeStyle = p.kind === 'bolt' ? '#d8e8ef' : '#e8d2a0';
          c.lineWidth = p.kind === 'bolt' ? 2.5 : 1.5;
          c.beginPath(); c.moveTo(-10, 0); c.lineTo(6, 0); c.stroke();
          c.fillStyle = '#fff';
          c.beginPath(); c.moveTo(6, 0); c.lineTo(2, -2); c.lineTo(2, 2); c.closePath(); c.fill();
        } else if (p.kind === 'fire') {
          const g = c.createRadialGradient(p.x, p.y, 1, p.x, p.y, 12);
          g.addColorStop(0, '#fff3b0'); g.addColorStop(.5, '#ff8a3c'); g.addColorStop(1, 'rgba(255,80,20,0)');
          c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, 12, 0, TAU); c.fill();
        } else if (p.kind === 'poison') {
          c.fillStyle = 'rgba(140,220,80,.9)';
          c.beginPath(); c.arc(p.x, p.y, 4, 0, TAU); c.fill();
          c.fillStyle = 'rgba(140,220,80,.35)';
          c.beginPath(); c.arc(p.x, p.y, 8, 0, TAU); c.fill();
        }
        c.restore();
      }
    },

    drawEffects() {
      const c = this.ctx;
      for (const e of G.effects) {
        const k = 1 - e.life / e.max;
        c.save();
        if (e.kind === 'slash') {
          c.globalAlpha = 1 - k;
          c.strokeStyle = '#fff3d0'; c.lineWidth = 2;
          c.beginPath(); c.arc(e.x, e.y, 18, e.a - 1, e.a + 1); c.stroke();
        } else if (e.kind === 'ring') {
          c.globalAlpha = (1 - k) * .9;
          c.strokeStyle = e.color || '#38e8d8'; c.lineWidth = 2;
          c.beginPath(); c.arc(e.x, e.y, e.r * (0.3 + k), 0, TAU); c.stroke();
        } else if (e.kind === 'area') {
          c.globalAlpha = (1 - k) * .8;
          const g = c.createRadialGradient(e.x, e.y, 4, e.x, e.y, e.r);
          g.addColorStop(0, 'rgba(255,255,255,.25)');
          g.addColorStop(.6, 'rgba(255,255,255,.05)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = g; c.beginPath(); c.arc(e.x, e.y, e.r, 0, TAU); c.fill();
          c.strokeStyle = e.color; c.setLineDash([6, 8]); c.globalAlpha = 1 - k;
          c.beginPath(); c.arc(e.x, e.y, e.r * (.6 + k * .4), 0, TAU); c.stroke(); c.setLineDash([]);
        } else if (e.kind === 'boom') {
          c.globalAlpha = 1 - k;
          const r = e.r * (0.3 + k * 0.9);
          const g = c.createRadialGradient(e.x, e.y, 2, e.x, e.y, r);
          g.addColorStop(0, 'rgba(255,240,180,.9)');
          g.addColorStop(.4, 'rgba(255,150,50,.55)');
          g.addColorStop(1, 'rgba(200,40,20,0)');
          c.fillStyle = g; c.beginPath(); c.arc(e.x, e.y, r, 0, TAU); c.fill();
          c.strokeStyle = 'rgba(255,230,170,.6)'; c.lineWidth = 2;
          c.beginPath(); c.arc(e.x, e.y, r, 0, TAU); c.stroke();
        }
        c.restore();
      }
    },

    drawParticles() {
      const c = this.ctx;
      for (const p of G.particles) {
        const a = Math.max(0, p.life / p.max);
        c.globalAlpha = a;
        c.fillStyle = p.color;
        c.fillRect(p.x, p.y, p.size, p.size);
      }
      c.globalAlpha = 1;
    },

    drawFloats() {
      const c = this.ctx;
      for (const f of G.floats) {
        const a = Math.min(1, f.life / f.max * 1.6);
        c.save();
        c.globalAlpha = a;
        c.font = `700 ${f.size}px "Menlo", monospace`;
        c.textAlign = 'center';
        c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.75)';
        c.strokeText(f.text, f.x, f.y);
        c.fillStyle = f.color;
        c.fillText(f.text, f.x, f.y);
        c.restore();
      }
    },

    drawGhost() {
      const cmd = G.selectedCmd;
      if (!cmd || !G.mouse.inside) return;
      const hc = G.hoverCell;
      if (hc.x < 0 || hc.x >= 32 || hc.y < 0 || hc.y >= 18) return;
      const c = this.ctx;
      const x = hc.x * T, y = hc.y * T;
      c.save();
      c.globalAlpha = .55;
      if (cmd.type === 'build' && cmd.build !== 'wall' && cmd.build !== 'gate') {
        const sp = this.img(D.UNIT_TYPES[cmd.build].tiers[0].img);
        if (sp) {
          const h = 64, w = h * sp.width / sp.height;
          c.drawImage(sp, x + 25 - w / 2, y + 20 - h, w, h);
        }
      } else if (cmd.type === 'build' && cmd.build === 'wall') {
        c.fillStyle = 'rgba(140,109,70,.35)'; c.fillRect(x + 3, y + 12, T - 6, 38);
      } else if (cmd.type === 'build' && cmd.build === 'gate') {
        c.fillStyle = 'rgba(140,109,70,.35)'; c.fillRect(x + 3, y + 6, T - 6, 44);
      } else if (cmd.type === 'trap') {
        c.strokeStyle = 'rgba(201,168,109,.8)'; c.setLineDash([3, 4]);
        c.beginPath(); c.arc(x + 25, y + 25, 20, 0, TAU); c.stroke(); c.setLineDash([]);
      } else if (cmd.icon) {
        const im = this.img(cmd.icon);
        if (im) c.drawImage(im, x + 4, y + 4, T - 8, T - 8);
      }
      c.restore();
    },

    drawAtmosphere() {
      const c = this.ctx;
      // 飘雾
      const t = this.t;
      for (let i = 0; i < 4; i++) {
        const x = ((t * (9 + i * 4) + i * 420) % 1900) - 150;
        const y = 120 + i * 190 + Math.sin(t * .3 + i) * 20;
        const g = c.createRadialGradient(x, y, 10, x, y, 260 + i * 40);
        g.addColorStop(0, 'rgba(160,190,190,.055)');
        g.addColorStop(1, 'rgba(160,190,190,0)');
        c.fillStyle = g;
        c.beginPath(); c.ellipse(x, y, 300 + i * 40, 90, 0, 0, TAU); c.fill();
      }
      // 上下渐晕
      const v = c.createLinearGradient(0, 0, 0, 900);
      v.addColorStop(0, 'rgba(3,5,7,.55)');
      v.addColorStop(.18, 'rgba(3,5,7,0)');
      v.addColorStop(.82, 'rgba(3,5,7,0)');
      v.addColorStop(1, 'rgba(3,5,7,.6)');
      c.fillStyle = v; c.fillRect(0, 0, 1600, 900);
    }
  };

  H.Render = R;
})(window.H = window.H || {});
