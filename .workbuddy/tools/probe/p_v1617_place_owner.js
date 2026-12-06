const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,180)));
 await p.goto('file:///'+ROOT+'/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(2500);
 const r=await p.evaluate(()=>{
   const PL=GAME.place, c=(GAME.state.cities||[])[0]; if(!PL||!c)return {err:'no place/city'};
   try{GAME.city.add(c,'wood',100);GAME.city.add(c,'stone',100);}catch(e){}
   function find(dmin,dmax){
     for(let r=dmin;r<=dmax;r++) for(let dx=-r;dx<=r;dx++) for(let dy=-r;dy<=r;dy++){
       if(Math.max(Math.abs(dx),Math.abs(dy))!==r) continue;
       const i=(c.x|0)+dx,j=(c.y|0)+dy;
       if(PL.canPlace(i,j,'hut').ok) return {i,j};
     }
     return null;
   }
   const near=find(3,12); if(!near)return {err:'no near cell'};
   const _w0=GAME.res(c).wood||0; const a=PL.add(near.i,near.j,'hut'); const rec=PL.at(near.i,near.j); const _w1=GAME.res(c).wood||0; const _st=PL.statsOfCity(c.id);
   const far=find(33,45); let f=null,fr=null;
   if(far){ f=PL.add(far.i,far.j,'hut'); fr=PL.at(far.i,far.j); }
   const _rm1=rec?PL.remove(near.i,near.j):null; const _b=GAME.res(c).wood||0; GAME.city.add(c,'wood',7); const _a=GAME.res(c).wood||0; const _rm2=fr?PL.remove(far.i,far.j):null; const _w2=GAME.res(c).wood||0;
   return {city:{id:c.id,x:c.x,y:c.y},near,a:near,rec:rec&&{cityId:rec.cityId,pid:rec.pid,paid:rec.paid},woodBefore:_w0,woodAfter:_w1,stats:_st,woodAfterRemove:_w2,rm1:_rm1,rm2:_rm2,addTest:{b:_b,a:_a,has:!!(GAME.city&&GAME.city.add)},
     far,fr:fr&&{cityId:fr.cityId,pid:fr.pid,paid:fr.paid}, R:PL.ADMIN_R, farOk:f&&f.ok};
 });
 console.log(JSON.stringify(r,null,1)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
