const { chromium } = require('playwright');
(async()=>{
 const p=process.env.HTTPS_PROXY||process.env.https_proxy;
 const b=await chromium.launch({proxy:p?{server:p}:undefined});
 const c=await b.newContext({viewport:{width:390,height:693},deviceScaleFactor:2.77,reducedMotion:'reduce'});
 const pg=await c.newPage();
 for (const [u,n] of [['https://brotasites.com.br/','home'],['https://brotasites.com.br/cadastro','cadastro']]){
  await pg.goto(u,{waitUntil:'load'}); await pg.waitForTimeout(1500);
  await pg.screenshot({path:n+'-full.png',fullPage:true});
 }
 await b.close();})().catch(e=>{console.error(e.message);process.exit(1)});
