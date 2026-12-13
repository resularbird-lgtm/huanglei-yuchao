/* ============================================================
   ui.js — DOM HUD：指令盘、提示卡、军籍抽屉、目标、结算
   ============================================================ */
(function (H) {
  const D = H.DATA, G = H.Game;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const UI = {
    padBuilt: false,
    lastCmd: null,
    tooltipTimer: 0,

    init() {
      this.buildCampGrid();
      this.bind();
      this.show('title');
    },

    show(name) {
      $$('.screen').forEach(s => s.classList.remove('active'));
      $('#screen-' + name).classList.add('active');
    },

    bind() {
      $('#btn-start').onclick = () => { H.Audio.play('click'); this.show('camp'); };
      $('#btn-tutorial').onclick = () => { H.Audio.play('click'); H.Main.begin('tutorial', D.CAMPS[0]); };
      $('#btn-camps').onclick = () => { H.Audio.play('click'); this.show('camp'); };
      $('#btn-camp-back').onclick = () => { H.Audio.play('click'); this.show('title'); };
      $('#btn-drawer-close').onclick = () => { G.selected = null; this.drawer(); };
      $('#btn-auto').onclick = () => {
        G.autoBreak = !G.autoBreak;
        $('#btn-auto').classList.toggle('off', !G.autoBreak);
        $('#btn-auto b').textContent = G.autoBreak ? '开' : '关';
      };
      $('#btn-music').onclick = () => {
        const a = document.getElementById('bgm');
        const on = a.paused;
        if (on) { a.volume = 0.34; a.play().catch(() => {}); } else a.pause();
        $('#btn-music').classList.toggle('off', !on);
        $('#btn-music b').textContent = on ? '开' : '关';
        H.Audio.play('click');
      };
      $('#btn-mute').onclick = () => {
        H.Audio.init();
        H.Audio.setOn(!H.Audio.on);
        $('#btn-mute').classList.toggle('off', !H.Audio.on);
        $('#btn-mute b').textContent = H.Audio.on ? '开' : '关';
      };
      $$('#hud-speed button').forEach(b => b.onclick = () => {
        const s = +b.dataset.speed;
        if (s === 0) { G.paused = !G.paused; this.pause(G.paused); }
        else { G.speed = s; G.paused = false; this.pause(false); }
        $$('#hud-speed button').forEach(x => x.classList.remove('on'));
        if (s !== 0) b.classList.add('on');
        else if (!G.paused) $('#hud-speed button[data-speed="1"]').classList.add('on');
        H.Audio.play('click');
      });
      $('#btn-resume').onclick = () => { G.paused = false; this.pause(false); $$('#hud-speed button').forEach(x => x.classList.remove('on')); $('#hud-speed button[data-speed="1"]').classList.add('on'); };
      $('#btn-quit').onclick = () => { G.running = false; G.paused = false; this.pause(false); this.show('title'); };
      $('#btn-again').onclick = () => { H.Main.begin(G.mode, G.camp); };
      $('#btn-home').onclick = () => { this.show('title'); };

      $('#d-upgrade').onclick = () => { if (G.selected) G.upgradeUnit(G.selected); };
      $('#d-sell').onclick = () => { if (G.selected) G.sellUnit(G.selected); };
      $('#slot-weapon').onclick = () => this.scrollShop('weapon');
      $('#slot-armor').onclick = () => this.scrollShop('armor');
    },

    scrollShop(kind) {
      const el = $(kind === 'weapon' ? '#d-shop' : '#d-shop');
      if (el) el.scrollIntoView({ block: 'nearest' });
    },

    pause(on) {
      $('#pause-overlay').classList.toggle('hidden', !on);
      if (on) {
        const st = $('#pause-stats');
        st.innerHTML = `
          <div>潮次<b>${G.waveIndex}</b></div>
          <div>斩妖<b>${G.stats.kills}</b></div>
          <div>营票<b>${G.ticket}</b></div>
          <div>功勋<b>${G.merit}</b></div>`;
      }
    },

    buildCampGrid() {
      const grid = $('#camp-grid');
      const FIG = { yinzhao: 'u_spear_2', qingling: 'u_archer_3', xuanji: 'u_fire', tiexue: 'u_spear_4' };
      grid.innerHTML = D.CAMPS.map((c, i) => `
        <div class="camp-card ${i === 0 ? 'on' : ''}" data-camp="${c.id}">
          <img class="camp-figure" src="assets/units/${FIG[c.id]}.png" alt="">
          <div class="camp-emblem">${c.sigil}</div>
          <h3>${c.name}</h3>
          <div class="camp-tag">${esc(c.tag)}</div>
          <p>${esc(c.desc)}</p>
          <ul>${c.perks.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
          <div class="camp-pick">
            <span class="camp-price">本营 1× · 借调 ×4</span>
            <button class="pick-btn" data-pick="${c.id}">择 此 营</button>
          </div>
        </div>`).join('');
      grid.querySelectorAll('.camp-card').forEach(card => {
        card.onclick = e => {
          grid.querySelectorAll('.camp-card').forEach(c => c.classList.remove('on'));
          card.classList.add('on');
          H.Audio.play('click');
        };
      });
      grid.querySelectorAll('[data-pick]').forEach(b => {
        b.onclick = e => {
          e.stopPropagation();
          const camp = D.CAMPS.find(c => c.id === b.dataset.pick);
          H.Audio.play('click');
          H.Main.begin('campaign', camp);
        };
      });
    },

    /* ---------------- 指令盘 ---------------- */
    pad() {
      const el = $('#pad');
      el.innerHTML = D.CMDS.map(cmd => {
        const icon = cmd.icon ? `assets/icons/${cmd.icon}.png` : (cmd.unit ? `assets/units/${cmd.unit === 'spear' ? 'u_spear_1' : 'u_archer_1'}.png` : '');
        const cost = G.cmdCost(cmd);
        const costTxt = cost.ticket ? cost.ticket : cost.merit ? cost.merit : cost.mana ? cost.mana : '';
        let badge = '';
        if (cmd.camps && !cmd.camps.includes(G.camp.id)) {
          badge = `<span class="badge">借×${G.tallySigned ? 2 : 4}</span>`;
        } else if (cmd.camps) {
          badge = `<span class="badge own">本营</span>`;
        }
        return `<button class="cmd" data-cmd="${cmd.id}" type="button" title="">
          ${icon ? `<img src="${icon}" alt="">` : ''}
          <span class="hk">${cmd.key}</span>
          ${costTxt !== '' ? `<span class="cost">${costTxt}</span>` : ''}
          ${badge}
          <span class="cd"></span><span class="cd-num"></span>
        </button>`;
      }).join('');
      el.querySelectorAll('.cmd').forEach(b => {
        b.onmouseenter = () => { G.mouse.inside = false; this.showTip(b.dataset.cmd, b); };
        b.onmouseleave = () => this.hideTip();
        b.onclick = () => { G.selectCmd(b.dataset.cmd); H.Audio.play('click'); };
      });
      this.updatePad();
    },

    updatePad() {
      const el = $('#pad');
      if (!el.children.length) return;
      el.querySelectorAll('.cmd').forEach(b => {
        const cmd = D.CMDS.find(c => c.id === b.dataset.cmd);
        if (!cmd) return;
        const afford = G.canAfford(cmd);
        const cd = G.cd[cmd.id] || 0;
        b.classList.toggle('disabled', !afford);
        b.classList.toggle('active', G.selectedCmd && G.selectedCmd.id === cmd.id);
        const cdEl = b.querySelector('.cd');
        const numEl = b.querySelector('.cd-num');
        if (cd > 0) {
          const frac = Math.min(1, cd / Math.max(0.8, (cmd.cd || 1)));
          cdEl.style.setProperty('--cd', `${frac}turn`);
          cdEl.style.opacity = 1;
          numEl.textContent = cd > 1 ? Math.ceil(cd) : cd.toFixed(1);
          numEl.classList.add('on');
        } else {
          cdEl.style.opacity = 0;
          numEl.classList.remove('on');
        }
      });
    },

    showTip(id, anchor) {
      const cmd = D.CMDS.find(c => c.id === id);
      if (!cmd) return;
      const cost = G.cmdCost(cmd);
      const tip = $('#tooltip');
      const icon = cmd.icon ? `assets/icons/${cmd.icon}.png` : (cmd.unit ? `assets/units/${cmd.unit === 'spear' ? 'u_spear_1' : 'u_archer_1'}.png` : '');
      let costHtml = '';
      if (cost.ticket) costHtml += `<span><b>${cost.ticket}</b> 营票</span>`;
      if (cost.merit) costHtml += `<span class="red"><b>${cost.merit}</b> 功勋</span>`;
      if (cost.mana) costHtml += `<span class="jade"><b>${cost.mana}</b> 灵力</span>`;
      let warn = '';
      if (cmd.camps && !cmd.camps.includes(G.camp.id)) warn = `跨营借调：原价 ${cmd.cost.ticket || cmd.cost.merit || cmd.cost.mana} × ${G.tallySigned ? 2 : 4}（签虎符可降至 ×2）`;
      tip.innerHTML = `
        <div class="tt-head">${icon ? `<img src="${icon}">` : ''}<h5>${cmd.name}</h5></div>
        <div class="tt-cost">${costHtml}<span style="margin-left:auto">${cmd.key}</span></div>
        <div class="tt-desc">${esc(cmd.desc)}</div>
        ${warn ? `<div class="tt-warn">${esc(warn)}</div>` : ''}
        ${cmd.cd ? `<div class="tt-cd">冷却 ${cmd.cd}s</div>` : ''}
        ${G.cd[cmd.id] ? `<div class="tt-cd">剩余冷却 ${G.cd[cmd.id].toFixed(1)}s</div>` : ''}`;
      tip.classList.remove('hidden');
      const r = anchor.getBoundingClientRect();
      const stage = $('#stage').getBoundingClientRect();
      const scale = stage.width / 1600;
      let left = (r.right - stage.left) / scale + 8;
      let top = (r.top - stage.top) / scale;
      if (left + 280 > 1920) left = (r.left - stage.left) / scale - 282;
      top = Math.max(8, Math.min(1080 - 250, top));
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    },
    hideTip() { $('#tooltip').classList.add('hidden'); },

    /* ---------------- HUD 数值 ---------------- */
    updateHUD() {
      const w = D.buildWaves();
      const waveN = Math.min(G.waveIndex || 1, w.length);
      const shownWave = Math.min(Math.max(1, G.waveActive ? G.waveIndex : G.waveIndex + 1), D.buildWaves().length);
      $('#hud-wave').textContent = String(shownWave).padStart(2, '0');
      $('#hud-ticket').textContent = Math.floor(G.ticket);
      $('#hud-merit').textContent = Math.floor(G.merit);
      $('#hud-mana').textContent = Math.floor(G.mana);
      // 左栏状态卡
      $('#rs-score').textContent = Math.floor(G.score).toLocaleString('en-US');
      $('#rs-mana').textContent = Math.floor(G.mana);
      $('#rs-mana-max').textContent = '/' + G.manaMax;
      $('#rs-regen').textContent = '+' + G.manaRegen + '/s';
      $('#rs-mana-fill').style.width = Math.max(0, Math.min(100, G.mana / G.manaMax * 100)) + '%';
      $('#rs-mana-fill').parentElement.classList.toggle('low', G.mana < G.manaMax * 0.25);
      $('#rs-ticket').textContent = Math.floor(G.ticket);
      $('#rs-merit').textContent = Math.floor(G.merit);
      $('#rs-kills').textContent = G.stats.kills;
      const hp = Math.max(0, G.stele.hp);
      $('#hud-stele-hp').textContent = Math.ceil(hp);
      $('#hud-stele-fill').style.width = (hp / G.stele.max * 100) + '%';
      $('.stele-bar').classList.toggle('danger', hp < 35);
      $('#hud-stele-shield').classList.toggle('on', H.Game.time < G.stele.shieldUntil);
      const tally = $('#hud-tally');
      tally.classList.toggle('on', G.tallySigned);
      tally.querySelector('b').textContent = G.tallySigned ? '已签' : '未签';
      $('#btn-auto').classList.toggle('off', !G.autoBreak);
      $('#btn-auto b').textContent = G.autoBreak ? '开' : '关';
      $('#pad-camp').textContent = G.camp.name;
      // 兵阶
      const cur = $('#hud-wave-next');
      if (cur) {
        const info = G.nextWaveInfo();
        if (info) {
          const parts = Object.entries(info.count).map(([t, n]) => `${D.ENEMY_TYPES[t].name}×${n}`);
          const cdTxt = !G.waveActive && G.waveTimer > 0 ? ` · ${Math.ceil(G.waveTimer)}s` : '';
          cur.textContent = `下潮 ${String(info.n).padStart(2, '0')} · ${parts.join(' · ')}${cdTxt}`;
        } else cur.textContent = G.waveActive ? '兽潮进行中' : '最后一潮已尽';
      }
      this.updatePad();
    },

    res(bump) {
      if (bump) {
        $$('.res-item').forEach(el => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); });
      }
    },

    campCard() {
      const name = document.getElementById('rc-name');
      const list = document.getElementById('rc-perks');
      if (!name || !list) return;
      name.textContent = G.camp.name;
      list.innerHTML = G.camp.perks.map(p => `<li>${esc(p)}</li>`).join('');
    },

    forecast() {
      const info = G.nextWaveInfo();
      const el = $('#drawer-forecast');
      if (!el) return;
      if (!info) { el.innerHTML = '兽潮已尽'; return; }
      const parts = Object.entries(info.count).map(([t, n]) => {
        const e = D.ENEMY_TYPES[t];
        return `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:10px"><b>${n}</b>${e.name}</span>`;
      });
      el.innerHTML = parts.join('');
    },

    /* ---------------- 军籍抽屉 ---------------- */
    drawer() {
      const u = G.selected;
      const wrap = $('#drawer');
      if (!u) { wrap.classList.add('hidden'); return; }
      wrap.classList.remove('hidden');
      const st = G.unitStats(u);
      $('#d-name').textContent = st.name;
      $('#d-sub').textContent = st.sub;
      $('#d-portrait').style.backgroundImage = `url(assets/units/${st.img}.png)`;
      $('#d-portrait').style.backgroundSize = 'contain';
      $('#d-stats').innerHTML = `
        <div class="d-stat"><span>生命</span><b>${Math.ceil(st.hp)}/${st.maxHp}</b></div>
        <div class="d-stat"><span>攻击</span><b>${st.atk.toFixed(1)}</b></div>
        <div class="d-stat"><span>射程</span><b>${st.range.toFixed(2)} 格</b></div>
        <div class="d-stat"><span>攻速</span><b>${st.rate.toFixed(2)}/s</b></div>
        <div class="d-stat"><span>格挡</span><b>${Math.round(st.block * 100)}%</b></div>
        <div class="d-stat"><span>护甲</span><b>${Math.round((st.armorVal || 0) * 100)}%</b></div>
        <div class="d-stat"><span>闪避</span><b>${Math.round((st.dodge || 0) * 100)}%</b></div>
        <div class="d-stat"><span>接敌面</span><b>${u.faces} 面 · ${G.faceMul(u.faces)}×</b></div>`;
      const next = st.next;
      $('#d-exp-num').textContent = next ? `${Math.floor(u.exp)}/${next}` : '圆满';
      $('#d-exp-fill').style.width = next ? Math.min(100, u.exp / next * 100) + '%' : '100%';
      const w = u.weapon ? D.WEAPONS.find(x => x.id === u.weapon) : null;
      const a = u.armor ? D.ARMORS.find(x => x.id === u.armor) : null;
      $('#slot-weapon').innerHTML = `<span class="slot-ico">刃</span><div><b>主武器</b><small>${w ? w.name + ' · 攻+' + (w.atk || 0) + (w.range ? ' 射程+' + w.range : '') : '空槽 · 点击购置'}</small></div>`;
      $('#slot-armor').innerHTML = `<span class="slot-ico">甲</span><div><b>防具</b><small>${a ? a.name + ' · 生命+' + (a.hp || 0) : '空槽 · 点击购置'}</small></div>`;
      const cost = G.upgradeCost(u);
      const maxed = st.tier >= st.maxTier;
      $('#d-upgrade').textContent = maxed ? '已成金丹 · 无阶可升' : `升阶 · ${cost} 功勋`;
      $('#d-upgrade').disabled = maxed || G.merit < cost;
      $('#d-sell').textContent = `遣散 · 回收 ${Math.round(D.UNIT_TYPES[u.type].cost * 0.3)} 营票`;
      const shop = [];
      D.WEAPONS.forEach(it => shop.push(`<div class="shop-item ${u.weapon === it.id ? 'equipped' : ''}" data-kind="weapon" data-id="${it.id}"><span>${it.name} <small class="tier">· ${it.tier}</small></span><b>${it.cost}</b></div>`));
      D.ARMORS.forEach(it => shop.push(`<div class="shop-item ${u.armor === it.id ? 'equipped' : ''}" data-kind="armor" data-id="${it.id}"><span>${it.name} <small class="tier">· ${it.tier}</small></span><b>${it.cost}</b></div>`));
      $('#d-shop').innerHTML = shop.join('');
      $$('#d-shop .shop-item').forEach(el => {
        if (el.classList.contains('equipped')) return;
        el.onclick = () => { G.buyItem(u, el.dataset.kind, el.dataset.id); H.Audio.play('click'); };
      });
    },

    /* ---------------- 教学目标 ---------------- */
    objectives() {
      const el = $('#obj-list');
      if (!el) return;
      const titleEl = document.querySelector('#objective .obj-title');
      if (titleEl) titleEl.textContent = G.mode === 'tutorial' ? '教 学 目 标' : '演 武 目 标';
      const sig = (G.tut ? G.tut.steps.map(s => s.count).join('.') : `${G.waveIndex}.${G.stats.kills}.${G.tallySigned}`);
      if (sig === this._objSig) return;
      this._objSig = sig;
      if (G.mode === 'tutorial' && G.tut) {
        el.innerHTML = G.tut.steps.map((s, i) => {
          const done = s.count >= s.need;
          const now = !done && G.tut.steps.slice(0, i).every(x => x.count >= x.need);
          return `<li class="${done ? 'done' : ''} ${now ? 'now' : ''}"><i></i><span>${s.text}${s.need > 1 ? `（${Math.min(s.count, s.need)}/${s.need}）` : ''}</span></li>`;
        }).join('');
      } else {
        const waves = D.buildWaves().length;
        el.innerHTML = `<li class="${G.waveIndex >= waves ? 'done' : ''}"><i></i><span>守住 ${waves} 潮妖兽</span></li>
          <li class="${G.stats.kills >= 40 ? 'done' : ''}"><i></i><span>斩妖 ${G.stats.kills}/40</span></li>
          <li class="${G.tallySigned ? 'done' : ''}"><i></i><span>签下四营虎符勘合</span></li>
          <li class="${G.waveIndex >= 10 ? 'done' : ''}"><i></i><span>撑过第 10 潮</span></li>`;
      }
    },

    tip(text, kind, holdMs) {
      const sc = $('#tip-scroll');
      $('#tip-text').textContent = text;
      sc.classList.remove('jade', 'warn');
      if (kind === 'good') sc.classList.add('jade');
      if (kind === 'warn') sc.classList.add('warn');
      clearTimeout(this._tipT);
      const restore = this._defaultTip;
      if (restore && holdMs !== 0) {
        this._tipT = setTimeout(() => { this.tip(restore, null, 0); }, holdMs || (kind === 'warn' ? 7000 : 0));
      }
    },
    setDefaultTip(text) { this._defaultTip = text; },

    banner(title, sub) {
      const el = $('#wave-banner');
      if (!el) return;
      el.innerHTML = `${title}<small>${sub || ''}</small>`;
      el.classList.add('on');
      clearTimeout(this._bt);
      this._bt = setTimeout(() => el.classList.remove('on'), 1700);
    },

    toast(text, kind) {
      const t = $('#toast');
      t.textContent = text;
      t.className = 'toast on ' + (kind || '');
      clearTimeout(this._tt);
      this._tt = setTimeout(() => t.className = 'toast ' + (kind || ''), 1800);
    },

    result(win) {
      const r = $('#result-seal');
      r.textContent = win ? '通窍' : '碑碎';
      r.style.background = win ? 'radial-gradient(circle at 40% 30%,#a4341f,#5c1a10 70%)' : 'radial-gradient(circle at 40% 30%,#5a5a5a,#1d1d1d 70%)';
      $('#result-title').textContent = win ? (G.mode === 'tutorial' ? '演武初成' : '古碑矗立') : '碑碎兽入';
      $('#result-desc').textContent = win
        ? (G.mode === 'tutorial' ? '已识筑墙遛兽与拉闸折返之法，可入正赛二十潮。' : '兽潮尽退，十世演武图成。')
        : '灵泉古碑被啃碎，演武中止。再想一想折返的活口留在哪。';
      const stats = [
        ['潮次', G.waveIndex], ['斩妖', G.stats.kills], ['剩余碑血', Math.max(0, Math.ceil(G.stele.hp))],
        ['功勋', Math.floor(G.merit)], ['积分', Math.floor(G.score)]
      ];
      $('#result-stats').innerHTML = stats.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
      setTimeout(() => this.show('result'), 700);
    }
  };

  H.UI = UI;
})(window.H = window.H || {});
