const fs=require('fs'), { chromium }=require('playwright-core');
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Users/18811/AppData/Local/ms-playwright/chromium-1217/chrome-win64/chrome.exe',headless:true,args:['--allow-file-access-from-files']});
 const p=await b.newPage({viewport:{width:1280,height:800}});
 await p.goto('file:///E:/Deepseekdb/index.html');
 const frames=await p.evaluate(async(src)=>{
   const v=document.createElement('video'); v.src=src; v.muted=true; v.preload='auto';
   await new Promise((res,rej)=>{v.onloadedmetadata=res;v.onerror=()=>rej(new Error('video load fail'));});
   const dur=v.duration||0, out=[];
   const cv=document.createElement('canvas'); cv.width=960; cv.height=Math.round(960*(v.videoHeight||9)/(v.videoWidth||16));
   const ctx=cv.getContext('2d');
   for(let i=0;i<8;i++){
     const t=dur*(i+0.5)/8;
     await new Promise((res,rej)=>{v.onseeked=res;v.currentTime=Math.min(dur-0.01,t);setTimeout(res,2500);});
     ctx.drawImage(v,0,0,cv.width,cv.height);
     out.push({t:+t.toFixed(2),url:cv.toDataURL('image/jpeg',0.82)});
   }
   return {dur,out};
 }, 'file:///C:/Users/18811/OneDrive/Pictures/微信视频2026-12-04_194604_785.mp4');
 console.log('dur',frames.dur);
 frames.out.forEach((f,i)=>{const b64=f.url.split(',')[1];fs.writeFileSync(`E:/Deepseekdb/.workbuddy/tmp/xhs/x${i}.jpg`,Buffer.from(b64,'base64'));console.log(i,f.t);});
 await b.close();
})().catch(e=>{console.error(e.stack);process.exit(1)});
