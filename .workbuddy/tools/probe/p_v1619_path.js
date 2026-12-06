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
   const M=GAME.map3d; M._surf=true; try{M.surfaceMode(true)}catch(e){}
   const cells=M._collider.cells; let start=-1;
   for(let i=0;i<cells.length;i+=3){const c=cells[i];if(c&&c.type==='plain'&&c.dir){start=i;break;}}
   if(start<0)return {err:'no start'};
   M.teleportTo(start);
   const sd=cells[start].dir, R=M.R||300;
   let target=-1,best=1e9;
   for(let i=0;i<cells.length;i+=3){
     const c=cells[i]; if(!c||!c.dir||i===start)continue;
     const d=Math.acos(Math.max(-1,Math.min(1,c.dir[0]*sd[0]+c.dir[1]*sd[1]+c.dir[2]*sd[2])))*R;
     if(d<28||d>80)continue;
     if(c.type==='lake'||c.type==='ocean')continue;
     const e=Math.abs(d-45); if(e<best){best=e;target=i;}
   }
   if(target<0)return {err:'no target'};
   /* 先确认 A* 真能出路径；若该目标跨水不可达，换一个 20~80m 的陆地块 */
   const _s0=M.gridCellOf(sd), _g0=M.gridCellOf(cells[target].dir); const _st=_s0&&GAME.map.tile(_s0.i,_s0.j), _gt=_g0&&GAME.map.tile(_g0.i,_g0.j); let _pp=M.pathTo(target);
   if(!_pp||_pp.length<2){
     for(let i=0;i<cells.length;i+=3){
       const c=cells[i]; if(!c||!c.dir||i===start||c.type==='lake'||c.type==='ocean')continue;
       const d=Math.acos(Math.max(-1,Math.min(1,c.dir[0]*sd[0]+c.dir[1]*sd[1]+c.dir[2]*sd[2])))*R;
       if(d<15||d>100)continue;
       const q=M.pathTo(i); if(q&&q.length>1){target=i;_pp=q;break;}
     }
   }
   const ok=M.walkTo(target); const path=M.walkPath();
   let bad=0; for(const ci of path){const c2=GAME.mapSphere&&GAME.mapSphere.cells?GAME.mapSphere.cells[ci]:null; if(!c2||c2.type==='lake'||c2.type==='ocean')bad++;}
   let n=0; while(M.walkTarget()>=0&&n<6000){M.stepWalkTo(0.05);n++;}
   const p2=M.playerPose(); const td=cells[target].dir;
   const dist=p2?Math.acos(Math.max(-1,Math.min(1,p2.dir[0]*td[0]+p2.dir[1]*td[1]+p2.dir[2]*td[2])))*R:999;
   return {start,target,s0:_s0,g0:_g0,st:_st&&_st.terrain,gt:_gt&&_gt.terrain,sameLand:!!(_st&&_gt),ok,path:path.length,badWater:bad,steps:n,arrived:M.walkTarget()<0,dist:+dist.toFixed(2)};
 });
 console.log(JSON.stringify(r,null,1)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
