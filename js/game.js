/* ============================================================
   game.js — 状态、战斗、潮次、技能
   ============================================================ */
(function (H) {
  const D = H.DATA, M = H.MapState;
  const T = 50;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  const G = {
    mode: 'campaign',
    camp: D.CAMPS[0],
    mods: {},
    running: false,
    paused: false,
    speed: 1,
    time: 0,
    ticket: 120, merit: 0, mana: 100, manaMax: 100, manaRegen: 7,
    stele: { hp: 100, max: 100, shieldUntil: 0 },
    waveIndex: 0,
    waveActive: false,
    waveTimer: 8,
    waveQueue: [],
    waveGap: 0.6,
    spawnAcc: 0,
    units: [], enemies: [], projectiles: [], particles: [], floats: [],
    traps: [], corpses: [], zones: [], effects: [],
    selected: null,           // 选中的兵
    selectedCmd: null,
    hoverCell: { x: -1, y: -1 },
    mouse: { x: 0, y: 0, inside: false },
    cd: {},
    stats: { kills: 0, leaked: 0, built: 0, spent: 0 },
    tutorial: null,
    tallySigned: false,
    shieldCharges: 2,
    autoBreak: true,
    over: false,
    screenShake: 0,
    flash: 0,
    flowVersion: -1,
    ts: 0,

    /* ---------------- 生命周期 ---------------- */
    start(mode, camp) {
      this.mode = mode;
      this.camp = camp || D.CAMPS[0];
      this.mods = Object.assign({ loot: 1, autoScrap: false, bowRange: 0, airDmg: 1, buildHp: 1, fireCost: 1, block: 0, rage: 1 }, this.camp.mod || {});
      this.running = true; this.paused = false; this.speed = 1; this.time = 0; this.ts = 0;
      this.ticket = 210; this.merit = 0; this.score = 0; this.mana = 100; this.manaMax = 100;
      this.stele = { hp: 120, max: 120, shieldUntil: 0 };
      this.waveIndex = 0; this.waveActive = false; this.waveTimer = mode === 'tutorial' ? 7 : 9;
      this.waveQueue = []; this.spawnAcc = 0;
      this.units = []; this.enemies = []; this.projectiles = []; this.particles = [];
      this.floats = []; this.traps = []; this.corpses = []; this.zones = []; this.effects = [];
      this.selected = null; this.selectedCmd = null; this.cd = {};
      this.stats = { kills: 0, leaked: 0, built: 0, spent: 0 };
      this.tallySigned = false; this.shieldCharges = 2; this.over = false; this.tutDone = false;
      this.screenShake = 0; this.flash = 0;
      M.reset();
      // 开局在正门摆一座石闸（开）
      if (this.mode === 'tutorial') {
        this.ticket = 240;
      this.diff = { hp: 1, dmg: 1, spd: 1 };
        this.tut = {
          steps: JSON.parse(JSON.stringify(D.TUTORIAL_STEPS)), waveTarget: 4,
          marks: { spear: { cx: 10, cy: 11 }, archer: { cx: 11, cy: 12 } }
        };
      } else {
        this.tut = null;
      }
      if (this.mode === 'tutorial') {
        this.diff = { hp: 0.75, dmg: 0.7, spd: 0.95 };
        this.steleRegen = 8;
      } else {
        this.diff = { hp: 1, dmg: 1, spd: 1 };
        this.steleRegen = 0;
      }
      const gate = this.makeGate(10, 9, false, true);
      M.setObj(10, 9, gate);
      if (this.mode === 'tutorial') {
        // 教学：先封住右侧裂口，逼兽群走正门，才教得会拉闸折返
        M.setObj(20, 9, { kind: 'wall', cx: 20, cy: 9, x: 20 * T + 25, y: 9 * T + 25, hp: 9999, maxHp: 9999, blocks: true, fixed: true });
      }
      if (this.mode !== 'tutorial') this.waveTimer = 10;
    },

    makeGate(cx, cy, closed, free) {
      return {
        kind: 'gate', cx, cy, x: cx * T + T / 2, y: cy * T + T / 2,
        closed: !!closed, blocks: !!closed, hp: 140 * this.mods.buildHp, maxHp: 140 * this.mods.buildHp,
        gate: true, cost: { ticket: 25 }, refund: 8
      };
    },

    /* ---------------- 经济 ---------------- */
    campMul(cmd) {
      if (!cmd.camps || !cmd.camps.length) return 1;
      if (cmd.camps.includes(this.camp.id)) return 1;
      return this.tallySigned ? 2 : 4;
    },
    cmdCost(cmd) {
      const m = this.campMul(cmd);
      const c = {};
      for (const k in cmd.cost) c[k] = Math.round(cmd.cost[k] * (k === 'ticket' ? m : 1));
      if (cmd.id === 'cannon') c.ticket = Math.round(c.ticket * (this.mods.fireCost || 1));
      if (cmd.id === 'crossbow') c.ticket = Math.round(c.ticket * (this.mods.fireCost || 1));
      return c;
    },
    canAfford(cmd) {
      const c = this.cmdCost(cmd);
      if (c.ticket && this.ticket < c.ticket) return false;
      if (c.merit && this.merit < c.merit) return false;
      if (c.mana && this.mana < c.mana) return false;
      return true;
    },
    pay(cmd) {
      const c = this.cmdCost(cmd);
      if (c.ticket) this.ticket -= c.ticket;
      if (c.merit) this.merit -= c.merit;
      if (c.mana) this.mana -= c.mana;
      this.stats.spent += (c.ticket || 0);
    },
    gain(ticket, merit) {
      if (ticket) this.ticket += Math.round(ticket * (this.mods.loot || 1));
      if (merit) this.merit += merit;
    },

    /* ---------------- 波次 ---------------- */
    waves() { return this.mode === 'tutorial' ? D.TUTORIAL_WAVES : D.buildWaves(); },

    startWave() {
      const waves = this.waves();
      if (this.waveIndex >= waves.length) return;
      const w = waves[this.waveIndex];
      this.waveIndex++;
      this.waveActive = true;
      this.waveQueue = [];
      w.list.forEach((type, i) => this.waveQueue.push({ type, delay: i * (w.gap || 0.6) }));
      this.spawnAcc = 0;
      H.Audio.play('wave');
      const boss = w.list.includes('ape');
      H.UI.banner(`第 ${String(w.n).padStart(2, '0')} 潮`, boss ? '妖 王 压 境' : '兽 群 来 袭');
      if (this.tut) this.tutWaveStart = true;
      H.UI.forecast();
    },

    nextWaveInfo() {
      const waves = this.waves();
      const w = waves[this.waveIndex];
      if (!w) return null;
      const count = {};
      w.list.forEach(t => count[t] = (count[t] || 0) + 1);
      return { n: w.n, count };
    },

    spawnEnemy(type, sx) {
      const t = D.ENEMY_TYPES[type];
      const cx = sx != null ? sx : D.SPAWNS[(Math.random() * D.SPAWNS.length) | 0];
      const e = {
        type, x: cx * T + T / 2 + (Math.random() * 20 - 10), y: -20 - Math.random() * 40,
        hp: Math.round(t.hp * (1 + Math.max(0, this.waveIndex - 1) * 0.075)),
        maxHp: Math.round(t.hp * (1 + Math.max(0, this.waveIndex - 1) * 0.075)), spd: t.spd, dmg: t.dmg, atkInt: t.atkInt, armor: t.armor || 0,
        cd: 0, stun: 0, slowT: 0, slowMul: 1, shredT: 0, shred: 0, burnT: 0, burnDmg: 0,
        state: 'walk', target: null, flash: 0, wob: Math.random() * 6.28, size: t.size || 1,
        flying: !!t.flyer, ranged: t.ranged || 0, hitWall: null, hpBarT: 0
      };
      this.enemies.push(e);
      return e;
    },

    /* ---------------- 主循环 ---------------- */
    update(rawDt) {
      if (!this.running || this.paused || this.over) return;
      let dt = Math.min(rawDt, 0.05) * this.speed;
      this.time += dt;
      // 资源
      this.mana = Math.min(this.manaMax, this.mana + this.manaRegen * dt);
      if (this.steleRegen && this.stele.hp > 0 && this.stele.hp < this.stele.max) {
        this.stele.hp = Math.min(this.stele.max, this.stele.hp + this.steleRegen * dt);
      }
      // 冷却
      for (const k in this.cd) { this.cd[k] = Math.max(0, this.cd[k] - dt); if (this.cd[k] <= 0) delete this.cd[k]; }

      // 波次调度
      if (!this.waveActive) {
        this.waveTimer -= dt;
        if (this.waveTimer <= 0) {
          if (this.waveIndex < this.waves().length) this.startWave();
        }
      } else {
        this.spawnAcc += dt;
        while (this.waveQueue.length) {
          const q = this.waveQueue[0];
          if (this.spawnAcc >= q.delay) {
            this.spawnEnemy(q.type);
            this.waveQueue.shift();
          } else break;
        }
        if (!this.waveQueue.length && !this.enemies.length) this.finishWave();
      }

      this.updateUnits(dt);
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updateZones(dt);
      this.updateTraps(dt);
      this.updateParticles(dt);
      this.updateCorpses(dt);

      // 血量
      if (this.stele.hp <= 0 && !this.over) this.gameOver(false);
      if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 3);
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3);

      // 教程目标
      if (this.tut) this.checkTutorial();
    },

    finishWave() {
      this.waveActive = false;
      const bonus = 18 + this.waveIndex * 4;
      this.gain(bonus, 3);
      this.score += 60 * this.waveIndex;
      this.floatText(800, 300, `第 ${this.waveIndex} 潮 · 退敌 +${bonus} 营票`, '#ffd98f', 26);
      this.waveTimer = this.mode === 'tutorial' ? 6 : 9;
      if (this.tut) this.tut.steps.find(s => s.id === 'waves').count = this.waveIndex;
      if (this.waveIndex >= this.waves().length && !this.enemies.length) {
        setTimeout(() => { if (!this.over) this.gameOver(true); }, 900);
      }
      H.UI.forecast();
    },

    gameOver(win) {
      if (this.over) return;
      this.over = true; this.running = false;
      H.Audio.play(win ? 'win' : 'lose');
      H.UI.result(win);
    },

    /* ---------------- 单位 ---------------- */
    addUnit(type, cx, cy) {
      const t = D.UNIT_TYPES[type];
      const u = {
        id: 'u' + (this.ts++), type, tier: 0, x: cx * T + T / 2, y: cy * T + T / 2,
        cx, cy, hp: 0, maxHp: 0, atk: 0, range: 0, rate: t.rate, cd: 0,
        exp: 0, weapon: null, armor: null, facing: 1, flash: 0, swing: 0, lastHurt: 0,
        blockedBy: 0, faces: 0, animT: Math.random() * 3
      };
      this.recalc(u);
      u.hp = u.maxHp;
      this.units.push(u);
      M.setObj(cx, cy, { kind: 'unit', unit: u, blocks: false });
      return u;
    },

    recalc(u) {
      const t = D.UNIT_TYPES[u.type], tier = t.tiers[u.tier];
      let maxHp = t.hp * tier.hp, atk = t.atk * tier.atk, range = t.range + tier.range;
      let armorVal = 0, dodge = 0, splash = 0, blockAdd = 0;
      if (u.weapon) { const w = D.WEAPONS.find(w => w.id === u.weapon); if (w) { atk += w.atk || 0; range += w.range || 0; splash += w.splash || 0; } }
      if (u.armor) { const a = D.ARMORS.find(a => a.id === u.armor); if (a) { maxHp += a.hp || 0; armorVal += a.armor || 0; dodge += a.dodge || 0; blockAdd += a.blockAdd || 0; } }
      if (u.type === 'archer') range += this.mods.bowRange || 0;
      const ratio = u.maxHp ? u.hp / u.maxHp : 1;
      u.maxHp = Math.round(maxHp); u.atk = atk; u.range = range;
      u.armorVal = armorVal; u.dodge = dodge; u.splash = splash;
      u.block = Math.min(0.6, (this.mods.block || 0) + blockAdd * 0.18);
      u.hp = Math.min(u.maxHp, Math.round(u.maxHp * ratio));
      if (!u.maxHp) u.hp = u.maxHp;
    },

    unitStats(u) {
      const t = D.UNIT_TYPES[u.type], tier = t.tiers[u.tier];
      return {
        name: tier.name, sub: tier.sub, img: tier.img,
        hp: u.hp, maxHp: u.maxHp, atk: u.atk, range: u.range, rate: u.rate,
        armorVal: u.armorVal, dodge: u.dodge, block: u.block,
        exp: u.exp, next: t.expAt[u.tier + 1] != null ? t.expAt[u.tier + 1] : null,
        tier: u.tier, maxTier: t.tiers.length - 1
      };
    },

    upgradeUnit(u) {
      const t = D.UNIT_TYPES[u.type];
      if (u.tier >= t.tiers.length - 1) return false;
      const cost = [60, 110, 180][u.tier] || 60;
      if (this.merit < cost) { H.UI.toast('功勋不足', 'bad'); return false; }
      this.merit -= cost;
      u.tier++;
      this.recalc(u);
      u.hp = u.maxHp;
      this.floatText(u.x, u.y - 40, '破境 · ' + t.tiers[u.tier].name, '#f5c242', 18);
      H.Audio.play('level');
      this.burst(u.x, u.y, '#f5c242', 22, 2.4);
      H.UI.drawer();
      return true;
    },

    buyItem(u, kind, id) {
      const list = kind === 'weapon' ? D.WEAPONS : D.ARMORS;
      const item = list.find(i => i.id === id);
      if (!item) return;
      const slot = kind === 'weapon' ? 'weapon' : 'armor';
      if (u[slot] === id) {
        // 卸下，三成折回
        u[slot] = null; this.ticket += Math.round(item.cost * 0.3);
        this.recalc(u); H.UI.drawer(); H.UI.toast(`卸下 ${item.name} · 折回 ${Math.round(item.cost * 0.3)} 营票`, 'good');
        return;
      }
      if (this.ticket < item.cost) { H.UI.toast('营票不足', 'bad'); return; }
      this.ticket -= item.cost;
      u[slot] = id;
      this.recalc(u);
      u.hp = Math.min(u.hp + (item.hp || 0), u.maxHp);
      H.UI.drawer(); H.Audio.play('coin');
      this.floatText(u.x, u.y - 36, '配装 · ' + item.name, '#8ef3e6', 15);
    },

    sellUnit(u) {
      const refund = Math.round(D.UNIT_TYPES[u.type].cost * 0.3) + (u.weapon ? 0 : 0);
      this.ticket += refund;
      M.clearObj(u.cx, u.cy);
      this.units = this.units.filter(x => x !== u);
      if (this.selected === u) { this.selected = null; H.UI.drawer(); }
      H.UI.toast(`遣散老卒 · 回收 ${refund} 营票`, 'good');
    },

    findUnitAt(px, py) {
      let best = null, bd = 1e9;
      for (const u of this.units) {
        const d = Math.hypot(u.x - px, u.y - py);
        if (d < Math.max(28, 26 * 1) && d < bd) { bd = d; best = u; }
      }
      return best;
    },

    burst(x, y, color, n, spd) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = (0.3 + Math.random()) * (spd || 2) * 40;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0.5 + Math.random() * 0.5, max: 1, color, size: 1 + Math.random() * 2, grav: 120 });
      }
    },

    floatText(x, y, text, color, size) {
      this.floats.push({ x, y, text, color: color || '#fff', size: size || 14, life: 1.1, max: 1.1, vy: -34 });
    },

    /* ---------------- 单位更新 ---------------- */
    updateUnits(dt) {
      for (const u of this.units) {
        u.cd = Math.max(0, u.cd - dt);
        u.idleT = (u.lastHurtT && this.time - u.lastHurtT > 4) ? 1 : 0;
        if (u.idleT && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + 3 * dt);
        if (u.flash > 0) u.flash -= dt;
        if (u.swing > 0) u.swing -= dt;
        u.animT += dt;
        u.faces = this.countFaces(u);
        const t = D.UNIT_TYPES[u.type];
        const rng = u.range * T;
        // 选目标：射程内、最靠近古碑者优先
        let target = null, bestD = 1e9;
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - u.x, e.y - u.y);
          if (d > rng) continue;
          if (e.flying && !t.antiAir) continue;
          const ed = M.distAt(M.cx(e.x), M.cy(e.y));
          const score = d + (isFinite(ed) ? 0 : 400);
          if (score < bestD) { bestD = score; target = e; }
        }
        u.target = target;
        if (target && u.cd <= 0) {
          u.cd = 1 / u.rate;
          u.facing = target.x >= u.x ? 1 : -1;
          u.swing = 0.22;
          if (u.type === 'archer' || u.type === 'crossbow') {
            this.shoot(u, target);
          } else if (u.type === 'cannon') {
            this.shoot(u, target, true);
          } else {
            this.hitEnemy(target, this.rollAtk(u, target), u);
            this.effects.push({ kind: 'slash', x: (u.x + target.x) / 2, y: (u.y + target.y) / 2, life: 0.18, max: 0.18, a: Math.atan2(target.y - u.y, target.x - u.x) });
            H.Audio.play('hit');
          }
        }
      }
    },

    rollAtk(u, e) {
      let dmg = u.atk * (0.9 + Math.random() * 0.2);
      const t = D.UNIT_TYPES[u.type];
      if (e.flying) {
        if (t.antiAirMul) dmg *= t.antiAirMul;
        dmg *= this.mods.airDmg || 1;
      }
      // 铁血营残血狂暴
      if (this.camp.id === 'tiexue' && u.hp / u.maxHp < 0.35) dmg *= this.mods.rage || 1.35;
      return dmg;
    },

    shoot(u, target, splash) {
      const t = D.UNIT_TYPES[u.type];
      this.projectiles.push({
        x: u.x, y: u.y - 18, target, spd: u.type === 'cannon' ? 420 : 620,
        dmg: this.rollAtk(u, target), from: u, splash: splash ? (t.splash || 1) : 0,
        kind: u.type === 'crossbow' ? 'bolt' : u.type === 'cannon' ? 'fire' : 'arrow',
        life: 2
      });
      H.Audio.play('arrow');
    },

    countFaces(u) {
      const q = [false, false, false, false];
      for (const e of this.enemies) {
        if (e.flying) continue;
        const dx = e.x - u.x, dy = e.y - u.y;
        if (Math.hypot(dx, dy) > 78) continue;
        const i = (dy < 0 ? 0 : 2) + (dx < 0 ? 0 : 1);
        q[i] = true;
      }
      u.faceQ = q;
      return Math.max(1, q.filter(Boolean).length);
    },

    faceMul(n) { return n <= 1 ? 0.75 : n === 2 ? 1.25 : n === 3 ? 2.2 : 3.2; },

    hitEnemy(e, dmg, fromUnit, silent) {
      if (e.dead) return;
      const armor = Math.max(0, e.armor - (e.shred || 0));
      const real = dmg * (1 - armor);
      e.hp -= real;
      e.flash = 0.12;
      e.hpBarT = 2.2;
      if (!silent && Math.random() < 0.55) this.floatText(e.x + (Math.random() * 16 - 8), e.y - 26, Math.round(real), '#ffe0a0', 12);
      if (fromUnit) {
        fromUnit.exp += Math.min(16, real * 0.2);
        this.checkLevel(fromUnit);
      }
      if (e.hp <= 0) this.killEnemy(e);
    },

    killEnemy(e) {
      if (e.dead) return;
      e.dead = true;
      const t = D.ENEMY_TYPES[e.type];
      this.stats.kills++;
      this.gain(t.bounty, t.merit);
      this.score += 20 + t.merit * 8;
      this.corpses.push({ x: e.x, y: e.y, t: 7, type: e.type, size: e.size });
      if (this.corpses.length > 18) this.corpses.shift();
      this.burst(e.x, e.y, '#a33', 14, 2);
      this.floatText(e.x, e.y - 34, `+${t.bounty}`, '#f5c242', 13);
      this.enemies = this.enemies.filter(x => x !== e);
      if (e.type === 'ape') { this.screenShake = 1; H.Audio.play('boom'); }
      H.Audio.play('coin');
    },

    checkLevel(u) {
      const t = D.UNIT_TYPES[u.type];
      const next = t.expAt[u.tier + 1];
      if (next == null) return;
      if (u.exp >= next && (this.autoBreak || false)) {
        u.exp -= next;
        u.tier++;
        this.recalc(u);
        const heal = u.maxHp * 0.35;
        u.hp = Math.min(u.maxHp, u.hp + heal);
        this.floatText(u.x, u.y - 46, '自动淬骨 · ' + t.tiers[u.tier].name, '#f5c242', 17);
        H.Audio.play('level');
        this.burst(u.x, u.y - 10, '#f5c242', 26, 2.2);
        if (this.selected === u) H.UI.drawer();
      }
    },

    /* ---------------- 妖兽更新 ---------------- */
    updateEnemies(dt) {
      const steleC = { x: 20 * T, y: 14.9 * T };
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const t = D.ENEMY_TYPES[e.type];
        e.cd = Math.max(0, e.cd - dt);
        e.flash = Math.max(0, e.flash - dt);
        e.hpBarT = Math.max(0, e.hpBarT - dt);
        e.wob += dt * 8;
        if (e.stun > 0) { e.stun -= dt; continue; }
        if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowMul = 1; }
        if (e.shredT > 0) { e.shredT -= dt; if (e.shredT <= 0) e.shred = 0; }
        if (e.burnT > 0) {
          e.burnT -= dt;
          e.hp -= e.burnDmg * dt;
          if (Math.random() < dt * 8) this.particles.push({ x: e.x + Math.random() * 12 - 6, y: e.y - 10, vx: 0, vy: -30, life: 0.4, max: 0.4, color: '#ff8a3c', size: 1.5, grav: 0 });
          if (e.hp <= 0) { this.killEnemy(e); continue; }
        }

        // 目标：身边的我方单位
        let target = null, td = 1e9;
        for (const u of this.units) {
          const d = Math.hypot(u.x - e.x, u.y - e.y);
          const rr = (t.ranged || 1.5) * T;
          if (d < rr && d < td) { td = d; target = u; }
        }
        // 兵阻路：我方单位站在它当前或下一格上，就必须停下接战
        if (!e.flying) {
          const curCell = M.cell(M.cx(e.x), M.cy(e.y));
          const nb0 = M.bestNeighbor(M.cx(e.x), M.cy(e.y));
          const nbCell = nb0 ? M.cell(nb0[0], nb0[1]) : null;
          const blocker = (curCell && curCell.obj && curCell.obj.kind === 'unit' && curCell.obj.unit)
            ? curCell.obj.unit
            : (nbCell && nbCell.obj && nbCell.obj.kind === 'unit' && nbCell.obj.unit) ? nbCell.obj.unit : null;
          if (blocker && Math.hypot(blocker.x - e.x, blocker.y - e.y) < 1.9 * T) target = blocker;
        }
        // 近身吸引：身边有我方单位就扑上去，不让它轻易穿过防线
        if (!target && !e.flying) {
          let bestU = null, bestD = 1.5 * T;
          for (const u of this.units) {
            const d = Math.hypot(u.x - e.x, u.y - e.y);
            if (d < bestD) { bestD = d; bestU = u; }
          }
          if (bestU) target = bestU;
        }
        const ds = Math.hypot(steleC.x - e.x, steleC.y - e.y);
        if (ds < 2.4 * T) {
          // 啃古碑：啃满 6 息会被碑中灵泉吞掉，避免卡在碑前无限拖潮
          e.steleT = (e.steleT || 0) + dt;
          if (e.steleT > 6) {
            this.burst(e.x, e.y, '#38e8d8', 16, 1.8);
            this.effects.push({ kind: 'ring', x: 20 * T, y: 14.6 * T, r: 70, life: 0.5, max: 0.5, color: '#38e8d8' });
            this.enemies = this.enemies.filter(x => x !== e);
            continue;
          }
          if (e.cd <= 0) {
            e.cd = e.atkInt;
            if (this.time < this.stele.shieldUntil) {
              this.effects.push({ kind: 'ring', x: 20 * T, y: 14 * T, r: 1.5 * T, life: 0.5, max: 0.5, color: '#f5c242' });
            } else {
              const sdmg = t.stele || Math.round(e.dmg * 0.4);
              this.stele.hp = Math.max(0, this.stele.hp - sdmg);
              this.flash = 0.6;
              this.screenShake = 0.5;
              this.floatText(20 * T + (Math.random() * 40 - 20), 13.6 * T, '-' + sdmg, '#ff8a7a', 16);
              H.Audio.play('hit');
            }
          }
          continue;
        }

        let moved = false;
        if (e.y < 12 && !e.flying) {
          e.x += (e.x - (M.cx(e.x) * T + 25)) * 0;
          e.y += e.spd * e.slowMul * dt;
          continue;
        }
        const targetDist = target ? Math.hypot(target.x - e.x, target.y - e.y) : 1e9;
        if (target && targetDist <= (t.ranged || 1.5) * T) {
          // 打单位
          e.facing = target.x >= e.x ? 1 : -1;
          // 围攻时彼此让开一点，不要叠成一只
          for (const o of this.enemies) {
            if (o === e) continue;
            const ox = e.x - o.x, oy = e.y - o.y, d2 = ox * ox + oy * oy;
            if (d2 < 900 && d2 > 1) {
              const dd = Math.sqrt(d2);
              const nx = e.x + ox / dd * 26 * dt, ny = e.y + oy / dd * 26 * dt;
              if (M.isPassable(M.cx(nx), M.cy(ny))) { e.x = nx; e.y = ny; }
            }
          }
          if (e.cd <= 0) {
            e.cd = e.atkInt;
            if (t.ranged) {
              this.projectiles.push({ x: e.x, y: e.y - 14, target, spd: 340, dmg: e.dmg, fromEnemy: true, kind: 'poison', life: 2, e });
            } else {
              this.damageUnit(target, e.dmg * this.faceMul(this.countFaces(target)));
              this.effects.push({ kind: 'slash', x: (e.x + target.x) / 2, y: (e.y + target.y) / 2, life: 0.2, max: 0.2, a: Math.random() * 6.28 });
            }
          }
          continue;
        }

        // 移动
        let tx, ty;
        if (e.flying) { tx = steleC.x; ty = steleC.y; }
        else {
          const cx = M.cx(e.x), cy = M.cy(e.y);
          const d0 = M.distAt(cx, cy);
          if (!isFinite(d0)) {
            // 无路：啃墙
            const w = e.hitWall && !e.hitWall.destroyed ? e.hitWall : M.nearestWall(e.x, e.y);
            e.hitWall = w;
            if (w) {
              const d = Math.hypot(w.x - e.x, w.y - e.y);
              if (d < 62) {
                if (e.cd <= 0) {
                  e.cd = e.atkInt * 1.3;
                  w.hp -= e.dmg * 1.8;
                  this.effects.push({ kind: 'slash', x: w.x, y: w.y, life: 0.2, max: 0.2, a: Math.random() * 6.28 });
                  this.floatText(w.x, w.y - 20, '-' + Math.round(e.dmg * 1.8), '#ffb3a3', 12);
                  if (w.hp <= 0) this.destroyWall(w);
                }
                continue;
              }
              tx = w.x; ty = w.y;
            } else { tx = steleC.x; ty = steleC.y; }
          } else if (target) {
            tx = target.x; ty = target.y;
          } else {
            const nb = M.bestNeighbor(cx, cy);
            if (nb) { const c = M.center(nb[0], nb[1]); tx = c.x; ty = c.y; }
            else { tx = steleC.x; ty = steleC.y; }
          }
        }
        let dx = tx - e.x, dy = ty - e.y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len; dy /= len;
        const spd = e.spd * e.slowMul;
        // 轻微分离
        let sx = 0, sy = 0;
        for (const o of this.enemies) {
          if (o === e) continue;
          const ox = e.x - o.x, oy = e.y - o.y;
          const d2 = ox * ox + oy * oy;
          if (d2 < 900 && d2 > 1) { const dd = Math.sqrt(d2); sx += ox / dd * 9; sy += oy / dd * 9; }
        }
        let nx = e.x + (dx * spd + sx) * dt;
        let ny = e.y + (dy * spd + sy) * dt;
        // 地面单位不得穿墙（分离力会把人挤进墙里）
        if (!e.flying && ds > 2.6 * T) {
          if (!M.isPassable(M.cx(nx), M.cy(ny))) {
            if (M.isPassable(M.cx(nx), M.cy(e.y))) ny = e.y;
            else if (M.isPassable(M.cx(e.x), M.cy(ny))) nx = e.x;
            else { nx = e.x; ny = e.y; }
          }
        }
        e.x = nx; e.y = ny;
        if (dx !== 0) e.facing = dx > 0 ? 1 : -1;
      }
    },

    damageUnit(u, dmg) {
      if (u.dead) return;
      if (Math.random() < (u.dodge || 0)) {
        this.floatText(u.x, u.y - 40, '闪避', '#8ef3e6', 12);
        return;
      }
      const block = u.block || 0;
      const real = dmg * (1 - block) * (1 - (u.armorVal || 0));
      u.hp -= real;
      u.flash = 0.16;
      u.lastHurtT = this.time;
      u.exp += real * 0.22;
      this.checkLevel(u);
      this.floatText(u.x + (Math.random() * 14 - 7), u.y - 34, '-' + Math.round(real), '#ff9a8a', 12);
      if (u.hp <= 0) {
        u.dead = true;
        M.clearObj(u.cx, u.cy);
        this.units = this.units.filter(x => x !== u);
        if (this.selected === u) { this.selected = null; H.UI.drawer(); }
        this.corpses.push({ x: u.x, y: u.y, t: 6, ally: true });
        this.burst(u.x, u.y, '#8c6d46', 12, 1.6);
        if (this.mods.autoScrap && (u.weapon || u.armor)) {
          const ref = 0;
          this.ticket += 8;
          this.floatText(u.x, u.y - 20, '拾镞引铁 · +8 营票', '#f5c242', 12);
        }
        H.UI.toast('老卒阵亡', 'bad');
      }
    },

    destroyWall(w) {
      if (w.destroyed) return;
      w.destroyed = true;
      M.clearObj(w.cx, w.cy);
      this.burst(w.cx * T + 25, w.cy * T + 25, '#8c6d46', 18, 2);
      this.floatText(w.cx * T + 25, w.cy * T + 10, '墙塌', '#ffb3a3', 14);
      H.Audio.play('build');
      if (M.isFullyBlocked()) this.toastTip('通路已断，兽群开始暴走啃墙。', 'warn');
    },

    /* ---------------- 弹道 / 区域 / 陷阱 ---------------- */
    updateProjectiles(dt) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;
        const tgt = p.fromEnemy ? p.target : p.target;
        if (!tgt || tgt.dead || p.life <= 0) { this.projectiles.splice(i, 1); continue; }
        const dx = tgt.x - p.x, dy = tgt.y - 16 - p.y;
        const d = Math.hypot(dx, dy);
        const step = p.spd * dt;
        if (d <= step + 10) {
          if (p.fromEnemy) {
            if (p.target && !p.target.dead) this.damageUnit(p.target, p.dmg * 0.9);
            this.burst(p.x, p.y, '#7fd14a', 6, 1.4);
          } else if (p.splash) {
            this.explode(p.x, p.y, p.splash * T, p.dmg, p.from);
          } else {
            this.hitEnemy(tgt, p.dmg, p.from);
          }
          this.projectiles.splice(i, 1);
          continue;
        }
        p.x += dx / d * step;
        p.y += dy / d * step;
        p.ang = Math.atan2(dy, dx);
      }
    },

    explode(x, y, radius, dmg, from) {
      this.effects.push({ kind: 'boom', x, y, r: radius, life: 0.42, max: 0.42 });
      this.screenShake = Math.max(this.screenShake, 0.35);
      H.Audio.play('boom');
      for (const e of [...this.enemies]) {
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < radius) this.hitEnemy(e, dmg * (1 - d / radius * 0.45), from);
      }
      this.burst(x, y, '#ff9a3c', 18, 2.6);
    },

    updateZones(dt) {
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i];
        z.life -= dt;
        if (z.life <= 0) { this.zones.splice(i, 1); continue; }
        if (z.kind === 'mist') {
          for (const u of this.units) {
            if (Math.hypot(u.x - z.x, u.y - z.y) < z.r) {
              u.hp = Math.min(u.maxHp, u.hp + 22 * dt);
              u.exp += 5 * dt;
              this.checkLevel(u);
            }
          }
          if (Math.random() < dt * 14) this.particles.push({ x: z.x + (Math.random() - .5) * z.r * 2, y: z.y + (Math.random() - .5) * z.r, vx: 0, vy: -18, life: 0.9, max: 0.9, color: '#7ef3c8', size: 2, grav: 0 });
        }
        if (z.kind === 'poison') {
          for (const e of this.enemies) if (Math.hypot(e.x - z.x, e.y - z.y) < z.r) e.hp -= 6 * dt;
        }
      }
    },

    updateTraps(dt) {
      for (let i = this.traps.length - 1; i >= 0; i--) {
        const tr = this.traps[i];
        tr.life -= dt;
        if (tr.life <= 0) { this.traps.splice(i, 1); continue; }
        tr.cd -= dt;
        for (const e of this.enemies) {
          if (e.flying) continue;
          if (Math.hypot(e.x - tr.x, e.y - tr.y) < 42) {
            e.slowT = Math.max(e.slowT, 1.2); e.slowMul = 0.55;
            e.burnT = Math.max(e.burnT, 1.2); e.burnDmg = 5;
            if (tr.cd <= 0) { tr.cd = 1; this.hitEnemy(e, 6, null, true); }
          }
        }
      }
    },

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += (p.grav || 0) * dt;
        p.vx *= 0.98;
      }
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const f = this.floats[i];
        f.life -= dt; f.y += f.vy * dt; f.vy *= 0.94;
        if (f.life <= 0) this.floats.splice(i, 1);
      }
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const e = this.effects[i];
        e.life -= dt;
        if (e.life <= 0) this.effects.splice(i, 1);
      }
    },

    updateCorpses(dt) {
      for (let i = this.corpses.length - 1; i >= 0; i--) {
        const c = this.corpses[i];
        c.t -= dt;
        if (c.t <= 0) this.corpses.splice(i, 1);
      }
    },

    /* ---------------- 指令执行 ---------------- */
    selectCmd(id) {
      const cmd = D.CMDS.find(c => c.id === id);
      if (!cmd) return;
      if (!this.canAfford(cmd)) {
        H.Audio.play('error');
        const c = this.cmdCost(cmd);
        H.UI.toast(c.merit ? '功勋不足' : c.mana ? '灵力不足' : '营票不足', 'bad');
        return;
      }
      if (this.cd[id] > 0) { H.Audio.play('error'); return; }
      if (cmd.charges && cmd.id === 'shield' && this.shieldCharges <= 0) { H.UI.toast('灵石大罩已用尽', 'bad'); return; }
      if (cmd.id === 'tally' && this.tallySigned) { H.UI.toast('虎符已勘合', 'bad'); return; }
      this.selectedCmd = (this.selectedCmd && this.selectedCmd.id === id) ? null : cmd;
      this.selected = null;
      H.UI.drawer();
      H.Audio.play('select');
      H.UI.pad();
    },

    cancel() {
      this.selectedCmd = null;
      this.selected = null;
      H.UI.pad(); H.UI.drawer();
    },

    mouseWorld(px, py) {
      this.mouse.x = px; this.mouse.y = py;
      this.hoverCell = { x: M.cx(px), y: M.cy(py) };
    },

    /* 点击战场 */
    click(px, py, button) {
      if (button === 2) { this.cancel(); return; }
      const cmd = this.selectedCmd;
      if (cmd) { this.castAt(cmd, px, py); return; }
      const u = this.findUnitAt(px, py);
      if (u) {
        this.selected = u;
        H.UI.drawer(); H.Audio.play('select');
      } else {
        // 点建筑：石闸开关
        const c = M.at(px, py);
        if (c && c.obj && c.obj.kind === 'gate') {
          this.toggleGate(c.obj);
        } else if (this.selected) {
          this.selected = null; H.UI.drawer();
        }
      }
    },

    castAt(cmd, px, py) {
      const cx = M.cx(px), cy = M.cy(py);
      // 不管手上拿着什么，点到石闸就是开关它
      const tgt = M.at(px, py);
      if (tgt && tgt.obj && tgt.obj.kind === 'gate') {
        this.toggleGate(tgt.obj);
        this.selectedCmd = null; H.UI.pad();
        return;
      }
      if (cmd.type === 'build') {
        if (!this.canAfford(cmd)) { H.UI.toast('资源不足', 'bad'); H.Audio.play('error'); return; }
        if (!M.canBuild(cx, cy)) { H.UI.toast('此地不可落子', 'bad'); H.Audio.play('error'); return; }
        if (cmd.build === 'wall') {
          if (this.cd['wall'] > 0) return;
          if (!this.canAfford(cmd)) { H.UI.toast('灵力不足，稍待回气', 'bad'); H.Audio.play('error'); return; }
          this.pay(cmd);
          const hp = 110 * (this.mods.buildHp || 1);
          const w = { kind: 'wall', cx, cy, x: cx * T + 25, y: cy * T + 25, hp, maxHp: hp, blocks: true, cost: this.cmdCost(cmd), refund: Math.round(cmd.cost.mana * 0) };
          M.setObj(cx, cy, w);
          this.cd['wall'] = cmd.cd;
          this.stats.built++;
          this.effects.push({ kind: 'ring', x: w.x, y: w.y, r: 26, life: 0.4, max: 0.4, color: '#c9a86d' });
          this.burst(w.x, w.y, '#8c6d46', 8, 1.2);
          H.Audio.play('build');
          if (this.tut) this.tut.steps[0].count++;
          if (M.isFullyBlocked()) this.toastTip('通路已断，兽群将暴走啃墙。留一个活口，才是遛兽的根。', 'warn');
          H.UI.objectives();
        } else if (cmd.build === 'gate') {
          this.pay(cmd); this.stats.built++;
          const g = this.makeGate(cx, cy, true);
          M.setObj(cx, cy, g);
          this.cd['gate'] = cmd.cd;
          H.Audio.play('gate');
          H.UI.pad();
        } else {
          // 单位/塔
          if (this.cd[cmd.build] > 0) return;
          this.pay(cmd); this.stats.built++;
          const u = this.addUnit(cmd.build, cx, cy);
          this.cd[cmd.build] = cmd.cd;
          this.burst(u.x, u.y, '#8ef3e6', 10, 1.4);
          H.Audio.play('build');
          if (this.tut) {
            const mk = this.tut.marks[cmd.build];
            if (mk) {
              const ok = Math.max(Math.abs(cx - mk.cx), Math.abs(cy - mk.cy)) <= 1;
              if (ok) this.tut.steps[cmd.build === 'spear' ? 1 : 2].count++;
              else H.UI.toast(`请募在金色标记处（${mk.cx},${mk.cy}）`, 'bad');
            }
          }
          H.UI.objectives();
        }
        if (!this.canAfford(cmd)) { this.selectedCmd = null; }
        H.UI.pad(); H.UI.res(true);
        return;
      }

      /* 技能类 */
      if (cmd.type === 'self') { this.castSelf(cmd); return; }
      if (cmd.type === 'unit') {
        const u = this.findUnitAt(px, py);
        if (!u) { H.UI.toast('先选一名老卒', 'bad'); return; }
        if (this.merit < 40) { H.UI.toast('功勋不足', 'bad'); return; }
        this.pay(cmd);
        this.cd[cmd.id] = cmd.cd;
        u.exp += 100;
        this.checkLevel(u);
        this.floatText(u.x, u.y - 40, '+100 经验', '#f5c242', 15);
        this.burst(u.x, u.y, '#f5c242', 12, 1.5);
        this.selectedCmd = null; H.UI.pad(); H.UI.drawer();
        return;
      }
      if (cmd.type === 'scrap') {
        const c = M.at(px, py);
        if (c && c.obj && c.obj.kind === 'gate') { this.scrapObj(c.obj); return; }
        if (c && c.obj && c.obj.kind === 'wall') { this.scrapObj(c.obj); return; }
        const u = this.findUnitAt(px, py);
        if (u) { this.sellUnit(u); this.selectedCmd = null; H.UI.pad(); return; }
        H.UI.toast('此处无物可拆', 'bad');
        return;
      }
      if (cmd.type === 'corpse') {
        if (!this.corpses.length) { H.UI.toast('尚无新尸可炸', 'bad'); return; }
        let target = null, bd = 1e9;
        for (const c of this.corpses) { const d = Math.hypot(c.x - px, c.y - py); if (d < bd) { bd = d; target = c; } }
        if (bd > 90) { H.UI.toast('点一处尸骸', 'bad'); return; }
        this.pay(cmd); this.cd[cmd.id] = cmd.cd;
        this.chainExplode(target);
        this.selectedCmd = null; H.UI.pad();
        return;
      }
      if (cmd.type === 'trap') {
        if (!M.canBuild(cx, cy)) { H.UI.toast('此地不可布蒺藜', 'bad'); return; }
        this.pay(cmd); this.cd[cmd.id] = cmd.cd;
        this.traps.push({ x: cx * T + 25, y: cy * T + 25, life: 26, cd: 0, r: 40 });
        this.selectedCmd = null; H.UI.pad();
        return;
      }
      if (cmd.type === 'area') {
        this.pay(cmd); this.cd[cmd.id] = cmd.cd;
        this.areaSkill(cmd, px, py);
        this.selectedCmd = null; H.UI.pad();
        return;
      }
    },

    castSelf(cmd) {
      if (cmd.id === 'shield') {
        if (this.shieldCharges <= 0) { H.UI.toast('大罩已用尽', 'bad'); return; }
        this.pay(cmd); this.shieldCharges--;
        this.stele.shieldUntil = this.time + 8;
        this.cd[cmd.id] = cmd.cd;
        this.effects.push({ kind: 'ring', x: 20 * T, y: 14 * T, r: 150, life: 0.7, max: 0.7, color: '#f5c242' });
        H.Audio.play('level');
        H.UI.toast('灵石固壁大罩 · 8 息', 'good');
      } else if (cmd.id === 'elixir') {
        this.pay(cmd); this.cd[cmd.id] = cmd.cd;
        this.stele.hp = Math.min(this.stele.max, this.stele.hp + 12);
        this.mana = Math.min(this.manaMax, this.mana + this.manaMax * 0.3);
        this.floatText(20 * T, 14 * T - 80, '+12 碑血', '#8ef3e6', 18);
        H.Audio.play('level');
      } else if (cmd.id === 'tally') {
        if (this.tallySigned) { H.UI.toast('虎符已勘合', 'bad'); return; }
        if (this.merit < 400) { H.UI.toast('需 400 功勋', 'bad'); return; }
        this.pay(cmd); this.tallySigned = true;
        H.UI.toast('四营虎符勘合 · 借调降至 ×2', 'good');
        H.Audio.play('level');
      }
      this.selectedCmd = null; H.UI.pad(); H.UI.res(true); H.UI.drawer();
    },

    areaSkill(cmd, px, py) {
      const r = cmd.radius * T;
      this.effects.push({ kind: 'area', x: px, y: py, r, life: 0.5, max: 0.5, color: cmd.id === 'acid' ? '#9be14a' : cmd.id === 'frost' ? '#8ef3ff' : cmd.id === 'sonic' ? '#e0c6ff' : '#c9a86d' });
      if (cmd.id === 'mist') {
        this.zones.push({ kind: 'mist', x: px, y: py, r, life: 5 });
        H.Audio.play('level');
      } else if (cmd.id === 'acid') {
        for (const e of this.enemies) if (Math.hypot(e.x - px, e.y - py) < r) {
          e.shred = 0.35; e.shredT = 6;
          this.hitEnemy(e, 6, null, true);
          this.burst(e.x, e.y - 10, '#9be14a', 6, 1.2);
        }
        H.Audio.play('hit');
      } else if (cmd.id === 'sonic') {
        for (const e of this.enemies) if (Math.hypot(e.x - px, e.y - py) < r) {
          e.stun = 1.6;
          this.burst(e.x, e.y - 16, '#e0c6ff', 8, 1.6);
        }
        H.Audio.play('boom');
      } else if (cmd.id === 'frost') {
        for (const e of this.enemies) if (Math.hypot(e.x - px, e.y - py) < r) {
          e.slowT = 3; e.slowMul = 0.5;
          this.hitEnemy(e, 18, null);
          this.burst(e.x, e.y - 10, '#8ef3ff', 6, 1.4);
        }
        H.Audio.play('hit');
      } else if (cmd.id === 'magnet') {
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - px, e.y - py);
          if (d < r && d > 1) {
            const k = (1 - d / r) * 0.55;
            e.x += (px - e.x) * k;
            e.y += (py - e.y) * k;
            this.burst(e.x, e.y - 10, '#c9a86d', 5, 1.4);
          }
        }
        H.Audio.play('boom');
      }
    },

    chainExplode(corpse) {
      const queue = [corpse];
      const hitList = [];
      let delay = 0;
      while (queue.length && hitList.length < 8) {
        const c = queue.shift();
        if (hitList.includes(c)) continue;
        hitList.push(c);
        const d = delay;
        setTimeout(() => {
          if (!this.running) return;
          this.corpses = this.corpses.filter(x => x !== c);
          this.explode(c.x, c.y, 1.5 * T, 55 + (c.type && D.ENEMY_TYPES[c.type] ? D.ENEMY_TYPES[c.type].hp * 0.22 : 20), null);
        }, d);
        delay += 120;
        for (const o of this.corpses) {
          if (hitList.includes(o)) continue;
          if (Math.hypot(o.x - c.x, o.y - c.y) < 2.2 * T) queue.push(o);
        }
        if (!c.ally) {
          for (const e of this.enemies) {
            const dd = Math.hypot(e.x - c.x, e.y - c.y);
            if (dd < 1.6 * T) {
              e.hp -= (e.maxHp * 0.12);
              if (e.hp <= 0) this.killEnemy(e);
            }
          }
        }
      }
    },

    scrapObj(obj) {
      if (obj.fixed) { H.UI.toast('此墙为古垒本体，不可拆解', 'bad'); return; }
      let refund = 0;
      if (obj.kind === 'wall') refund = 12;
      if (obj.kind === 'gate') refund = 12;
      this.ticket += refund;
      M.clearObj(obj.cx, obj.cy);
      this.burst(obj.x, obj.y, '#8c6d46', 10, 1.4);
      this.floatText(obj.x, obj.y - 16, `+${refund} 营票`, '#f5c242', 13);
      this.selectedCmd = null; H.UI.pad(); H.UI.toast('熔炉回收 · 折回三成', 'good');
    },

    toggleGate(g) {
      if (!g) return;
      g.closed = !g.closed; g.blocks = g.closed;
      M.computeFlow();
      H.Audio.play('gate');
      this.effects.push({ kind: 'ring', x: g.x, y: g.y, r: 34, life: 0.4, max: 0.4, color: g.closed ? '#d93829' : '#38e8d8' });
      this.floatText(g.x, g.y - 30, g.closed ? '闭闸' : '开闸', g.closed ? '#ffb3a3' : '#8ef3e6', 15);
      if (this.tut) this.tut.steps[3].count++;
      H.UI.objectives();
      if (M.isFullyBlocked()) this.toastTip('通路已断，兽群将暴走啃墙。', 'warn');
      else this.toastTip(g.closed ? '闭闸：兽群改走另一侧。' : '开闸：通路恢复，兽群重新寻路。', 'good');
    },

    toastTip(text, kind) {
      H.UI.tip(text, kind);
    },

    /* ---------------- 教学 ---------------- */
    checkTutorial() {
      if (!this.tut) return;
      const st = this.tut.steps;
      if (st[0].count > st[0].need) st[0].count = st[0].need;
      if (st[1].count > 0) st[1].count = 1;
      if (st[2].count > 0) st[2].count = 1;
      if (st[3].count > 0) st[3].count = 1;
      st[4].count = this.waveActive ? Math.max(0, this.waveIndex - 1) : this.waveIndex;
      H.UI.objectives();
      if (st.every(s => s.count >= s.need) && !this.tutDone) {
        this.tutDone = true;
        setTimeout(() => { if (!this.over) this.gameOver(true); }, 600);
      }
    },

    /* ---------------- 交互辅助 ---------------- */
    upgradeCost(u) { return [60, 110, 180][u.tier] || 60; },

    stelePos() { return { x: 20 * T, y: 14 * T }; }
  };

  H.Game = G;
})(window.H = window.H || {});
