/* 审核探针：从创建界面走真实玩家路径，记录每一步玩家能看见什么、能做什么。
 * 只读，不改产品状态；输出截图到 .workbuddy/shots/audit-20261202/。
 * 跑法：
 *   NODE_PATH="C:/Users/18811/.workbuddy/binaries/node/workspace/node_modules" \
 *   node docs/_史料/交付/20261202-audit_content.js
 */
'use strict';
const { chromium } = require('playwright-core');
const fs = require('fs');
const ROOT = 'E:/Deepseekdb';
const OUT = ROOT + '/.workbuddy/shots/audit-20261202/';
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const R = { steps: [], errors: [] };
const log = (k, v) => { R.steps.push({ k, v }); console.log(k + ' ' + JSON.stringify(v)); };

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => R.errors.push('PAGE ' + String(e.message).slice(0, 200)));
  p.on('console', m => { if (m.type() === 'error') R.errors.push('CONSOLE ' + String(m.text()).slice(0, 200)); });

  await p.goto('file:///' + ROOT + '/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.waitForTimeout(500);

  /* 0. 创建界面 */
  await p.screenshot({ path: OUT + '00-create.jpg', type: 'jpeg', quality: 86 });
  log('create', await p.evaluate(() => {
    const el = document.querySelector('#screen-create');
    return { visible: !!(el && !el.classList.contains('hidden')), text: (el ? el.innerText : '').replace(/\s+/g, ' ').slice(0, 600) };
  }));

  /* 1. 真实点击开局 */
  await p.fill('#create-name', '审核员');
  await p.click('#create-start');
  await p.waitForTimeout(1800);
  await p.screenshot({ path: OUT + '01-city.jpg', type: 'jpeg', quality: 86 });
  const tut = await p.evaluate(() => {
    const m = document.querySelector('.modal, #modal');
    return { modal: !!(m && m.offsetParent !== null), text: m ? (m.innerText || '').replace(/\s+/g, ' ').slice(0, 500) : '' };
  });
  log('after-create', tut);
  if (tut.modal) { await p.click('[data-action="tut-skip"]').catch(() => { }); await p.waitForTimeout(400); }

  log('city', await p.evaluate(() => {
    const s = GAME.state, c = GAME.currentCity();
    const empty = (c.cells || []).filter(x => !x.build && !x.pending && !x.official).length;
    const built = (c.cells || []).filter(x => x.build && !x.official).length;
    const tabs = Array.from(document.querySelectorAll('#topnav .tab')).filter(e => e.offsetParent !== null).map(e => e.textContent.trim());
    const hint = GAME.ui.nextHintOf ? GAME.ui.nextHintOf(c) : null;
    return {
      view: GAME.ui.view, city: c.name, cells: c.cells.length, empty, built,
      res: { grain: Math.round(c.res.grain), wood: Math.round(c.res.wood), stone: Math.round(c.res.stone), iron: Math.round(c.res.iron), gold: Math.round(s.gold || 0), pop: Math.round(c.res.pop || 0) },
      tabs, hint, rank: s.rank, rep: Math.round(s.rep)
    };
  }));

  /* 2. 点空地 → 看建造入口 */
  const cell = await p.$('[data-action="build-cell"]');
  if (cell) {
    await cell.click();
    await p.waitForTimeout(500);
    await p.screenshot({ path: OUT + '02-build.jpg', type: 'jpeg', quality: 86 });
    log('build-modal', await p.evaluate(() => {
      const m = document.querySelector('.modal, #modal');
      const txt = m ? (m.innerText || '').replace(/\s+/g, ' ') : '';
      const btns = m ? Array.from(m.querySelectorAll('[data-action]')).map(e => e.textContent.trim()).filter(Boolean).slice(0, 30) : [];
      return { open: !!(m && m.offsetParent !== null), text: txt.slice(0, 900), btns };
    }));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
  } else {
    log('build-modal', { open: false, why: 'no build-cell in DOM' });
  }

  /* 3. 进地图 */
  await p.click('.tab[data-view="map"]');
  for (let i = 0; i < 240; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe))) break;
    await p.waitForTimeout(200);
  }
  for (let i = 0; i < 80; i++) {
    const busy = await p.evaluate(() => {
      const els = document.querySelectorAll('div');
      for (const e of els) if (e.textContent && e.textContent.indexOf('正在构建星球') >= 0) return true;
      return false;
    });
    if (!busy) break;
    await p.waitForTimeout(200);
  }
  await p.waitForTimeout(1500);
  await p.screenshot({ path: OUT + '03-map.jpg', type: 'jpeg', quality: 86 });

  const mapInfo = await p.evaluate(() => {
    const M = GAME.map3d, pp = M.playerPose(), f = M._fly;
    const u = new THREE.Vector3(pp.dir[0], pp.dir[1], pp.dir[2]).normalize();
    const pw = u.clone().multiplyScalar(M.R + (pp.h || 0));
    const cp = M._cam.position;
    const ship = f && f.pos ? new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]) : null;
    let ndc = null, vis = null;
    if (ship) { const q = ship.clone().project(M._cam); ndc = [+q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2)]; vis = M._shipMesh ? M._shipMesh.visible : null; }
    return {
      camPlayer: +cp.distanceTo(pw).toFixed(1), camAgl: M._rAlt == null ? null : +M._rAlt.toFixed(1),
      ship: ship ? { phase: f.phase, active: !!f.active, d: +cp.distanceTo(ship).toFixed(1), ndc, vis } : null,
      hud: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 1200)
    };
  });
  log('map', mapInfo);

  /* 4. 第一反应手势：左键点前方地面 */
  const before = await p.evaluate(() => { const pp = GAME.map3d.playerPose(); return { dir: pp.dir.map(x => +x.toFixed(6)), h: +(pp.h || 0).toFixed(2) }; });
  const pts = [[640, 560], [640, 500], [720, 520]];
  const clicks = [];
  for (const [x, y] of pts) {
    await p.mouse.click(x, y);
    await p.waitForTimeout(900);
    const st = await p.evaluate(() => {
      const pp = GAME.map3d.playerPose();
      const m = document.querySelector('.modal, #modal');
      return {
        dir: pp.dir.map(x => +x.toFixed(6)), h: +(pp.h || 0).toFixed(2),
        modal: !!(m && m.offsetParent !== null), modalText: m ? (m.innerText || '').replace(/\s+/g, ' ').slice(0, 180) : '',
        toast: (document.getElementById('toast') || {}).textContent || '',
        walking: !!GAME.map3d._walk || !!GAME.map3d.walkTo
      };
    });
    clicks.push({ at: [x, y], ...st });
    if (st.modal) break;
  }
  log('left-click', { before, clicks });
  await p.screenshot({ path: OUT + '04-after-click.jpg', type: 'jpeg', quality: 86 });

  /* 5. 右键地块 */
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await p.mouse.click(700, 540, { button: 'right' });
  await p.waitForTimeout(700);
  log('right-click', await p.evaluate(() => {
    const m = document.querySelector('.modal, #modal');
    return { modal: !!(m && m.offsetParent !== null), text: m ? (m.innerText || '').replace(/\s+/g, ' ').slice(0, 700) : '' };
  }));
  await p.screenshot({ path: OUT + '05-right-click.jpg', type: 'jpeg', quality: 86 });

  /* 6. 行政 → 世界账本节数 */
  await p.keyboard.press('Escape');
  await p.click('.tab[data-view="admin"]').catch(() => { });
  await p.waitForTimeout(900);
  await p.screenshot({ path: OUT + '06-admin.jpg', type: 'jpeg', quality: 86 });
  log('admin', await p.evaluate(() => {
    const secs = Array.from(document.querySelectorAll('.ledger-sec, .gp-sec, .adm-sec')).map(e => e.textContent.trim()).filter(Boolean);
    return { text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 1500), secs: secs.slice(0, 30) };
  }));

  R.errors = R.errors.slice(0, 10);
  console.log('ERRORS ' + JSON.stringify(R.errors));
  console.log('DONE');
  await b.close();
})().catch(e => { console.error('FATAL ' + e.stack); process.exit(1); });
