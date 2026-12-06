'use strict';
/* ============================================================
 * js/cityv2build.js —— 3D 圈地建造入口（CityV2 地块编辑器）
 * ------------------------------------------------------------
 * 不再用 2D 格网页做主入口：
 *   · 在 3D 城内铺 v2 parcel（3m 量子）；
 *   · 点一个锚点，选 X×X 占地；
 *   · 选建筑，占地与建筑体量分开（bodyScale 可小于/大于占地视觉）；
 *   · 扩地/动态墙立即重画。
 *
 * 这是 v2 的第一层 3D 入口：不替换旧 city.cells 的渲染，只给 v2 数据一个
 * 可操作视图；退出后恢复原城 3D。
 * ============================================================ */
(function (G) {
  var B = G.cityV2Build = G.cityV2Build || {};
  var THREE = (typeof window !== 'undefined') ? window.THREE : null;
  var M = G.map3d, V = G.cityV2;
  var active = false, city = null, base = null, root = null, scene = null;
  var tiles = [], previewTiles = [], ray = null, size = 1, sel = null, bid = 'minfang';
  var oldVisible = true, panel = null, button = null, down = null, pending = false, hideTimer = null, hiddenBases = [];

  var BIDS = [
    ['minfang', '居所'], ['shichang', '交易站'], ['cangku', '战储仓'],
    ['junying', '军营'], ['shuyuan', '科研'], ['tiejiangpu', '制造厂'],
    ['kezhan', '征召'], ['fenghuotai', '瞭望塔']
  ];

  function _canvas() { try { return G.ui && G.ui.canvasEl ? G.ui.canvasEl() : null; } catch (e) { return null; } }
  function _hideLegacy() {
    if (!scene) return;
    scene.traverse(function (o) {
      if (o && o.name && o.name.indexOf('cityBase_') === 0) {
        if (hiddenBases.indexOf(o) < 0) hiddenBases.push(o);
        o.visible = false;
      }
    });
  }
  function _cityBase() {
    if (!scene || !city) return null;
    return scene.getObjectByName('cityBase_' + city.id) || null;
  }
  function _dispose(g) {
    if (!g) return;
    g.traverse(function (o) {
      if (o.geometry && !o.geometry._shared) o.geometry.dispose();
      if (o.material && !o.material._shared) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
  function _mat(c, o) { return new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {})); }

  function _refreshTiles() {
    if (!root || !city || !V) return;
    tiles.forEach(function (t) { root.remove(t.mesh); _dispose(t.mesh); });
    tiles = []; previewTiles = [];
    var v = V.ensure(city), Q = V.Q;
    v.region.parcels.forEach(function (p) {
      var color = p.status === 'built' ? 0x5f6b58 : p.status === 'reserved' ? 0x9a7438 : p.terrain.buildable ? 0x6f7366 : 0x3f4140;
      var m = new THREE.Mesh(new THREE.BoxGeometry(Q * 0.94, 0.07, Q * 0.94), _mat(color, { transparent: true, opacity: .72 }));
      m.position.set(p.x, 0.06, p.z);
      m.userData.parcel = p;
      root.add(m); tiles.push({ mesh: m, parcel: p });
    });
    /* 动态墙 */
    var edges = V.wallLoops(city);
    edges.forEach(function (e) {
      var ax = (e[0][0] + .5) * Q - Q / 2, az = (e[0][1] + .5) * Q - Q / 2;
      var bx = (e[1][0] + .5) * Q - Q / 2, bz = (e[1][1] + .5) * Q - Q / 2;
      var mx = (ax + bx) / 2, mz = (az + bz) / 2;
      var len = Math.hypot(bx - ax, bz - az) + .18;
      var w = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(bx - ax) > Math.abs(bz - az) ? len : .24, 1.15, Math.abs(bx - ax) > Math.abs(bz - az) ? .24 : len), _mat(0x5b554a));
      w.position.set(mx, 0.6, mz); root.add(w);
    });
    /* v2 建筑：占地平台 + 建筑体（bodyScale 独立） */
    v.buildings.forEach(function (b) {
      if (!b.anchor) return;
      var p = v.region.byKey[b.anchor.gx + ',' + b.anchor.gz]; if (!p) return;
      var fw = (b.footprint.w || 1) * Q, fd = (b.footprint.h || 1) * Q;
      var cx = p.x + (b.footprint.w - 1) * Q / 2, cz = p.z + (b.footprint.h - 1) * Q / 2;
      var hh = Math.max(1.2, 2.2 + (b.lvl || 1) * .32) * (b.bodyScale || 1);
      var bw = Math.min(fw * .82, Math.max(1.2, fw * .55 * (b.bodyScale || 1)));
      var bd = Math.min(fd * .82, Math.max(1.2, fd * .55 * (b.bodyScale || 1)));
      var body = new THREE.Mesh(new THREE.BoxGeometry(bw, hh, bd), _mat(b.bid === 'minfang' ? 0x9a866a : b.bid === 'shichang' ? 0xa8854e : 0x6f7770));
      body.position.set(cx, .12 + hh / 2, cz); root.add(body);
      var roof = new THREE.Mesh(new THREE.BoxGeometry(bw + .25, .18, bd + .25), _mat(0x4d4035));
      roof.position.set(cx, .12 + hh + .12, cz); root.add(roof);
    });
    _refreshPreview();
  }

  function _refreshPreview() {
    previewTiles.forEach(function (m) { root.remove(m); _dispose(m); });
    previewTiles = [];
    if (!sel || !V) return;
    var f = V.canReserve(city, sel.gx, sel.gz, size, size);
    var ok = !!f;
    var Q = V.Q;
    for (var dz = 0; dz < size; dz++) for (var dx = 0; dx < size; dx++) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(Q * .92, .02, Q * .92), _mat(ok ? 0x63c98a : 0xc35a4a, { transparent: true, opacity: .55 }));
      m.position.set(sel.x + dx * Q, 0.16, sel.z + dz * Q); root.add(m); previewTiles.push(m);
    }
    if (panel) {
      var s = panel.querySelector('.v2-sel');
      if (s) s.textContent = ok ? ('锚点 ' + sel.gx + ',' + sel.gz + ' · ' + size + '×' + size + ' 可用') : ('锚点 ' + sel.gx + ',' + sel.gz + ' · 放不下/已占');
      var okBtn = panel.querySelector('.v2-ok'); if (okBtn) okBtn.disabled = !ok;
    }
  }

  function _selectAt(clientX, clientY) {
    var cv = _canvas(); if (!cv || !ray || !M || !M._cam) return;
    var r = cv.getBoundingClientRect();
    var ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, M._cam);
    var hits = ray.intersectObjects(tiles.map(function (t) { return t.mesh; }), false);
    if (!hits.length) return;
    sel = hits[0].object.userData.parcel;
    _refreshPreview();
  }

  function _place() {
    if (!sel) return;
    var f = V.reserveFootprint(city, sel.gx, sel.gz, size, size);
    if (!f) return;
    var body = 0.55 + Math.random() * .75;       /* 占地与体量解耦：同占地可小屋可高塔 */
    V.build(city, f, bid, 1, body, 'waste');
    sel = null;
    _refreshTiles();
  }

  function _expand() {
    V.expand(city, 1);
    _refreshTiles();
  }

  function _ui() {
    if (panel) { panel.remove(); panel = null; }
    panel = document.createElement('div');
    panel.id = 'v2build-panel';
    panel.style.cssText = 'position:fixed;right:16px;top:96px;width:228px;padding:12px 14px;background:rgba(14,16,15,.93);border:1px solid rgba(255,255,255,.12);border-radius:12px;z-index:60;color:#e8e1d2;font:12px/1.6 "Microsoft YaHei",sans-serif';
    panel.innerHTML = '<div style="font-size:14px;color:#ead6aa;margin-bottom:2px">3D 圈地建造</div>'
      + '<div style="font-size:10px;color:#969082;margin-bottom:8px">占地 X×X · 建筑体量独立</div>'
      + '<div class="v2-sel" style="font-size:11px;color:#bdb4a2;margin-bottom:8px">点选 3D 地块</div>'
      + '<div style="display:flex;gap:4px;margin-bottom:8px">'
      + [1, 2, 3].map(function (n) { return '<button data-size="' + n + '" style="flex:1;padding:4px;border:1px solid #5a5348;background:#2a2822;color:#d9cbaa;border-radius:6px">' + n + '×' + n + '</button>'; }).join('')
      + '</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:8px">'
      + BIDS.map(function (b) { return '<button data-bid="' + b[0] + '" style="padding:4px;border:1px solid #5a5348;background:#2a2822;color:#d9cbaa;border-radius:6px">' + b[1] + '</button>'; }).join('')
      + '</div><button class="v2-ok" style="width:100%;padding:7px;border:1px solid #8f7a4d;background:#4a3f2a;color:#f0d9a8;border-radius:7px">建造</button>'
      + '<div style="display:flex;gap:4px;margin-top:6px"><button class="v2-expand" style="flex:1;padding:6px;border:1px solid #5a5348;background:#2a2822;color:#d9cbaa;border-radius:6px">扩地一环</button>'
      + '<button class="v2-exit" style="flex:1;padding:6px;border:1px solid #5a5348;background:#2a2822;color:#d9cbaa;border-radius:6px">退出</button></div>';
    document.body.appendChild(panel);
    panel.querySelectorAll('[data-size]').forEach(function (b) { b.onclick = function () { size = +b.dataset.size; _refreshPreview(); }; });
    panel.querySelectorAll('[data-bid]').forEach(function (b) { b.onclick = function () { bid = b.dataset.bid; }; });
    panel.querySelector('.v2-ok').onclick = _place;
    panel.querySelector('.v2-expand').onclick = _expand;
    panel.querySelector('.v2-exit').onclick = B.exit;
  }

  B.enter = function (c) {
    M = G.map3d || M;
    if (!THREE || !V) { B.lastReason = 'deps three=' + !!THREE + ' V=' + !!V + ' M=' + !!M; return false; }
    c = c || (G.currentCity && G.currentCity());
    if (!c) { B.lastReason = 'no city'; return false; }
    if (active) B.exit();
    city = c; scene = M && M._scene && M._scene(); base = _cityBase();
    if (!scene) { B.lastReason = 'no scene'; return false; }
    if (!base) {
      /* 城台 3D 还没构建：下一帧/短延时重试，不要求玩家再点一次 */
      if (!pending) {
        pending = true;
        setTimeout(function () { pending = false; if (!active) B.enter(c); }, 80);
      }
      B.lastReason = 'wait base';
      return true;
    }
    V.ensure(city);
    oldVisible = base.visible; base.visible = false;
    root = new THREE.Group(); root.position.copy(base.position); root.quaternion.copy(base.quaternion); scene.add(root);
    ray = new THREE.Raycaster();
    active = true;
    _hideLegacy();
    hideTimer = setInterval(_hideLegacy, 120);
    /* 相机拉到城内 */
    try { M.enterHomeView && M.enterHomeView(); } catch (eC) { }
    var cv = _canvas();
    if (cv) {
      cv.addEventListener('click', _clickCapture, true);
    }
    _refreshTiles(); _ui();
    if (button) button.textContent = '退出圈地';
    return true;
  };

  function _clickCapture(e) {
    if (!active) return;
    e.preventDefault(); e.stopPropagation();
    _selectAt(e.clientX, e.clientY);
  }

  B.exit = function () {
    if (!active) return;
    var cv = _canvas(); if (cv) cv.removeEventListener('click', _clickCapture, true);
    if (root) { scene.remove(root); _dispose(root); root = null; }
    if (base) base.visible = oldVisible;
    if (hideTimer) { clearInterval(hideTimer); hideTimer = null; }
    hiddenBases.forEach(function (g) { try { g.visible = true; } catch (eH) { } });
    hiddenBases = [];
    tiles = []; previewTiles = []; sel = null; active = false;
    if (panel) { panel.remove(); panel = null; }
    if (button) button.textContent = '3D 圈地';
    city = null; base = null;
  };

  B.toggle = function () {
    if (active) return B.exit();
    return B.enter();
  };
  B.active = function () { return active; };
  B.deps = function () { return { three: !!THREE, V: !!V, M: !!M, scene: !!scene, base: !!base, last: B.lastReason || null }; };
  /* 探针/调试入口（真实玩家走 3D 点击） */
  B.selectParcel = function (gx, gz) {
    if (!active || !city || !V) return false;
    var p = V.parcelAt(city, gx, gz); if (!p) return false;
    sel = p; _refreshPreview(); return true;
  };
  B.setSize = function (n) { size = Math.max(1, Math.min(3, n | 0)); _refreshPreview(); return size; };
  B.setBid = function (b) { if (b) bid = b; return bid; };
  B.place = function () { if (!active) return null; _place(); return true; };

  function _makeButton() {
    if (button || !document.body) return;
    button = document.createElement('button');
    button.id = 'v2build-btn';
    button.textContent = '3D 圈地';
    button.style.cssText = 'position:fixed;right:18px;bottom:74px;z-index:55;padding:8px 12px;border:1px solid #8f7a4d;background:rgba(40,34,22,.92);color:#f0d9a8;border-radius:9px;font:12px "Microsoft YaHei",sans-serif;cursor:pointer';
    button.onclick = B.toggle;
    document.body.appendChild(button);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _makeButton);
    else _makeButton();
  }
})(typeof GAME !== 'undefined' ? GAME : (typeof window !== 'undefined' ? window : globalThis));
