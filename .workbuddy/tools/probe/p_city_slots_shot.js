'use strict';
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
  p.on('console', m => { if (m.type() === 'error') errs.push('C:' + m.text().slice(0, 200)); });
  await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');
  await sleep(1600);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/city-slots-player.png' });

  await p.evaluate(() => {
    const d = window.__slotDemo;
    const c = d.state.cells.find(x => !x.bid && !x.official);
    d.selectCell(c); d.startBuild('shichang');
  });
  await sleep(1900);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/city-slots-built.png' });

  await p.click('#b-wall'); await sleep(400);
  await p.click('#b-expand'); await sleep(800);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/city-slots-expand.png' });

  await p.click('#b-npc'); await sleep(800);
  await p.screenshot({ path: 'E:/Deepseekdb/.workbuddy/shots/city-slots-npc.png' });

  console.log(JSON.stringify({ errs, shots: ['city-slots-player.png','city-slots-built.png','city-slots-expand.png','city-slots-npc.png'] }, null, 1));
  await b.close();
})();
