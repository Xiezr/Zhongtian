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
    if (city.v2 && city.v2.version === V.VERSION) { V.reconcile(city); return city.v2; }
    var v = V.fromLegacy(city);
    if (city.v2save) V._loadDelta(city, city.v2save);
    V.reconcile(city);
    return v;
  };

  /* ============================================================
   * 孤儿预留回收（v160.7 · T6.1「队列完整 / 不丢档」）
   * ------------------------------------------------------------
   * 病根：`startBuild` 把占地标成 `reserved`；若队列项被取消、读档丢失、
   * 或施工中途删城，那几格会**永远停在 reserved** —— 空地不增、也建不了
   * （canReserve 不认 reserved）。UI 的取消按钮只覆盖 legacy 城内/城外队列，
   * v2 队列没有对应入口，所以这里用**对账**兜底：队列里没有对应 v2 施工的
   * reserved 格，一律放回 empty。
   * 只动 reserved，绝不动 built/reserved 里仍有队列项的那些格。
   * ============================================================ */
  V.reconcile = function (city) {
    try {
      var v = (city && city.v2 && city.v2.version === V.VERSION) ? city.v2 : null;
      if (!v) return 0;
      var jobs = ((G.state && G.state.queues && G.state.queues.build) || []).filter(function (x) {
        return x && x.type === 'v2build' && x.v2 && (x.cityId === city.id || x.cityId == null);
      });
      var keep = {};
      jobs.forEach(function (j) {
        for (var dz = 0; dz < (j.v2.h || 1); dz++) for (var dx = 0; dx < (j.v2.w || 1); dx++) {
          keep[_key(j.v2.gx + dx, j.v2.gz + dz)] = 1;
        }
      });
      var n = 0;
      v.region.parcels.forEach(function (p) {
        if (p.status !== 'reserved') return;
        if (keep[_key(p.gx, p.gz)]) return;
        p.status = 'empty'; p.buildingId = null; p.footprintId = null; n++;
      });
      return n;
    } catch (eRec) { return 0; }
  };

  /* 取消/中断一单 v2 施工：把它占的 reserved 格放回 empty（幂等）。 */
  V.cancelJob = function (city, job) {
    var v = V.ensure(city);
    if (!v || !job || !job.v2) return false;
    for (var dz = 0; dz < (job.v2.h || 1); dz++) for (var dx = 0; dx < (job.v2.w || 1); dx++) {
      var p = v.region.byKey[_key(job.v2.gx + dx, job.v2.gz + dz)];
      if (p && p.status === 'reserved') { p.status = 'empty'; p.buildingId = null; p.footprintId = null; }
    }
    V.save(city);
    return true;
  };

  /* ============================================================
   * 旧城 → v2 的单向补同步（v160.7 · T6.1「旧城数据同步」）
   * ------------------------------------------------------------
   * 病根：`V.build` 是**双写**（v2 + legacy cells），但**旧路径只写 cells** ——
   * 城内 2D 建造/升级、legacy 拆除都不会告诉 v2，于是 3D 城市看不到新楼、
   * 等级也停在旧值。这里按 cells 对账：缺的补、等级变了的跟、cells 里没了的删。
   * 只处理 8×6 老格范围内的格；新扩出来的 parcel（legacyIdx=null）不参与。
   * ============================================================ */
  V.syncFromLegacy = function (city) {
    var v = V.ensure(city);
    if (!v || !city || !city.cells) return 0;
    var cols = city.col || 8;
    var n = 0, govSeen = false;
    var byAnchor = {};
    v.buildings.forEach(function (b) { if (b.anchor) byAnchor[b.anchor.gx + ',' + b.anchor.gz] = b; });

    /* ① cells → v2：补缺 + 跟等级 */
    city.cells.forEach(function (cell, idx) {
      if (!cell || !cell.build || !cell.build.id) return;
      var gx = idx % cols, gz = Math.floor(idx / cols);
      var isGov = cell.official || cell.build.id === 'guanfu';
      if (isGov) { if (govSeen) return; govSeen = true; }
      var b = byAnchor[gx + ',' + gz];
      if (b) {
        var lv = cell.build.lvl || 1;
        if ((b.lvl | 0) !== (lv | 0)) { b.lvl = lv; n++; }
        return;
      }
      var w = isGov ? 2 : 1, h = isGov ? 2 : 1;
      var f = V.canReserve(city, gx, gz, w, h);
      if (!f) return;                       /* 被占用/越界：让下一次同步再试，不硬塞 */
      f.id = 'f:' + city.id + ':' + gx + ':' + gz + ':' + w + 'x' + h;
      /* **不走 V.build**：它会把 cell.build 整体重写（抹掉 hiLv 等字段）。
         这里只补 v2 侧记录；cells 本来就是本次同步的依据，不需要回写。 */
      V._placeRecord(city, f, { bid: cell.build.id, lvl: cell.build.lvl || 1, bodyScale: 1, style: 'waste' });
      n++;
    });

    /* ② v2 → 反查：cells 里已经没了的建筑，从 v2 移除（复用 demolish 的记账口径）
       ⚠️ **只看老 8×6 网格内** —— `V.expand` 扩出来的 parcel 在 legacy cells 里
       本来就没有登记（`_legacyCell` 越界返回 null），不做这个边界判断的话，
       每次旧城建造都会把扩展区的楼当"孤儿"拆掉。 */
    var rows0 = city.row || 6;
    v.buildings.slice().forEach(function (b) {
      if (!b.anchor) return;
      if (b.anchor.gx < 0 || b.anchor.gz < 0 || b.anchor.gx >= cols || b.anchor.gz >= rows0) return;
      var idx = b.anchor.gz * cols + b.anchor.gx;
      var cell = city.cells[idx];
      var still = cell && cell.build && cell.build.id;
      /* 政务厅的锚点格可能不是 official 的那个 —— 只要四格里还有 guanfu 就算在 */
      if (!still && b.bid === 'guanfu') {
        still = city.cells.some(function (c) { return c && c.build && c.build.id === 'guanfu'; });
      }
      if (!still) { V.demolish(city, b.id); n++; }
    });
    return n;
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
      if (lc) {
        /* ⚠️ v160.7（T6.1 回归 §220③b）：这里**不能**整体替换 cell.build ——
           会抹掉 hiLv（本座历史最高），"拆后升回"随即被科技闸拦住。保留旧字段。 */
        var _prevHi = lc.build && lc.build.hiLv;
        lc.build = { id: bid, lvl: b.lvl };
        if (_prevHi != null) lc.build.hiLv = Math.max(_prevHi | 0, b.lvl | 0);
        lc.pending = null;
      }
    } catch (eLC) { }
    var rec = { gx: f.gx, gz: f.gz, w: f.w, h: f.h, bid: bid, lvl: b.lvl, bodyScale: b.bodyScale, style: b.style };
    (v.delta = v.delta || { builds: [], added: [], removed: [] }).builds.push(rec);
    V.save(city);
    return b;
  };

  /* 扩地：在当前 region 外围加一圈 parcel；这是 v2 唯一的“变大”入口，
     **不重排已有 parcel 的 gx/gz/ID**。 */
  /* T6.3：按等级扩城 —— 环数上限 = cityLvOf(city)（1..33；30 环≈204m 边长）。 */
  V.MAX_RINGS = 33;              /* 200m 设计上限：8+2×33=74 列 ×3m ≈222m（短边 216m） */
  V.maxRingsOf = function (city) {
    var lv = 1;
    try { lv = (G.cityLvOf ? G.cityLvOf(city) : 1) | 0; } catch (eLv) { lv = 1; }
    /* 200m 目标：等级 12（MAX_LEVEL_ABS）时 12×3=36→封顶 33 环（222m）。 */
    return Math.max(1, Math.min(V.MAX_RINGS, lv * 3));
  };
  V.ringOf = function (city) {
    var v = V.ensure(city); if (!v) return 0;
    var minx = 1e9, maxx = -1e9;
    v.region.parcels.forEach(function (p) { minx = Math.min(minx, p.gx); maxx = Math.max(maxx, p.gx); });
    if (minx > maxx) return 0;
    var base = (city.col || 8) | 0;
    return Math.max(0, Math.round(((maxx - minx + 1) - base) / 2));
  };
  /* T6.3：当前城市边长（米）—— 规格/验收用只读出口。 */
  V.citySpanM = function (city) {
    var r = V.ringOf(city);
    var cols = ((city.col || 8) | 0) + 2 * r, rows = ((city.row || 6) | 0) + 2 * r;
    var w = cols * V.Q, d = rows * V.Q;
    return { ring: r, cols: cols, rows: rows, w: w, d: d, max: Math.max(w, d) };
  };
  V.expand = function (city, n) {
    var v = V.ensure(city); if (!v) return null;
    n = Math.max(1, Math.min(8, n | 0));
    var _cap = V.maxRingsOf(city), _cur = V.ringOf(city);
    var _allow = Math.max(0, Math.min(n, _cap - _cur));
    if (!_allow) {
      V.lastExpand = { ok: false, ring: _cur, cap: _cap, msg: '扩地已满：城等级 Lv' + _cap + ' 最多 ' + _cap + ' 环' };
      return v.region.parcels.length;
    }
    n = _allow;
    V.lastExpand = { ok: true, ring: _cur + n, cap: _cap };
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
      /* 同一口径：旧城 1×1 没有 footprint → 按锚点释放（否则读档后原地仍是 built） */
      V._freeParcels(city, v, b, fp);
      v.buildings = v.buildings.filter(function (x) { return x !== b; });
      if (fp) v.footprints = v.footprints.filter(function (x) { return x !== fp; });
    });
    (d.builds || []).forEach(function (r) {
      var w = r.w || 1, h = r.h || 1;
      /* 存档里旧 cells 已把锚点写成 1×1；v2 增量以 footprint 为准，先移除同锚点的旧建筑 */
      var ex = v.buildings.find(function (x) { return x.anchor && x.anchor.gx === r.gx && x.anchor.gz === r.gz; });
      if (ex) {
        var efp = v.footprints.find(function (x) { return x.id === ex.footprintId; });
        /* 同一口径：旧城 1×1 没 footprint → 按锚点释放，再由下面的 footprint 重新占用 */
        V._freeParcels(city, v, ex, efp);
        v.buildings = v.buildings.filter(function (x) { return x !== ex; });
        if (efp) v.footprints = v.footprints.filter(function (x) { return x !== efp; });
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
    /* T6.2：前置接进 3D 圈地报价 —— 与旧城 buildAt 同一把尺（buildPrereqOf）。 */
    var pre = null;
    try { pre = (G.buildPrereqOf && bid !== 'guanfu') ? G.buildPrereqOf(city, bid, 1) : null; } catch (eP) { pre = null; }
    var preOk = !pre || pre.ok !== false;
    var ok = afford && preOk;
    var msg = !preOk
      ? ((pre && (pre.msg || (pre.list && pre.list[0] && (pre.list[0].why || pre.list[0].name)))) || '前置未满足')
      : (afford ? '可建造' : (G.costLackMsg ? G.costLackMsg(city, cost) : '资源不足'));
    return { ok: ok, cost: cost, time: t, prereq: pre, msg: msg };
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
  /* 释放一栋建筑占的格子 —— **唯一出口**。
     ⚠️ v160.7（T6.1 实测）：旧城 1×1 建筑在 fromLegacy 里 `footprintId = null`，
     只按 footprint 释放的话，拆掉后建筑数 −1、**格子却仍是 built**（空地不增、
     迁移后旧址仍占用）。所以没有 footprint 时回落到"锚点那一格"。 */
  V._freeParcels = function (city, v, b, fp) {
    var ids = (fp && fp.parcelIds && fp.parcelIds.length)
      ? fp.parcelIds.slice()
      : [_id(city, b.anchor.gx, b.anchor.gz)];
    ids.forEach(function (id) {
      var p = v.region.parcels.find(function (q) { return q.id === id; });
      if (p) { p.status = 'empty'; p.buildingId = null; p.footprintId = null; }
    });
    return ids;
  };

  /* 内部移除（不返还、不保存）—— demolish/move 共用，避免迁移走拆除返还。 */
  V._removeAt = function (city, v, b) {
    var fp = v.footprints.find(function (x) { return x.id === b.footprintId; });
    try { var lc0 = _legacyCell(city, b.anchor.gx, b.anchor.gz); if (lc0) { lc0.build = null; lc0.pending = null; } } catch (eLC0) { }
    V._freeParcels(city, v, b, fp);
    v.buildings = v.buildings.filter(function (x) { return x !== b; });
    if (fp) v.footprints = v.footprints.filter(function (x) { return x !== fp; });
    v.delta = v.delta || { builds: [], added: [], removed: [] };
    var old = v.delta.builds.findIndex(function (r) { return r.gx === b.anchor.gx && r.gz === b.anchor.gz; });
    if (old >= 0) v.delta.builds.splice(old, 1); else v.delta.removed.push({ gx: b.anchor.gx, gz: b.anchor.gz });
    return fp;
  };
  V.demolish = function (city, buildingId) {
    var v = V.ensure(city); if (!v) return false;
    var b = v.buildings.find(function (x) { return x.id === buildingId; }); if (!b) return false;
    /* T6.2：拆除返还 —— 与旧城 demolish 同尺（investedIn × DEMOLISH_RATE，还本城）；
       v2 占地有倍率（quoteBuild 的 w×h×0.5），返还按同一倍率放大。 */
    var _back = null;
    try {
      var _def = G.DATA && G.DATA.BUILDINGS && G.DATA.BUILDINGS[b.bid];
      if (_def && G.investedIn && G.scaledCost && G.refundCert) {
        var _inv = G.investedIn(_def, Math.max(1, b.lvl | 0));
        var _fp0 = v.footprints.find(function (x) { return x.id === b.footprintId; });
        var _w = (_fp0 && _fp0.w) || (b.footprint && b.footprint.w) || 1;
        var _h = (_fp0 && _fp0.h) || (b.footprint && b.footprint.h) || 1;
        var _mult = Math.max(1, Math.min(8, _w * _h * .5));
        var _inv2 = {};
        for (var _rk in _inv) if (typeof _inv[_rk] === 'number') _inv2[_rk] = Math.round(_inv[_rk] * _mult);
        _back = G.scaledCost(_inv2, G.DATA.DEMOLISH_RATE);
        G.refundCert(_inv2, G.DATA.DEMOLISH_RATE, city);
      }
    } catch (eRb) { _back = null; }
    V.lastDemolishBack = _back;
    V._removeAt(city, v, b);
    V.save(city);
    return true;
  };

  /* T6.2：迁移报价 —— 迁移费 = 累计投入 × 占地倍率 × MOVE_RATE（默认 30%）；
     工期 = 同占地建造工期的 50%（搬迁/重搭）。 */
  V.moveQuote = function (city, buildingId) {
    var v = V.ensure(city); if (!v) return null;
    var b = v.buildings.find(function (x) { return x.id === buildingId; }); if (!b) return null;
    var def = G.DATA && G.DATA.BUILDINGS && G.DATA.BUILDINGS[b.bid]; if (!def) return null;
    var fp = v.footprints.find(function (x) { return x.id === b.footprintId; });
    var w = (fp && fp.w) || (b.footprint && b.footprint.w) || 1;
    var h = (fp && fp.h) || (b.footprint && b.footprint.h) || 1;
    var mult = Math.max(1, Math.min(8, w * h * .5));
    var inv = G.investedIn ? G.investedIn(def, Math.max(1, b.lvl | 0)) : {};
    var rate = (G.DATA.MOVE_RATE == null ? 0.30 : G.DATA.MOVE_RATE);
    var cost = {};
    for (var k in inv) if (typeof inv[k] === 'number') cost[k] = Math.ceil(inv[k] * mult * rate);
    var q0 = V.quoteBuild(city, b.bid, w, h);
    var time = Math.max(1, Math.round(((q0 && q0.time) || 600) * 0.5));
    var afford = G.canAffordIn ? G.canAffordIn(city, cost) : true;
    return { ok: afford, cost: cost, time: time, bid: b.bid, lvl: b.lvl, w: w, h: h,
      msg: afford ? '可迁移' : (G.costLackMsg ? G.costLackMsg(city, cost) : '资源不足') };
  };
  V.move = function (city, buildingId, gx, gz) {
    var v = V.ensure(city); if (!v) return { ok: false, msg: '城市不存在' };
    var b = v.buildings.find(function (x) { return x.id === buildingId; });
    if (!b) return { ok: false, msg: '建筑不存在' };
    var mq = V.moveQuote(city, buildingId); if (!mq) return { ok: false, msg: '不可迁移' };
    var f = V.canReserve(city, gx, gz, mq.w, mq.h);
    if (!f) return { ok: false, msg: '目标不可用' };
    if (!mq.ok) return { ok: false, msg: mq.msg };
    try { G.payCostIn(city, mq.cost); } catch (eP) { return { ok: false, msg: '扣费失败' }; }
    var rec = { bid: b.bid, lvl: b.lvl, bodyScale: b.bodyScale, style: b.style };
    /* 即时迁移（§700⑧ 口径：建筑总数不变）：内部释放不返还 + 扣迁移费 + 立即落到新址。 */
    V._removeAt(city, v, b);
    f.id = 'f:' + city.id + ':' + gx + ':' + gz + ':' + mq.w + 'x' + mq.h;
    V.build(city, f, rec.bid, rec.lvl, rec.bodyScale, rec.style);
    V.save(city);
    return { ok: true, msg: '已迁移（费 ' + (G.costString ? G.costString(mq.cost) : '') + '）' };
  };
  V.stats = function (city) {
    var v = V.ensure(city); if (!v) return null;
    var s = { parcels: v.region.parcels.length, built: 0, reserved: 0, empty: 0, buildings: v.buildings.length };
    v.region.parcels.forEach(function (p) { s[p.status] = (s[p.status] || 0) + 1; });
    return s;
  };
})(typeof GAME !== 'undefined' ? GAME : (typeof window !== 'undefined' ? window : globalThis));
