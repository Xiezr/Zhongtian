const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,160)));
 await p.goto('file:///'+ROOT+'/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(1800);
 const r=await p.evaluate(()=>{
   const M=GAME.map3d;
   M._surf=true; try{M.surfaceMode(true)}catch(e){}
   /* 先传送到山地/丘陵，确保附近有陡坡可测 */
   let start=-1; try{const cells=M._collider.cells;for(let i=0;i<cells.length;i+=3){const c=cells[i];if(c&&(c.type==='hill'||c.type==='caoyuan')){if(M.teleportTo(i)){start=i;break;}}}}catch(e){}
   const p=M.playerPose(); if(!p)return {err:'no pose', start};
   const d=p.dir;
   /* 切平面基 */
   let up=d.slice();
   let ax=Math.abs(up[1])>0.99?[1,0,0]:[0,1,0];
   let t1=[up[1]*ax[2]-up[2]*ax[1],up[2]*ax[0]-up[0]*ax[2],up[0]*ax[1]-up[1]*ax[0]];
   let l=Math.hypot(t1[0],t1[1],t1[2])||1; t1=[t1[0]/l,t1[1]/l,t1[2]/l];
   let t2=[up[1]*t1[2]-up[2]*t1[1],up[2]*t1[0]-up[0]*t1[2],up[0]*t1[1]-up[1]*t1[0]];
   let best={slope:0,dir:null};
   for(let k=0;k<64;k++){
     const a=k/64*Math.PI*2, c=Math.cos(a), s=Math.sin(a);
     const dir=[t1[0]*c+t2[0]*s,t1[1]*c+t2[1]*s,t1[2]*c+t2[2]*s];
     const nd=[d[0]+dir[0]*0.072/M.R,d[1]+dir[1]*0.072/M.R,d[2]+dir[2]*0.072/M.R];
     const nl=Math.hypot(nd[0],nd[1],nd[2])||1;
     const nn=[nd[0]/nl,nd[1]/nl,nd[2]/nl];
     const g0=M._groundAtUnit(d), g1=M._groundAtUnit(nn);
     const sl=Math.atan2(g1-g0,0.072)*180/Math.PI;
     if(sl>best.slope) best={slope:+sl.toFixed(2),dir:dir,g0,g1};
   }
   if(!best.dir) return {err:'no dir'};
   const p0={dir:p.dir.slice(),h:p.h,yaw:0,v:[0,0,0],ci:p.ci};
   /* 确定性陡坡：站在当前方向 0m，任何离开当前方向的位置都抬 1m → 86° 坡。
      这样不依赖随机星球上刚好有 40°+ 的坡，测的是“离地/喷气是否越过坡度闸”。 */
   const _origG=M._groundAtUnit;
   M._groundAtUnit=function(dd){
     const dot=dd[0]*p0.dir[0]+dd[1]*p0.dir[1]+dd[2]*p0.dir[2];
     return dot>0.99999999?0:1;
   };
   M._surfFwdW=best.dir; M._lastWd=best.dir;
   M._spd=4.5; M._airH=0.20; M._jetT=1.0; M._vy=0;
   M.setPlayerPose(p0);
   const air=M.stepAvatar(0.016,{w:1});
   M._spd=4.5; M._airH=0; M._jetT=0; M._vy=0;
   M.setPlayerPose(p0);
   const ground=M.stepAvatar(0.016,{w:1});
   M._groundAtUnit=_origG;
   return {slope:best.slope, fakeSlope:86, air, ground, airClear:M.SURF_AIR_CLEAR, limit:M.SLOPE_LIMIT};
 });
 console.log(JSON.stringify(r,null,1)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
