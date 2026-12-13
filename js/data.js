/* ============================================================
   data.js — 静态数据：地图、兵种、妖兽、潮次、指令、四营
   ============================================================ */
(function (H) {
  const T = 50; // 格宽

  /* ---------------- 地图 ----------------
     . 空地(可建/可走)  # 堡墙(不可建/不可走)  S 古碑(不可走)  */
  const MAP = [
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '##########.#########.###########',
    '................................',
    '................................',
    '................................',
    '...................SS...........',
    '...................SS...........',
    '................................',
    '................................',
    '................................'
  ];

  const SPAWNS = [4, 9, 14, 22];

  /* ---------------- 四城本命 ---------------- */
  const CAMPS = [
    {
      id: 'yinzhao', name: '阴沼营', sigil: '沼',
      tag: '极抠省钱 · 收尸老卒',
      desc: '泥沼里讨生活的老卒，最懂以命换钱。阵亡残械自动回炉，一颗钉子也不浪费。',
      perks: ['击杀营票 +30%', '残械包自动回收', '回血雾 · 本营 1×'],
      own: ['mist'],
      mod: { loot: 1.3, autoScrap: true }
    },
    {
      id: 'qingling', name: '青翎营', sigil: '翎',
      tag: '远射防空 · 破风弓手',
      desc: '轻甲快弓，专克高空扑咬。弓手基础射程更远，对空伤害冠绝四城。',
      perks: ['弓手射程 +0.4 格', '对空伤害 +30%', '仰射床弩 · 本营 1×'],
      own: ['crossbow'],
      mod: { bowRange: 0.4, airDmg: 1.3 }
    },
    {
      id: 'xuanji', name: '玄机营', sigil: '机',
      tag: '重火面伤 · 机关耐久',
      desc: '匠人营盘，机关术登峰。墙石耐久更厚，火器造价更低，石闸与火龙炮皆归本营。',
      perks: ['建筑耐久 +40%', '火器造价 -20%', '石闸 / 火龙炮 · 本营 1×'],
      own: ['gate', 'cannon'],
      mod: { buildHp: 1.4, fireCost: 0.8 }
    },
    {
      id: 'tiexue', name: '铁血营', sigil: '血',
      tag: '死战前排 · 格挡狂暴',
      desc: '正面硬顶的重甲悍卒。两成格挡、残血狂暴，越到绝境越是疯魔。',
      perks: ['近战 20% 格挡', '残血（<35%）攻击 +35%', '炸死尸 · 本营 1×'],
      own: ['corpse'],
      mod: { block: 0.2, rage: 1.35 }
    }
  ];

  /* ---------------- 兵种 ---------------- */
  const UNIT_TYPES = {
    spear: {
      id: 'spear', name: '阴沼凡卒', icon: 'u_spear_1', kind: 'melee',
      cost: 30, hp: 165, atk: 15, rate: 1.05, range: 1.6, antiAir: false,
      tiers: [
        { name: '阴沼凡卒', sub: '炼气 · 零阶', img: 'u_spear_1', hp: 1, atk: 1, range: 0 },
        { name: '炼气甲卒', sub: '炼气 · 一阶', img: 'u_spear_2', hp: 1.5, atk: 1.4, range: 0 },
        { name: '炼体筑基', sub: '筑基 · 二阶', img: 'u_spear_3', hp: 2.2, atk: 1.9, range: 0 },
        { name: '炼体金丹老将', sub: '金丹 · 三阶', img: 'u_spear_4', hp: 3.2, atk: 2.6, range: 0.1 }
      ],
      expAt: [0, 100, 260, 520],
      desc: '中规中矩的持矛卒。必须靠卡 1 面受敌与淬骨成长，是窄口抗线的根基。'
    },
    archer: {
      id: 'archer', name: '猎户弓手', icon: 'u_archer_1', kind: 'ranged',
      cost: 40, hp: 95, atk: 11, rate: 1.0, range: 2.0, antiAir: true,
      tiers: [
        { name: '猎户弓手', sub: '凡手 · 零阶', img: 'u_archer_1', hp: 1, atk: 1, range: 0 },
        { name: '破风游哨', sub: '功勋 · 一阶', img: 'u_archer_2', hp: 1.4, atk: 1.5, range: 0.25 },
        { name: '白发老弓统领', sub: '功勋 · 二阶', img: 'u_archer_3', hp: 1.9, atk: 2.2, range: 0.55 }
      ],
      expAt: [0, 100, 260],
      desc: '初始射程严格限制在 2.0 格。要么花高价借青翎弓手，要么用功勋升阶并配青铁破风弓。'
    },
    crossbow: {
      id: 'crossbow', name: '仰射床弩', icon: 'u_cannon', kind: 'ranged',
      cost: 70, hp: 110, atk: 30, rate: 0.55, range: 3.6, antiAir: true, antiAirMul: 2.2,
      tiers: [
        { name: '仰射床弩', sub: '防空重械', img: 'u_cannon', hp: 1, atk: 1, range: 0 }
      ],
      expAt: [0, 999999],
      desc: '专克高空俯冲的铁羽风隼与裂雾骨鸦，对空伤害翻倍。青翎营 1×，他营借调 ×4。'
    },
    cannon: {
      id: 'cannon', name: '玄机火龙炮', icon: 'u_fire', kind: 'splash',
      cost: 85, hp: 100, atk: 24, rate: 0.7, range: 2.8, antiAir: false, splash: 1.15,
      tiers: [
        { name: '玄机火龙炮', sub: '重火面伤', img: 'u_fire', hp: 1, atk: 1, range: 0 }
      ],
      expAt: [0, 999999],
      desc: '火油范围溅射，清群利器，不能防空。玄机营 1×，他营借调 ×4。'
    }
  };

  /* ---------------- 妖兽 ---------------- */
  const ENEMY_TYPES = {
    wolf: { id: 'wolf', name: '腐牙泥狼', img: 'm_wolf', hp: 38, spd: 46, dmg: 5, atkInt: 1.0, armor: 0, bounty: 8, merit: 2, exp: 14, size: 0.86, stele: 2 },
    boar: { id: 'boar', name: '铁皮野猪', img: 'm_boar', hp: 140, spd: 30, dmg: 9, atkInt: 1.15, armor: 0.4, bounty: 14, merit: 5, exp: 28, size: 1.0, stele: 4 },
    toad: { id: 'toad', name: '毒涎泥蛙', img: 'm_toad', hp: 90, spd: 25, dmg: 8, atkInt: 1.6, armor: 0.1, bounty: 12, merit: 4, exp: 22, size: 0.95, ranged: 1.8, stele: 3 },
    raven: { id: 'raven', name: '裂雾骨鸦', img: 'm_raven', hp: 55, spd: 62, dmg: 5, atkInt: 0.85, armor: 0, bounty: 10, merit: 3, exp: 18, size: 0.95, flyer: true, stele: 2 },
    ape: { id: 'ape', name: '裂城骨猿', img: 'm_ape', hp: 700, spd: 21, dmg: 22, atkInt: 1.45, armor: 0.5, bounty: 60, merit: 30, exp: 140, size: 1.35, boss: true, stele: 10 }
  };

  /* ---------------- 军械（单兵双槽） ---------------- */
  const WEAPONS = [
    { id: 'w1', name: '寒锋铁矛', atk: 6, cost: 40, tier: '下品' },
    { id: 'w2', name: '青铁破风弓', atk: 5, range: 0.6, cost: 65, tier: '中品' },
    { id: 'w3', name: '裂甲重铁戟', atk: 13, cost: 90, tier: '上品' },
    { id: 'w4', name: '精钢火药筒', atk: 9, splash: 0.5, cost: 105, tier: '上品' }
  ];
  const ARMORS = [
    { id: 'a1', name: '熟铁重胸甲', hp: 45, cost: 35, tier: '下品' },
    { id: 'a2', name: '青翎轻步履', hp: 22, dodge: 0.12, cost: 50, tier: '中品' },
    { id: 'a3', name: '黑铁全覆铠', hp: 85, armor: 0.15, cost: 80, tier: '上品' },
    { id: 'a4', name: '机关玄铁盾', hp: 34, blockAdd: 1, cost: 75, tier: '上品' }
  ];

  /* ---------------- 指令盘 ---------------- */
  const CMDS = [
    { id: 'wall', name: '土灵术·筑土墙', key: 'Q', icon: '01_earth_wall', cat: 'build', cost: { mana: 12 }, type: 'build', build: 'wall',
      desc: '消耗灵力零银钱凝聚土墙阻敌改道。墙可被妖兽啃塌，是全盘改道的骨架。', cd: 0.12 },
    { id: 'gate', name: '活动石闸', key: 'W', icon: '02_sluice_gate', cat: 'build', cost: { ticket: 25 }, type: 'build', build: 'gate', camps: ['xuanji'],
      desc: '点击实时开关。开东仓、关西仓，让兽群在回字长巷反复折返。', cd: 0.3 },
    { id: 'mist', name: '回血雾', key: 'E', icon: '03_healing_mist', cat: 'skill', cost: { mana: 25 }, type: 'area', radius: 2.2, camps: ['yinzhao'],
      desc: '范围持续止血缓乏，维系前排老卒存活，撑到自动淬骨那一刻。', cd: 9 },
    { id: 'corpse', name: '炸死尸', key: 'A', icon: '04_corpse_explosion', cat: 'skill', cost: { mana: 28 }, type: 'corpse', camps: ['tiexue'],
      desc: '引爆刚死妖兽血气，触发 120ms 阶梯连锁，最大生命百分比炸伤。', cd: 6 },
    { id: 'acid', name: '裂甲腐泥罐', key: 'S', icon: '05_acid_mud_pot', cat: 'skill', cost: { mana: 26 }, type: 'area', radius: 1.9,
      desc: '泼洒沼蛙酸泥配裂甲蚀骨印，大幅剥除石皮怪护甲，持续 6 息。', cd: 8 },
    { id: 'sonic', name: '断脉音刺', key: 'D', icon: '06_sonic_disrupt', cat: 'skill', cost: { mana: 20 }, type: 'area', radius: 2.0,
      desc: '三厘薄铜片配铁哨，精准打断蓄力，使范围内妖兽僵直 1.6 息。', cd: 7 },
    { id: 'crossbow', name: '仰射床弩', key: 'Z', icon: '07_crossbow_volley', cat: 'build', cost: { ticket: 55 }, type: 'build', build: 'crossbow', camps: ['qingling'],
      desc: '专克高空俯冲的防空重械。对空伤害翻倍，地面伤害平平。', cd: 0.25 },
    { id: 'cannon', name: '玄机火龙炮', key: 'X', icon: '08_fire_cannon', cat: 'build', cost: { ticket: 60 }, type: 'build', build: 'cannon', camps: ['xuanji'],
      desc: '火油范围溅射，清群利器，不能防空。玄机营本营 1×，他营借调 ×4。', cd: 0.25 },
    { id: 'scroll', name: '境界卷轴', key: 'C', icon: '09_realm_scroll', cat: 'skill', cost: { merit: 40 }, type: 'unit',
      desc: '以功勋直灌一名老卒，瞬间补满一段淬骨经验。', cd: 3 },
    { id: 'elixir', name: '玉髓丹', key: '1', icon: '10_jade_elixir', cat: 'skill', cost: { mana: 30 }, type: 'self',
      desc: '以玉髓温养古碑，回复 12 点碑血，并立刻回满三成灵力。', cd: 18 },
    { id: 'frost', name: '冰霜投矛', key: '2', icon: '11_frost_spear', cat: 'skill', cost: { mana: 22 }, type: 'area', radius: 1.6,
      desc: '冻土寒气贯入矛锋，命中处 3 息减速五成，并造成少量冻伤。', cd: 8 },
    { id: 'caltrop', name: '铁蒺藜', key: '3', icon: '12_caltrop_trap', cat: 'skill', cost: { mana: 16 }, type: 'trap',
      desc: '在地面布下一片铁蒺藜，踩中的妖兽减速并持续流血。', cd: 5 },
    { id: 'magnet', name: '磁引令牌', key: '4', icon: '13_magnetic_token', cat: 'skill', cost: { mana: 24 }, type: 'area', radius: 2.4,
      desc: '令牌引磁，将范围内妖兽强拽向落点，打乱其折返路线。', cd: 12 },
    { id: 'shield', name: '灵石固壁大罩', key: '5', icon: '14_stele_shield', cat: 'skill', cost: { mana: 40 }, type: 'self', charges: 2,
      desc: '古碑外围灵石大罩，8 息内免疫一切妖兽啃咬。每局仅两次。', cd: 1 },
    { id: 'tally', name: '四营虎符勘合', key: '6', icon: '15_tiger_tally', cat: 'skill', cost: { merit: 400 }, type: 'self',
      desc: '消耗 400 功勋签署勘合，所有跨营借调溢价永久降至 ×2。', cd: 1 },
    { id: 'spear', name: '募·阴沼凡卒', key: '8', icon: null, unit: 'spear', cat: 'build', cost: { ticket: 30 }, type: 'build', build: 'spear',
      desc: '中规中矩的持矛卒。卡住 1 面受敌，靠击杀与抗伤自动淬骨。', cd: 0.1 },
    { id: 'archer', name: '募·猎户弓手', key: '9', icon: null, unit: 'archer', cat: 'build', cost: { ticket: 40 }, type: 'build', build: 'archer',
      desc: '初始射程仅 2.0 格。可升阶配装，才能与青翎破风弓手比肩。', cd: 0.1 },
    { id: 'furnace', name: '熔炉回收', key: '7', icon: '16_recycle_furnace', cat: 'skill', cost: {}, type: 'scrap',
      desc: '拆解一处建筑或遣散一名老卒，统一按原价三成折回营票。', cd: 0 }
  ];

  /* ---------------- 潮次 ---------------- */
  let _waves = null;
  function buildWaves() {
    if (_waves) return _waves;
    const w = [];
    for (let i = 1; i <= 20; i++) {
      const list = [];
      const n = 4 + Math.floor(i * 1.1);
      for (let k = 0; k < n; k++) list.push('wolf');
      if (i >= 3) for (let k = 0; k < Math.floor(i / 2); k++) list.push('boar');
      if (i >= 5) for (let k = 0; k < Math.floor((i - 3) / 2); k++) list.push('toad');
      if (i >= 8) for (let k = 0; k < Math.floor((i - 6) / 2); k++) list.push('raven');
      if (i === 10 || i === 15) list.push('ape');
      if (i === 20) { list.length = 0; for (let k = 0; k < 10; k++) list.push('boar'); for (let k = 0; k < 6; k++) list.push('raven'); list.push('ape', 'ape'); }
      w.push({ n: i, list, gap: 0.62 });
    }
    _waves = w;
    return w;
  }

  const TUTORIAL_WAVES = [
    { n: 1, list: ['wolf', 'wolf', 'wolf'], gap: 1.9 },
    { n: 2, list: ['wolf', 'wolf', 'wolf'], gap: 1.9 },
    { n: 3, list: ['boar', 'wolf', 'wolf'], gap: 1.9 },
    { n: 4, list: ['boar', 'wolf', 'wolf'], gap: 1.8 }
  ];

  const TUTORIAL_STEPS = [
    { id: 'wall', text: '筑 3 段土墙，把兽群逼向正门', need: 3, count: 0 },
    { id: 'spear', text: '在闸下金环处募一名凡卒卡口', need: 1, count: 0 },
    { id: 'archer', text: '在卒后金环处募一名弓手', need: 1, count: 0 },
    { id: 'gate', text: '点一次石闸，开仓或关仓', need: 1, count: 0 },
    { id: 'waves', text: '守住 4 潮', need: 4, count: 0 }
  ];

  H.DATA = { T, MAP, SPAWNS, CAMPS, UNIT_TYPES, ENEMY_TYPES, WEAPONS, ARMORS, CMDS, buildWaves, TUTORIAL_WAVES, TUTORIAL_STEPS };
})(window.H = window.H || {});
