/* Forma 资产探针：用游戏自己的 GTF.parse 解析 assets/forma/*.glb。 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const ROOT = path.resolve(__dirname, '..');
const files = ['crate.glb', 'waystone.glb'];
(async () => {
  const b = await chromium.launch({
    executablePath: 'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',
    headless: true, args: ['--allow-file-access-from-files']
  });
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
  await p.goto('file:///' + ROOT.split(String.fromCharCode(92)).join('/') + '/index.html');
  await p.waitForFunction('window.GAME&&window.GAME.gltf');
  for (const f of files) {
    const b64 = fs.readFileSync(path.join(ROOT, 'assets/forma', f)).toString('base64');
    const r = await p.evaluate((b64) => {
      const raw = atob(b64), u = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i);
      const g = GAME.gltf.parse(u.buffer);
      return { parts: g.parts.length, verts: g.parts.reduce((n, q) => n + (q.position ? q.position.length / 3 : 0), 0),
               textures: (g.textures || []).length, doubleSided: !!g.doubleSided };
    }, b64);
    console.log(f, JSON.stringify(r));
    if (!r.parts || !r.verts) { errs.push(f + ' parsed empty'); }
  }
  console.log('ERRS', JSON.stringify(errs.slice(0, 4)));
  await b.close();
  if (errs.length) process.exit(1);
})().catch(e => { console.error(e.stack); process.exit(1); });
