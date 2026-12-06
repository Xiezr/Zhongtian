'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:800}});const errs=[];p.on('pageerror',e=>errs.push(String(e.message).slice(0,200)));
 await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');await sleep(1200);
 const out=await p.evaluate(()=>{
  const d=window.__stageDemo;d.setTerrain('river');d.generateAuto(8,1);
  const cs=d.state.cells, bridges=cs.filter(c=>c.bridge);
  const bad=bridges.filter(c=>!d.walkable(c)||!isFinite(d.walkHeight(c))).length;
  let stairs=0;
  for(let r=0;r<d.state.rows;r++)for(let c=0;c<d.state.cols;c++){
    const a=cs[r*d.state.cols+c];
    if(c+1<d.state.cols){const q=cs[r*d.state.cols+c+1];if(a&&q&&!a.bid&&!q.bid&&!a.water&&!q.water&&Math.abs(d.walkHeight(a)-d.walkHeight(q))>=.55)stairs++;}
    if(r+1<d.state.rows){const q=cs[(r+1)*d.state.cols+c];if(a&&q&&!a.bid&&!q.bid&&!a.water&&!q.water&&Math.abs(d.walkHeight(a)-d.walkHeight(q))>=.55)stairs++;}
  }
  return {bridges:bridges.length,badBridge:bad,stairs,unreachable:d.state.unreachable};
 });
 console.log(JSON.stringify({errs,...out},null,1));await b.close();
})();
