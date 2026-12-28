"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const {chromium}=require("playwright");
const {clientConfig,assertPreviewIsolation}=require("../lib/deployment-mode");
const {createHandler}=require("../lib/cloud-town");
const {createInspectHandler}=require("../lib/town-inspection");

const publicDir=path.join(__dirname,"../public");
const screenshots=path.join(__dirname,"../qa-artifacts");
const fixtureBranch="qa/isolated-preview";
function localPreview(){
 const env={VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:fixtureBranch};
 assertPreviewIsolation(env);
 const forbidden=()=>{throw Error("Preview must never open a database");};
 const handlers={"/api/town":createHandler({env,dbFactory:forbidden}),"/api/inspect-town":createInspectHandler({env,dbFactory:forbidden})};
 return http.createServer((req,res)=>{
  const pathname=new URL(req.url,"http://localhost").pathname;
  if(handlers[pathname]){
   const adapter={setHeader:(k,v)=>res.setHeader(k,v),status(n){res.statusCode=n;return this;},json(v){res.setHeader("Content-Type","application/json");res.end(JSON.stringify(v));return this;}};
   handlers[pathname](req,adapter);return;
  }
  if(pathname==="/deployment-mode.js"){res.setHeader("Content-Type","application/javascript");return res.end(clientConfig(env));}
  const file=pathname==="/"?"index.html":pathname.slice(1);
  if(!/^[a-z-]+\.(html|js|css)$/.test(file)||!fs.existsSync(path.join(publicDir,file))){res.statusCode=404;return res.end("Not found");}
  res.setHeader("Content-Type",{"html":"text/html","js":"application/javascript","css":"text/css"}[file.split(".").at(-1)]);
  res.end(fs.readFileSync(path.join(publicDir,file)));
 });
}
function previewUrl(input){
 const url=new URL(input);
 // Never point browser tests or their direct denial checks at a production or arbitrary host.
 assert.equal(url.protocol,"https:");
 assert.match(url.hostname,/^evermere-town-git-[a-z0-9-]+-scotts-projects-b7c2d62b\.vercel\.app$/);
 assert.equal(url.pathname,"/");assert.equal(url.search,"");assert.equal(url.username,"");assert.equal(url.password,"");assert.equal(url.port,"");assert.equal(url.hash,"");
 return url.origin+"/";
}
async function denied(base){
 for(const endpoint of ["api/town","api/inspect-town"]){
  for(const method of ["GET","POST"]){
   const response=await fetch(new URL(endpoint,base),{method,redirect:"error",...(method==="POST"?{headers:{"Content-Type":"application/json"},body:"{}"}:{})});
   assert.equal(response.status,403,endpoint+" "+method+" must deny preview access");
   assert.match((await response.json()).error,/disabled outside production/);
  }
 }
}
async function checkView(browser,base,width,height,scope){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
 try{
  const page=await context.newPage(),apiCalls=[],errors=[];
  const key="evermere.sandbox.v1:"+scope,prior="evermere.sandbox.v1:preview:qa-previous-phase";
  await page.addInitScript(({prior})=>{
   const get=Storage.prototype.getItem;
   window.qaLiveKeyReads=0;
   Storage.prototype.getItem=function(name){if(name==="evermere.cloud.key")window.qaLiveKeyReads++;return get.call(this,name);};
   if(!localStorage.getItem(prior))localStorage.setItem(prior,"previous-preview");
  },{prior});
  page.on("request",request=>{if(new URL(request.url()).pathname.startsWith("/api/"))apiCalls.push(request.method());});
  page.on("pageerror",error=>errors.push(error.message));
  const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const ready=async()=>{
   await page.waitForFunction(()=>document.querySelector("#cloudGate")?.hidden&&document.querySelector("#townTitle")?.textContent==="Evermere Sandbox");
   await page.waitForFunction(key=>!!localStorage.getItem(key),key);
   assert.equal(await page.evaluate(()=>window.qaLiveKeyReads),0);
  };
  const scrollToSection=async(id)=>{
   await page.evaluate(id=>{
    const map=document.querySelector(".mapwrap").getBoundingClientRect();
    const section=document.querySelector(id).getBoundingClientRect();
    scrollTo(0,Math.max(0,section.top+scrollY-map.height-12));
   },id);
  };
  const stickyReady=async()=>page.waitForFunction(()=>document.body.classList.contains("desktop-scrolled")&&Math.abs(document.querySelector(".mapwrap").getBoundingClientRect().y)<2);
  await page.goto(base,{waitUntil:"domcontentloaded"});await ready();
  assert.equal((await state()).tick,16);assert.equal((await state()).people.length,6);assert.equal((await state()).news.length,1);
  assert(await page.locator("#map").isVisible());assert.equal(await page.locator("#map").count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.screenshot({path:path.join(screenshots,width+"-town.png")});
  if(width<781){
   await page.locator("#quickProfile").click();
   assert(await page.locator("#profile").isVisible());
   await page.locator("#residentButton1").click();
   assert.equal(await page.locator("#residentButton1").getAttribute("aria-expanded"),"true");
   assert.equal(await page.locator("#residentButton0").getAttribute("aria-expanded"),"false");
   assert.equal(await page.locator("#profile .profile-heading h4").textContent(),"Finn");
   assert.match(await page.locator("#residentButton1").innerText(),/Finn/);
   assert.match(await page.locator("#profile").innerText(),/Fisher/);
   assert(await page.locator("#map").isVisible());
   assert(!(await page.locator("#newsPanel").isVisible()));
   await page.screenshot({path:path.join(screenshots,width+"-residents.png")});
   await page.locator('[data-mobile-tab="events"]').click();
   assert(await page.locator("#eventsPanel").isVisible());assert(await page.locator("#interventionBody").isVisible());
   assert(!(await page.locator("#residentsPanel").isVisible()));assert(!(await page.locator("#newsPanel").isVisible()));
   await page.locator('[data-mobile-tab="news"]').click();
   assert(await page.locator("#newsPanel").isVisible());assert(!(await page.locator("#eventsPanel").isVisible()));
   assert(await page.locator("#map").isVisible());assert.equal(await page.locator(".mapwrap").evaluate(el=>getComputedStyle(el).position),"sticky");
   await page.locator('[data-mobile-tab="town"]').click();
  }else{
   const beforeLayout=await state();
   assert(!(await page.locator("#profile").isVisible()));
   assert(await page.locator("#newsPanel").isVisible());
   assert(await page.locator("#eventsPanel").isVisible());
   assert(await page.locator("#sandboxPanel").isVisible());
   assert(await page.locator("#interventionBody").isVisible());
   assert(!(await page.locator(".desktop-nav").isVisible()));
   const mapBox=await page.locator(".mapwrap").boundingBox(),resBox=await page.locator("#residentsPanel").boundingBox(),eventsBox=await page.locator("#eventsPanel").boundingBox(),newsBox=await page.locator("#newsPanel").boundingBox();
   assert(resBox.x>mapBox.x+mapBox.width-1);assert(eventsBox.y>=mapBox.y+mapBox.height);
   if(width>=1200){assert(Math.abs(newsBox.y-eventsBox.y)<2);assert(newsBox.x>eventsBox.x+eventsBox.width-1);}else assert(newsBox.y>=eventsBox.y+eventsBox.height-1);
   assert(eventsBox.y-mapBox.y-mapBox.height<30,"Lower content immediately follows the map");
   await page.locator("#residentButton1").click();
   assert.match(await page.locator("#profile").innerText(),/Fisher/);
   assert.equal(await page.locator("#residentSlot1 #profile").count(),1);
   await page.locator("#residentButton4").click();
   assert.equal(await page.locator("#residentButton1").getAttribute("aria-expanded"),"false");
   assert.equal(await page.locator("#residentSlot4 #profile").count(),1);
   await page.screenshot({path:path.join(screenshots,width+"-residents.png")});
   await page.setViewportSize({width:390,height:844});
   await page.locator('[data-mobile-tab="residents"]').click();
   assert.equal(await page.locator("#residentSlot4 #profile").count(),1);
   assert(await page.locator("#profile").isVisible());
   await page.setViewportSize({width,height});
   assert.equal(await page.locator("#residentSlot4 #profile").count(),1);
   await page.locator("#residentButton4").click();
   assert(!(await page.locator("#profile").isVisible()));
   assert.match(await page.locator("#mapHint").innerText(),/Following Bea/);
   await page.locator('[data-panel-toggle="residentsBody"]').click();
   assert(!(await page.locator("#people").isVisible()));
   await page.locator('[data-panel-toggle="residentsBody"]').click();
   assert(await page.locator("#people").isVisible());
   await scrollToSection("#eventsPanel");
   await page.evaluate(()=>scrollBy(0,24));await stickyReady();
   await page.locator("#interventionToggle").click();
   assert(!(await page.locator("#interventionBody").isVisible()));
   await page.locator("#interventionToggle").click();
   assert(await page.locator("#interventionBody").isVisible());
   for(const [body,toggle] of [["#traditionsBody","traditionsBody"],["#newsBody","newsBody"]]){
    await page.locator('[data-panel-toggle="'+toggle+'"]').click();assert(!(await page.locator(body).isVisible()));
    await page.locator('[data-panel-toggle="'+toggle+'"]').click();assert(await page.locator(body).isVisible());
   }
   assert.deepEqual(await state(),beforeLayout);
  }
  if(width>=781){await page.evaluate(()=>scrollTo(0,0));await page.waitForFunction(()=>!document.body.classList.contains("desktop-scrolled"));}
  const guide=width<781?page.getByRole("button",{name:"Guide",exact:true}):page.locator("#mainHelp");
  await guide.click();assert(await page.locator("#townGuide").isVisible());
  await page.locator("#guideClose").click();assert(!(await page.locator("#townGuide").isVisible()));
  const tools=page.locator(".dev-disclosure");
  if(width>=781){await scrollToSection("#eventsPanel");await page.evaluate(()=>scrollBy(0,24));await stickyReady();await page.locator('[data-desktop-jump="sandbox"]').click();}
  else await tools.locator("summary").click();
  await page.locator('[data-dev-ticks="2"]').click();assert.equal((await state()).tick,18);
  await page.locator("#devEvent").selectOption("letter");await page.locator("#devForceEvent").click();
  assert.equal((await state()).event.id,"letter");
  const before=await state();await page.reload();await ready();assert.deepEqual(await state(),before);
  // Backdate only this disposable browser's save, emulating a closed browser.
  await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));s.lastReal-=300001;localStorage.setItem(key,JSON.stringify(s));},key);
  await page.reload();await ready();assert.equal((await state()).tick,19);
  await page.locator("#play").click();assert.equal((await state()).paused,true);
  await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));s.lastReal-=3600000;localStorage.setItem(key,JSON.stringify(s));},key);
  await page.reload();await ready();assert.equal((await state()).tick,19);
  // Seed a legitimate tradition in this disposable sandbox only; verify compact
  // presentation, expanded details and refresh/resize behavior without live writes.
  await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));s.traditions=[{name:"Teatime tales",loc:"inn",every:2,first:1,hour:12,founders:[0,1],gatherings:2,last:1}];for(let i=0;i<8;i++)s.news.unshift({...s.news[0],id:++s.seq,title:"Fixture story "+i,body:"A long day in the garden. ".repeat(15)});localStorage.setItem(key,JSON.stringify(s));},key);
  await page.reload();await ready();
  if(width<781)await page.locator('[data-mobile-tab="events"]').click();
  else {await scrollToSection("#eventsPanel");await page.evaluate(()=>scrollBy(0,24));await stickyReady();}
  const tradition=page.locator(".trad-card");
  assert.equal(await tradition.evaluate(el=>el.open),width<781);
  assert.match(await tradition.innerText(),/Teatime tales/);
  if(width>=781){
   assert(await tradition.locator(".trad-next").isVisible());
   await tradition.locator("summary").click();assert(await tradition.locator(".trad-stats").isVisible());
   await page.locator('[data-desktop-jump="residents"]').click();
   await page.waitForFunction(()=>!document.body.classList.contains("desktop-scrolled"));
   await page.locator("#residentButton0").click();
   await scrollToSection("#eventsPanel");
   await page.evaluate(()=>scrollBy(0,24));await stickyReady();
   assert(await tradition.locator(".trad-stats").isVisible());
   await tradition.locator("summary").click();assert(!(await tradition.locator(".trad-stats").isVisible()));
   await page.screenshot({path:path.join(screenshots,width+"-dashboard.png")});
   const pin=page.locator(".mapwrap"),initialMapSize=await page.locator("#map").boundingBox();
   const checkPin=async(expectedWidth)=>{
    await stickyReady();
    assert(await page.evaluate(()=>scrollY)>80,"Document actually scrolls");
    assert.equal(await pin.evaluate(el=>getComputedStyle(el).position),"sticky");
    assert(Math.abs((await pin.boundingBox()).y)<2,"Map stays pinned at the top");
    const mapRect=await page.locator("#map").boundingBox();
    assert(mapRect.y>=0&&mapRect.y+mapRect.height<=await page.evaluate(()=>innerHeight),"Map stays completely visible");
    if(expectedWidth)assert(Math.abs(mapRect.width-expectedWidth)<2,"Map never shrinks while scrolling");
    assert(await page.locator(".mobile-map-clock").isVisible());
    assert(await page.locator(".desktop-nav").isVisible());
    assert.equal(await page.locator("#map").count(),1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(await pin.evaluate(el=>el.scrollTop),0);
    assert.equal(await page.locator("#worldSlot").evaluate(el=>el.style.minHeight),"","No reserved placeholder");
   };
   const beforeTabs=await state();
   await page.locator('[data-desktop-jump="news"]').click();
   assert(await page.locator("#newsPanel").isVisible());
   assert(await page.locator("#residentsPanel").isVisible());
   assert(await page.locator("#eventsPanel").isVisible());
   assert.equal(await page.locator("#residentButton0").getAttribute("aria-expanded"),"true");
   // When events and news begin on the same row, the map is not yet sticky
   // until the 12px margin passes into view.
   await page.evaluate(()=>scrollBy(0,24));
   await checkPin(initialMapSize.width);
   await page.locator("#map").hover();
   const initialScroll=await page.evaluate(()=>scrollY);
   await page.mouse.wheel(0,380);
   await page.waitForFunction(y=>scrollY>y+100,initialScroll);
   await checkPin(initialMapSize.width);
   await page.screenshot({path:path.join(screenshots,width+"-pinned-news.png")});
   await page.locator('[data-desktop-jump="sandbox"]').click();
   assert(await page.locator("#devReset").isVisible());
   await page.setViewportSize({width,height:600});
   await scrollToSection("#sandboxPanel");
   await checkPin();
   await page.screenshot({path:path.join(screenshots,width+"-pinned-tools.png")});
   await page.setViewportSize({width,height});
   assert.deepEqual(await state(),beforeTabs);
   await page.locator('[data-desktop-jump="town"]').click();
   await page.waitForFunction(()=>!document.body.classList.contains("desktop-scrolled"));
   assert(!(await page.locator(".desktop-nav").isVisible()));
   assert.equal(await pin.evaluate(el=>getComputedStyle(el).position),"sticky");
   assert(Math.abs((await page.locator("#map").boundingBox()).width-initialMapSize.width)<2);
   await scrollToSection("#sandboxPanel");
   await stickyReady();
  }else{
   assert(await tradition.locator(".trad-stats").isVisible());
   await page.locator('[data-mobile-tab="town"]').click();
  }
  if(width<781)await tools.locator("summary").click();
  page.once("dialog",d=>d.accept());await page.locator("#devReset").click();
  assert.equal((await state()).tick,16);assert.equal((await state()).paused,false);
  assert.equal(await page.evaluate(prior=>localStorage.getItem(prior),prior),"previous-preview");
  assert.equal(await page.evaluate(()=>window.qaLiveKeyReads),0);
  assert.deepEqual(apiCalls,[]);assert.deepEqual(errors,[]);
  console.log(width+"x"+height+": sandbox, layout, profile, guide, reload, catch-up, pause and reset passed.");
 }finally{await context.close();}
}
(async()=>{
 fs.mkdirSync(screenshots,{recursive:true});
 let server,browser;
 try{
  let base;
  if(process.env.PREVIEW_URL){base=previewUrl(process.env.PREVIEW_URL);}
  else{server=localPreview();await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));base="http://127.0.0.1:"+server.address().port+"/";}
  const response=await fetch(new URL("deployment-mode.js",base),{redirect:"error"});
  assert.equal(response.status,200);
  const mode=await response.text();
  assert.match(mode,/globalThis\.EVERMERE_LIVE = false;/);
  const match=mode.match(/globalThis\.EVERMERE_SANDBOX_SCOPE = ("preview:[^"]+");/);
  assert(match,"Preview must expose a branch-specific local save scope");
  const scope=JSON.parse(match[1]);if(process.env.PREVIEW_URL)assert.equal(scope,"preview:"+process.env.EXPECTED_PREVIEW_BRANCH);
  await denied(base);
  browser=await chromium.launch();
  await checkView(browser,base,1360,900,scope);
  await checkView(browser,base,1024,768,scope);
  await checkView(browser,base,390,844,scope);
  console.log("Preview browser checks passed; both APIs denied GET and POST.");
 }finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
