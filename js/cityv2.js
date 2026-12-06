'use strict';
/* ============================================================
 * js/cityv2.js —— 城市 v2 数据层（3D 空间为准，3m 只是施工量子）
 * ------------------------------------------------------------
 * 老板 2026-12-06：
 *   「摒弃 2D 时代已经不合时宜的构造，全面迎接 3D 时代。」
 *   1. 城市 = 一个六边形地块  → 废除
 *   2. 固定 8×6 = 48 格        → 废除
 *   5. 建筑 = 单格             → 废除（建造时选 X×X；占地与体量无关）
 *
 * 本文件只做**数据与纯函数**，不碰 THREE/DOM：
 *   · city = 地形上的区域（region），不是一张 8×6 表格；
 *   · parcel = 3m 量子施工单元，有稳定 ID；
 *   · building = 一个建筑，footprint 为 X×X，bodyScale 独立；
 *   · wall = 围绕已占用区域的动态折线，可多段/多门。
 *
 * 旧档通过 fromLegacy 迁移：旧 48 格 → 48 个 3m parcel，
 * 政务厅 4 格合并为 2×2 建筑；旧 idx 只保留映射，不再当主键。
 * ============================================================ */
(function (G) {
  var V = G.cityV2 = G.cityV2 || {};
  V.Q = 3;                         /* 施工量子（米）——只用于吸附，不是城市尺寸 */
  V.VERSION = 2;

  function _id(city, gx, gz) { return 'p:' + city.id + ':' + gx + ':' + gz; }
  function _key(gx, gz) { return gx + ',' + gz; }
  function _buildingId(city, n) { return 'b:' + city.id + ':' + n; }
  V.xOf = function (city, gx) { var cols = city.col || 8; return (gx - (cols - 1) / 2) * V.Q; };
  V.zOf = function (city, gz) { var rows = city.row || 6; return (gz - (rows - 1) / 2) * V.Q; };

  V.ensure = function (city) {
    if (!city) return null;
    if (city.v2 && city.v2.version === V.VERSION) return city.v2;
    var v = V.fromLegacy(city);
    if (city.v2save) V._loadDelta(city, city.v2save);
    return v;
  };

  /* 旧 48 格 → v2。只读 city.cells，不改旧数据，便于回退。 */
  V.fromLegacy = function (city) {
    var cols = city.col || 8, rows = city.row || 6;
    var parcels = [], byKey = {}, buildings = [], footprints = [];
    var cx = (cols - 1) / 2, cz = (rows - 1) / 2;
    var govIdx = {};
    try {
      var gc = G.govCellsOf ? G.govCellsOf(cols, rows) : [];
      gc.forEach(function (i) { govIdx[i] = 1; });
    } catch (e) { }
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var idx = r * cols + c;
      var gx = c, gz = r, wx = V.xOf(city, c), wz = V.zOf(city, r);
      var p = {
        id: _id(city, gx, gz), gx: gx, gz: gz, x: wx, z: wz,
        w: 1, h: 1, status: 'empty', buildingId: null, footprintId: null,
        terrain: { h: 0, slope: 0, buildable: true }, legacyIdx: idx
      };
      parcels.push(p); byKey[_key(gx, gz)] = p;
    }
    /* 旧格 → 建筑。政务厅 2×2 合并一次；其它 1×1。 */
    var n = 0, govDone = -1;
    (city.cells || []).forEach(function (cell, idx) {
      if (!cell || !cell.build || !cell.build.id) return;
      var gx = (idx % cols), gz = Math.floor(idx / cols);
      var anchor = byKey[_key(gx, gz)];
      if (!anchor) return;
      var isGov = cell.official || cell.build.id === 'guanfu';
      if (isGov) {
        if (govDone >= 0) return;
        var w = 2, h = 2;
        var anchorGx = gx, anchorGz = gz;
        /* 政务厅四格中取左上角作锚点 */
        if (!govIdx[idx]) { /* 仍以本格为锚，footprint 覆盖 2×2 */ }
        var fid = 'f:' + city.id + ':' + anchorGx + ':' + anchorGz + ':2x2';
        var bid = _buildingId(city, ++n);
        var fp = { id: fid, w: w, h: h, anchorGx: anchorGx, anchorGz: anchorGz, parcelIds: [] };
        for (var dy = 0; dy < h; dy++) for (var dx = 0; dx < w; dx++) {
          var pp = byKey[_key(anchorGx + dx, anchorGz + dy)];
          if (pp) { pp.status = 'built'; pp.buildingId = bid; pp.footprintId = fid; fp.parcelIds.push(pp.id); }
        }
        footprints.push(fp);
        buildings.push({ id: bid, bid: 'guanfu', lvl: cell.build.lvl || 1, footprint: { w: w, h: h },
          anchor: { gx: anchorGx, gz: anchorGz }, footprintId: fid, bodyScale: 1, status: 'built' });
        govDone = 1;
        return;
      }
      var id = _buildingId(city, ++n);
      anchor.status = 'built'; anchor.buildingId = id;
      anchor.w = 1; anchor.h = 1;
      buildings.push({ id: id, bid: cell.build.id, lvl: cell.build.lvl || 1, footprint: { w: 1, h: 1 },
        anchor: { gx: gx, gz: gz }, footprintId: null, bodyScale: 1, status: 'built' });
    });
    var v2 = {
      version: V.VERSION, legacy: true,
      cityId: city.id, anchorCi: city.ci,
      quantum: V.Q,
      region: { parcels: parcels, byKey: byKey, boundary: null },
      buildings: buildings, footprints: footprints,
      walls: city.wall && city.wall.build ? [{ id: 'w:' + city.id + ':0', lvl: city.wall.build.lvl || 1, gates: [] }] : [],
      styles: { era: 'waste' },
      delta: { builds: [], added: [], removed: [] }
    };
    try { Object.defineProperty(city, 'v2', { value: v2, writable: true, configurable: true, enumerable: false }); }
    catch (eDef) { city.v2 = v2; }
    return v2;
  };

  V.parcelAt = function (city, gx, gz) {
    var v = V.ensure(city); return (v && v.region.byKey[_key(gx, gz)]) || null;
  };

  /* 选 X×X 占地：连续空闲 parcel；返回 footprint 预览，不落账 */
  V.canReserve = function (city, gx, gz, w, h) {
    var v = V.ensure(city); if (!v) return null;
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    var ids = [];
    for (var dz = 0; dz < h; dz++) for (var dx = 0; dx < w; dx++) {
      var p = v.region.byKey[_key(gx + dx, gz + dz)];
      if (!p || p.status !== 'empty' || !p.terrain.buildable) return null;
      ids.push(p.id);
    }
    return { gx: gx, gz: gz, w: w, h: h, parcelIds: ids };
  };
  V.reserveFootprint = function (city, gx, gz, w, h) {
    var v = V.ensure(city), f = V.canReserve(city, gx, gz, w, h);
    if (!f) return null;
    f.id = 'f:' + city.id + ':' + gx + ':' + gz + ':' + w + 'x' + h;
    f.parcelIds.forEach(function (id) { v.region.parcels.find(function (p) { return p.id === id; }).status = 'reserved'; });
    return f;
  };
  /* 落建筑：footprint 与建筑体量分开；bodyScale 由外观决定 */
  function _legacyCell(city, gx, gz) {
    var cols = city.col || 8, rows = city.row || 6;
    if (gx < 0 || gz < 0 || gx >= cols || gz >= rows || !city.cells) return null;
    return city.cells[gz * cols + gx] || null;
  }
  V.build = function (city, f, bid, lvl, bodyScale, style) {
    var v = V.ensure(city); if (!v || !f) return null;
    f.parcelIds.forEach(function (id) {
      var p = v.region.parcels.find(function (q) { return q.id === id; });
      if (p) { p.status = 'built'; p.footprintId = f.id; }
    });
    var b = { id: _buildingId(city, v.buildings.length + 1), bid: bid, lvl: lvl || 1,
      footprint: { w: f.w, h: f.h }, anchor: { gx: f.gx, gz: f.gz }, footprintId: f.id,
      bodyScale: bodyScale == null ? 1 : bodyScale, style: style || v.styles.era, status: 'built' };
    f.parcelIds.forEach(function (id) { var p = v.region.parcels.find(function (q) { return q.id === id; }); if (p) p.buildingId = b.id; });
    v.buildings.push(b); v.footprints.push(f);
    try {
      var lc = _legacyCell(city, f.gx, f.gz);
      if (lc) { lc.build = { id: bid, lvl: b.lvl }; lc.pending = null; }
    } catch (eLC) { }
    var rec = { gx: f.gx, gz: f.gz, w: f.w, h: f.h, bid: bid, lvl: b.lvl, bodyScale: b.bodyScale, style: b.style };
    (v.delta = v.delta || { builds: [], added: [], removed: [] }).builds.push(rec);
    V.save(city);
    return b;
  };

  /* 扩地：在当前 region 外围加一圈 parcel；这是 v2 唯一的“变大”入口，
     **不重排已有 parcel 的 gx/gz/ID**。 */
  V.expand = function (city, n) {
    var v = V.ensure(city); if (!v) return null;
    n = Math.max(1, Math.min(8, n | 0));
    var minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    v.region.parcels.forEach(function (p) { minx = Math.min(minx, p.gx); maxx = Math.max(maxx, p.gx); minz = Math.min(minz, p.gz); maxz = Math.max(maxz, p.gz); });
    for (var ring = 0; ring < n; ring++) {
      var add = [];
      for (var gz = minz - 1; gz <= maxz + 1; gz++) for (var gx = minx - 1; gx <= maxx + 1; gx++) {
        if (gx > minx && gx < maxx && gz > minz && gz < maxz) continue;
        if (v.region.byKey[_key(gx, gz)]) continue;
        var p = { id: _id(city, gx, gz), gx: gx, gz: gz, x: V.xOf(city, gx), z: V.zOf(city, gz),
          w: 1, h: 1, status: 'empty', buildingId: null, footprintId: null,
          terrain: { h: 0, slope: 0, buildable: true }, legacyIdx: null };
        add.push(p);
      }
      add.forEach(function (p) { v.region.parcels.push(p); v.region.byKey[_key(p.gx, p.gz)] = p; (v.delta = v.delta || { builds: [], added: [], removed: [] }).added.push({ gx: p.gx, gz: p.gz }); });
      minx--; maxx++; minz--; maxz++;
    }
    V.save(city);
    return v.region.parcels.length;
  };

  /* 动态墙：沿“已占用 parcel 集合”的外边界生成折线（不依赖固定矩形）。 */
  V.wallLoops = function (city) {
    var v = V.ensure(city); if (!v) return [];
    var used = {}; v.region.parcels.forEach(function (p) { if (p.status !== 'empty') used[_key(p.gx, p.gz)] = 1; });
    var edges = [];
    function add(a, b) { edges.push([a, b]); }
    Object.keys(used).forEach(function (k) {
      var q = k.split(','), gx = +q[0], gz = +q[1];
      if (!used[_key(gx, gz - 1)]) add([gx, gz], [gx + 1, gz]);
      if (!used[_key(gx + 1, gz)]) add([gx + 1, gz], [gx + 1, gz + 1]);
      if (!used[_key(gx, gz + 1)]) add([gx + 1, gz + 1], [gx, gz + 1]);
      if (!used[_key(gx - 1, gz)]) add([gx, gz + 1], [gx, gz]);
    });
    return edges;
  };


  /* ---------- 存档：只存“相对旧 cells 的增量” ---------- */
  V.save = function (city) {
    if (!city || !city.v2) return null;
    var d = city.v2.delta || { builds: [], added: [], removed: [] };
    city.v2save = { v: 2, added: (d.added || []).slice(), builds: (d.builds || []).slice(), removed: (d.removed || []).slice() };
    return city.v2save;
  };
  V._loadDelta = function (city, d) {
    var v = V.ensure(city); if (!v || !d) return v;
    (d.added || []).forEach(function (a) {
      if (!v.region.byKey[_key(a.gx, a.gz)]) {
        var p = { id: _id(city, a.gx, a.gz), gx: a.gx, gz: a.gz, x: V.xOf(city, a.gx), z: V.zOf(city, a.gz),
          w: 1, h: 1, status: 'empty', buildingId: null, footprintId: null,
          terrain: { h: 0, slope: 0, buildable: true }, legacyIdx: null };
        v.region.parcels.push(p); v.region.byKey[_key(a.gx, a.gz)] = p;
      }
    });
    (d.removed || []).forEach(function (r) {
      var b = v.buildings.find(function (x) { return x.anchor && x.anchor.gx === r.gx && x.anchor.gz === r.gz; });
      if (!b) return;
      var fp = v.footprints.find(function (x) { return x.id === b.footprintId; });
      (fp ? fp.parcelIds : []).forEach(function (id) { var p = v.region.parcels.find(function (q) { return q.id === id; }); if (p) { p.status = 'empty'; p.buildingId = null; p.footprintId = null; } });
      v.buildings = v.buildings.filter(function (x) { return x !== b; });
      v.footprints = v.footprints.filter(function (x) { return x !== fp; });
    });
    (d.builds || []).forEach(function (r) {
      var w = r.w || 1, h = r.h || 1;
      /* 存档里旧 cells 已把锚点写成 1×1；v2 增量以 footprint 为准，先移除同锚点的旧建筑 */
      var ex = v.buildings.find(function (x) { return x.anchor && x.anchor.gx === r.gx && x.anchor.gz === r.gz; });
      if (ex) {
        var efp = v.footprints.find(function (x) { return x.id === ex.footprintId; });
        (efp ? efp.parcelIds : []).forEach(function (id) { var p = v.region.parcels.find(function (q) { return q.id === id; }); if (p) { p.status = 'empty'; p.buildingId = null; p.footprintId = null; } });
        v.buildings = v.buildings.filter(function (x) { return x !== ex; });
        v.footprints = v.footprints.filter(function (x) { return x !== efp; });
      }
      for (var dz = 0; dz < h; dz++) for (var dx = 0; dx < w; dx++) {
        var gx = r.gx + dx, gz = r.gz + dz;
        if (!v.region.byKey[_key(gx, gz)]) {
          var p = { id: _id(city, gx, gz), gx: gx, gz: gz, x: V.xOf(city, gx), z: V.zOf(city, gz), w: 1, h: 1,
            status: 'empty', buildingId: null, footprintId: null,
            terrain: { h: 0, slope: 0, buildable: true }, legacyIdx: null };
          v.region.parcels.push(p); v.region.byKey[_key(gx, gz)] = p;
        }
      }
      var f = { id: 'f:' + city.id + ':' + r.gx + ':' + r.gz + ':' + w + 'x' + h, gx: r.gx, gz: r.gz, w: w, h: h, parcelIds: [] };
      for (var dz2 = 0; dz2 < h; dz2++) for (var dx2 = 0; dx2 < w; dx2++) {
        var pp = v.region.byKey[_key(r.gx + dx2, r.gz + dz2)]; if (pp) f.parcelIds.push(pp.id);
      }
      V._placeRecord(city, f, r);
    });
    v.delta = { builds: [], added: (d.added || []).slice(), removed: (d.removed || []).slice() };
    return v;
  };
  V._placeRecord = function (city, f, r) {
    var v = V.ensure(city);
    f.parcelIds.forEach(function (id) { var p = v.region.parcels.find(function (q) { return q.id === id; }); if (p) { p.status = 'built'; p.footprintId = f.id; } });
    var b = { id: _buildingId(city, v.buildings.length + 1), bid: r.bid, lvl: r.lvl || 1,
      footprint: { w: f.w, h: f.h }, anchor: { gx: f.gx, gz: f.gz }, footprintId: f.id,
      bodyScale: r.bodyScale == null ? 1 : r.bodyScale, style: r.style || 'waste', status: 'built' };
    f.parcelIds.forEach(function (id) { var p = v.region.parcels.find(function (q) { return q.id === id; }); if (p) p.buildingId = b.id; });
    v.buildings.push(b); v.footprints.push(f);
    return b;
  };

  V.quoteBuild = function (city, bid, w, h) {
    var def = G.DATA && G.DATA.BUILDINGS && G.DATA.BUILDINGS[bid];
    if (!def || !def.buildCost) return { ok: false, msg: '该建筑不可建造' };
    var mult = Math.max(1, Math.min(8, (w || 1) * (h || 1) * .5));
    var cost = {};
    Object.keys(def.buildCost).forEach(function (k) { if (typeof def.buildCost[k] === 'number') cost[k] = Math.ceil(def.buildCost[k] * mult); });
    try { if (G.buildCostDiscountOf) cost = G.buildCostDiscountOf(cost); } catch (eD) { }
    var t = 60;
    try { var lc = def.levelCost && def.levelCost(0); if (lc && lc.time) t = lc.time; } catch (eL) { }
    try { t = Math.max(t * G.cityBuildMult(city), G.buildMinTime ? G.buildMinTime() : 1); } catch (eT) { t = Math.max(t, 1); }
    var afford = G.canAffordIn ? G.canAffordIn(city, cost) : true;
    return { ok: afford, cost: cost, time: t, msg: afford ? '可建造' : (G.costLackMsg ? G.costLackMsg(city, cost) : '资源不足') };
  };
  V.startBuild = function (city, f, bid, bodyScale, style) {
    if (!f) return { ok: false, msg: '没有占地' };
    var q = V.quoteBuild(city, bid, f.w, f.h);
    if (!q.ok) return q;
    var ff = V.reserveFootprint(city, f.gx, f.gz, f.w, f.h);
    if (!ff) return { ok: false, msg: '占地不可用' };
    try { if (G.payCostIn) G.payCostIn(city, q.cost); } catch (eP) { return { ok: false, msg: '扣费失败' }; }
    var job = { pid: G.pidOf ? G.pidOf(city) : null, cityId: city.id, type: 'v2build',
      v2: { gx: ff.gx, gz: ff.gz, w: ff.w, h: ff.h, bid: bid, lvl: 1, bodyScale: bodyScale == null ? 1 : bodyScale, style: style || 'waste' },
      paidCost: G.resOnlyOf ? G.resOnlyOf(q.cost) : q.cost, elapsed: 0, totalTime: q.time };
    try { if (G.city && G.city.queueAdd) G.city.queueAdd('build', job); else G.state.queues.build.push(job); }
    catch (eQ) { G.state.queues.build.push(job); }
    return { ok: true, job: job, msg: '开始建造' };
  };
  V.completeJob = function (q) {
    var city = G.cityById ? G.cityById(q.cityId) : null; if (!city || !q.v2) return null;
    var v = V.ensure(city), r = q.v2;
    var f = { id: 'f:' + city.id + ':' + r.gx + ':' + r.gz + ':' + r.w + 'x' + r.h, gx: r.gx, gz: r.gz, w: r.w, h: r.h, parcelIds: [] };
    for (var dz = 0; dz < r.h; dz++) for (var dx = 0; dx < r.w; dx++) {
      var p = v.region.byKey[_key(r.gx + dx, r.gz + dz)]; if (!p) return null;
      f.parcelIds.push(p.id);
    }
    return V.build(city, f, r.bid, r.lvl, r.bodyScale, r.style);
  };
  V.demolish = function (city, buildingId) {
    var v = V.ensure(city); if (!v) return false;
    var b = v.buildings.find(function (x) { return x.id === buildingId; }); if (!b) return false;
    var fp = v.footprints.find(function (x) { return x.id === b.footprintId; });
    try { var lc0 = _legacyCell(city, b.anchor.gx, b.anchor.gz); if (lc0) { lc0.build = null; lc0.pending = null; } } catch (eLC0) { }
    (fp ? fp.parcelIds : []).forEach(function (id) { var p = v.region.parcels.find(function (q) { return q.id === id; }); if (p) { p.status = 'empty'; p.buildingId = null; p.footprintId = null; } });
    v.buildings = v.buildings.filter(function (x) { return x !== b; });
    v.footprints = v.footprints.filter(function (x) { return x !== fp; });
    v.delta = v.delta || { builds: [], added: [], removed: [] };
    var old = v.delta.builds.findIndex(function (r) { return r.gx === b.anchor.gx && r.gz === b.anchor.gz; });
    if (old >= 0) v.delta.builds.splice(old, 1); else v.delta.removed.push({ gx: b.anchor.gx, gz: b.anchor.gz });
    V.save(city);
    return true;
  };

  V.move = function (city, buildingId, gx, gz) {
    var v = V.ensure(city); if (!v) return false;
    var b = v.buildings.find(function (x) { return x.id === buildingId; }); if (!b) return false;
    var w = b.footprint.w || 1, h = b.footprint.h || 1;
    var f = V.canReserve(city, gx, gz, w, h); if (!f) return false;
    var rec = { bid: b.bid, lvl: b.lvl, bodyScale: b.bodyScale, style: b.style };
    V.demolish(city, buildingId);
    f.id = 'f:' + city.id + ':' + gx + ':' + gz + ':' + w + 'x' + h;
    V.build(city, f, rec.bid, rec.lvl, rec.bodyScale, rec.style);
    V.save(city);
    return true;
  };

  V.stats = function (city) {
    var v = V.ensure(city); if (!v) return null;
    var s = { parcels: v.region.parcels.length, built: 0, reserved: 0, empty: 0, buildings: v.buildings.length };
    v.region.parcels.forEach(function (p) { s[p.status] = (s[p.status] || 0) + 1; });
    return s;
  };
})(typeof GAME !== 'undefined' ? GAME : (typeof window !== 'undefined' ? window : globalThis));
