const { chromium } = require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1440,height:900}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,180)));
 await p.goto('file:///E:/Deepseekdb/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(2200);
 const r=await p.evaluate(()=>{const M=GAME.map3d;M._surf=true;try{M.surfaceMode(true)}catch(e){};const cells=M._collider.cells;for(let i=0;i<cells.length;i+=3){const c=cells[i];if(c&&c.type==='plain'&&c.dir){M.teleportTo(i);break;}}return {mode:!!M._surf,scat:!!M._surfScat};});
 await p.waitForTimeout(1800);
 await p.screenshot({path:'E:/Deepseekdb/.workbuddy/tmp/near-terrain.png'});
 console.log(JSON.stringify(r)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
