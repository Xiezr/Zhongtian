const { chromium } = require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:800}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,180)));
 await p.goto('file:///E:/Deepseekdb/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(2200);
 const r=await p.evaluate(()=>{
   const PL=GAME.place,c=(GAME.state.cities||[])[0],M=GAME.map3d;
   ['wood','stone'].forEach(k=>GAME.city.add(c,k,100));
   let n=0;
   for(let dx=1;dx<=8;dx++){const i=(c.x|0)+dx,j=(c.y|0);const q=PL.canPlace(i,j,'road');if(q&&q.ok){var _ra=PL.add(i,j,'road');if(_ra.ok){n++;window.__roadRec=_ra.rec;}}}
   M._surf=true; try{M.surfaceMode(true)}catch(e){}
   var cells=M._collider.cells, start=-1, best=1e9;
   for(var si=0;si<cells.length;si+=2){var cc=cells[si];if(!cc||!cc.dir)continue;var gg=M.gridCellOf(cc.dir);var dd=gg?Math.hypot(gg.i-(c.x|0),gg.j-(c.y|0)):1e9;if(dd<best){best=dd;start=si;}}
   if(start>=0)M.teleportTo(start);
   try{var _pd=M.playerPose();if(_pd&&M.rebuildSurf)M.rebuildSurf(_pd.dir);}catch(e){}
   window.__roadsN=n; return {roads:n};
 });
 await p.waitForTimeout(1800);
 const r2=await p.evaluate(()=>{const M=GAME.map3d,ps=M.playerPose(),g=ps&&M.gridCellOf(ps.dir);const keys=Object.keys(GAME.place.all()||{});const names=(M._surfScat&&M._surfScat.meshes||[]).map(x=>x.name);return {roads:window.__roadsN,scat:!!M._surfScat,roadRuts:M._surfScat&&M._surfScat.roadRuts,near:M._surfScat&&M._surfScat.near,sample:M._surfScat&&M._surfScat.nearSample,dbg:M._surfScat&&M._surfScat.dbg,player:g,keys:keys.slice(0,12),names:names.slice(-8),rec:window.__roadRec,recGrid:GAME.map3d.gridCellOf(GAME.sphere.cells[window.__roadRec.ci].dir),recCi:window.__roadRec.ci};});
 console.log(JSON.stringify(r2)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
