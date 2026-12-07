import { bundle } from '@remotion/bundler';
import { ensureBrowser, openBrowser, selectComposition, renderMedia, renderStill } from '@remotion/renderer';
import path from 'node:path';
const browserInfo = await ensureBrowser({chromeMode:'headless-shell',logLevel:'error'});
if(!('path' in browserInfo))throw new Error('Browser unavailable');
const browser=await openBrowser('chrome',{browserExecutable:browserInfo.path,chromeMode:'headless-shell',chromiumOptions:{headless:true,gl:'swangle'},logLevel:'error'});
try{
 const serveUrl=await bundle({entryPoint:path.resolve('src/remotion/index.tsx'),publicDir:path.resolve('public'),enableCaching:false});
 const inputProps={durationInFrames:15,ratio:'16:9',hook:'Render verification',title:'Offline render',showProgress:false};
 const composition=await selectComposition({serveUrl,id:'FinalVideo',inputProps,puppeteerInstance:browser});
 await renderMedia({serveUrl,composition:{...composition,width:640,height:360,durationInFrames:15},inputProps,codec:'h264',outputLocation:'/tmp/video-studio-smoke.mp4',puppeteerInstance:browser,concurrency:1});
 const cover=await selectComposition({serveUrl,id:'Cover',inputProps:{ratio:'16:9',coverText:'Render verification'},puppeteerInstance:browser});
 await renderStill({serveUrl,composition:{...cover,width:640,height:360},inputProps:{ratio:'16:9',coverText:'Render verification'},output:'/tmp/video-studio-smoke.png',puppeteerInstance:browser});
 console.log('Offline video and cover rendering passed');
}finally{await browser.close({silent:true});}
