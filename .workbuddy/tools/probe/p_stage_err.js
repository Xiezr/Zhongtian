const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
(async()=>{const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});const p=await b.newPage({viewport:{width:1000,height:700}});let errs=[];p.on('pageerror',e=>errs.push(String(e.stack||e.message).slice(0,500)));
await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');await new Promise(r=>setTimeout(r,1200));
for(let n=0;n<4;n++){errs=[];await p.evaluate(n=>{window.__stageDemo.setStage(n);window.__stageDemo.fit();},n);await new Promise(r=>setTimeout(r,600));console.log('stage',n,'errs',errs.length,errs[0]||'');}
await b.close();})();
