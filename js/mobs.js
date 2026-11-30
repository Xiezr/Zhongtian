/* ============================================================
 * js/mobs.js —— 野怪（海 / 陆 / 空 / 太空，v158.82）
 * ------------------------------------------------------------
 * 老板：「设置野怪，海陆空和太空怪物，最小实现即可」
 *
 * 最小实现的边界（写清楚，免得被当成"完整生态"）
 * ------------------------------------------------------------
 *   · **只有四件事**：按域生成 → 球面游荡 → 可被武器击中 → 血量归零即消失。
 *   · 不做：AI 追击、掉落、群聚、跨区迁徙、进存档。
 *   · 位置只存「单位方向 + 域」，**高度由渲染侧算**（陆地贴地、海面浮、空域 40~80m、
 *     太空 300m+）—— 这样逻辑层是纯函数，jsdom 能跑，也永远不会有"怪悬在半空"。
 *   · 生成确定性：同 seed 同一批怪、同一处，探针可复现。
 *
 * 为什么单独一个模块而不是塞进 map3d
 * ------------------------------------------------------------
 * map3d 已经 1.6 万行；野怪是"数据 + 状态机"，不该和渲染搅在一起。
 * 这里只依赖 DATA.MOBS，不碰 THREE —— 渲染（小 Mesh 池）在 map3d 里做。
 * ============================================================ */
(function () {
  'use strict';
  var GAME = window.GAME = window.GAME || {};
  var MO = GAME.mobs = {};

  MO.MAX = 10;             /* 每颗星球同时存在的野怪上限（最小实现，够看够打） */
  MO.ACTIVE_R = 260;       /* 视野激活半径（m）：远了不更新位置，省计算 */
  MO._list = [];
  MO._seed = 0;
  MO._t = 0;

  function kinds() {
    var D = (GAME.DATA && GAME.DATA.MOBS) || {};
    return D;
  }
  function order() {
    return (GAME.DATA && GAME.DATA.MOB_ORDER) || ['beast', 'tide', 'sky', 'void'];
  }
  /* 确定性哈希（只吃整数，纯函数） */
  function h2(a, b, seed) {
    var x = (a | 0) * 374761393 + (b | 0) * 668265263 + (seed | 0) * 1274126177;
    x = (x ^ (x >>> 13)) >>> 0;
    x = (x * 1274126177) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    return x / 4294967296;
  }

  /* ============================================================
   * 一、生成：按域铺开，确定性
   * ------------------------------------------------------------
   * 每类给固定份数（陆 4 / 海 3 / 空 2 / 太空 1 = 10）。
   * 方向用"球面均匀采样"（z 均匀 + 方位角均匀），避免往两极堆。
   * ============================================================ */
  MO.COUNT = { beast: 4, tide: 3, sky: 2, void: 1 };
  MO.reset = function (seed) {
    MO._seed = (seed | 0) || 1;
    MO._list = [];
    MO._t = 0;
    var D = kinds();
    var ord = order();
    var n = 0;
    for (var i = 0; i < ord.length; i++) {
      var id = ord[i];
      var def = D[id];
      if (!def) continue;
      var cnt = MO.COUNT[id] == null ? 2 : MO.COUNT[id];
      for (var k = 0; k < cnt && n < MO.MAX; k++, n++) {
        var u = h2(n, 1, MO._seed), v = h2(n, 2, MO._seed);
        var z = u * 2 - 1;
        var r = Math.sqrt(Math.max(0, 1 - z * z));
        var th = v * Math.PI * 2;
        var dir = [r * Math.cos(th), z, r * Math.sin(th)];
        var L = Math.hypot(dir[0], dir[1], dir[2]) || 1;
        MO._list.push({
          id: 'mob' + n, kind: id, domain: def.domain,
          dir: [dir[0] / L, dir[1] / L, dir[2] / L],
          hp: def.hp, hpMax: def.hp,
          alive: true, t: h2(n, 3, MO._seed) * 6.28,
          /* 游荡：绕哪个轴、多快、飘多少 */
          wx: h2(n, 4, MO._seed) * 2 - 1,
          wy: h2(n, 5, MO._seed) * 2 - 1,
          wz: h2(n, 6, MO._seed) * 2 - 1,
          spd: (def.speed || 3) / 1000,     /* rad/s 量级：3 m/s ÷ R(300) */
          bob: h2(n, 7, MO._seed) * 6.28
        });
      }
    }
    return MO._list.length;
  };

  /* ============================================================
   * 二、游荡：绕一个固定轴慢慢转（确定性，不抖）
   * ------------------------------------------------------------
   * 用"绕轴旋转"而不是随机游走：位置连续、可预测，探针能算期望值。
   * 每只怪的轴由 seed 定，所以一群怪不会同步平移（看着像活的）。
   * ============================================================ */
  function rot(d, axis, ang) {
    var ax = axis[0], ay = axis[1], az = axis[2];
    var al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    var c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
    var x = d[0], y = d[1], z = d[2];
    return [
      (t * ax * ax + c) * x + (t * ax * ay - s * az) * y + (t * ax * az + s * ay) * z,
      (t * ax * ay + s * az) * x + (t * ay * ay + c) * y + (t * ay * az - s * ax) * z,
      (t * ax * az - s * ay) * x + (t * ay * az + s * ax) * y + (t * az * az + c) * z
    ];
  }

  MO.tick = function (dt) {
    if (!(dt > 0)) return 0;
    dt = Math.min(dt, 0.1);
    MO._t += dt;
    var n = 0;
    for (var i = 0; i < MO._list.length; i++) {
      var m = MO._list[i];
      if (!m.alive) continue;
      n++;
      m.t += dt;
      var d = rot(m.dir, [m.wx, m.wy, m.wz], m.spd * dt);
      var L = Math.hypot(d[0], d[1], d[2]) || 1;
      m.dir = [d[0] / L, d[1] / L, d[2] / L];
    }
    return n;
  };

  /* ============================================================
   * 三、受击：血量归零 → alive=false（不掉落、不重生 —— 最小实现）
   * ============================================================ */
  MO.hit = function (m, dmg) {
    if (!m || !m.alive) return { killed: false, hp: 0, miss: 1 };
    var d = Math.max(1, +dmg || 1);
    m.hp = Math.max(0, m.hp - d);
    var killed = m.hp <= 0;
    if (killed) m.alive = false;
    return { killed: killed, hp: m.hp, hpMax: m.hpMax, kind: m.kind };
  };

  /* 活着的（渲染与目标列表都用它） */
  MO.list = function () {
    var out = [];
    for (var i = 0; i < MO._list.length; i++) if (MO._list[i].alive) out.push(MO._list[i]);
    return out;
  };
  MO.byId = function (id) {
    for (var i = 0; i < MO._list.length; i++) if (MO._list[i].id === id) return MO._list[i];
    return null;
  };
  /* 一类的存活数（HUD / 探针） */
  MO.countOf = function (kind) {
    var c = 0;
    for (var i = 0; i < MO._list.length; i++) if (MO._list[i].alive && MO._list[i].kind === kind) c++;
    return c;
  };
  MO.stats = function () {
    var s = { total: 0, alive: 0, byKind: {} };
    var ord = order();
    for (var i = 0; i < ord.length; i++) s.byKind[ord[i]] = 0;
    for (var k = 0; k < MO._list.length; k++) {
      s.total++;
      if (MO._list[k].alive) { s.alive++; s.byKind[MO._list[k].kind] = (s.byKind[MO._list[k].kind] || 0) + 1; }
    }
    return s;
  };
})();
