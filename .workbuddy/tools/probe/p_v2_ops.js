const {chromium}=require('playwright-core');const EXE='C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe';const sleep=ms=>new Promise(r=>setTimeout(r,ms));(async()=>{const b=await chromium.launch({executablePath:EXE,headless:true,args:['--allow-file-access-from-files']});const p=await b.newPage({viewport:{width:1000,height:700}});const errs=[];p.on('pageerror',e=>errs.push(String(e.message).slice(0,300)));await p.goto('file:///E:/Deepseekdb/index.html');await p.waitForFunction('window.GAME&&GAME.ui');await p.evaluate(()=>{try{localStorage.clear();}catch(e){}});await p.reload();await p.waitForFunction('window.GAME&&GAME.ui');await p.evaluate(()=>{GAME.newGame({name:'OPS',cityName:'灰岗',region:'碎垣',mapSeed:20261205});});
const out=await p.evaluate(()=>{const c=GAME.currentCity(),V=GAME.cityV2,v=V.ensure(c);const s0=V.stats(c);
 // build 1x1
 let e=null;for(const x of v.region.parcels){if(x.status==='empty'){e=x;break;}}
 const r=V.startBuild(c,{gx:e.gx,gz:e.gz,w:1,h:1},'minfang',0.8,'waste');
 let j=(GAME.state.queues.build||[]).filter(x=>x.type==='v2build').pop();if(j)GAME.applyBuildDone(j);
 const s1=V.stats(c);const nb=v.buildings[v.buildings.length-1];
 // demolish new
 const dem=V.demolish(c,nb.id);const s2=V.stats(c);
 // move a legacy building to an empty 1x1 (or 2x2)
 let target=null;for(const x of v.region.parcels){if(x.status==='empty'&&V.canReserve(c,x.gx,x.gz,2,2)){target=x;break;}}
 let legacy=v.buildings.find(x=>x.footprint&&x.footprint.w===2)||v.buildings[0];
 const mv=target&&legacy?V.move(c,legacy.id,target.gx,target.gz):false;const s3=V.stats(c);
 GAME.saveGame();
 return {s0,s1,s2,s3,dem,mv,legacy:legacy&&{bid:legacy.bid,w:legacy.footprint.w},save:JSON.stringify(c.v2save||{}).length,v2save:c.v2save};
});
await p.reload();await p.waitForFunction('window.GAME&&GAME.ui');await sleep(700);
const after=await p.evaluate(()=>{let st=GAME.state;if(!st||!st.cities||!st.cities.length){GAME.loadGame();st=GAME.state;}const c=GAME.currentCity()||(st&&st.cities[0]);return c?{stats:GAME.cityV2.stats(c),save:c.v2save&&JSON.stringify(c.v2save).length}:null;});
console.log(JSON.stringify({errs,out,after},null,1));await b.close();})();
