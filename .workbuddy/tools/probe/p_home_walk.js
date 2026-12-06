'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e.message).slice(0,300)));
 await p.goto('file:///E:/Deepseekdb/index.html');await p.waitForFunction('window.GAME&&GAME.ui',null,{timeout:30000});
 await p.evaluate(()=>{try{localStorage.clear();}catch(e){}});await p.reload();await p.waitForFunction('window.GAME&&GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'HW',cityName:'灰岗',region:'碎垣',mapSeed:20261205});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<160;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe&&GAME.map3d._cam)))break;await sleep(250);}
 await sleep(1200);
 const start=await p.evaluate(()=>{const M=GAME.map3d,c=GAME.currentCity();M.teleportTo(c.ci);M.surfaceMode(true);return {ci:c.ci,stand:M.playerCi()};});
 await p.evaluate(()=>{const M=GAME.map3d,c=GAME.currentCity();M.walkTo(c.ci);});
 await sleep(3000);
 const d=await p.evaluate(()=>{const M=GAME.map3d,c=GAME.currentCity(),pp=M.playerPose();return {cityCi:c.ci,pci:M.playerCi(),pp:pp&&{dir:pp.dir,h:pp.h},fig:M.figureOf&&M.figureOf('stand'),cam:M._cam&&M._cam.position.toArray(),sd:M._surfCamDist,target:M.walkTarget&&M.walkTarget(), surfAvatar:M.SURF_AVATAR, avatarRet:(function(){try{return M._surfAvatarCam?M._surfAvatarCam():null;}catch(e){return 'ERR:'+e.message;}})(), solve:M._surfCamSolve, look:M._surfLook&&M._surfLook.toArray(), anchor:M._surfCamAnchor&&M._surfCamAnchor.toArray(), camDir:M.camO&&M.camO.dir, camDist:M.camO&&M.camO.dist, surfFwd:M._surfFwdW};});
 await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/home-walk-diag.png'});
 console.log(JSON.stringify({errs,start,d},null,1));await b.close();
})();
