const { chromium } = require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1440,height:900}});
 await p.goto('file:///E:/Deepseekdb/index.html'); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{try{localStorage.clear()}catch(e){}}); await p.reload(); await p.waitForFunction('window.GAME&&window.GAME.ui');
 await p.evaluate(()=>{GAME.newGame({name:'地',cityName:'灰岗',mapSeed:20261202});GAME.ui.enterGame();GAME.ui.setView('city');});
 await p.waitForTimeout(2500);
 await p.screenshot({path:'E:/Deepseekdb/.workbuddy/tmp/unslop-before.png'});
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
