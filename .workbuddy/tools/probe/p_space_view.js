const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,160)));
 await p.goto('file:///'+ROOT+'/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(5000);
 try{await p.evaluate(()=>{if(GAME.ui.closeAllModals)GAME.ui.closeAllModals();});}catch(e){}
 const st=await p.evaluate(()=>{const M=GAME.map3d; M._surf=false; try{M.surfaceMode(false)}catch(e){}; if(M.setZoom)M.setZoom(0.9); try{M.render(document.querySelector('.map-wrap canvas'))}catch(e){}; let bg=null,px=null;try{bg=M._skyTex?{tex:true,r:M._skyTexR,cv:!!M._skyTexCv}:null; if(M._skyTexCv){const cx=M._skyTexCv.getContext('2d');px=Array.from(cx.getImageData(128,20,1,1).data);}}catch(e){bg=String(e)} let sc=M._globe&&M._globe.parent; let objs=[]; try{sc.traverse(o=>{if(o.isMesh||o.isPoints||o.isLineSegments){let g=o.geometry; let r=0; try{r=g.boundingSphere?g.boundingSphere.radius:0}catch(e){}; objs.push({n:o.name||o.type,t:o.type,vis:o.visible,op:o.material&&o.material.opacity,col:o.material&&o.material.color&&o.material.color.getHexString?o.material.color.getHexString():null,r:+r.toFixed(1)});}})}catch(e){} let bgi=null; try{bgi=sc&&sc.background?{isColor:!!sc.background.isColor,isTex:!!sc.background.isTexture,hex:sc.background.isColor?sc.background.getHex().toString(16):null,map:!!sc.background.map,same:sc.background===M._skyTex}:null;}catch(e){bgi=String(e)} return {dist:M.camO&&M.camO.dist,camLen:M._cam&&M._cam.position.length(),skyR:M._skyTexR,sdErr:M._sdErr||'',bgi,bg,px,objs:objs.slice(0,40)};});
 await p.waitForTimeout(600);
 await p.evaluate(()=>{try{GAME.map3d.render(document.querySelector('.map-wrap canvas'))}catch(e){}});
 await p.evaluate(()=>{const M=GAME.map3d;const sc=M._globe&&M._globe.parent;if(sc)sc.background=new THREE.Color(0x000000);try{M.render(document.querySelector('.map-wrap canvas'))}catch(e){}}); await p.waitForTimeout(200); await p.screenshot({path:ROOT+'/.workbuddy/shots/space-black-test.png'}); await p.screenshot({path:ROOT+'/.workbuddy/shots/space-deep.png'});
 console.log(JSON.stringify(st),'ERRS',JSON.stringify(errs.slice(0,3)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
