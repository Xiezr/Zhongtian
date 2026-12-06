const { chromium } = require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:900}});
 const errs=[]; p.on('pageerror',e=>errs.push(String(e.message).slice(0,180)));
 await p.goto('file:///E:/Deepseekdb/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('world');});
 await p.waitForTimeout(700);
 const r=await p.evaluate(()=>{const t=document.querySelector('#view-container')?document.querySelector('#view-container').innerText:'';return {hasTitle:t.includes('灰潮之后'),hasBoss:t.includes('锈王'),hasChoice:t.includes('人类自治'),hasSpace:t.includes('求救信号'),hasLore:t.includes('旧世的行道树'),len:t.length};});
 await p.screenshot({path:'E:/Deepseekdb/.workbuddy/tmp/world-view.png'});
 console.log(JSON.stringify(r)); console.log('ERRS '+JSON.stringify(errs.slice(0,4)));
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
