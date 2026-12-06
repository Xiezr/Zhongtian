'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});const p=await b.newPage({viewport:{width:1200,height:800}});const errs=[];p.on('pageerror',e=>errs.push(String(e.message).slice(0,300)));
await p.goto('file:///E:/Deepseekdb/index.html');await p.waitForFunction('window.GAME&&GAME.ui',null,{timeout:30000});
await p.evaluate(()=>{try{localStorage.clear();}catch(e){}});await p.reload();await p.waitForFunction('window.GAME&&GAME.ui');
const out=await p.evaluate(()=>{
 GAME.newGame({name:'V2',cityName:'灰岗',region:'碎垣',mapSeed:20261205});
 const c=GAME.currentCity(), V=GAME.cityV2, v=V.ensure(c);
 const s0=V.stats(c);
 // 找 2x2 空地
 let f=null;
 for(const p of v.region.parcels){ if(p.status==='empty'){ f=V.canReserve(c,p.gx,p.gz,2,2); if(f)break; } }
 let built=null;
 if(f){ const fp=V.reserveFootprint(c,f.gx,f.gz,2,2); built=V.build(c,fp,'shichang',2,0.4,'waste'); }
 const s1=V.stats(c);
 const n0=v.region.parcels.length; V.expand(c,1); const n1=v.region.parcels.length;
 return {s0,s1,built:built&&{bid:built.bid,w:built.footprint.w,h:built.footprint.h,body:built.bodyScale},n0,n1,walls:V.wallLoops(c).length,idsOk:v.region.parcels.every(p=>/^p:/.test(p.id))};
});
console.log(JSON.stringify({errs,out},null,1));await b.close();})();
