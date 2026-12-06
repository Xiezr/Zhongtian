const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 const logs=[]; p.on('console',m=>{if(m.type()==='error')logs.push(m.text().slice(0,160))}); p.on('pageerror',e=>logs.push('PE '+e.message.slice(0,160)));
 await p.goto('file:///'+ROOT+'/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(2000);
 await p.evaluate(()=>{const M=GAME.map3d;M._surf=true;try{M.surfaceMode(true)}catch(e){}});
 await p.waitForTimeout(1200);
 const st=await p.evaluate(()=>{
   const M=GAME.map3d, SR=M._sr;
   function mi(o){ if(!o||!o.material)return null; const m=o.material; let src=''; try{src=String(m.onBeforeCompile||'')}catch(e){}
     return {name:o.name,type:m.type,transparent:!!m.transparent,visible:o.visible,
       hasSplat:/uSplatK/.test(src), hasMid:/uDetailMidTex/.test(src),
       uniforms:m.userData&&m.userData._u?Object.keys(m.userData._u):null}; }
   let sr=null; try{ sr=SR?{terr:mi(SR.terr),plate:mi(SR.plate),terrMap:!!(SR.terr&&SR.terr.material.map),plateMap:!!(SR.plate&&SR.plate.material.map),terrDbg:SR.terr&&SR.terr.material.userData?{hasSplat:/uSplatK/.test(SR.terr.material.userData._frag||''),uVal:SR.terr.material.userData._uSplatK&&SR.terr.material.userData._uSplatK.value,tail:(SR.terr.material.userData._frag||'').slice(-300)}:null}:null; }catch(e){sr=String(e)}
   let tex=null; try{const t=M._splatTexU.value; const im=t.image; const cx=im.getContext('2d'); tex={w:im.width,h:im.height,px:Array.from(cx.getImageData(10,10,1,1).data),px2:Array.from(cx.getImageData(137,301,1,1).data)};}catch(e){tex=String(e)}
   return {sr:!!M._sr, hasSR:sr, splatK:M._splatKU&&M._splatKU.value, last:!!M._lastSplatU, same:!!(M._lastSplatU===M._splatKU), lastVal:M._lastSplatU&&M._lastSplatU.value, splatTex:!!(M._splatTexU&&M._splatTexU.value), tex:tex, surf:M._surf, view:GAME.ui.view};
 });
 console.log('STATE '+JSON.stringify(st,null,1));
 console.log('ERRS '+JSON.stringify(logs.slice(0,8)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
