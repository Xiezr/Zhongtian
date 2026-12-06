'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:800}});const errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,200)));
 p.on('console',m=>{if(m.type()==='error')errs.push('C:'+m.text().slice(0,160));});
 await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');await sleep(1200);
 const out=await p.evaluate(()=>{
  const d=window.__stageDemo, fails=[],times=[],rows=[];
  const sizeOf=lv=>lv<=2?[6,4]:(lv<=5?[8,6]:(lv<=8?[10,8]:[12,10]));
  for(const t of ['ridge','island','river','mountain']){
   for(let lv=1;lv<=12;lv++){
    const t0=performance.now();
    d.setTerrain(t); d.generateAuto(lv,1);
    const dt=performance.now()-t0; times.push(dt);
    const s=d.state, [ec,er]=sizeOf(lv);
    if(s.cols!==ec||s.rows!==er) fails.push(t+' Lv'+lv+' size '+s.cols+'x'+s.rows);
    if(s.cells.length!==ec*er) fails.push(t+' Lv'+lv+' cells '+s.cells.length);
    const off=s.cells.filter(c=>c.official).length;
    if(off!==4) fails.push(t+' Lv'+lv+' official '+off);
    for(const c of s.cells){
      if(c.bid&&c.water) fails.push(t+' Lv'+lv+' build on water idx'+c.idx);
      if(c.bid&&c.noBuild&&!c.official) fails.push(t+' Lv'+lv+' build noBuild idx'+c.idx);
      if(c.bid&&c.land) fails.push(t+' Lv'+lv+' bid+land idx'+c.idx);
      if(c.land==='plaza'&&c.water) fails.push(t+' Lv'+lv+' plaza water idx'+c.idx);
      if(c.official&&(c.water||c.noBuild)) fails.push(t+' Lv'+lv+' gov water/noBuild idx'+c.idx);
    }
    if(s.unreachable>0) fails.push(t+' Lv'+lv+' unreachable '+s.unreachable);
    const lands=s.cells.reduce((a,c)=>{if(c.land)a[c.land]=(a[c.land]||0)+1;return a;},{});
    rows.push({t,lv,size:s.cols+'x'+s.rows,built:s.cells.filter(c=>c.bid).length,lands,wall:s.wall,ms:Math.round(dt)});
   }
  }
  /* 风格切换不改变布局 */
  d.setTerrain('ridge');d.generateAuto(8,1);
  const base=d.state.cells.map(c=>c.bid||c.land||'-').join(',');
  for(const st of ['modern','future','waste']){d.applyStyle(st);d.rebuild();const sig=d.state.cells.map(c=>c.bid||c.land||'-').join(',');if(sig!==base)fails.push('style '+st+' changed layout');}
  return {fails,avgMs:Math.round(times.reduce((a,b)=>a+b,0)/times.length),maxMs:Math.round(Math.max(...times)),rows};
 });
 console.log(JSON.stringify({errs,fails:out.fails.slice(0,20),failCount:out.fails.length,avgMs:out.avgMs,maxMs:out.maxMs,rows:out.rows.filter(r=>[1,3,8,12].includes(r.lv))},null,1));
 await b.close();
})();
