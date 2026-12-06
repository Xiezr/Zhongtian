const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 await p.goto('file:///'+ROOT+'/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(2000);
 await p.evaluate(()=>{const M=GAME.map3d;M._surf=true;try{M.surfaceMode(true)}catch(e){}});
 await p.waitForTimeout(1200);
 const r=await p.evaluate(()=>{
   const cv=document.querySelector('.map-wrap canvas');
   let out={cv:!!cv,w:cv&&cv.width,h:cv&&cv.height,raf:GAME.map3d._rafOn};
   try{ out.ret=GAME.map3d.render(cv); out.ok=true; }catch(e){ out.ok=false; out.err=String(e&&e.stack||e).slice(0,300); }
   try{ const c2=cv.getContext('2d'); out.px=c2?Array.from(c2.getImageData(10,10,1,1).data):null; }catch(e){ out.pxerr=String(e).slice(0,120); }
   return out;
 });
 console.log(JSON.stringify(r,null,1));
 await p.screenshot({path:ROOT+'/.workbuddy/shots/v1611-render-a.png'});
 await p.evaluate(()=>{GAME.map3d._termU.value=1; const cv=document.querySelector('.map-wrap canvas'); GAME.map3d.render(cv);});
 await p.waitForTimeout(100);
 await p.screenshot({path:ROOT+'/.workbuddy/shots/v1611-render-b.png'});
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
