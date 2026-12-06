'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];
 p.on('pageerror',e=>errs.push(String(e.stack||e.message).slice(0,700)));
 p.on('console',m=>{if(m.type()==='error')errs.push('C:'+m.text().slice(0,200));});
 await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');await sleep(1500);
 for(const t of ['island','river','mountain']){
   await p.evaluate(t=>window.__stageDemo.setTerrain(t),t);await sleep(700);
   await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/city-stress-'+t+'.png'});
 }
 await p.evaluate(()=>{const d=window.__stageDemo;d.setTerrain('island');d.generateAuto(12,1);});await sleep(700);
 await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/city-stress-island-lv12.png'});
 console.log(JSON.stringify({errs,shots:['city-stress-island.png','city-stress-river.png','city-stress-mountain.png','city-stress-island-lv12.png']},null,1));
 await b.close();
})();
