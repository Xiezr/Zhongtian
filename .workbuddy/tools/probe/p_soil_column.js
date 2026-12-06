'use strict';
/* 土层柱体垂直切片：截图 + 场平/挖填/撤销/存档/寻路/挡墙 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const OUT = 'E:/Deepseekdb/.workbuddy/shots';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errs = [], cerr = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 240)));
  p.on('console', m => { if (m.type() === 'error') cerr.push(m.text().slice(0, 240)); });
  await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/soil-column.html');
  await p.waitForFunction('window.__SOIL', null, { timeout: 20000 });
  await sleep(600);

  const shot = async (name) => { await sleep(250); await p.screenshot({ path: path.join(OUT, name) }); };

  /* 0) 自然地形总览 */
  await p.evaluate(() => __SOIL.view(0, 18, 0, 260, -0.7, 0.55));
  await shot('soil-column-0-natural.png');

  /* 1) 场平台地 */
  await p.evaluate(() => { __SOIL.applyTerrace(); __SOIL.view(-18, 18, -8, 220, -0.85, 0.5); });
  await shot('soil-column-1-terrace.png');

  /* 2) 挖方 + 填方 */
  await p.evaluate(() => { __SOIL.applyCut(); __SOIL.applyFill(); __SOIL.view(28, 16, 0, 200, -1.0, 0.45); });
  await shot('soil-column-2-cutfill.png');

  /* 3) 切坡近景（看层理） */
  await p.evaluate(() => __SOIL.view(4, 14, -2, 78, -1.35, 0.32));
  await shot('soil-column-3-cutface.png');

  /* 3b) 剖面：南侧整排 10m 土柱 */
  await p.evaluate(() => { __SOIL.section(true); __SOIL.view(0, 12, 10, 165, 0, 0.34); });
  await shot('soil-column-4-section.png');
  await p.evaluate(() => __SOIL.view(0, 12, 0, 82, 0, 0.12));
  await shot('soil-column-6-section-close.png');
  await p.evaluate(() => __SOIL.section(false));

  /* 3c) 寻路路径 */
  await p.evaluate(() => {
    __SOIL.reset(); __SOIL.applyTerrace(); __SOIL.goTo(24, 24);
    __SOIL.view(-8, 14, 6, 150, -0.85, 0.5);
  });
  await shot('soil-column-5-path.png');

  /* 4) 存档 / 重置 / 读档 */
  const saveLoad = await p.evaluate(() => {
    const before = __SOIL.editedCount();
    __SOIL.save();
    __SOIL.reset();
    const afterReset = __SOIL.editedCount();
    __SOIL.load();
    return { before, afterReset, afterLoad: __SOIL.editedCount() };
  });

  /* 5) 寻路：台地可达 / 一堵墙不可达 */
  const pathOK = await p.evaluate(() => {
    __SOIL.reset();
    __SOIL.applyTerrace();
    const p1 = __SOIL.aStar(__SOIL.walker.i, __SOIL.walker.j, 24, 24);
    return { terrace: p1 ? p1.length : 0 };
  });
  const pathBlocked = await p.evaluate(() => {
    __SOIL.reset();
    for (let j = 0; j < __SOIL.N; j++) __SOIL.tops[40 + j * __SOIL.N] = 70;
    const p2 = __SOIL.aStar(__SOIL.walker.i, __SOIL.walker.j, 20, 20);
    return { wall: p2 ? p2.length : 0 };
  });

  console.log(JSON.stringify({
    errs, cerr,
    saveLoad,
    pathOK, pathBlocked,
    editedAfterAll: await p.evaluate(() => __SOIL.editedCount()),
    shots: ['soil-column-0-natural.png', 'soil-column-1-terrace.png', 'soil-column-2-cutfill.png',
      'soil-column-3-cutface.png', 'soil-column-4-section.png', 'soil-column-6-section-close.png',
      'soil-column-5-path.png']
  }, null, 1));
  await b.close();
})();
