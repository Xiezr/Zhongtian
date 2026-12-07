/* ============================================================
 * cityplan.js —— 城内几何/行人计划（纯数据，无 THREE / DOM）
 * ------------------------------------------------------------
 * 从旧 scene3d 抽出的唯一真值：cityPlan（碰撞/门洞/出生点）与
 * cityNpcPlan（行人航点）。新 3D 城内与 district/npc 共用这一份；
 * 旧 scene3d 渲染器不再参与。
 * ============================================================ */
import './core.js';
(function () {
  'use strict';
  var G = window.GAME = window.GAME || {};
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return (s >>> 0) / 4294967296; };
  }

  var CITY_T = 3.0;
  var CITY_BW = 1.40;
  var CITY_R = 0.30;
  /* 围墙离格子区的距离。0.9 的时候，城门内侧只剩 1.35 米空地，
     玩家出生就站在门楣底下 —— 65° 俯角下门楣把人挡到只剩脚（截图确认）。
     2.2 让墙根有一圈 2.5 米宽的空地，出生点能退到门外看不见的位置。 */
  var CITY_PAD = 2.2;
  function cityPlan(c) {
    var COLS = c.col || 8, ROWS = c.row || 6;
    var T = CITY_T, bw = CITY_BW;
    var W = COLS * T, D = ROWS * T;
    var hw = W / 2 + CITY_PAD, hd = D / 2 + CITY_PAD;
    var gateHalf = 1.6;
    var out = {
      cols: COLS, rows: ROWS, T: T, bw: bw, walk: T - bw, W: W, D: D,
      hw: hw, hd: hd, gateHalf: gateHalf, outZ: hd + 1.9,
      /* 出生点：城门内侧的墙根空地，离门 1.75 米 ——
         刚好退出门楣在 65° 俯角下的遮挡锥（门楣底 3.02 − 1.75×tan65° = −0.7，
         也就是说视线到这里已经落到地面以下，人整条都看得见）。
         这个数是按遮挡锥算的，不是估的。 */
      spawn: { x: 0, z: hd - 1.75 },
      bounds: { x0: -hw + 0.35, x1: hw - 0.35, z0: -hd + 0.35, z1: hd + 2.6 },
      cells: [], solids: [], wall: false,
    };
    function solid(cx, cz, w, d) {
      out.solids.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
    }

    var cells = c.cells || [];
    /* ⚠️ 政务厅占 2×2，四格的 `official` **都是 true**（不是 1/2/3/4）。
       v140 写的是 `official === 1 || official === true` —— 前半句永远不成立、
       后半句四格全中，于是**同一座衙门被画了四遍**（v142 截图确认：
       中央一大块、四个角各一面红旗）。既有的口径是"取下标最小的那一格做代表"
       （domain.js:4841 `idx !== gfFirst` 就是这条），这里照抄，不另立规矩。 */
    var govIdx = -1;
    for (var gi = 0; gi < cells.length; gi++) {
      if (cells[gi] && cells[gi].official) { govIdx = gi; break; }
    }
    for (var idx = 0; idx < cells.length; idx++) {
      var cell = cells[idx];
      var col = idx % COLS, row = Math.floor(idx / COLS);
      var x = (col - (COLS - 1) / 2) * T;
      var z = (row - (ROWS - 1) / 2) * T;
      var it = { idx: idx, col: col, row: row, x: x, z: z, kind: 'empty', bid: null, lvl: 0, plaza: null,
        pending: !!(cell && cell.pending) };
      if (!cell) { it.kind = 'void'; out.cells.push(it); continue; }
      if (cell.official) {
        it.kind = (idx === govIdx) ? 'gov' : 'govPart';
        if (idx === govIdx) {
          it.lvl = (c.gov && c.gov.lvl) || 1;
          it.gx = x + T * 0.5; it.gz = z + T * 0.5;
          it.gw = T * 2 - (T - bw);
          solid(it.gx, it.gz, it.gw + 0.3, it.gw + 0.3);
        }
      } else if (cell.build && cell.build.id) {
        it.kind = 'house'; it.bid = cell.build.id; it.lvl = cell.build.lvl || 1;
        solid(x, z, bw + 0.16, bw + 0.16);
      } else if (cell.pending) {
        /* 新建施工中：楼还没起来，但地块已被占 —— 画脚手架，不画空地广场 */
        it.kind = 'pending'; it.bid = cell.pending.buildId; it.lvl = cell.pending.targetLevel || 1;
      } else {
        /* 空地：按格子下标决定放什么（确定性，不用随机流，免得和建筑抖动抢） */
        var hv = ((idx * 2654435761) >>> 0) % 1000 / 1000;
        if (hv < 0.55) {
          var kinds = ['well', 'pile', 'brazier', 'rack'];
          it.plaza = kinds[Math.floor(hv * 7) % kinds.length];
          if (it.plaza === 'well') solid(x, z, 0.9, 0.9);
          else if (it.plaza === 'pile') solid(x, z, 0.95, 0.95);
          else if (it.plaza === 'brazier') solid(x, z, 0.6, 0.6);
          /* rack（晾架）：两根细杆，不占地 */
        }
      }
      out.cells.push(it);
    }

    /* 墙：南面留门洞。四段 + 两个门柱，都是碰撞体 —— 玩家只能从门洞出去。
       这就是"城门"能成立的全部机制：不是按钮，是墙上真的少了一块。 */
    if (c.wall && c.wall.build) {
      out.wall = true;
      solid(0, -hd, W + CITY_PAD * 2 + 0.8, 0.7);                    /* 北 */
      solid(-(hw + gateHalf) / 2, hd, hw - gateHalf + 0.2, 0.7);      /* 南 · 左 */
      solid((hw + gateHalf) / 2, hd, hw - gateHalf + 0.2, 0.7);       /* 南 · 右 */
      solid(-hw, 0, 0.7, D + CITY_PAD * 2);                          /* 西 */
      solid(hw, 0, 0.7, D + CITY_PAD * 2);                           /* 东 */
    }
    solid(-gateHalf, hd, 0.5, 0.7);
    solid(gateHalf, hd, 0.5, 0.7);
    return out;
  }
  function npcInSolid(plan, x, z) {
    var ss = plan.solids || [];
    for (var i = 0; i < ss.length; i++) {
      var s = ss[i];
      if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) return true;
    }
    return false;
  }
  /* v158.4（P4）：opts.count 只覆盖人数，不另算一套航点。
     默认（不传 opts）仍是 4~10 的氛围层，§354 的既有断言逐字不变；
     P4 传入 count=12 时复用同一套 free 格筛选 + 三航点 + rng 逻辑。 */
  G.cityNpcPlan = function (plan, seed, opts) {
    var out = [];
    try {
      if (!plan || !plan.cells || !plan.cells.length) return out;
      var R = rng((seed || 4242) >>> 0);
      /* 候选站立点：空地格中心，且不在任何碰撞盒里（well/pile/brazier 也算占地） */
      var free = [];
      for (var i = 0; i < plan.cells.length; i++) {
        var it = plan.cells[i];
        if (!it || it.kind !== 'empty') continue;
        if (npcInSolid(plan, it.x, it.z)) continue;
        free.push(it);
      }
      if (!free.length) return out;               /* 没有空地 → 没有行人，不假修建 */
      var n = Math.max(4, Math.min(10, Math.round(plan.cells.length / 8)));
      if (opts && opts.count != null) {
        n = Math.max(1, Math.min(Math.floor(opts.count), Math.max(1, free.length * 2)));
      }
      for (var p = 0; p < n; p++) {
        var home = free[Math.floor(R() * free.length)];
        /* 每人 3 个航点：家 + 两个随机空地（带 0.8 米内抖动，别走成尺子）。
           航点循环 = 巡逻，不用每步重选目标 —— 状态少、可回放。 */
        var wps = [{ x: home.x, z: home.z }];
        for (var w = 0; w < 2; w++) {
          var t = free[Math.floor(R() * free.length)];
          wps.push({ x: t.x + (R() - 0.5) * 0.8, z: t.z + (R() - 0.5) * 0.8 });
        }
        out.push({
          id: p, x: home.x, z: home.z,
          wps: wps,
          speed: 0.55 + R() * 0.5,               /* 米/秒：比玩家（SPEED≈3.2）慢一半多 */
          tint: Math.floor(R() * 4),             /* 衣色 4 选 1 */
          phase: R() * 6.283                      /* 摆腿相位：各走各的，免得同进同退像广播操 */
        });
      }
    } catch (e) { return []; }
    return out;
  };

  G.cityPhaseOf = function (hour) {
    var h = ((hour % 24) + 24) % 24;
    if (h < 6) return 'night';
    if (h < 11) return 'dawn';
    if (h < 17) return 'day';
    if (h < 20) return 'dusk';
    return 'night';
  };
  G.cityGeo = { T: CITY_T, bw: CITY_BW, walk: CITY_T - CITY_BW, r: CITY_R, pad: CITY_PAD };
  G.cityPlan = cityPlan;
})();
