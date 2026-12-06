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
 await p.waitForTimeout(2200);
 const r=await p.evaluate(()=>{
   const PL=GAME.place, c=(GAME.state.cities||[])[0]; if(!PL||!c)return {err:'no place/city'};
   GAME.city.add(c,'wood',100); GAME.city.add(c,'stone',100); GAME.city.add(c,'grain',100); GAME.city.add(c,'gold',100);
   function find(){for(let rr=3;rr<12;rr++)for(let dx=-rr;dx<=rr;dx++)for(let dy=-rr;dy<=rr;dy++){if(Math.max(Math.abs(dx),Math.abs(dy))!==rr)continue;const i=(c.x|0)+dx,j=(c.y|0)+dy;if(PL.canPlace(i,j,'tree').ok)return {i,j};}return null;}
   const s=find(); if(!s)return {err:'no cell'};
   const a=PL.add(s.i,s.j,'tree'); const _uc=PL.upgradeCost(s.i,s.j); const _up=PL.upgrade(s.i,s.j); const _stUp=PL.econStats(c.id);
   const s2=find(); // likely same; find another cell for hut by offset
   let h=null; for(let dx=1;dx<8&&!h;dx++){const i=s.i+dx,j=s.j;if(PL.canPlace(i,j,'hut').ok)h={i,j};}
   if(h)PL.add(h.i,h.j,'hut');
   const w0=GAME.res(c).wood||0,g0=GAME.res(c).gold||0,gr0=GAME.res(c).grain||0;
   const st0=PL.econStats(c.id); PL.econTick(48);
   const w1=GAME.res(c).wood||0,g1=GAME.res(c).gold||0,gr1=GAME.res(c).grain||0;
   const out={tree:a,upCost:_uc,up:_up,statsUp:_stUp,stats:st0,wood:[w0,w1],gold:[g0,g1],grain:[gr0,gr1],prodW:+(w1-w0).toFixed(2),prodG:+(g1-g0).toFixed(2),upG:+(gr1-gr0).toFixed(2)};
   PL.remove(s.i,s.j); if(h)PL.remove(h.i,h.j);
   return out;
 });
 console.log(JSON.stringify(r,null,1)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
