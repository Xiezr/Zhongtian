const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 const logs=[]; p.on('console',m=>{ if(m.type()==='error'||m.type()==='warning') logs.push(m.type()+': '+m.text().slice(0,300)); });
 p.on('pageerror',e=>logs.push('pageerror: '+String(e.message).slice(0,300)));
 await p.goto('file:///'+ROOT+'/index.html');
 await p.waitForFunction('window.GAME&&window.GAME.ui',null,{timeout:30000});
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload();
 await p.waitForFunction('window.GAME&&window.GAME.ui',null,{timeout:30000});
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 for(let i=0;i<80;i++){const busy=await p.evaluate(()=>{const es=document.querySelectorAll('div');for(const e of es)if(e.textContent&&e.textContent.indexOf('正在构建星球')>=0)return true;return false;});if(!busy)break;await p.waitForTimeout(200);}
 await p.waitForTimeout(1500);
 await p.evaluate(()=>{ const M=GAME.map3d; M._surf=true; try{M.surfaceMode(true)}catch(e){}; });
 await p.waitForTimeout(900);
 const st=await p.evaluate(()=>{
   const M=GAME.map3d, S=GAME.state, pl=S&&S.player;
   let tile=null, ci=null;
   try{ tile=S&&S.map&&S.map.tile?S.map.tile(pl.x,pl.y):null; ci=S&&S.map&&S.map.wildAt?S.map.wildAt(pl.x+pl.y*9999):null; }catch(e){}
   const mats=[];
   try{ M._surfRoot && M._surfRoot.traverse(o=>{ if(o.isMesh&&o.material) mats.push({name:o.name,type:o.material.type,visible:o.visible,map:!!o.material.map,prog:o.material.program?o.material.program.diagnostics:null}); }); }catch(e){}
   return {player:pl?{x:pl.x,y:pl.y}:null,tile:tile?{terrain:tile.terrain,h:tile.h}:null,
     surf:!!M._surf, water:M.WATERLEVEL, splat:!!M._splatTexU, splatK:M._splatKU&&M._splatKU.value,
     mats:mats.slice(0,10), renderer:!!M._renderer, surfRoot:!!M._surfRoot};
 });
 console.log('STATE '+JSON.stringify(st));
 console.log('LOGS '+JSON.stringify(logs.slice(0,20),null,1));
 await b.close();
})().catch(e=>{console.error('FATAL '+e.stack);process.exit(1)});
