'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e.message).slice(0,300)));
await p.goto('file:///E:/Deepseekdb/index.html');await p.waitForFunction('window.GAME&&GAME.ui',null,{timeout:30000});
await p.evaluate(()=>{try{localStorage.clear();}catch(e){}});await p.reload();await p.waitForFunction('window.GAME&&GAME.ui');
await p.evaluate(()=>{GAME.newGame({name:'V2B',cityName:'灰岗',region:'碎垣',mapSeed:20261205});GAME.ui.enterGame();GAME.ui.setView('map');});
for(let i=0;i<160;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe&&GAME.map3d._cam)))break;await sleep(250);}
await sleep(1500);
const enter=await p.evaluate(()=>{const M=GAME.map3d,c=GAME.currentCity();M.teleportTo(c.ci);M.surfaceMode(true);return GAME.cityV2Build.enter(c);});
await sleep(1000);
const info=await p.evaluate(()=>{const V=GAME.cityV2,c=GAME.currentCity(),v=V.ensure(c);const empt=v.region.parcels.find(p=>p.status==='empty');return {enter:!!GAME.cityV2Build.active(),empty:empt&&{gx:empt.gx,gz:empt.gz},stats:V.stats(c),base:!!GAME.map3d._scene().getObjectByName('cityBase_'+c.id)};});
await p.evaluate(()=>{const V=GAME.cityV2,c=GAME.currentCity(),v=V.ensure(c);let e=null,fs=1;for(const q of v.region.parcels){if(q.status==='empty'&&V.canReserve(c,q.gx,q.gz,2,2)){e=q;fs=2;break;}}if(!e){for(const q of v.region.parcels){if(q.status==='empty'){e=q;fs=1;break;}}}if(e){GAME.cityV2Build.selectParcel(e.gx,e.gz);GAME.cityV2Build.setSize(fs);GAME.cityV2Build.place();}});
await sleep(500);
const after=await p.evaluate(()=>GAME.cityV2.stats(GAME.currentCity()));
await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/cityv2build.png'});
await p.evaluate(()=>GAME.cityV2Build.exit());await sleep(300);
console.log(JSON.stringify({errs,enter,info,after},null,1));await b.close();})();
