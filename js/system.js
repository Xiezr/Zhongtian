/* ============================================================
 * js/system.js —— 恒星系（同一个恒星系里的多星球布局）
 * ------------------------------------------------------------
 * v158.74（老板第 8 条「当前星球所在空间给了多远，加 10 倍。尝试在同一个地图中
 *   加载多星球系统（世界观是同一个恒星系，玩家可以在星系制造星球，星球散落散布。
 *   太阳在边缘上，作为贴图提供光源，但是不可抵达）」）
 *
 * 为什么单独成模块：
 *   · 这是**布局**不是渲染：给一组星球就能算出"它在哪个方向、多远、多大"，
 *     探针不需要 WebGL 就能断言（jsdom 下也能跑）。
 *   · 太阳方位必须与光照**同源**：昼夜线（terminator）用的是 `map3d.LIGHT.az/el`，
 *     这里复用同一个方位角算方向 —— 否则"太阳画在左、光从右边来"。
 *   · 可抵达边界只有一条：`SYS.EXTENT`（= atmo.H_GRAV），太阳在 `SUN.dist`
 *     上万米外，离地高度上限连它的零头都到不了 —— **构造上不可抵达**。
 *
 * 纪律：
 *   · 纯读：不改 state、不改 map3d 的任何场；
 *   · 确定性：同一个星球 id + seed 每次都落在同一个方向/距离（读档不搬家）；
 *   · 不编数据：只画 state 里真实存在的星球（玩家造一颗，星系就多一颗）。
 * ============================================================ */
(function () {
  if (typeof GAME === 'undefined') return;
  var SYS = {};
  GAME.system = SYS;

  /* 可抵达边界（离地 m）——与 atmo.H_GRAV 同一个数，改一处要同时改两处（有断言）。 */
  SYS.EXTENT = 10000;   /* v159.0（老板第 5 条）：星系空间 10 公里，与 atmo.H_GRAV 同值 */

  /* 太阳：贴在**星系边缘的贴图**，提供光照但不可抵达。 */
  SYS.SUN = {
    name: '太阳',
    dist: 26000,        /* 世界单位（米）——EXTENT 的 7 倍以上 */
    radius: 2400,       /* 贴图的视觉半径（按距离缩放） */
    color: 0xffcf7a,
    glow: 0xffe6a8
  };

  /* 邻居星球的距离带：从 2400 起、每颗 +760，最远约 5200 ——
     都在太空远裁剪面（42000）之内，也都在 EXTENT 之外（飞不到）。 */
  /* P0.5：可活动空间 = 以太阳为中心、半径 50km 的球（直径 100km）。
     只钳位置/目标，不重烘焙星球与太阳坐标。 */
  SYS.SPACE_R = 50000;
  SYS.sunCenter = function () {
    var d = SYS.sunDir();
    return [d[0] * SYS.SUN.dist, d[1] * SYS.SUN.dist, d[2] * SYS.SUN.dist];
  };
  SYS.clampToSpace = function (pos) {
    if (!pos || pos.length < 3) return pos;
    var c = SYS.sunCenter();
    var dx = pos[0] - c[0], dy = pos[1] - c[1], dz = pos[2] - c[2];
    var d = Math.hypot(dx, dy, dz);
    if (!(d > SYS.SPACE_R)) return pos;
    var k = SYS.SPACE_R / d;
    return [c[0] + dx * k, c[1] + dy * k, c[2] + dz * k];
  };

  SYS.PLANET_D0 = 2400;
  SYS.PLANET_STEP = 760;
  /* v158.88（老板「其他星球……要显示表面形态和景观色」）：半径 90~210 → 150~300。
     距离不变（仍全部在 EXTENT 之外，构造上不可抵达），只是把"盘面"放大到
     屏幕上约 60~100px —— 90 半径在 2400 外只有 30px，看不出是荒漠还是水世界。
     上限 300 与间隔 760 相加仍不重叠（300+300 < 760）。 */
  SYS.PLANET_R_MIN = 150;
  SYS.PLANET_R_MAX = 300;

  function _hash(s) {
    s = String(s == null ? '' : s);
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return h >>> 0;
  }
  SYS._hash = _hash;

  /* 球面均匀方向：由两个哈希数生成（避免"全挤在赤道上"） */
  function _dirOf(seedStr) {
    var h1 = _hash(seedStr + ':a'), h2 = _hash(seedStr + ':b');
    var u = (h1 % 100003) / 100003;          /* 0..1 */
    var v = (h2 % 100019) / 100019;
    var z = u * 2 - 1;
    var th = v * Math.PI * 2;
    var r = Math.sqrt(Math.max(0, 1 - z * z));
    return [r * Math.cos(th), z, r * Math.sin(th)];
  }
  SYS.dirOf = _dirOf;

  /* 太阳方向：**与光照同源**（map3d.LIGHT.az/el，度） */
  SYS.sunDir = function () {
    var L = (GAME.map3d && GAME.map3d.LIGHT) || { az: 0, el: 28 };
    var a = (+L.az || 0) * Math.PI / 180;
    var e = Math.max(-89, Math.min(89, +L.el || 0)) * Math.PI / 180;
    var sx = Math.cos(e) * Math.sin(a), sy = Math.sin(e), sz = Math.cos(e) * Math.cos(a);
    var L2 = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
    return [sx / L2, sy / L2, sz / L2];
  };

  /* 星系布局（纯数据）：当前星球**不在**列表里（我们正站在它上面）。 */
  SYS.layout = function () {
    var ps = (GAME.planetsOf ? GAME.planetsOf() : []) || [];
    var s = GAME.state || {};
    var act = (s.activePlanet != null) ? (s.activePlanet | 0) : null;
    var out = [];
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (!p || p.id == null) continue;
      var id = p.id | 0;
      if (act != null && id === act) continue;         /* 脚下这颗不画 */
      var h = _hash('p' + id + ':' + (p.seed == null ? '' : p.seed));
      var dir = _dirOf('p' + id + ':' + (p.seed == null ? '' : p.seed));
      /* 距离：按**序号**排开（保证互不重叠），再叠一点哈希扰动 */
      var dist = SYS.PLANET_D0 + (out.length * SYS.PLANET_STEP) + (h % 420);
      var rad = SYS.PLANET_R_MIN + (h % (SYS.PLANET_R_MAX - SYS.PLANET_R_MIN));
      var _surf = (p.params && p.params.surface) || p.surface || 'terran';
      out.push({
        id: id, name: p.name || ('星球 ' + id), seed: p.seed,
        dir: dir, dist: dist, radius: rad,
        /* v158.88（老板「其他星球目前还是一个纯白色。可以显示星球表面的
           这个粗略形态和景观色」）：表面类型必须随布局一起给出 ——
           渲染层要靠它挑调色板。以前只给一个灰蓝基色，画出来就是白球。 */
        surface: _surf,
        color: [0.44 + ((h >> 3) % 30) / 100, 0.52 + ((h >> 7) % 26) / 100, 0.62 + ((h >> 11) % 22) / 100]
      });
    }
    return {
      sun: { name: SYS.SUN.name, dir: SYS.sunDir(), dist: SYS.SUN.dist,
        radius: SYS.SUN.radius, color: SYS.SUN.color },
      planets: out,
      extent: SYS.EXTENT,
      sunReachable: false            /* 构造上不可抵达：EXTENT << SUN.dist */
    };
  };

  /* 布局签名：planet 列表/名字变了才重建 3D 体（每帧比字符串，开销可忽略） */
  SYS.sig = function () {
    var L = SYS.layout();
    return L.planets.map(function (p) { return p.id + ':' + p.name + ':' + p.dist + ':' + p.surface; }).join(',');
  };

  SYS.planetOf = function (id) {
    var L = SYS.layout();
    for (var i = 0; i < L.planets.length; i++) if (L.planets[i].id === (id | 0)) return L.planets[i];
    return null;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SYS;
})();
