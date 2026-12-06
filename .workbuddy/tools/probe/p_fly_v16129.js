const { chromium } = require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:800}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,180)));
 await p.goto('file:///E:/Deepseekdb/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(1800);
 await p.evaluate(()=>{const M=GAME.map3d;M.FOLLOW=false;try{M.surfaceMode(false)}catch(e){};M.flyLaunch();});
 await p.waitForTimeout(4200);
 const r=await p.evaluate(()=>{const M=GAME.map3d,f=M._fly,c=M._cam;const v=new THREE.Vector3(f.pos[0],f.pos[1],f.pos[2]).project(c);const keys=GAME._flyKeys||{};GAME._flyKeys={};GAME._flyKeys.q=true;return {phase:f.phase,active:f.active,ndcY:+v.y.toFixed(3),ndcX:+v.x.toFixed(3),v0:f.v,head:f.head.slice(0,3)};});
 await p.waitForTimeout(700);
 const r2=await p.evaluate(()=>{const M=GAME.map3d,f=M._fly;GAME._flyKeys={};const v1=f.v;try{M.flyGotoCity()}catch(e){};return {v1,head:f.head.slice(0,3),vdir:f.vdir&&f.vdir.slice(0,3),nav:!!(M._navRoot),goto:!!f.goto};});
 await p.evaluate(()=>{GAME._flyKeys={q:true};});
 await p.waitForTimeout(6500);
 const r3=await p.evaluate(()=>{const f=GAME.map3d._fly;GAME._flyKeys={};return {phase:f.phase,v:f.v,vvec:f.vvec,pos:f.pos,active:f.active};});
 console.log(JSON.stringify({...r,...r2,holdQ:r3})); console.log('ERRS '+JSON.stringify(errs.slice(0,5)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
