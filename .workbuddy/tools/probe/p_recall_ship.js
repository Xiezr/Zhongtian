'use strict';
/* 2026-12-05 · 底栏「🚀 飞行器」召回动画验收
   要求：界面/人物/相机不动；飞行器从远方沿弧线飞来、机头水平正确；结束 dock。
   用法：NODE_PATH=<node_modules> node .workbuddy/tools/probe/p_recall_ship.js */
const { chromium } = require('playwright-core');
const EXE = process.env.AUDIT_CHROME ||
  'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) { } });
  await p.reload();
  await p.waitForFunction('window.GAME && window.GAME.ui', null, { timeout: 30000 });
  await p.evaluate(() => {
    GAME.newGame({ name: 'Recall', cityName: '灰岗', region: '碎垣', mapSeed: 20261205 });
    GAME.ui.enterGame();
    GAME.ui.setView('map');
  });
  for (let i = 0; i < 160; i++) {
    if (await p.evaluate(() => !!(GAME.map3d && GAME.map3d._globe && GAME.map3d._cam))) break;
    await sleep(250);
  }
  await sleep(1200);

  const snap = () => p.evaluate(() => {
    const M = GAME.map3d, f = M._fly || {}, cam = M._cam;
    const pp = M.playerPose ? M.playerPose() : null;
    const hp = f.head && f.pos ? (function () {
      var L = Math.hypot(f.pos[0], f.pos[1], f.pos[2]) || 1;
      return (f.head[0] * f.pos[0] + f.head[1] * f.pos[1] + f.head[2] * f.pos[2]) / L;
    })() : null;
    return {
      phase: f.phase, active: !!f.active, pos: f.pos ? f.pos.map(x => +x.toFixed(2)) : null,
      head: f.head ? f.head.map(x => +x.toFixed(3)) : null, headRadial: hp,
      camPos: cam ? cam.position.toArray().map(x => +x.toFixed(3)) : null,
      camQ: cam ? cam.quaternion.toArray().map(x => +x.toFixed(4)) : null,
      player: pp ? { dir: pp.dir.map(x => +x.toFixed(4)), h: pp.h } : null,
      view: GAME.ui.view
    };
  });
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const qAng = (a, b) => {
    const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
    return 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI;
  };

  const before = await snap();
  const clicked = await p.evaluate(() => {
    const el = document.querySelector('[data-action="map-ship"]');
    if (el) { el.click(); return true; }
    return !!(GAME.map3d.recallShip && GAME.map3d.recallShip().ok);
  });
  const samples = [];
  for (let i = 0; i < 22; i++) { await sleep(100); samples.push(await snap()); }
  const after = samples[samples.length - 1];
  const mid = samples[Math.floor(samples.length / 2)];

  const camMax = Math.max.apply(null, samples.map(s => s.camPos ? dist(before.camPos, s.camPos) : 0));
  const camQMax = Math.max.apply(null, samples.map(s => s.camQ ? qAng(before.camQ, s.camQ) : 0));
  const playerMax = Math.max.apply(null, samples.map(s => s.player && before.player
    ? dist([before.player.dir[0], before.player.dir[1], before.player.dir[2]],
      [s.player.dir[0], s.player.dir[1], s.player.dir[2]]) : 0));
  const headRadialMax = Math.max.apply(null, samples.map(s => s.headRadial == null ? 0 : Math.abs(s.headRadial)));
  const startDist = before.pos ? dist(before.pos, [0, 0, 0]) : null;
  const firstShip = samples[0].pos;
  const pR = before.player ? before.player.h : 0;

  console.log('CLICKED', clicked);
  console.log('BEFORE', JSON.stringify(before));
  console.log('MID', JSON.stringify(mid));
  console.log('AFTER', JSON.stringify(after));
  console.log('RESULT', JSON.stringify({
    camMaxMove: +camMax.toFixed(3), camMaxRotDeg: +camQMax.toFixed(2),
    playerMaxMove: +playerMax.toFixed(5),
    headRadialMax: +headRadialMax.toFixed(3),
    viewChanged: before.view !== after.view,
    endPhase: after.phase, endActive: after.active,
    errors: errs.length
  }));
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/recall-ship-after.png' });
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
