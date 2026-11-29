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
    planet:  { shape: 'orb', color: '#7fc4ff', label: '星球' }
  };

  /* 显示半径（米）：**自适应** —— 取"最近的重要地点 × 1.7"，再夹在上下限里。
     固定 140m 的问题（实机 v15872-C 抓出）：最近的城在 1km 外，图上什么都没有；
     而固定 1km 又会让脚边的飞船挤成中心一个点。所以让量程自己找。 */
  MM.RANGE = { walk: 140, fly: 420, space: 0 };
  MM.RANGE_MIN = { walk: 120, fly: 240 };
  MM.RANGE_MAX = { walk: 1600, fly: 3200 };
  MM.MAX_BLIPS = 28;       /* 同屏最多 28 个 —— 再多就看不清谁是谁 */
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
        if (d2) out.push({ kind: 'village', dir: d2, label: '村社', ci: +k2 });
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
    return out;
  };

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
      return out;
    }

    /* ---- 地面：以自己为中心的极坐标 ---- */
    var spots = MM.spots(opt.M);
    var raw = [], near = Infinity;
    for (var i0 = 0; i0 < spots.length; i0++) {
      var s0 = spots[i0];
      var p0 = MM.polarOf(selfDir, basis, s0.dir, R);
      raw.push({ kind: s0.kind, label: s0.label, ci: s0.ci, dist: p0.dist,
        rel: MM.relOf(p0.bearing, heading) });
      if (p0.dist < near) near = p0.dist;
    }
    /* 量程：最近地点 × 1.7，夹在 [MIN, MAX]；没有地点就用默认 */
    var kmin = (mode === 'fly') ? MM.RANGE_MIN.fly : MM.RANGE_MIN.walk;
    var kmax = (mode === 'fly') ? MM.RANGE_MAX.fly : MM.RANGE_MAX.walk;
    var range = (mode === 'fly') ? MM.RANGE.fly : MM.RANGE.walk;
    if (isFinite(near)) range = Math.max(kmin, Math.min(kmax, near * 1.7));
    out.range = Math.round(range);
    var list = [];
    for (var i1 = 0; i1 < raw.length; i1++) {
      if (raw[i1].dist <= range) list.push(raw[i1]);
    }
    /* 飞船（步行时）/ 人物（飞行时）：只画"另一个"。
       ⚠️ 它不参与量程（贴身目标会把量程压到 120m，城就全出画了）。 */
    if (opt.otherDir && opt.otherDir.length === 3) {
      var q = MM.polarOf(selfDir, basis, MM._n(opt.otherDir), R);
      if (q.dist <= Math.max(range, MM.RANGE_MIN.walk)) {
        list.push({ kind: opt.otherKind || 'ship', label: opt.otherLabel || '飞行器',
          dist: q.dist, rel: MM.relOf(q.bearing, heading) });
      }
    }
    /* 近的先画、最多 28 个：远处一堆小点在屏幕上没有信息量 */
    list.sort(function (a, b) { return a.dist - b.dist; });
    out.blips = list.slice(0, MM.MAX_BLIPS);
    return out;
  };

  GAME.minimap = MM;
  if (typeof module !== 'undefined' && module.exports) module.exports = MM;
})();
