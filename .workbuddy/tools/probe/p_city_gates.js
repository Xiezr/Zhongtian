'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1200,height:800}});const errs=[];p.on('pageerror',e=>errs.push(String(e.message).slice(0,200)));
 await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');await sleep(1200);
 const out=await p.evaluate(()=>{
  const d=window.__stageDemo;d.setTerrain('ridge');d.generateAuto(8,1);
  const s=d.state, hd=s.rows*14/2+6, oz=s.originZ||0;
  const south=d.gatePass(s.gateX,oz+hd-1), north=d.gatePass(s.gateXN,oz-hd+1);
  const gates=s.cells.filter(c=>c.gate||c.gateN).map(c=>({gate:!!c.gate,gateN:!!c.gateN,r:c.r,c:c.c,land:c.land}));
  return {gateX:s.gateX,gateXN:s.gateXN,gates,south:!!south,north:!!north,wall:s.wall};
 });
 await p.click('#b-gates');await sleep(250);
 const self=await p.evaluate(()=>{const d=window.__stageDemo,s=d.state,hd=s.rows*14/2+6,oz=s.originZ||0;return {policy:s.gatePolicy,south:!!d.gatePass(s.gateX,oz+hd-1)};});
 await p.click('#b-gates');await sleep(500);
 const closed=await p.evaluate(()=>{const d=window.__stageDemo,s=d.state,hd=s.rows*14/2+6,oz=s.originZ||0;return {policy:s.gatePolicy,open:s.gatesOpen,south:!!d.gatePass(s.gateX,oz+hd-1),north:!!d.gatePass(s.gateXN,oz-hd+1)};});
 await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/city-gates-closed.png'});
 await p.click('#b-gates');await sleep(300);
 console.log(JSON.stringify({errs,open:out,self,closed},null,1));await b.close();
})();
