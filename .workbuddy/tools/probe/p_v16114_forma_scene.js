const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,180)));
 await p.goto('file:///'+ROOT+'/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(2200);
 const r=await p.evaluate(()=>{
   const M=GAME.map3d, PL=GAME.place, c=(GAME.state.cities||[])[0];
   if(!M||!PL||!c)return {err:'missing'};
   ['wood','stone'].forEach(k=>GAME.city.add(c,k,200));
   function find(item){for(let r=3;r<18;r++)for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;const i=(c.x|0)+dx,j=(c.y|0)+dy,q=PL.canPlace(i,j,item);if(q&&q.ok)return {i,j};}return null;}
   const a=find('crate'); if(!a)return {err:'no crate cell'};
   const ra=PL.add(a.i,a.j,'crate');
   const b=find('waystone'); if(!b)return {err:'no waystone cell'};
   const rb=PL.add(b.i,b.j,'waystone');
   const _meshes=M.buildPlacements();
   return {forma:!!(window.__FORMA_GLB&&window.__FORMA_GLB.crate),add:[ra.ok,rb.ok],meshes:_meshes,
           crate:!!(GAME.place.item('crate')||{}).asset, waystone:!!(GAME.place.item('waystone')||{}).asset};
 });
 console.log(JSON.stringify(r,null,1)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
