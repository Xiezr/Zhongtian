const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb', OUT=ROOT+'/.workbuddy/shots/';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,160)));
 await p.goto('file:///'+ROOT+'/index.html');
 await p.waitForFunction('window.GAME&&window.GAME.ui',null,{timeout:30000});
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload();
 await p.waitForFunction('window.GAME&&window.GAME.ui',null,{timeout:30000});
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 for(let i=0;i<80;i++){const busy=await p.evaluate(()=>{const es=document.querySelectorAll('div');for(const e of es)if(e.textContent&&e.textContent.indexOf('正在构建星球')>=0)return true;return false;});if(!busy)break;await p.waitForTimeout(200);}
 await p.waitForTimeout(1800);
 /* v161.0：贴地层，近距离看中尺度斑块；不切轨道 */
 await p.evaluate(()=>{ const M=GAME.map3d; M._surf=true; try{M.surfaceMode(true)}catch(e){}; });
 await p.waitForTimeout(900);
 await p.evaluate(()=>{ const M=GAME.map3d; M._splatKU.value=0; });
 await p.waitForTimeout(500); await p.evaluate(()=>{try{var cv=document.querySelector('.map-wrap canvas');if(cv&&GAME.map3d.render)GAME.map3d.render(cv)}catch(e){}}); await p.waitForTimeout(80); await p.screenshot({path:OUT+'v1611-splat-off.png'});
 await p.evaluate(()=>{ const M=GAME.map3d; M._splatKU.value=0.65; });
 await p.waitForTimeout(500); await p.evaluate(()=>{try{var cv=document.querySelector('.map-wrap canvas');if(cv&&GAME.map3d.render)GAME.map3d.render(cv)}catch(e){}}); await p.waitForTimeout(80); await p.screenshot({path:OUT+'v1611-splat-on.png'});
 await p.evaluate(()=>{ const M=GAME.map3d; M._splatKU.value=1.0; });
 await p.waitForTimeout(500); await p.evaluate(()=>{try{var cv=document.querySelector('.map-wrap canvas');if(cv&&GAME.map3d.render)GAME.map3d.render(cv)}catch(e){}}); await p.waitForTimeout(80); await p.screenshot({path:OUT+'v1611-splat-strong.png'});
 const st=await p.evaluate(()=>{const M=GAME.map3d;return {mid:!!M._detailMidU&&!!M._detailMidU.value, splat:!!M._splatTexU&&!!M._splatTexU.value, amp:M._splatKU&&M._splatKU.value, agl:M._rAlt==null?null:+M._rAlt.toFixed(1)}});
 console.log('STATE '+JSON.stringify(st)); console.log('ERRS '+JSON.stringify(errs.slice(0,5)));
 await b.close();
})().catch(e=>{console.error('FATAL '+e.stack);process.exit(1)});
