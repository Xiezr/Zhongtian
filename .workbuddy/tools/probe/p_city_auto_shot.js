'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];
 p.on('pageerror',e=>errs.push(String(e.stack||e.message).slice(0,600)));
 p.on('console',m=>{if(m.type()==='error')errs.push('C:'+m.text().slice(0,200));});
 await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');await sleep(1600);
 for(const lv of [3,8,12]){
   await p.evaluate(lv=>window.__stageDemo.generateAuto(lv,1),lv);await sleep(500);
   await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/city-auto-lv'+lv+'.png'});
 }
 for(const s of ['waste','modern','future']){
   await p.evaluate((s)=>{const d=window.__stageDemo;d.generateAuto(8,1);d.applyStyle(s);d.rebuild();d.fit();d.ui();},s);await sleep(500);
   await p.screenshot({path:'E:/Deepseekdb/.workbuddy/shots/city-auto-'+s+'.png'});
 }
 console.log(JSON.stringify({errs,shots:['city-auto-lv3.png','city-auto-lv8.png','city-auto-lv12.png','city-auto-waste.png','city-auto-modern.png','city-auto-future.png']},null,1));
 await b.close();
})();
