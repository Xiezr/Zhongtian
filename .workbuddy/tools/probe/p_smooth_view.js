const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb', OUT=ROOT+'/.workbuddy/shots/';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 await p.goto('file:///'+ROOT+'/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(2000);
 await p.evaluate(()=>{const M=GAME.map3d;M._surf=true;try{M.surfaceMode(true)}catch(e){}});
 await p.waitForTimeout(1000);
 await p.evaluate(()=>{try{const cv=document.querySelector('.map-wrap canvas');if(cv)GAME.map3d.render(cv)}catch(e){}});
 console.log('STAT '+JSON.stringify(await p.evaluate(()=>{const M=GAME.map3d;const s=M._sr;return s?{verts:s.verts,cells:s.cells,ms:s.builtMs,t:s.timing}:null}))); await p.screenshot({path:OUT+'smooth-surface.png'});
 /* 山顶视角：找最高格传送 */
 const top=await p.evaluate(()=>{const M=GAME.map3d;const cells=M._collider.cells;let best=-1,bi=-1;for(let i=0;i<cells.length;i++){const c=cells[i];if(c&&c.dir&&(c.e||0)>best){best=c.e||0;bi=i;}}if(bi>=0)M.teleportTo(bi);return {bi,best:+best.toFixed(2)};});
 await p.evaluate(()=>{const M=GAME.map3d;try{M.surfaceMode(false);M.surfaceMode(true)}catch(e){}});
 await p.waitForTimeout(700);
 await p.evaluate(()=>{try{const cv=document.querySelector('.map-wrap canvas');if(cv)GAME.map3d.render(cv)}catch(e){}});
 await p.screenshot({path:OUT+'smooth-mountain.png'});
 console.log('TOP '+JSON.stringify(top));
 /* 纯地形：关地表层，低空看 1.7m 采样 */
 await p.evaluate(()=>{const M=GAME.map3d;try{M.surfaceMode(false)}catch(e){}; if(M.setZoom)M.setZoom(0.055);});
 await p.waitForTimeout(1000);
 await p.evaluate(()=>{try{const cv=document.querySelector('.map-wrap canvas');if(cv)GAME.map3d.render(cv)}catch(e){}});
 await p.screenshot({path:OUT+'smooth-terrain.png'});
 console.log('done');
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
