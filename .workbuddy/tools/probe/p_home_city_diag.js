'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e.message).slice(0,300)));
 await p.goto('file:///E:/Deepseekdb/index.html');await p.waitForFunction('window.GAME&&GAME.ui',null,{timeout:30000});
 await p.evaluate(()=>{try{localStorage.clear();}catch(e){}});await p.reload();await p.waitForFunction('window.GAME&&GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'Home',cityName:'灰岗',region:'碎垣',mapSeed:20261205});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<160;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe&&GAME.map3d._cam)))break;await sleep(250);}
 await sleep(1200);
 await p.evaluate(()=>{const M=GAME.map3d,c=GAME.currentCity();M.teleportTo(c.ci);try{M.surfaceMode(true);}catch(e){}});
 await sleep(1800);
 const d=await p.evaluate(()=>{const M=GAME.map3d,c=GAME.currentCity(),pp=M.playerPose();return {cityCi:c.ci,pci:M.playerCi(),pp:pp&&{dir:pp.dir,h:pp.h},top:M.surfTopAt(pp.dir),fig:M.figureOf&&M.figureOf('stand'),cam:M._cam&&M._cam.position.toArray(),sd:M._surfCamDist,home:M._surfCamCityHit||0};});
 await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/home-city-diag.png'});
 console.log(JSON.stringify({errs,d},null,1));await b.close();
})();
