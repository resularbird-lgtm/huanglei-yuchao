/* ============================================================
   main.js — 资源加载、舞台缩放、输入、主循环
   ============================================================ */
(function (H) {
  const D = H.DATA, G = H.Game;

  const UNIT_IMGS = ['u_spear_1', 'u_spear_2', 'u_spear_3', 'u_spear_4', 'u_archer_1', 'u_archer_2', 'u_archer_3',
    'u_engineer', 'u_cannon', 'u_fire', 'm_wolf', 'm_boar', 'm_toad', 'm_ape', 'm_raven', 'm_raven2'];
  const ICONS = ['01_earth_wall', '02_sluice_gate', '03_healing_mist', '04_corpse_explosion', '05_acid_mud_pot',
    '06_sonic_disrupt', '07_crossbow_volley', '08_fire_cannon', '09_realm_scroll', '10_jade_elixir',
    '11_frost_spear', '12_caltrop_trap', '13_magnetic_token', '14_stele_shield', '15_tiger_tally', '16_recycle_furnace'];

  const Assets = {
    images: {},
    load(cb) {
      const jobs = [];
      const add = (name, url) => jobs.push(new Promise(res => {
        const im = new Image();
        im.onload = () => { Assets.images[name] = im; res(); };
        im.onerror = () => { console.warn('load fail', url); res(); };
        // 单文件版会把素材以 data URI 注入，见 tools/build_standalone.py
        im.src = (window.__INLINE_ASSETS && window.__INLINE_ASSETS[name]) || url;
      }));
      add('title_hall', 'assets/bg/title_hall.jpg');
      add('battlefield', 'assets/bg/battlefield.jpg');
      UNIT_IMGS.forEach(n => add(n, 'assets/units/' + n + '.png'));
      ICONS.forEach(n => add(n, 'assets/icons/' + n + '.png'));
      Promise.all(jobs).then(() => cb());
    }
  };
  H.Assets = Assets;

  const Main = {
    last: 0, hudAcc: 0, started: false,

    boot() {
      Assets.load(() => {
        H.Render.init(document.getElementById('field'));
        H.UI.init();
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.bindInput();
        this.loop(performance.now());
        H.UI.tip('先以土灵术筑墙，逼兽群绕入回字长巷；再拉石闸开东仓、关西仓，让它来回折返。');
        H.UI.objectives();
        H.UI.forecast();
      });
    },

    resize() {
      const stage = document.getElementById('stage');
      const k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
      stage.style.transform = `translate(-50%, -50%) scale(${k})`;
    },

    begin(mode, camp) {
      H.Audio.init(); H.Audio.resume();
      const bgm = document.getElementById('bgm');
      if (bgm) { bgm.volume = 0.34; bgm.play().catch(() => {}); }
      const fade = document.getElementById('fade');
      fade.classList.add('on');
      setTimeout(() => {
        H.UI.show('battle');
        G.start(mode, camp);
        H.UI.pad();
        H.UI.objectives();
        H.UI.drawer();
        H.UI.forecast();
        H.UI.campCard();
        H.UI.updateHUD();
        if (mode === 'tutorial') {
          H.UI.setDefaultTip('先筑 3 段土墙把正门收窄，在闸下金环处募一名凡卒卡住窄口，再拉石闸，让泥狼在长巷里来回折返。');
          H.UI.tip(H.UI._defaultTip, null, 0);
        } else {
          H.UI.setDefaultTip(`${camp.name}开局。借调溢价 ×4，可用虎符勘合降到 ×2。先看下潮预警，再决定窄口在哪。`);
          H.UI.tip(H.UI._defaultTip, null, 0);
        }
        H.Audio.play('click');
        fade.classList.remove('on');
      }, 380);
    },

    bindInput() {
      const cv = document.getElementById('field');
      const toWorld = (ev) => {
        const r = cv.getBoundingClientRect();
        return {
          x: (ev.clientX - r.left) / r.width * 1600,
          y: (ev.clientY - r.top) / r.height * 900
        };
      };
      cv.addEventListener('mousemove', ev => {
        const p = toWorld(ev);
        G.mouse.inside = true;
        G.mouseWorld(p.x, p.y);
      });
      cv.addEventListener('mouseleave', () => { G.mouse.inside = false; });
      cv.addEventListener('mousedown', ev => {
        if (!G.running || G.paused) return;
        const p = toWorld(ev);
        G.mouseWorld(p.x, p.y);
        G.click(p.x, p.y, ev.button);
      });
      cv.addEventListener('contextmenu', ev => ev.preventDefault());

      window.addEventListener('keydown', ev => {
        if (!G.running) return;
        const k = ev.key.toLowerCase();
        if (k === ' ' || ev.code === 'Space') {
          ev.preventDefault();
          G.paused = !G.paused;
          H.UI.pause(G.paused);
          document.querySelectorAll('#hud-speed button').forEach(x => x.classList.remove('on'));
          if (!G.paused) document.querySelector('#hud-speed button[data-speed="1"]').classList.add('on');
          return;
        }
        if (k === 'escape') { G.cancel(); return; }
        if (k === 'tab') {
          ev.preventDefault();
          H.UI.toast(`${G.camp.name}：${G.camp.perks.join(' · ')}`, 'good');
          return;
        }
        const cmd = D.CMDS.find(c => c.key.toLowerCase() === k);
        if (cmd) { ev.preventDefault(); G.selectCmd(cmd.id); }
      });
    },

    loop(now) {
      const dt = Math.min(0.05, (now - this.last) / 1000 || 0);
      this.last = now;
      if (document.getElementById('screen-battle').classList.contains('active')) {
        G.update(dt);
        H.Render.draw(dt * (G.paused ? 0 : 1));
        this.hudAcc += dt;
        if (this.hudAcc > 0.08) {
          this.hudAcc = 0;
          H.UI.updateHUD();
          if (G.selected) H.UI.drawer();
        }
      } else {
        H.Render.t += dt * 0.3;
      }
      requestAnimationFrame(t => this.loop(t));
    }
  };

  H.Main = Main;
  window.addEventListener('DOMContentLoaded', () => Main.boot());
})(window.H = window.H || {});
