'use strict';
const { chromium } = require('playwright-core');
const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:800}});const errs=[];
 p.on('pageerror',e=>errs.push(String(e.message).slice(0,200)));
 await p.goto('file:///E:/Deepseekdb/.workbuddy/tools/proto/city-slots.html');await sleep(1300);
 const out=await p.evaluate(()=>{
  const d=window.__stageDemo, fails=[];
  for(let t of ['ridge','island','river','mountain']){
   d.setTerrain(t);
   for(let seed=1;seed<=10;seed++){
    d.generateAuto(8,seed);
    for(const c of d.state.cells){
     if(c.bid&&c.water) fails.push(t+' seed'+seed+' bid water');
     if(c.bid&&c.noBuild&&!c.official) fails.push(t+' seed'+seed+' bid noBuild');
     if(c.land==='plaza'&&c.water) fails.push(t+' seed'+seed+' plaza water');
    }
   }
  }
  d.setTerrain('mountain'); d.generateAuto(12,1);
  let labels=0; d.scene.traverse(o=>{if(o.isSprite)labels++;});
  const g0=d.renderer.info.memory.geometries, t0=d.renderer.info.memory.textures;
  const children0=d.scene.children.length;
  for(let i=0;i<6;i++){d.applyStyle(i%2?'modern':'future');d.rebuild();}
  const g1=d.renderer.info.memory.geometries, t1=d.renderer.info.memory.textures;
  return {fails,labels,geoBefore:g0,geoAfter:g1,texBefore:t0,texAfter:t1,sceneChildren:children0,calls:d.renderer.info.render.calls,tri:d.renderer.info.render.triangles};
 });
 console.log(JSON.stringify({errs,failCount:out.fails.length,fails:out.fails.slice(0,10),labels:out.labels,geoBefore:out.geoBefore,geoAfter:out.geoAfter,texBefore:out.texBefore,texAfter:out.texAfter,calls:out.calls,tri:out.tri,sceneChildren:out.sceneChildren},null,1));
 await b.close();
})();
