/* ============================================================
 * js/atmo.js —— 大气层 / 近地飞行的「速度 → 高度 → 姿态」模型
 * ------------------------------------------------------------
 * v158.68（老板十条）把飞行拆成两个区：
 *   · **近地面（ground）**：速度决定高度（5~20 m/s → 5~20 m，
 *     20~30 m/s → 20~231 m 逐渐攀升），姿态自动贴合地形走势，
 *     干预后 3 秒静止、2 秒内缓慢恢复与地面平行，着陆平行下降；
 *   · **太空（space）**：>30 m/s 或离地 >231 m，自由姿态，WASD 决定方向。
 *
 * 这里是**纯数学**（不引 THREE、不读 GAME.state），所以能直接单测：
 * 给一组假地形高就能算出该抬多少头，不用真跑场景。
 * map3d 只负责"取地形采样点 + 把结果施加到 head/半径"。
 *
 * ⚠️ 口径（与 map3d 一致，改之前先看这条）：
 *   · 高度一律是**离地高度 AGL**（m），不是球心距；
 *   · 俯仰一律是**相对当地水平面**的弧度，抬头为正；
 *   · 速度 v 是标量（m/s），倒退为负。
 * ============================================================ */
(function () {
  if (typeof GAME === 'undefined') return;
  var A = {};

  /* ---------- 速度带 ---------- */
  A.V_IDLE = 0;        /* 静止 */
  A.V_CRUISE_LO = 5;   /* 近地巡航下限：低于它高度压到 H_FLOOR */
  A.V_CRUISE_HI = 20;  /* 巡航上限：5→20 m/s 对应 5→20 m */
  A.V_SPACE = 30;      /* 超过它就进入"太空飞行程序"（高度持续攀升） */

  /* ---------- 第一宇宙速度（v158.71 老板） ----------
   * 老板：「根据星球直径设置第一宇宙速度，平均速度 80m 为第一宇宙速度，
   *   也就是不会飞出星球引力范围」。
   * 星球半径 R=300m（直径 600m）。80 m/s 定标为环绕速度 ⇒ 再快就"逃逸"。
   * 做法不是加一条真引力积分（游戏里没有万有引力），而是把两件事一起钉死：
   *   ① 速度硬上限 = V_ESCAPE（Q 按到底也只到 80）；
   *   ② 高度硬上限 = H_GRAV（离地 1.2R = 360m），即使 80 m/s 也只爬到边界，
   *      再不会出现 v=120 → 目标高度 5631m 那种"一加速就飞出球体"。
   * H_GRAV 取 1.2R 而不是更高：从 360m 俯视，星球仍占满视野下缘；
   *   再高就只剩一颗小球挂在黑底上（v158.65 已报的"高空全黑"，不重犯）。 */
  A.V_ESCAPE = 80;     /* 第一宇宙速度（m/s）：速度上限 */
  A.H_GRAV = 360;      /* 引力边界（离地 m）= 1.2R：高度上限 */

  /* ---------- 高度带（AGL, m） ---------- */
  A.H_FLOOR = 5;       /* 贴地下限：巡航速度下的最低离地 */
  A.H_CRUISE = 20;     /* v=20 时的高度 */
  A.H_CEIL = 231;      /* v=30 时的高度（= 大气层顶，再高就进太空） */
  /* ⛔ v158.71 退役：H_SPACE_K=60（>30 m/s 每 1 m/s 再抬 60m）。
     老板给了速度上限 80 ⇒ 旧斜率会算出 3231m（10.8R），等于飞出引力范围。
     去向：30~80 段改线性收敛到 H_GRAV(360m)，斜率 = (360−231)/50 ≈ 2.58。 */

  /* ---------- 进入大气层的限速 ---------- */
  A.ENTRY_V = 10;      /* 不管进来多快，先收到 10 m/s（老板「默认降低到10m每秒」） */
  A.ENTRY_WIN = 1.6;   /* 限速窗口（s）：窗口内强制收敛，之后玩家自己加减速 */
  A.ENTRY_K = 4.2;     /* 收敛速率（1/s）：τ≈0.24s，"快速"但不瞬移 */

  /* ---------- 姿态 ---------- */
  A.GEAR_MAX = 0.21;   /* 贴合地形坡度的最大俯仰（rad ≈12°） */
  A.LEVEL_DELAY = 3.0; /* 玩家最后一次动姿态后多久开始回平行（s） */
  A.LEVEL_TIME = 2.0;  /* 回平行的时长（s）：从 0 到完全贴合 */
  A.LEVEL_RATE = 1.1;  /* 回平行的角速度上限（rad/s ≈63°/s）—— 2 秒够走 12° */

  /* ---------- 其它 ---------- */
  A.ALT_K = 1.7;       /* 高度一阶跟随（1/s）：τ≈0.59s，"缓慢且果断" */
  A.ALT_MAX_RATE = 26; /* 近地高度变化率上限（m/s）：20→231m 不会一秒弹上去 */
  A.ALT_MAX_RATE_SPACE = 220; /* 太空攀升速率上限（m/s）：>30 m/s 后要"持续攀升" */
  A.THR_TICK = 0.14;   /* 加速档位脉冲间隔（s）：按住时每 0.14s 走一档 */
  A.BOARD_RANGE = 6;   /* 登机距离（m，水平切平面）：远了按 F 无效 */

  /* ============================================================
   * altOf(v) —— 速度 → 目标离地高度
   * ------------------------------------------------------------
   * 分段（老板原话「5m到20m…超过20m每秒 20~231m 之间…逐渐攀升」）：
   *   v ≤ 5        → 5 m            （贴着地面飞）
   *   5 < v ≤ 20   → 5 → 20 线性
   *   20 < v ≤ 30  → 20 → 231 指数  （低空爬升：越加速抬得越快，但连续）
   *   30 < v < 80  → 231 → 360 线性（太空程序：缓慢攀升到引力边界）
   *   v ≥ 80       → 360（封顶：第一宇宙速度，不再升高）
   * 用指数而不是线性，是因为 20→30 m/s 要覆盖 20→231m：线性会在
   *   v=21 时突然要 41m，玩家看到的是"一加速就弹起来"。
   * 30→80 段反过来用**线性**：231→360 只有 129m 的余量，指数会把大部分
   *   高度压在最后几档，玩家看到的是"最后一下猛跳"。
   * ============================================================ */
  A.altOf = function (v) {
    v = +v || 0;
    if (v <= A.V_CRUISE_LO) return A.H_FLOOR;
    if (v <= A.V_CRUISE_HI) {
      var t = (v - A.V_CRUISE_LO) / (A.V_CRUISE_HI - A.V_CRUISE_LO);
      return A.H_FLOOR + (A.H_CRUISE - A.H_FLOOR) * t;
    }
    if (v <= A.V_SPACE) {
      var k = Math.log(A.H_CEIL / A.H_CRUISE) / (A.V_SPACE - A.V_CRUISE_HI);
      return A.H_CRUISE * Math.exp(k * (v - A.V_CRUISE_HI));
    }
    if (v >= A.V_ESCAPE) return A.H_GRAV;
    var kg = (A.H_GRAV - A.H_CEIL) / (A.V_ESCAPE - A.V_SPACE);
    return A.H_CEIL + (v - A.V_SPACE) * kg;
  };

  /* band(v)：给 HUD/探针的语义档位（不参与计算，只做展示与断言口径） */
  A.band = function (v) {
    v = +v || 0;
    if (v < -0.01) return 'back';
    if (v < A.V_CRUISE_LO) return 'idle';
    if (v <= A.V_CRUISE_HI) return 'cruise';
    if (v <= A.V_SPACE) return 'climb';
    return 'space';
  };

  /* ============================================================
   * tier(n) —— 加减速档位（老板「1-5 每点击增减1，6-10 为2，11-20 为3，后续 5」）
   * n 是**这一次挪杆链上的第几次脉冲**（松手归零）。
   * 效果：按住 0.7s（5 档）才到 5 m/s，1.4s 到 15，2.8s 到 45 ——
   *   起手轻、后段重，正好是"别一按就窜出去"。
   * ============================================================ */
  A.tier = function (n) {
    n = Math.max(1, Math.floor(+n || 1));
    if (n <= 5) return 1;
    if (n <= 10) return 2;
    if (n <= 20) return 3;
    return 5;
  };

  /* ============================================================
   * entrySlew(v, dt) —— 进入大气层的限速（只在窗口内调用）
   * 一阶收敛到 ENTRY_V；差 <0.15 直接落定，避免探针读到 10.0000001。
   * ⚠️ 只降不升：玩家已经低于 10 m/s 时原样返回（否则"减速进大气层"
   *   反而被弹回 10，是反手感）。
   * ============================================================ */
  A.entrySlew = function (v, dt) {
    v = +v || 0;
    if (v <= A.ENTRY_V) return v;
    var k = 1 - Math.exp(-A.ENTRY_K * Math.max(0, dt || 0));
    var nv = v + (A.ENTRY_V - v) * k;
    if (nv - A.ENTRY_V < 0.15) return A.ENTRY_V;
    return nv;
  };

  /* ============================================================
   * gearPitch(s) —— 地形贴合的目标俯仰
   * s = { d: [米, ...], h: [相对脚下的高差, ...] }（2~4 个前向采样点）
   * 每个点的坡度 = h/d，近处权重高（1, 1/2, 1/3…），加权平均后 atan 成角。
   * 封顶 ±GEAR_MAX：坡再陡也不让机头对着土（老板第 2/3 条的根）。
   * 采样点必须**沿机头水平方向**取，不能沿 head（含俯仰）—— 否则
   *   抬头时采样点跑到天上，地形高恒为 0，配平会一路把机头压回 0。
   * ============================================================ */
  A.gearPitch = function (s) {
    if (!s || !s.h || !s.h.length) return 0;
    var acc = 0, wsum = 0;
    for (var i = 0; i < s.h.length; i++) {
      var d = Math.max(1, +(s.d && s.d[i]) || (i + 1) * 8);
      var hi = +s.h[i];
      if (!isFinite(hi)) continue;
      var w = 1 / (i + 1);
      acc += (hi / d) * w;
      wsum += w;
    }
    if (wsum < 1e-6) return 0;
    var p = Math.atan(acc / wsum);
    if (!isFinite(p)) return 0;
    return Math.max(-A.GEAR_MAX, Math.min(A.GEAR_MAX, p));
  };

  /* ============================================================
   * levelMix(since) —— 姿态回平行的混合系数（0..1）
   * since = 距玩家最后一次动姿态的秒数。
   *   < LEVEL_DELAY(3s) → 0（玩家还在飞，别抢杆）
   *   ≥ 3s → 在 LEVEL_TIME(2s) 内线性 0→1（缓慢恢复）
   * 返回 1 表示"完全按地形走势配平"，0 表示"完全玩家说了算"。
   * ============================================================ */
  A.levelMix = function (since) {
    var t0 = A.LEVEL_DELAY, t1 = A.LEVEL_TIME;
    if (!(since > t0)) return 0;
    var t = (since - t0) / Math.max(1e-6, t1);
    return Math.max(0, Math.min(1, t));
  };

  /* altSlew(cur, want, dt, capRate)：
     高度一阶跟随 + 速率上限（不瞬移）。capRate 省略时用近地档 26 m/s；
     太空区传 ALT_MAX_RATE_SPACE（老板第 5 条「高度持续攀升」要更快）。 */
  A.altSlew = function (cur, want, dt, capRate) {
    cur = +cur || 0; want = +want || 0;
    var k = 1 - Math.exp(-A.ALT_K * Math.max(0, dt || 0));
    var n = cur + (want - cur) * k;
    var cap = (+capRate || A.ALT_MAX_RATE) * Math.max(0, dt || 0);
    if (n - cur > cap) n = cur + cap;
    if (cur - n > cap) n = cur - cap;
    return n;
  };

  /* smooth(cur, want, k, dt)：通用一阶（k 是 1/s） */
  A.smooth = function (cur, want, k, dt) {
    cur = +cur || 0; want = +want || 0;
    var a = 1 - Math.exp(-Math.max(0.0001, k) * Math.max(0, dt || 0));
    return cur + (want - cur) * a;
  };

  GAME.atmo = A;
})();
