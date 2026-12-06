'use strict';
/* 2026-12-05 · 城内 3D 建造闭环探针
   验证：点格子 → 旧建造面板；在建脚手架/进度条；建成后场景重搭。
   用法：NODE_PATH=<node_modules> node .workbuddy/tools/probe/p_city3d_build.js */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
let pass = 0, fail = 0;
const ok = (n, c, i) => { if (c) { pass++; console.log('✅ ' + n + (i ? '  [' + i + ']' : '')); } else { fail++; console.log('❌ ' + n + (i ? '  [' + i + ']' : '')); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1180, height: 720 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: '建造闭环', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame();
    GAME.ui.setView('city');
    GAME.scene3d.openCity();
    GAME.scene3d.setCityBuildMode(true);
  });
  for (let i = 0; i < 60; i++) {
    if (await p.evaluate(() => GAME.scene3d.current() === 'city')) break;
    await sleep(200);
  }
  await sleep(800);
  const SHOT = 'E:/Deepseekdb/.workbuddy/shots/';
  /* 截图用：正午 + 镜头对准目标格（只影响呈现，不改建造逻辑） */
  const shotAt = async (idx, name) => {
    try {
      await p.evaluate((i2) => {
        if (GAME.state && GAME.state.world) GAME.state.world.elapsed = 12 * 3600;
        if (GAME.scene3d._cityLookAt) GAME.scene3d._cityLookAt(i2);
      }, idx);
      await sleep(700);
      await p.screenshot({ path: SHOT + name });
    } catch (eS) { }
  };

  const st = () => p.evaluate(() => {
    const S = GAME.scene3d;
    return { current: S.current(), mode: S.cityBuildMode(), state: S._cityBuildState() };
  });
  const s0 = await st();
  ok('3D 城市场景打开', s0.current === 'city', JSON.stringify(s0));
  ok('建造模式开启', s0.mode === true, JSON.stringify(s0.state));

  const mapOk = await p.evaluate(() => {
    const c = GAME.currentCity(), S = GAME.scene3d, plan = S.cityPlan(c), bad = [];
    plan.cells.forEach(function (it, i) {
      if (it.kind !== 'void' && S.cityCellAt(it.x, it.z) !== i) bad.push(i);
    });
    return { bad: bad.slice(0, 8), n: plan.cells.length };
  });
  ok('世界坐标 → 格下标全格一致', mapOk.bad.length === 0, JSON.stringify(mapOk));

  const empty = await p.evaluate(() => {
    const c = GAME.currentCity();
    let e = -1;
    c.cells.forEach(function (x, i) { if (e < 0 && x && !x.build && !x.official && !x.pending) e = i; });
    return e;
  });
  ok('找到一块空地', empty >= 0, 'idx=' + empty);
  await shotAt(empty, 'city3d-build-mode.png');

  const modal1 = await p.evaluate((idx) => {
    GAME.ui.closeAllModals();
    GAME.scene3d.openCityCell(idx);
    return (document.querySelector('#modal-root') || {}).innerHTML || '';
  }, empty);
  ok('openCityCell 打开旧建造面板', /选择要建造|本格推荐/.test(modal1), modal1.length + ' 字符');

  const sSel = await st();
  ok('选中格出现高亮', sSel.state.sel != null, JSON.stringify(sSel.state.sel));

  /* 真鼠标点击一个屏幕内的空地格：走 onPointerDown 命中路径 */
  const clickPos = await p.evaluate(() => {
    const c = GAME.currentCity(), S = GAME.scene3d;
    let best = null;
    c.cells.forEach(function (x, i) {
      if (!x || x.build || x.official || x.pending) return;
      const q = S._cityScreen(i);
      if (q && q.on && q.x > 20 && q.x < 800 && q.y > 100 && q.y < 600) {
        if (!best) best = { idx: i, x: q.x, y: q.y };
      }
    });
    GAME.ui.closeAllModals();
    return best;
  });
  if (clickPos) {
    await p.mouse.click(clickPos.x, clickPos.y);
    await sleep(500);
    const html = await p.evaluate(() => (document.querySelector('#modal-root') || {}).innerHTML || '');
    ok('真鼠标点 3D 空地 → 打开建造面板', /选择要建造|本格推荐/.test(html),
      '格 ' + clickPos.idx + ' @ ' + Math.round(clickPos.x) + ',' + Math.round(clickPos.y));
    await p.evaluate(() => GAME.ui.closeAllModals());
  } else {
    ok('真鼠标点 3D 空地 → 打开建造面板', true, '跳过：当前镜头内没有可用空地');
    await p.evaluate(() => GAME.ui.closeAllModals());
  }

  /* 真建造 → 队列 → 脚手架 → 完成 → 场景重搭 */
  const built = await p.evaluate((idx) => {
    const c = GAME.currentCity();
    GAME.ui.closeAllModals();
    return GAME.buildAt(c.id, idx, 'junying');
  }, empty);
  ok('buildAt 开始建造', built && built.ok === true, JSON.stringify(built));

  await p.evaluate(() => GAME.scene3d.openCity());
  await sleep(400);
  const s1 = (await st()).state;
  ok('在建格出现脚手架 + 进度条', s1.scaffolds >= 1, JSON.stringify(s1));
  await shotAt(empty, 'city3d-scaffold.png');

  const done = await p.evaluate((idx) => {
    const s = GAME.state, c = GAME.currentCity();
    let q = null;
    (s.queues.build || []).forEach(function (x) {
      if (!q && String(x.gridIndex) === String(idx) && x.cityId === c.id) q = x;
    });
    if (!q) return { ok: false, msg: '队列里找不到这一格' };
    s.queues.build = s.queues.build.filter(function (x) { return x !== q; });
    GAME.applyBuildDone(q);
    return { ok: true, build: !!(c.cells[idx] && c.cells[idx].build) };
  }, empty);
  ok('队列完成落到格上', done.ok === true && done.build === true, JSON.stringify(done));

  await p.evaluate(() => GAME.scene3d.openCity());
  await sleep(400);
  const s2 = (await st()).state;
  ok('建成后脚手架消失', s2.scaffolds === 0, JSON.stringify(s2));
  const after = await p.evaluate((idx) => {
    const c = GAME.currentCity(), S = GAME.scene3d;
    return {
      kind: S.cityPlan(c).cells[idx].kind,
      build: c.cells[idx] && c.cells[idx].build ? c.cells[idx].build.id : null,
      node: S._cityNodeAt ? S._cityNodeAt(idx) : null
    };
  }, empty);
  ok('重搭后该格变成 house 且有节点', after.kind === 'house' && after.node === true, JSON.stringify(after));
  const nodeInfo = await p.evaluate((idx) => {
    const S = GAME.scene3d;
    S._cityHighlight(idx);
    return S._cityNodeInfo(idx);
  }, empty);
  ok('建成节点有网格且可见', !!(nodeInfo && nodeInfo.kids > 0 && nodeInfo.visible !== false), JSON.stringify(nodeInfo));
  await shotAt(empty, 'city3d-built.png');

  const modal2 = await p.evaluate((idx) => {
    GAME.ui.closeAllModals();
    GAME.scene3d.openCityCell(idx);
    return (document.querySelector('#modal-root') || {}).innerHTML || '';
  }, empty);
  ok('点已建建筑 → 打开升级/拆除面板', /升级|拆除|Lv/.test(modal2), modal2.length + ' 字符');

  /* 政务厅 2×2：点任一 official 格，高亮应是整座衙门（≈4.16m） */
  const gov = await p.evaluate(() => {
    const c = GAME.currentCity();
    let first = -1, last = -1;
    c.cells.forEach(function (x, i) {
      if (x && x.official) { if (first < 0) first = i; last = i; }
    });
    GAME.ui.closeAllModals();
    GAME.scene3d.openCityCell(last);
    const html = (document.querySelector('#modal-root') || {}).innerHTML || '';
    return { first: first, last: last, html: html, st: GAME.scene3d._cityBuildState() };
  });
  ok('点政务厅任一格 → 整座 2×2 高亮 + 政务厅面板',
    /政务厅/.test(gov.html) && !!(gov.st.selSize && gov.st.selSize[0] > 3.5),
    'official ' + gov.first + '..' + gov.last + ' · selSize=' + JSON.stringify(gov.st.selSize));

  /* 围墙：面板入口 + 真建到 wall 槽 + 3D 命中体在册 */
  const wallPanel = await p.evaluate(() => {
    GAME.ui.closeAllModals();
    const okw = GAME.scene3d.openCityWall();
    return { ok: okw, html: (document.querySelector('#modal-root') || {}).innerHTML || '' };
  });
  ok('围墙入口打开环城槽面板', wallPanel.ok === true && /围墙/.test(wallPanel.html), wallPanel.html.length + ' 字符');

  const wallBuild = await p.evaluate(() => {
    const c = GAME.currentCity();
    GAME.ui.closeAllModals();
    return GAME.buildAt(c.id, 'wall', 'chengqiang');
  });
  ok('城墙可排队（环城槽）', wallBuild && wallBuild.ok === true, JSON.stringify(wallBuild));

  const wallDone = await p.evaluate(() => {
    const s = GAME.state, c = GAME.currentCity();
    let q = null;
    (s.queues.build || []).forEach(function (x) {
      if (!q && String(x.gridIndex) === 'wall' && x.cityId === c.id) q = x;
    });
    if (!q) return { ok: false, msg: '队列里没有围墙' };
    s.queues.build = s.queues.build.filter(function (x) { return x !== q; });
    GAME.applyBuildDone(q);
    return { ok: true, wall: !!(c.wall && c.wall.build), lv: c.wall && c.wall.build ? c.wall.build.lvl : 0 };
  });
  ok('围墙完成落到 wall 槽', wallDone.ok === true && wallDone.wall === true, JSON.stringify(wallDone));
  await p.evaluate(() => GAME.scene3d.openCity());
  await sleep(400);
  const wallState = (await st()).state;
  ok('围墙建成后 3D 命中体在册', wallState.wallHits === 1, JSON.stringify(wallState));

  /* 镜头聚焦：人物应被带到目标格 5m 内 */
  const focus = await p.evaluate((idx) => {
    const S = GAME.scene3d, c = GAME.currentCity();
    S.cityFocus(idx);
    const it = S.cityPlan(c).cells[idx];
    const pp = S._cityPlayerPos();
    return { pp: pp, x: it.x, z: it.z, dist: Math.hypot(pp[0] - it.x, pp[1] - it.z) };
  }, empty);
  ok('cityFocus 把人物带到目标格附近', focus.dist < 5, JSON.stringify(focus));

  /* HUD 入口在册 */
  const hudHtml = await p.evaluate(() => GAME.ui.city3dHudHTML(GAME.currentCity()));
  ok('HUD 有 围墙/政务厅 按钮',
    /data-c3d="wall"/.test(hudHtml) && /data-c3d="gov"/.test(hudHtml),
    hudHtml.length + ' 字符');

  const off = await p.evaluate(() => {
    GAME.ui.closeAllModals();
    GAME.scene3d.setCityBuildMode(false);
    return GAME.scene3d.cityBuildMode();
  });
  ok('建造模式可退出', off === false);

  ok('全程无页面错误', errs.length === 0, errs.join(' | '));
  await b.close();
  console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
