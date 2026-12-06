'use strict';
const { chromium } = require('playwright-core');
const EXE = 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
(async () => {
  const b = await chromium.launch({ executablePath: EXE, headless: true, args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  p.on('pageerror', e => console.log('PAGEERR:', e.name, String(e.message).slice(0, 500), '\nSTACK:', String(e.stack || '').slice(0, 1200)));
  p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE:', m.text().slice(0, 500)); });
  p.on('requestfailed', r => console.log('REQFAIL:', r.url().slice(0, 160), r.failure() && r.failure().errorText));
  await p.goto('file:///E:/Deepseekdb/index.html');
  await p.waitForTimeout(4000);
  console.log(await p.evaluate(() => ({ GAME: typeof window.GAME, ui: !!(window.GAME && GAME.ui), title: document.title,
    scripts: Array.from(document.scripts).map(s => s.src.split('/').slice(-1)[0]) })));
  await b.close();
})();
