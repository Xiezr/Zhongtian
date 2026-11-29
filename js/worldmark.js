/* ============================================================
 * js/worldmark.js —— 世界元素：**任务点**
 * ------------------------------------------------------------
 * v158.74（老板第 3 条「还有啥元素是可以往这个世界里放的？任务点、任务链？」）
 *
 * 这一轮先落**一类**元素，做成完整闭环（不是"画个图标"）：
 *   选点 → 3D 立碑 → 走近判定 → 记录入档 → 小地图可见 → 点开有面板。
 * 之所以只落一类：世界元素的成本不在"画"，在**每加一类都要有状态、有交互、
 * 有存档迁移、有可断言的行为**。一次塞五类，五类全是半成品。
 *
 * 口径：
 *   · 选点是**确定性**的（星球 seed + 格号哈希）：同一颗星球每次读档，
 *     任务点都在同一格；玩家造一颗新星球，它自己有一套。
 *   · 状态只存"哪几格已经领过"（state.marks[pid][ci] = 1），**不存坐标** ——
 *     坐标由 SP.cells 派生，读档后同源重建（与 questline 同一条纪律）。
 *   · 不新增按键分支：走近就领（tick 里轮询），与 P1「走近即交互」同一语义。
 *   · 3D 只有一根**光柱 + 底座**（加色混合、不写深度），代价可忽略，也不抢地形配色。
 * ============================================================ */
(function () {
  if (typeof GAME === 'undefined') return;
  var WM = {};
  GAME.worldmark = WM;

  WM.COUNT = 4;        /* 每颗星球几个任务点 */
  WM.RANGE = 7;        /* 走近多少米算"抵达"（水平弧长，m） */
  WM.PILLAR_H = 14;    /* 光柱高度（m）—— 远看一根，近看不挡人 */

  function _hash(s) {
    s = String(s == null ? '' : s);
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  WM._hash = _hash;

  WM._pid = function () {
    var s = GAME.state || {};
    return (s.mapPlanetId != null) ? (s.mapPlanetId | 0) : ((s.activePlanet | 0) || 1);
  };

  /** 已领记录（幂等建表；老档没有 marks 时补空表，不迁移旧字段）。 */
  WM.state = function (pid) {
    var s = GAME.state;
    if (!s) return null;
    if (!s.marks || typeof s.marks !== 'object') s.marks = {};
    var key = String(pid == null ? WM._pid() : (pid | 0));
    if (!s.marks[key] || typeof s.marks[key] !== 'object') s.marks[key] = {};
    return s.marks[key];
  };

  /**
   * 选点（确定性）：在星球所有**陆地格**里按跨步抽样，取 COUNT 个互不相邻的格。
   * 为什么不是随机 rand()：随机要占存档；而"seed + 格号哈希"读档即同源。
   */
  WM.points = function (pid) {
    var SP = GAME.sphere;
    if (!SP || !SP.cells || !SP.cells.length) return [];
    pid = (pid == null) ? WM._pid() : (pid | 0);
    var s = GAME.state || {};
    /* 星球自己的种子（每颗球的点不一样）；拿不到时退回存档的 mapSeed */
    var _pv = 0;
    try {
      (GAME.planetsOf ? GAME.planetsOf() : []).forEach(function (pp) {
        if (pp && (pp.id | 0) === pid) _pv = pp.seed || 0;
      });
    } catch (eP) { }
    var seedStr = 'w' + pid + ':' + (_pv || s.mapSeed || 0);
    var n = SP.cells.length;
    var out = [], used = {};
    var stride = Math.max(97, Math.floor(n / (WM.COUNT * 9)));
    for (var k = 0; k < WM.COUNT * 24 && out.length < WM.COUNT; k++) {
      var h = _hash(seedStr + ':' + k);
      var ci = (h >>> 3) % n;
      if (used[ci]) continue;
      var c = SP.cells[ci];
      if (!c || !c.dir) continue;
      if (c.type === 'lake') continue;                 /* 水里不立碑 */
      /* 与已选点至少隔 ~60 米（同一片不重复立） */
      var tooNear = false;
      for (var q = 0; q < out.length; q++) {
        var oc = SP.cells[out[q].ci];
        if (!oc || !oc.dir) continue;
        var dot = oc.dir[0] * c.dir[0] + oc.dir[1] * c.dir[1] + oc.dir[2] * c.dir[2];
        if (dot > 0.98) { tooNear = true; break; }     /* cos ≈ 0.98 ⇒ 弧长 ≈ 34m */
      }
      if (tooNear) continue;
      used[ci] = 1;
      var names = ['旧世信标', '断航残骸', '沉默观测站', '失联采集井'];
      out.push({
        ci: ci, dir: c.dir,
        id: 'mk' + pid + '_' + ci,
        name: names[(h >>> 7) % names.length],
        key: String(ci)
      });
    }
    return out;
  };

  /** 未领的点（小地图/3D 用）。 */
  WM.openPoints = function (pid) {
    pid = (pid == null) ? WM._pid() : (pid | 0);
    var st = WM.state(pid) || {};
    return WM.points(pid).filter(function (p) { return !st[p.key]; });
  };

  WM.visitedCount = function (pid) {
    var st = WM.state(pid) || {};
    return WM.points(pid).filter(function (p) { return !!st[p.key]; }).length;
  };

  /** 领一个点（唯一入口）：写状态 + 日志 + 提示。返回 {ok, name}。 */
  WM.take = function (ci, pid) {
    pid = (pid == null) ? WM._pid() : (pid | 0);
    var st = WM.state(pid);
    if (!st) return { ok: false };
    var key = String(ci | 0);
    if (st[key]) return { ok: false, already: true };
    var p = null;
    WM.points(pid).forEach(function (q) { if (q.key === key) p = q; });
    if (!p) return { ok: false };
    st[key] = 1;
    try { if (GAME.log) GAME.log('📍 任务点已记录：' + p.name, 'quest'); } catch (eL) { }
    try {
      if (GAME.ui && GAME.ui.toast) {
        GAME.ui.toast('📍 ' + p.name + ' · 已记录（' + WM.visitedCount(pid) + '/' + WM.COUNT + '）');
      }
    } catch (eT) { }
    WM._dirty = true;
    return { ok: true, name: p.name, ci: ci | 0 };
  };

  /* ---------- 3D：光柱 ---------- */
  var _root = null, _sig = '';
  function _pillarMesh() {
    var g = new THREE.Group();
    var mat = new THREE.MeshBasicMaterial({
      color: 0xffe08a, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    var col = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, WM.PILLAR_H, 10, 1, true), mat);
    col.name = 'markPillar';
    g.add(col);
    var base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 0.5, 12, 1, false),
      new THREE.MeshBasicMaterial({ color: 0x7a6a3a }));
    base.position.y = 0.25;
    g.add(base);
    var cap = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
    cap.position.y = WM.PILLAR_H;
    g.add(cap);
    return g;
  }
  /** 重建 3D（布局签名变了才做；由渲染循环每帧调用，内部自己判） */
  WM.build = function (force) {
    var M = GAME.map3d;
    if (!M || !M._sceneAdd) return 0;
    var pid = WM._pid();
    var list = WM.openPoints(pid);
    var sig = pid + '|' + list.map(function (p) { return p.ci; }).join(',');
    if (!force && sig === _sig && _root) return list.length;
    _sig = sig;
    if (_root) { try { M._sceneRemove(_root); } catch (e0) { } _root = null; }
    if (!list.length) return 0;
    var grp = new THREE.Group();
    grp.name = 'worldMarks';
    var R = M.R || 300;
    for (var i = 0; i < list.length; i++) {
      var p = list[i], d = p.dir;
      var rr = R;
      try { rr = M.surfTopAt(d) || R; } catch (e1) { rr = R; }
      var g = _pillarMesh();
      /* 光柱沿法线立起来：局部 +Y → 径向 */
      var up = new THREE.Vector3(d[0], d[1], d[2]).normalize();
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      g.position.set(up.x * rr, up.y * rr, up.z * rr);
      g.userData.markCi = p.ci;
      g.userData.markName = p.name;
      grp.add(g);
    }
    _root = M._sceneAdd(grp);
    return list.length;
  };
  WM._root = function () { return _root; };

  /* ---------- 走近判定 ---------- */
  WM.tick = function () {
    var M = GAME.map3d;
    if (!M || !M.playerPose) return null;
    if (M.inVehicle && M.inVehicle()) return null;      /* 在机上不算"走过去" */
    if (M._observeOther && M._observeOther()) return null;
    var p = M.playerPose();
    if (!p || !p.dir) return null;
    var pid = WM._pid();
    var st = WM.state(pid) || {};
    var list = WM.points(pid);
    var R = M.R || 300, best = null, bestD = 1e9;
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      if (st[q.key]) continue;
      var dot = p.dir[0] * q.dir[0] + p.dir[1] * q.dir[1] + p.dir[2] * q.dir[2];
      dot = Math.max(-1, Math.min(1, dot));
      var arc = R * Math.acos(dot);
      if (arc < bestD) { bestD = arc; best = q; }
    }
    if (best && bestD <= WM.RANGE) return WM.take(best.ci, pid);
    return null;
  };

  WM.reset = function (pid) {
    var st = WM.state(pid);
    if (st) for (var k in st) delete st[k];
    WM._dirty = true;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WM;
})();
