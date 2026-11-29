/* ============================================================
 * js/weapons.js —— 武器系统（v158.76）
 * ------------------------------------------------------------
 * 老板原话（v158.73 第 4 条）：
 *   「增加武器系统：1）飞行器武器，2）人物武器。建立武器库及资产，建立操纵方式。」
 *
 * 这一层只做**发射**这件事，不碰渲染也不碰世界：
 *   ① 武器库（数据在 DATA.WEAPONS）、槽位（人物 / 飞行器）、弹药与换弹、冷却；
 *   ② 弹道积分（每帧推进，按射程消散）；
 *   ③ 命中判定：先问"贴地了没"（world.surfaceGap），再问"有目标没"（world.targets）。
 *
 * 与世界的接口只有三个回调（map3d 注册，jsdom 下可以不注册 —— 探针能单测弹道）：
 *   world.surfaceGap(p) → 离地高度（m）；<=0 视为命中地面
 *   world.rain(p, weaponDef) → { destroyed, kind, ci } 命中地面后由渲染层决定"打掉了什么"
 *   world.targets() → [{ id, pos:[x,y,z], r, kind }] 当前可命中的目标（敌方行军等）
 *   world.hit(target, dmg, weaponDef) → { killed } 施加伤害（由世界层决定怎么结算）
 *
 * 纪律
 * ----
 *   · **唯一开火出口** `W.fire()`：人物和舰载共用同一条链路，差别只在 mount；
 *     这样"射速/弹药/命中"只实现一次，不会出现"人开枪有冷却、机炮没有"。
 *   · 弹药与当前武器**进存档**（state.weapons），换弹进度不进 —— 读档不该在换弹中途。
 *   · 不写世界状态：伤害怎么结算由 world.hit 决定（武器层不知道什么是"兵"）。
 * ============================================================ */
(function () {
  'use strict';
  var GAME = window.GAME = window.GAME || {};
  var W = GAME.weapon = {};

  function DEFS() { return (GAME.DATA && GAME.DATA.WEAPONS) || {}; }
  function ORDER() { return (GAME.DATA && GAME.DATA.WEAPON_ORDER) || { figure: [], ship: [] }; }
  function TUNE() { return (GAME.DATA && GAME.DATA.WEAPON_TUNE) || {}; }
  function DEF(id) { return DEFS()[id] || null; }
  W.DEF = DEF;
  W.MOUNTS = ['figure', 'ship'];

  /* 存档容器（state.weapons）：只在真正用到时创建，老档不会因为没这个字段而报错 */
  function rec() {
    var s = GAME.state;
    if (!s) return { eq: {}, ammo: {} };
    if (!s.weapons || typeof s.weapons !== 'object') s.weapons = {};
    if (!s.weapons.eq || typeof s.weapons.eq !== 'object') s.weapons.eq = {};
    if (!s.weapons.ammo || typeof s.weapons.ammo !== 'object') s.weapons.ammo = {};
    return s.weapons;
  }

  /* ---- 运行态（不进存档） ---- */
  W._proj = [];          /* 在飞弹丸 */
  W._cd = {};            /* 各武器冷却剩余（s） */
  W._reload = {};        /* 各武器换弹剩余（s），0/缺失 = 不在换弹 */
  W._world = null;       /* map3d 注册的世界接口 */
  W._last = null;        /* 最近一次开火/命中的结果（HUD 与探针读） */
  W._fx = [];            /* 渲染层消费的效果事件（落在哪里、什么颜色） */
  W.stats = { shots: 0, hits: 0, kills: 0, props: 0, ground: 0, drops: 0 };

  /* ============================================================
   * 一、槽位与弹药
   * ============================================================ */
  W.equipped = function (mount) {
    mount = (mount === 'ship') ? 'ship' : 'figure';
    var r = rec();
    var id = r.eq[mount];
    if (!id || !DEF(id) || DEF(id).mount !== mount) {
      var list = ORDER()[mount] || [];
      id = list[0] || null;
      if (id) r.eq[mount] = id;
    }
    return id;
  };
  /* 切到本槽位的下一把（V 键） */
  W.cycle = function (mount) {
    mount = (mount === 'ship') ? 'ship' : 'figure';
    var list = ORDER()[mount] || [];
    if (list.length < 2) return { ok: false, msg: '这个槽位只有一把武器', id: W.equipped(mount) };
    var cur = W.equipped(mount);
    var i = list.indexOf(cur);
    var next = list[(i + 1 + list.length) % list.length];
    rec().eq[mount] = next;
    W._last = { at: Date.now(), kind: 'equip', id: next, mount: mount };
    return { ok: true, id: next, name: DEF(next) ? DEF(next).name : next, mount: mount };
  };
  W.ammoOf = function (id) {
    var d = DEF(id);
    if (!d) return 0;
    var r = rec();
    if (r.ammo[id] == null) r.ammo[id] = d.ammo;
    return Math.max(0, r.ammo[id] | 0);
  };
  W.beginReload = function (id) {
    var d = DEF(id);
    if (!d) return { ok: false };
    if ((W._reload[id] || 0) > 0) return { ok: false, msg: '正在换弹' };
    if (W.ammoOf(id) >= d.ammo) return { ok: false, msg: '弹匣是满的' };
    W._reload[id] = d.reload || 1.5;
    W._last = { at: Date.now(), kind: 'reload', id: id };
    return { ok: true, t: W._reload[id] };
  };
  W.reloadT = function (id) { return +(W._reload[id] || 0).toFixed(3); };

  /* ============================================================
   * 二、唯一开火出口
   * ------------------------------------------------------------
   * origin/dir 是**世界坐标**（米）与单位方向。武器层不做"从哪儿射"的判断 ——
   * 那是 map3d 的事（人物眼睛 / 机头）。它只管：能不能打、打几发、往哪飞。
   * ============================================================ */
  W.fire = function (mount, origin, dir) {
    mount = (mount === 'ship') ? 'ship' : 'figure';
    var id = W.equipped(mount);
    var d = DEF(id);
    if (!d) return { ok: false, msg: '没有武器' };
    var now = Date.now();
    if ((W._reload[id] || 0) > 0) return { ok: false, msg: '换弹中 ' + W._reload[id].toFixed(1) + 's' };
    if ((W._cd[id] || 0) > 0) return { ok: false, msg: '冷却' };
    var ammo = W.ammoOf(id);
    if (ammo <= 0) { W.beginReload(id); return { ok: false, msg: '弹匣空 · 正在换弹' }; }
    if (!origin || !dir) return { ok: false, msg: '没有射击方向' };

    /* 散布：在垂直于 dir 的平面上取一个小圆内随机偏移（高斯太重，圆内均匀够用） */
    var sp = +d.spread || 0;
    var dx = dir[0], dy = dir[1], dz = dir[2];
    var L = Math.hypot(dx, dy, dz) || 1;
    dx /= L; dy /= L; dz /= L;
    if (sp > 0) {
      var ax = Math.abs(dy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      var t1 = [ax[1] * dz - ax[2] * dy, ax[2] * dx - ax[0] * dz, ax[0] * dy - ax[1] * dx];
      var l1 = Math.hypot(t1[0], t1[1], t1[2]) || 1;
      t1 = [t1[0] / l1, t1[1] / l1, t1[2] / l1];
      var t2 = [dy * t1[2] - dz * t1[1], dz * t1[0] - dx * t1[2], dx * t1[1] - dy * t1[0]];
      var ang = Math.random() * Math.PI * 2;
      var rad = Math.sqrt(Math.random()) * sp;
      dx += (t1[0] * Math.cos(ang) + t2[0] * Math.sin(ang)) * rad;
      dy += (t1[1] * Math.cos(ang) + t2[1] * Math.sin(ang)) * rad;
      dz += (t1[2] * Math.cos(ang) + t2[2] * Math.sin(ang)) * rad;
      var l2 = Math.hypot(dx, dy, dz) || 1;
      dx /= l2; dy /= l2; dz /= l2;
    }

    var p = {
      id: 'b' + (W._seq = (W._seq || 0) + 1),
      w: id, mount: mount,
      p: [+origin[0], +origin[1], +origin[2]],
      v: [dx * d.speed, dy * d.speed, dz * d.speed],
      dir: [dx, dy, dz],
      t: 0, life: Math.max(0.05, (d.range || 200) / Math.max(1, d.speed || 100))
    };
    W._proj.push(p);
    var cap = (TUNE().maxProj || 64);
    while (W._proj.length > cap) W._proj.shift();
    rec().ammo[id] = ammo - 1;
    W._cd[id] = 1 / Math.max(0.05, d.rate || 3);
    W.stats.shots++;
    W._last = { at: now, kind: 'shot', id: id, mount: mount, ammo: ammo - 1 };
    if (ammo - 1 <= 0) W.beginReload(id);
    return { ok: true, id: id, ammo: ammo - 1, proj: p, def: d };
  };

  /* ============================================================
   * 三、世界接口注册（map3d 调用；探针可注入假世界做纯逻辑测试）
   * ============================================================ */
  W.setWorld = function (w) { W._world = w || null; return !!W._world; };
  W.world = function () { return W._world; };

  /* ============================================================
   * 四、每帧推进
   * ------------------------------------------------------------
   * 弹速最高 520 m/s，60fps 一帧 8.7m —— 目标半径按 9m 算不会穿过去，
   * 所以不做子步进（少一层循环 = 少一类脚下打滑的 bug）。
   * ============================================================ */
  W.step = function (dt) {
    dt = Math.max(0, Math.min(0.1, +dt || 0));
    if (!dt) return { live: W._proj.length };
    var id;
    for (id in W._cd) { W._cd[id] = Math.max(0, (W._cd[id] || 0) - dt); }
    for (id in W._reload) {
      if (!(W._reload[id] > 0)) continue;
      W._reload[id] -= dt;
      if (W._reload[id] <= 0) {
        var d = DEF(id);
        W._reload[id] = 0;
        rec().ammo[id] = d ? d.ammo : 0;
        W._last = { at: Date.now(), kind: 'reloaded', id: id };
      }
    }
    var wd = W._world;
    var keep = [];
    for (var i = 0; i < W._proj.length; i++) {
      var b = W._proj[i];
      b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt;
      b.t += dt;
      var dead = false;
      /* ① 贴地 → 命中地面（渲染层决定打掉了什么） */
      if (wd && wd.surfaceGap) {
        var gap = null;
        try { gap = wd.surfaceGap(b.p); } catch (eG) { gap = null; }
        if (gap != null && gap <= 0) {
          var res = null;
          try { res = wd.rain ? wd.rain(b.p, DEF(b.w), b) : null; } catch (eR) { res = null; }
          W.stats.ground++;
          if (res && res.destroyed) { W.stats.props++; W.stats.hits++; }
          W._fx.push({ kind: 'rain', at: b.p.slice(), color: (DEF(b.w) || {}).color, res: res, t: 0 });
          W._last = { at: Date.now(), kind: 'rain', res: res, w: b.w };
          dead = true;
        }
      }
      /* ② 目标 → 命中（世界层结算伤害） */
      if (!dead && wd && wd.targets) {
        var tg = null;
        try { tg = wd.targets(); } catch (eT) { tg = null; }
        if (tg && tg.length) {
          for (var k = 0; k < tg.length; k++) {
            var t = tg[k];
            if (!t || !t.pos) continue;
            var ddx = b.p[0] - t.pos[0], ddy = b.p[1] - t.pos[1], ddz = b.p[2] - t.pos[2];
            var rr = t.r || 9;
            if (ddx * ddx + ddy * ddy + ddz * ddz <= rr * rr) {
              var hr = null;
              try { hr = wd.hit ? wd.hit(t, (DEF(b.w) || {}).dmg || 1, DEF(b.w)) : null; } catch (eH) { hr = null; }
              W.stats.hits++;
              if (hr && hr.killed) W.stats.kills++;
              W._fx.push({ kind: 'hit', at: b.p.slice(), color: (DEF(b.w) || {}).color, t: 0, killed: !!(hr && hr.killed) });
              W._last = { at: Date.now(), kind: 'hit', target: t.id, killed: !!(hr && hr.killed), w: b.w };
              dead = true;
              break;
            }
          }
        }
      }
      if (!dead && b.t >= b.life) { W.stats.drops++; dead = true; }
      if (!dead) keep.push(b);
    }
    W._proj = keep;
    /* 效果事件只留 0.6 秒（渲染层读走后自己会删） */
    if (W._fx.length > 48) W._fx = W._fx.slice(-48);
    return { live: W._proj.length };
  };

  /* 渲染层取一帧的效果事件（取走即清） */
  W.takeFx = function () { var o = W._fx; W._fx = []; return o; };
  W.projectiles = function () { return W._proj; };
  /* 射程内最近的目标（HUD 提示"可打/不可打"用） */
  W.nearestTarget = function (from) {
    var wd = W._world, best = null, bd = Infinity;
    if (!wd || !wd.targets) return null;
    var tg = null;
    try { tg = wd.targets(); } catch (e) { tg = null; }
    if (!tg || !from) return null;
    for (var i = 0; i < tg.length; i++) {
      var t = tg[i]; if (!t || !t.pos) continue;
      var d = Math.hypot(t.pos[0] - from[0], t.pos[1] - from[1], t.pos[2] - from[2]);
      if (d < bd) { bd = d; best = { id: t.id, kind: t.kind, dist: d }; }
    }
    return best;
  };
  W.reset = function () {
    W._proj = []; W._cd = {}; W._reload = {}; W._fx = []; W._last = null;
    W.stats = { shots: 0, hits: 0, kills: 0, props: 0, ground: 0, drops: 0 };
    return true;
  };
  /* 一行摘要（HUD 与探针共用） */
  W.hudOf = function (mount) {
    var id = W.equipped(mount);
    var d = DEF(id);
    if (!d) return null;
    return {
      id: id, name: d.name, icon: d.icon, mount: mount,
      ammo: W.ammoOf(id), ammoMax: d.ammo,
      reloading: W.reloadT(id), cd: +((W._cd[id] || 0).toFixed(2)),
      color: d.color, range: d.range, dmg: d.dmg
    };
  };
})();
