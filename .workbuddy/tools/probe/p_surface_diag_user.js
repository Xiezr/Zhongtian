'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e.message).slice(0,300)));
 await p.goto('file:///E:/Deepseekdb/index.html');await p.waitForFunction('window.GAME&&GAME.ui',null,{timeout:30000});
 await p.evaluate(()=>{try{localStorage.clear();}catch(e){}});await p.reload();await p.waitForFunction('window.GAME&&GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'Diag',cityName:'灰岗',region:'碎垣',mapSeed:20261205});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<160;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe&&GAME.map3d._cam)))break;await sleep(250);}
 await sleep(1200);
 const out=await p.evaluate(()=>{
   const M=GAME.map3d, c=GAME.currentCity(), SP=GAME.sphere, R=M.R;
   const ci=c.ci, d=SP.cells[ci].dir;
   try{M.teleportTo(ci);}catch(e){}
   try{M.surfaceMode(true);M.enterHomeView();}catch(e){}
   return {ci,R,d};
 });
 await sleep(1800);
 const diag=await p.evaluate(()=>{
   const M=GAME.map3d,R=M.R,st=GAME.state,pp=M.playerPose(),pci=M.playerCi();
   const d=pp.dir, top=M.surfTopAt(d), gh=M._groundAtUnit(d), fig=M.figureOf&&M.figureOf('stand');
   const cam=M._cam?M._cam.position.toArray():null;
   const surfCamDist=M._surfCamDist,M_el=M.SURF_CAM_EL;
   return {R,pp,pci,top,gh,fig,cam,surf:M._surf,surfCamDist,el:M_el,camDist:M.camO&&M.camO.dist,airH:M._airH,human:GAME.DATA.HUMAN_SCALE,surfEye:M.SURF_EYE,surfCam:M.SURF_CAM_DIST,aglsurf:M.AGL_SURF};
 });
 await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/surface-diag-user.png'});
 console.log(JSON.stringify({errs,out,diag},null,1));await b.close();
})();
