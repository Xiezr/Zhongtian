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
   ['wood','stone','iron','grain','gold'].forEach(k=>GAME.city.add(c,k,500));
   function find(item,cx,cy,r0=2){for(let r=r0;r<20;r++)for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;const i=(cx|0)+dx,j=(cy|0)+dy;const q=PL.canPlace(i,j,item);if(q&&q.ok)return {i,j};}return null;}
   const sm=find('smelter',c.x,c.y,3); if(!sm)return {err:'no smelter cell'};
   const roads=[]; const sx=c.x>=sm.i?1:-1;
   for(let dx=1;dx<=8;dx++){const i=sm.i+sx*dx,j=sm.j; if(sx>0&&i>c.x)break; if(sx<0&&i<c.x)break; const q=PL.canPlace(i,j,'road'); if(q&&q.ok){const a=PL.add(i,j,'road'); if(a.ok)roads.push({i,j});}}
   const a=PL.smelter=PL.add(sm.i,sm.j,'smelter');
   const linked=PL.roadLinkedOf(sm.i,sm.j);
   const s0=PL.econStats(c.id);
   const st0=GAME.res(c).stone||0, w0=GAME.res(c).wood||0, ir0=GAME.res(c).iron||0;
   PL.econTick(48);
   const st1=GAME.res(c).stone||0, w1=GAME.res(c).wood||0, ir1=GAME.res(c).iron||0;
   const out={sm,roads,add:a,linked,stats:s0,stone:[st0,st1],wood:[w0,w1],iron:[ir0,ir1],dStone:st1-st0,dWood:w1-w0,dIron:ir1-ir0};
   roads.forEach(x=>PL.remove(x.i,x.j)); PL.remove(sm.i,sm.j);
   return out;
 });
 console.log(JSON.stringify(r,null,1)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
