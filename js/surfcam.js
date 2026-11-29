'use strict';
/* ============================================================
 * js/surfcam.js —— 地表第三人称相机求解器（独立模块 · 纯数学 · 不依赖 THREE）
 * ------------------------------------------------------------
 * 老板 2026-11-29（五条里的第 2、5 条）：
 *   「人物总是在屏幕上 1/3 甚至 2/5……人物应该在下方这个 1/3 或者 2/5，
 *     前方 2/3 或 3/5 给玩家视野」
 *   「上下坡时与人物距离骤远骤近。水平方向限定一个改变范围（用户缩放 5m →
 *     4~6m），竖直高度可以根据地势缓慢且果断地升高或降低，确保视野方向与
 *     地面角度合理（不大于 15°）……相机有自动调整的职责确保玩家视野，
 *     有必要作为一个独立模块进行精细化设定」
 *
 * 为什么必须独立：旧的地表机位把**距离**写成**仰角**的单调函数
 *   （`_distOf(e)`：仰角越高离得越远，3.2m ↔ 16m），于是"坡挡视线 → 抬仰角
 *   → 距离一起变了"——这就是"一上坡就骤远、一下坡就骤近"的结构性原因。
 *   把"水平距离"和"竖直高度"拆成两条互不影响的通道，才可能同时满足
 *   「距离稳定」和「不穿坡、看得见」。
 *
 * 契约（输入 → 输出都是纯数据，方便单测与探针）：
 *   in  = { anchor:[x,y,z]  脚下地面点（世界坐标）
 *           up:[x,y,z]      当地径向（单位）
 *           back:[x,y,z]    相机方位（切平面单位向量，指向机位那一侧）
 *           dist            用户缩放距离（米，3.2~16）
 *           pitchWish       用户想看的俯角（弧度，右键拖；0 = 平视）
 *           groundAt(dir)   dir→地形高（米），唯一地形出口
 *           R               星球半径
 *           prevV           上一帧的竖直高度（平滑用；首次给 null）
 *           dt              帧间隔（秒） }
 *   out = { pos:[x,y,z], look:[x,y,z], h, v, pitchDeg, lifted, hClamped, vClamped }
 *
 * 三条硬约束（优先级从上到下）：
 *   ① 水平距离 h ∈ [dist×0.82, dist×1.18] —— 用户滚轮是唯一主人，坡不许改它;
 *   ② 机位不埋土 + 视线不被坡挡（不够就**抬竖直高度**，不缩水平距离）;
 *   ③ 视线与地面夹角 ≤ PITCH_MAX(15°)（上坡被②顶高时允许突破，但要收敛到最小）。
 * 竖直高度走"缓慢且果断"的一阶：上抬 τ=0.22s、下落 τ=0.16s。
 * ============================================================ */
(function (G) {
  var M = {
    /* ---- 可调参数（唯一出处，别在 map3d 里再写一份魔法数） ---- */
    PITCH_MAX: 15,      /* 视线与地面夹角上限（度） */
    PITCH_MIN: -6,      /* 允许略仰视（下坡时看远景），但不许更仰 */
    H_MIN_K: 0.80,      /* 水平距离下限 = 用户距离 × 0.80（5m → 4m） */
    H_MAX_K: 1.20,      /* 水平距离上限 = 用户距离 × 1.20（5m → 6m） */
    AIM_H: 1.82,        /* 视线目标高出脚下多少米（人物因此落在画面下方 1/3） */
    LEAD: 1.05,         /* 视线目标再往前多少米（把前方景物让进画面） */
    GAP: 0.55,          /* 机位离地最小净空（米） */
    TAU_UP: 0.22,       /* 竖直上抬时间常数（秒）：果断但不闪 */
    TAU_DOWN: 0.16,     /* 竖直下落时间常数 */
    SIGHT_N: 5,         /* 视线遮挡采样点数 */

    /* v158.69：瞄准参数可由机位传入（camrig 的 aimH/lead），不传才用默认。
       —— "人眼"机位要把看点抬到 1.55m、前移 6m，与过肩机位的 1.82/1.05 不同。 */
    _aimHOf: function (o) { return (o && o.aimH != null) ? +o.aimH : this.AIM_H; },
    _leadOf: function (o) { return (o && o.lead != null) ? +o.lead : this.LEAD; },

    /* 夹角（度）：视线方向与"地面切平面"的夹角，向下为正 */
    pitchOf: function (v, h, o) {
      return Math.atan2(v - this._aimHOf(o), Math.max(0.4, h + this._leadOf(o))) * 180 / Math.PI;
    },

    /* 通用向量小工具（避免依赖 THREE） */
    _n: function (a) {
      var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    _sub: function (a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; },
    _add: function (a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; },
    _mul: function (a, k) { return [a[0] * k, a[1] * k, a[2] * k]; },
    _dot: function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; },

    /* 已知锚点/方位/水平距离/竖直高度 → 机位与视线目标 */
    place: function (o, h, v) {
      var base = this._add(o.anchor, this._mul(o.back, h));
      var pos = this._add(base, this._mul(o.up, v));
      /* 视线目标：锚点上方 AIM_H，再往前（相机反向）LEAD —— 
         "往前"= -back（back 指向机位那一侧）。 */
      var fwd = this._mul(o.back, -1);
      var look = this._add(o.anchor, this._mul(o.up, this._aimHOf(o)));
      look = this._add(look, this._mul(fwd, this._leadOf(o)));
      return { pos: pos, look: look };
    },

    /* 机位半径处需要的最小竖直高度（不埋土） */
    _vNeedGround: function (o, h) {
      var p = this.place(o, h, 0).pos;
      var L = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) || 1;
      var u = [p[0] / L, p[1] / L, p[2] / L];
      var g = o.groundAt(u) || 0;
      var aL = Math.sqrt(o.anchor[0] * o.anchor[0] + o.anchor[1] * o.anchor[1] + o.anchor[2] * o.anchor[2]) || 1;
      var aGh = o.groundAt([o.anchor[0] / aL, o.anchor[1] / aL, o.anchor[2] / aL]) || 0;
      /* 机位要在地面之上 GAP：机位半径 = anchorR + v_eff，地面半径 = R+g
         所以 v 至少 = (g - aGh) + GAP（同一径向基准下比较） */
      return (g - aGh) + this.GAP;
    },

    /* 视线是否被地形挡住（沿 pos→look 采样，任何一点进土即判挡） */
    _sightBlocked: function (o, pos, look) {
      var n = Math.max(2, this.SIGHT_N);
      for (var i = 1; i <= n; i++) {
        var t = i / (n + 1);
        var q = [pos[0] + (look[0] - pos[0]) * t,
          pos[1] + (look[1] - pos[1]) * t,
          pos[2] + (look[2] - pos[2]) * t];
        var L = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) || 1;
        var g = o.groundAt([q[0] / L, q[1] / L, q[2] / L]) || 0;
        if (L < o.R + g + 0.06) return true;
      }
      return false;
    },

    /* ============================================================
     * 主求解
     * ============================================================ */
    solve: function (o) {
      if (!o || !o.anchor || !o.up || !o.back) return null;
      /* v158.69：下限从 2.4 放到 0.25 —— "人眼"机位（0.35m）此前被这行夹成
         2.4m，等于退化成"贴背后看"，压根不是人眼。 */
      var d = Math.max(0.25, Math.min(30, +o.dist || 6));
      var hMin = d * this.H_MIN_K, hMax = d * this.H_MAX_K;

      /* ---- ① 水平距离：用户滚轮是唯一主人（坡度不许改它） ---- */
      var h = Math.max(hMin, Math.min(hMax, d));

      /* ---- ② 竖直高度：先按用户想看的俯角起算 ---- */
      var wishDeg = (o.pitchWish == null ? 0 : o.pitchWish * 180 / Math.PI);
      wishDeg = Math.max(this.PITCH_MIN, Math.min(this.PITCH_MAX, wishDeg));
      var v = this._aimHOf(o) + Math.tan(wishDeg * Math.PI / 180) * (h + this._leadOf(o));

      /* ---- ③ 不埋土：机位处地面更高就抬 ---- */
      var vGround = this._vNeedGround(o, h);
      if (v < vGround) v = vGround;

      /* ---- ④ 视线不被坡挡：抬到看得见为止（不缩水平距离） ---- */
      var guard = 0;
      while (guard++ < 14) {
        var pl = this.place(o, h, v);
        if (!this._sightBlocked(o, pl.pos, pl.look)) break;
        v += 0.45;
      }

      /* ---- ⑤ 夹角收敛：被坡顶高导致俯角超限时，先把 h 放到上限 ---- */
      var hClamped = false;
      if (this.pitchOf(v, h) > this.PITCH_MAX + 0.5 && h < hMax) {
        h = hMax;
        hClamped = true;
        var vG2 = this._vNeedGround(o, h);
        if (v < vG2) v = vG2;
      }

      /* ---- ⑥ 平滑：上抬果断、下落稍快（都不许一帧跳完） ---- */
      var prev = (o.prevV == null || !isFinite(o.prevV)) ? v : +o.prevV;
      var dt = Math.max(0.001, Math.min(0.1, +o.dt || 0.016));
      var tau = (v > prev) ? this.TAU_UP : this.TAU_DOWN;
      var k = 1 - Math.exp(-dt / tau);
      var vOut = prev + (v - prev) * k;
      /* 不许因为平滑而低于"不埋土"的下限（否则会短暂穿地） */
      if (vOut < vGround) vOut = vGround;

      var pl2 = this.place(o, h, vOut);
      return {
        pos: pl2.pos, look: pl2.look,
        h: +h.toFixed(3), v: +vOut.toFixed(3),
        pitchDeg: +this.pitchOf(vOut, h).toFixed(2),
        targetPitchDeg: +this.pitchOf(v, h).toFixed(2),
        lifted: +(v - (this._aimHOf(o) + Math.tan(wishDeg * Math.PI / 180) * (h + this._leadOf(o)))).toFixed(2),
        hClamped: hClamped,
        vClamped: Math.abs(vOut - v) > 0.01
      };
    }
  };

  G.surfCam = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;   /* 单测直取 */
})(typeof GAME !== 'undefined' ? GAME : (typeof window !== 'undefined' ? window : globalThis));
