/* ============================================================
 * js/minimap.js —— 小地图 / 仪表盘的数据层（纯计算，可单测）
 * ------------------------------------------------------------
 * v158.72（老板「梳理并设置地图缩略图和仪表盘（建议放左上角）」）
 *
 * 三种模式，各自"着重显示"什么（老板原话）：
 *   space  太空飞行：星球 ↔ 飞船的位置关系（其他交给实现挑最有用的）
 *   fly    地面飞行：本星球的重要地点 / 元素 ↔ 飞船
 *   walk   地面步行：重要地点 / 元素 / 飞船 ↔ 人物
 *
 * 为什么单独成模块：
 *   · 这是**数据**不是画面：极坐标（方位角 + 距离）算一次，UI 只负责画。
 *   · 三个模式共用一套"重要地点"枚举与图标分类（ICONS），统一标准只在这里定义。
 *   · 纯函数：给一组城市/角色位置就能算出 blips，探针可以不需要 WebGL 直接断言。
 *
 * 坐标口径（与 map3d 一致）：
 *   · 单位方向向量（球面）；距离 = R × 夹角（弧长，米）；
 *   · 方位角 bearing：0 = 北，顺时针为正（单位度）；
 *   · rel = bearing − heading（-180..180）：0 = 正前方，用来把地图转成"上=前方"。
 * ============================================================ */
(function () {
  if (typeof GAME === 'undefined') return;
  var MM = {};

  /* ============================================================
   * 一、图标分类（唯一标准）
   * ------------------------------------------------------------
   * 形状分"是什么"，颜色分"是谁的" —— 两维分开，才不会出现
   *   "青色圆 = 己方城" 与 "青色圆 = 村社" 这种撞车。
   * 老板要求「梳理当前图标库，统一标准」：这里就是标准，
   *   画面上任何新元素都要先在这张表里登记，不许临时塞 emoji。
   * ============================================================ */
  MM.ICONS = {
    self:    { shape: 'chevron', color: '#ffe9a8', label: '我' },
    ship:    { shape: 'triangle', color: '#8fe3ff', label: '飞行器' },
    ownCity: { shape: 'square', color: '#6fe3ff', label: '己方城' },
    foeCity: { shape: 'square', color: '#ff6b6b', label: '敌方城' },
    village: { shape: 'dot', color: '#8dffb0', label: '村社' },
    camp:    { shape: 'diamond', color: '#ffc46b', label: '营地' },
    wonder:  { shape: 'star', color: '#ffd479', label: '奇观' },
    planet:  { shape: 'orb', color: '#7fc4ff', label: '星球' },
    /* v158.74（老板第 3 条「还有啥元素可以往这个世界里放？任务点、任务链？」）
       新登记两类世界元素 —— 各占一个形状/颜色，不与上面撞车：
       资源建筑（我方产地）= 菱形青绿；任务点 = 金色三角（"去做点事"）。 */
    plant:   { shape: 'diamond', color: '#7fe3c0', label: '资源建筑' },
    quest:   { shape: 'triangle', color: '#ffe08a', label: '任务点' },
    /* v160.8（增量）：行军中的队伍 —— 用橙色箭头，和“任务点”的金三角分开。 */
    march:   { shape: 'arrow', color: '#ffb86b', label: '行军' },
    beacon:  { shape: 'triangle', color: '#ff6b6b', label: '信标' }
  };

  /* 显示半径（米）：**自适应** —— 取"最近的重要地点 × 1.7"，再夹在上下限里。
     固定 140m 的问题（实机 v15872-C 抓出）：最近的城在 1km 外，图上什么都没有；
     而固定 1km 又会让脚边的飞船挤成中心一个点。所以让量程自己找。 */
  MM.RANGE = { walk: 140, fly: 420, space: 0 };
  /* v160.2（老板第 5 条「左上角的地图实现没看到有什么改善」）：
     下限 120/240 → **260/300**。病根：量程 = 最近目标 ×1.7，
     而出生点旁边就有城（3m）和产地（十几米）→ 量程被压到 120m，
     整张图上所有点挤在中心 20px 内、外面一大片空 —— 读起来"什么都没有"。
     抬高下限后点散开，才看得出"谁在左、谁在前"。 */
  /* 2026-12-06（老板「再增大比例尺，让地图版面都有内容」）：下限抬到 500/800，
     上限 5000/8000 —— 出生点周围的城/村/产地都能进盘，而不是只占中心两圈。 */
  MM.RANGE_MIN = { walk: 500, fly: 800 };
  MM.RANGE_MAX = { walk: 5000, fly: 8000 };
  /* 2026-12-05（老板「比例尺太大，全挤在中心一点，没有区分度」）：
     径向改为**对数刻度** —— 近处 3/10/30m 拉开，远处 1km+ 压缩。
     d0=8m：贴身与近景的差异被放大，同时不丢远处目标。 */
  MM.RADIAL_D0 = 8;
  MM.radialFrac = function (dist, range) {
    var d = Math.max(0, +dist || 0);
    var R0 = Math.max(1, +range || 140);
    var k = Math.log(1 + d / MM.RADIAL_D0) / Math.log(1 + R0 / MM.RADIAL_D0);
    return Math.max(0, Math.min(1, k));
  };
  MM.MAX_BLIPS = 28;       /* 同屏最多 28 个 —— 再多就看不清谁是谁 */
  /* ============================================================
   * v158.74（老板第 7 条「左上角地图绿点好多，根本分不清」）
   * ------------------------------------------------------------
   * 病根不是"点太小"，是**同类点太多**：村社一格一个，一颗球上有几十个，
   * 全画上去就是一撮绿芝麻，谁也认不出哪是哪个。
   * 两条规则（都在这层做完，UI 只管画）：
   *   ① 分档上限：城市/奇观/任务点全画（玩家真的会去），村社最多 6 个、
   *      营地 4 个、资源建筑 6 个 —— 按**由近到远**取；
   *   ② 就近合并：同 kind、方位差 < CLUSTER_DEG、距离差 < 量程 6% 的点
   *      并成一个（保留最近的坐标 + `count` 计数，UI 在点旁标 ×N）。
   * 这样"一串绿点"会变成"3 个绿点 ×5"，信息量反而更高。
   * ============================================================ */
  MM.KIND_CAP = { ownCity: 99, foeCity: 99, wonder: 99, quest: 99,
    village: 6, camp: 4, plant: 6, march: 9, ship: 1, self: 1, planet: 99 };
  MM.CLUSTER_DEG = 9;
  MM.CLUSTER_FRAC = 0.06;
  MM.BLIP_MIN_PX = 8;      /* 贴身目标也不许压在中心：至少离圆心 8px */

  MM._n = function (a) {
    var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  MM._dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
  MM._cross = function (a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  };

  /* 以 up 为天顶的切平面基（east/north）。与 map3d.avatarBasis 同一口径：
     north 取"投影到切平面的世界北"，极点附近退化时换参考轴。 */
  MM.basisOf = function (up) {
    var ref = (Math.abs(up[1]) < 0.92) ? [0, 1, 0] : [0, 0, 1];
    var east = MM._n(MM._cross(ref, up));
    var north = MM._cross(up, east);
    var nl = Math.sqrt(north[0] * north[0] + north[1] * north[1] + north[2] * north[2]) || 1;
    return { east: east, north: [north[0] / nl, north[1] / nl, north[2] / nl], up: up };
  };

  /* 目标方向 → { bearing: 0..360（北=0，顺时针）, dist: 米 } */
  MM.polarOf = function (selfDir, basis, tgtDir, R) {
    var d = MM._dot(selfDir, tgtDir);
    d = Math.max(-1, Math.min(1, d));
    var dist = R * Math.acos(d);
    /* 把目标投影到切平面：tgt − self·(tgt·self) */
    var v = [
      tgtDir[0] - selfDir[0] * d,
      tgtDir[1] - selfDir[1] * d,
      tgtDir[2] - selfDir[2] * d
    ];
    if (v[0] * v[0] + v[1] * v[1] + v[2] * v[2] < 1e-12) return { bearing: 0, dist: dist };
    var x = MM._dot(v, basis.east), y = MM._dot(v, basis.north);
    var brg = Math.atan2(x, y) * 180 / Math.PI;    /* 北=0，东=90 */
    if (brg < 0) brg += 360;
    return { bearing: brg, dist: dist };
  };

  MM.relOf = function (bearing, headingDeg) {
    var r = bearing - headingDeg;
    while (r > 180) r -= 360;
    while (r < -180) r += 360;
    return r;
  };

  /* ============================================================
   * 二、重要地点枚举（唯一出口）
   * ------------------------------------------------------------
   * 只收"玩家真的会想去"的东西：城（按归属分色）、村社、营地、奇观。
   * 不画资源/野怪 —— 那些每格都有，画上去就是一片噪点。
   * 全部按"当前星球"取（map3d 的地表/近景只服务当前星球）。
   * ============================================================ */
  MM.spots = function (M) {
    var out = [];
    var SP = GAME.sphere;
    function dirOfCi(ci) {
      if (!SP || !SP.cells) return null;
      var c = SP.cells[ci | 0];
      return (c && c.dir) ? c.dir : null;
    }
    /* ① 城市（含敌方 / 行政城）—— kind 由 map3d.cellKind 给 */
    try {
      var cs = (GAME.cities && GAME.cities.all) ? GAME.cities.all()
        : ((GAME.state && GAME.state.cities) || []);
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i];
        if (!c || c.ci == null) continue;
        var d = dirOfCi(c.ci);
        if (!d) continue;
        var k = (M && M.cellKind && M.cellKind[c.ci]) || 'own';
        out.push({
          kind: (k === 'own') ? 'ownCity' : 'foeCity',
          dir: d, label: c.name || '城', ci: c.ci
        });
      }
    } catch (e1) { }
    /* ② 村社 */
    try {
      var vs = (GAME.state && GAME.state.villages) || {};
      for (var k2 in vs) {
        var d2 = dirOfCi(k2);
        if (d2) {
          var _vr = (GAME.village && GAME.village.peek) ? GAME.village.peek(+k2) : null;
          if (!(_vr && _vr.dead)) out.push({ kind: 'village', dir: d2, label: '村社', ci: +k2 });
        }
      }
    } catch (e2) { }
    /* ③ 营地 */
    try {
      var cf = (GAME.camp && GAME.camp.found) ? GAME.camp.found() : {};
      for (var k3 in cf) {
        var d3 = dirOfCi(k3);
        if (d3) out.push({ kind: 'camp', dir: d3, label: '营地', ci: +k3 });
      }
    } catch (e3) { }
    /* ③b v161.40：玩家三色信标（红/绿/蓝）—— 小地图与标尺共用。 */
    try {
      var _bs = (GAME.state && GAME.state.beacons) || [];
      for (var _bi = 0; _bi < _bs.length; _bi++) {
        var _b = _bs[_bi];
        if (_b && _b.dir && _b.dir.length === 3) out.push({
          kind: 'beacon', dir: _b.dir, label: (_b.c || '') + '信标',
          beacon: _b.c || 'red', color: ({ red: '#ff5a5a', green: '#5dff8a', blue: '#6fb4ff' })[_b.c] || '#ffd479'
        });
      }
    } catch (eB) { }

    /* ④ 资源建筑（我方产地）：v158.74 新增 —— 玩家自己建的东西当然要能在地图上找到 */
    try {
      var RS = GAME.resource;
      if (RS && RS.plantsOf) {
        var pid = (GAME.state && GAME.state.mapPlanetId != null) ? GAME.state.mapPlanetId : null;
        var pls = RS.plantsOf(null, pid) || [];
        for (var i4 = 0; i4 < pls.length; i4++) {
          var e4 = pls[i4];
          if (!e4 || e4.ci == null) continue;
          var d4 = dirOfCi(e4.ci);
          if (d4) out.push({ kind: 'plant', dir: d4, label: (e4.type || '产地'), ci: e4.ci });
        }
      }
    } catch (e4) { }
    /* ⑤ 奇观（按当前地图星球） */
    try {
      var wd = (GAME.wonderOf && GAME.state)
        ? GAME.wonderOf(GAME.state.mapPlanetId != null ? GAME.state.mapPlanetId : GAME.state.activePlanet) : null;
      if (wd && wd.ci != null) {
        var d5 = dirOfCi(wd.ci);
        if (d5) out.push({ kind: 'wonder', dir: d5, label: wd.name || '奇观', ci: wd.ci });
      }
    } catch (e5) { }
    /* ⑥ 任务点（v158.74：世界元素的第一类，见 js/worldmark.js） */
    try {
      var WM = GAME.worldmark;
      if (WM && WM.openPoints) {
        var ops = WM.openPoints() || [];
        for (var i6 = 0; i6 < ops.length; i6++) {
          var e6 = ops[i6];
          if (e6 && e6.dir) out.push({ kind: 'quest', dir: e6.dir, label: '任务点', ci: e6.ci });
        }
      }
    } catch (e6) { }
    /* ⑦ 行军中的队伍（v160.8 增量）：从出发城到目标格按进度插值。
       小地图上能看见“我的队在哪”，而不是只有到达后的城/野地。 */
    try {
      var ms = (GAME.state && GAME.state.marches) || [];
      for (var i7 = 0; i7 < ms.length; i7++) {
        var m7 = ms[i7];
        if (!m7) continue;
        var c7 = GAME.cityById ? GAME.cityById(m7.cityId) : null;
        var a7 = c7 ? dirOfCi(c7.ci) : null;
        var b7 = dirOfCi(m7.tci);
        if (!a7 || !b7) continue;
        var p7 = m7.returning
          ? 1 - Math.max(0, Math.min(1, (m7.returnElapsed || 0) / Math.max(1, m7.returnTotal || 1)))
          : Math.max(0, Math.min(1, (m7.elapsed || 0) / Math.max(1, m7.totalTime || 1)));
        var d7 = slerpDir(a7, b7, p7);
        if (d7) out.push({ kind: 'march', dir: d7, label: '行军', ci: m7.tci });
      }
    } catch (e7) { }
    return out;
  };

  /* 球面方向插值（行军位置用）；退化时取起点 */
  function slerpDir(a, b, t) {
    var A = MM._n(a), B = MM._n(b);
    var d = Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]));
    var ang = Math.acos(d);
    if (ang < 1e-6) return [A[0], A[1], A[2]];
    var s = Math.sin(ang), k0 = Math.sin((1 - t) * ang) / s, k1 = Math.sin(t * ang) / s;
    return [A[0] * k0 + B[0] * k1, A[1] * k0 + B[1] * k1, A[2] * k0 + B[2] * k1];
  }

  /* ============================================================
   * 三、三种模式的构建
   * ------------------------------------------------------------
   * 输入 opt：
   *   mode    'walk' | 'fly' | 'space'
   *   R       星球半径
   *   selfDir 角色（步行=人物 / 飞行=飞船）单位方向
   *   heading 朝向（度，0=北，顺时针）
   *   speed   当前速度（m/s）· alt 离地高度（m）· range 球心距（m）
   *   agl     离地高度（飞行时）
   * 输出 data：纯数据，UI 只画。
   * ============================================================ */
  MM.build = function (opt) {
    opt = opt || {};
    var mode = opt.mode || 'walk';
    var R = +opt.R || 300;
    var selfDir = opt.selfDir && opt.selfDir.length === 3
      ? MM._n(opt.selfDir) : null;
    var heading = +opt.heading || 0;
    var out = {
      mode: mode, heading: heading, range: 0,
      self: { x: 0, y: 0 }, blips: [], planet: null,
      readout: {
        spd: +(opt.speed || 0).toFixed(1),
        alt: +(opt.alt == null ? 0 : opt.alt).toFixed(0),
        range: +(opt.range == null ? 0 : opt.range).toFixed(0)
      },
      icons: MM.ICONS
    };
    if (!selfDir) return out;
    var basis = MM.basisOf(selfDir);

    /* ---- 太空：星球 ↔ 飞船 ---- */
    if (mode === 'space') {
      /* 太空里"星球在哪"= 球心方向 = 脚下的 −radial。
         画面上用"离地高度 / 球心距"两条读数 + 一个按距离缩放的星球盘。 */
      /* alt 优先用调用方给的**真实离地**（含地形、与 HUD 同源）；
         没有时才退回"球心距 − R"（那是球面基准，会比真实离地大一点）。 */
      out.planet = {
        kind: 'planet',
        alt: (opt.alt != null) ? Math.max(0, +opt.alt) : Math.max(0, +(opt.range || 0) - R),
        range: +(opt.range || 0)
      };
      out.readout.planet = +(opt.range || 0);
      /* ============================================================
       * v158.74（老板第 8 条）：太空模式要**着重显示各星球与飞船的位置关系**。
       * 星系布局全部来自 GAME.system（纯数据）：太阳在边缘、邻居按方向/距离排，
       * 这里只把它们换成"相对自己的方位角 + 距离"交给 UI 画。
       * 半径按 dist 归一化（远=小），太阳固定贴边 —— 与 3D 场景的观感一致。
       * ============================================================ */
      try {
        var SYS = GAME.system;
        if (SYS && SYS.layout) {
          var L = SYS.layout();
          var moon = [], mx = 1;
          /* 以"我在星球外侧"为原点：本星球在 −radial 方向（正下方），
             太阳/邻居则按世界方向减去本星球方向来算相对方位。 */
          var me = selfDir;
          function relTo(d, dist) {
            var p = MM.polarOf(me, basis, d, R);
            return { rel: MM.relOf(p.bearing, heading), dist: dist };
          }
          /* 太阳 */
          var sunRel = relTo(L.sun.dir, L.sun.dist);
          moon.push({ kind: 'quest', label: '太阳', rel: sunRel.rel, dist: L.sun.dist,
            sun: true, ang: Math.asin(Math.min(0.9, L.sun.radius / Math.max(1, L.sun.dist))) });
          for (var mi = 0; mi < L.planets.length; mi++) {
            var pp = L.planets[mi];
            var rr2 = relTo(pp.dir, pp.dist);
            moon.push({ kind: 'planet', label: pp.name, id: pp.id, rel: rr2.rel,
              dist: pp.dist, ang: Math.asin(Math.min(0.9, pp.radius / Math.max(1, pp.dist))) });
            if (pp.dist > mx) mx = pp.dist;
          }
          out.system = { bodies: moon, maxDist: mx, extent: L.extent };
        }
      } catch (eSys) { }
      return out;
    }

    /* ---- 地面：以自己为中心的极坐标 ---- */
    var spots = MM.spots(opt.M);
    var raw = [], near = Infinity;
    for (var i0 = 0; i0 < spots.length; i0++) {
      var s0 = spots[i0];
      var p0 = MM.polarOf(selfDir, basis, s0.dir, R);
      raw.push({ kind: s0.kind, label: s0.label, ci: s0.ci, dist: p0.dist,
        rel: MM.relOf(p0.bearing, heading), beacon: s0.beacon || null, color: s0.color || null });
      if (p0.dist < near) near = p0.dist;
    }
    /* ============================================================
     * v160.2（老板第 5 条「左上角的地图实现没看到有什么改善」）
     * ------------------------------------------------------------
     * 旧版量程 = **最近**目标 × 1.7。
     * 病根：出生点脚下就有一座城（3m）+ 几个产地（十几米）→ 量程被压到 120m，
     *   而"真正想知道的东西"（别的城、营地、奇观）都在几百米外，
     *   全被 `dist <= range` 过滤掉 —— 图上永远只有中心一小撮点，外面一大片空。
     * 现在取 **第 3 近** × 2.2（跳过脚下那几个贴身目标），
     *   这样量程由"周围一圈真正的地点"决定，而不是由"脚边的东西"决定。
     * ============================================================ */
    var kmin = (mode === 'fly') ? MM.RANGE_MIN.fly : MM.RANGE_MIN.walk;
    var kmax = (mode === 'fly') ? MM.RANGE_MAX.fly : MM.RANGE_MAX.walk;
    var range = (mode === 'fly') ? MM.RANGE.fly : MM.RANGE.walk;
    if (raw.length) {
      var _ds = raw.map(function (r) { return r.dist; }).sort(function (a, b) { return a - b; });
      /* 取「第 3 近 × 2.2」与「p70」的较大者：
         · 第 3 近 —— 跳过脚下那几个贴身目标（城就在 3m，否则量程被压成 0）；
         · p70 —— 保证**大部分目标真的落在盘内**，而不是全挤进中心几个像素。 */
      var _pick = _ds[Math.min(2, _ds.length - 1)] * 2.2;
      var _p70 = _ds[Math.min(_ds.length - 1, Math.floor(_ds.length * 0.7))];
      var _r2 = Math.max(_pick, _p70 * 1.12);
      if (isFinite(_r2) && _r2 > 0) range = Math.max(kmin, Math.min(kmax, _r2));
    }
    out.range = Math.round(range);
    /* v160.2：**不再丢弃量程外的目标** —— 贴边显示（渲染层 kk clamp 到 1 并画成小三角）。
       旧版 `dist <= range` 直接过滤，于是"最近的城就在脚下、其它城全在 260m 外"
       的场合，图上永远只有中心一小撮点，外面一大片空。 */
    raw.sort(function (a, b) { return a.dist - b.dist; });
    var list = raw.slice(0, MM.MAX_BLIPS);
    /* 飞船（步行时）/ 人物（飞行时）：只画"另一个"。
       ⚠️ 它不参与量程（贴身目标会把量程压到 120m，城就全出画了）。 */
    if (opt.otherDir && opt.otherDir.length === 3) {
      var q = MM.polarOf(selfDir, basis, MM._n(opt.otherDir), R);
      if (q.dist <= Math.max(range, MM.RANGE_MIN.walk)) {
        list.push({ kind: opt.otherKind || 'ship', label: opt.otherLabel || '飞行器',
          dist: q.dist, rel: MM.relOf(q.bearing, heading) });
      }
    }
    /* ---- v158.74：① 分档上限（由近到远取） ---- */
    list.sort(function (a, b) { return a.dist - b.dist; });
    var _cap = MM.KIND_CAP, _used = {}, capped = [];
    for (var i2 = 0; i2 < list.length; i2++) {
      var b2 = list[i2];
      var lim = (_cap[b2.kind] == null) ? 8 : _cap[b2.kind];
      var n2 = _used[b2.kind] || 0;
      if (n2 >= lim) continue;
      _used[b2.kind] = n2 + 1;
      capped.push(b2);
    }
    /* ---- ② 就近合并：同 kind + 方位差 < 9° + 距离差 < 量程 6% ---- */
    var merged = [];
    for (var i3 = 0; i3 < capped.length; i3++) {
      var b3 = capped[i3], hit = null;
      for (var j3 = 0; j3 < merged.length; j3++) {
        var m3 = merged[j3];
        if (m3.kind !== b3.kind) continue;
        var dRel = Math.abs(((m3.rel - b3.rel) % 360 + 540) % 360 - 180);
        var dDst = Math.abs(m3.dist - b3.dist);
        if (dRel <= MM.CLUSTER_DEG && dDst <= range * MM.CLUSTER_FRAC) { hit = m3; break; }
      }
      if (hit) { hit.count = (hit.count || 1) + 1; continue; }
      merged.push({ kind: b3.kind, label: b3.label, ci: b3.ci, dist: b3.dist, rel: b3.rel, count: 1, beacon: b3.beacon || null, color: b3.color || null });
    }
    merged.sort(function (a, b) { return a.dist - b.dist; });
    out.blips = merged.slice(0, MM.MAX_BLIPS);
    return out;
  };

  GAME.minimap = MM;
  if (typeof module !== 'undefined' && module.exports) module.exports = MM;
})();
