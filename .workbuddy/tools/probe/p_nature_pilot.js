const { chromium } = require('playwright-core');
const ROOT='E:/Deepseekdb';
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:760}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,200)));
 await p.goto('file:///'+ROOT+'/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('map');});
 for(let i=0;i<200;i++){if(await p.evaluate(()=>!!(GAME.map3d&&GAME.map3d._globe)))break;await p.waitForTimeout(200);}
 await p.waitForTimeout(1800);
 // 注入试点资产（base64，file:// 可用）
 for (const f of ['CommonTree_1','Rock_Medium_1','Grass_Common_Tall']) {
   await p.addScriptTag({url:'file:///'+ROOT+'/.workbuddy/tmp/nature_pilot/'+f+'.glb.js'});
 }
 const r=await p.evaluate(()=>{
   const M=GAME.map3d; M._surf=true; try{M.surfaceMode(true)}catch(e){}
   const cells=M._collider.cells; let ci=-1;
   try{const cc=GAME.state&&GAME.state.cities&&GAME.state.cities[0]; if(cc&&cc.ci!=null&&M.teleportTo(cc.ci))ci=cc.ci;}catch(e){}
   if(ci<0){for(let i=0;i<cells.length;i+=3){const c=cells[i];if(c&&c.type==='plain'){if(M.teleportTo(i)){ci=i;break;}}}}
   const p=M.playerPose(); if(!p)return {err:'no pose'};
   const R=M.R||300, HSC=26;
   function buf(b64){const s=atob(b64);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u.buffer;}
   const Y=new THREE.Vector3(0,1,0);
   const cam=M._cam; const vd=new THREE.Vector3(); cam.getWorldDirection(vd);
   const up=p.dir ? new THREE.Vector3(p.dir[0],p.dir[1],p.dir[2]).normalize() : new THREE.Vector3(0,1,0);
   const out=[];
   const put=(id,off,scale)=>{
     const b64=window.__NATURE_GLB&&window.__NATURE_GLB[id]; if(!b64)return out.push({id,err:'no b64'});
     const parsed=GAME.gltf.parse(buf(b64));
     if(!parsed||!parsed.parts||!parsed.parts.length)return out.push({id,err:'no parts'});
     const grp=new THREE.Group();
     grp.position.copy(cam.position).addScaledVector(vd,off[0]);
     grp.position.y += off[1];
     grp.quaternion.setFromUnitVectors(Y,up);
     grp.scale.setScalar(scale);
     parsed.parts.forEach((part)=>{
       const geo=GAME.gltf.bakeGeometry(part,THREE,1);
       const mat=GAME.gltf.buildMaterial(THREE,part,null);
       grp.add(new THREE.Mesh(geo,mat));
     });
     M._sceneAdd(grp); out.push({id,parts:parsed.parts.length,pos:[+grp.position.x.toFixed(1),+grp.position.y.toFixed(1),+grp.position.z.toFixed(1)]});
   };
   put('CommonTree_1',[10,-2],1.0);
   put('Rock_Medium_1',[7,-3],1.0);
   put('Grass_Common_Tall',[5,-3],1.0);
   try{const cv=document.querySelector('.map-wrap canvas');if(cv)M.render(cv)}catch(e){}
   return {ci,out};
 });
 console.log(JSON.stringify(r,null,1)); console.log('ERRS '+JSON.stringify(errs.slice(0,6)));
 await p.waitForTimeout(500);
 await p.evaluate(()=>{try{const cv=document.querySelector('.map-wrap canvas');if(cv)GAME.map3d.render(cv)}catch(e){}});
 await p.screenshot({path:ROOT+'/.workbuddy/shots/nature-pilot.png'});
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
