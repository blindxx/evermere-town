const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
require('../public/engine');const Town=globalThis.Town;
const {pendingTicks,advanceClock,apply,openLocalStore}=require('../public/sandbox');
test('sandbox controls alter only the local town; reset leaves another town intact',()=>{
 const now=1700000000000,live=Town.fresh(),before=JSON.stringify(live);let town=Town.fresh();town.lastReal=now;
 town=apply(town,{type:'pause',paused:true},now);
 town=apply(town,{type:'advance',ticks:12},now);assert.equal(town.tick,28);
 town=apply(town,{type:'time',hour:22},now);assert.equal(Town.hour(town),22);
 town=apply(town,{type:'weather',weather:'Rain'},now);assert.equal(town.weather,'Rain');
 town=apply(town,{type:'move',person:0,loc:'river'},now);assert.equal(town.people[0].loc,'river');
 town=apply(town,{type:'gather'},now);assert.ok(town.people.every(p=>p.loc==='square'));
 town=apply(town,{type:'forceEvent',event:'market'},now);assert.equal(town.event.id,'market');
 town=apply(town,{type:'forceEvent',event:'puppy'},now);assert.equal(town.event.id,'puppy');
 assert.throws(()=>apply(town,{type:'move',person:9,loc:'river'},now));
 assert.throws(()=>apply(town,{type:'reset'},now));
 town=apply(town,{type:'reset',confirm:true},now);assert.equal(town.tick,16);assert.equal(town.news.length,1);assert.equal(JSON.stringify(live),before);
});
test('sandbox clock follows speed, pause, and bounded elapsed-time advancement',()=>{
 const now=1700000000000;let town=Town.fresh();town.lastReal=now;
 assert.equal(advanceClock(town,now+300000),true);assert.equal(town.tick,17);
 town=apply(town,{type:'speed',speed:12},now+300000);
 advanceClock(town,now+325000);assert.equal(town.tick,18);
 town=apply(town,{type:'pause',paused:true},now+325000);
 assert.equal(advanceClock(town,now+999999),false);assert.equal(town.tick,18);
});
for(const [label,live,search] of [['preview root',false,''],['production sandbox',true,'?sandbox=1'],['missing mode',undefined,'']])test(label+' sandbox UI never reads live credentials or calls cloud API, even on actions',async()=>{
 const elements={},frames=[],timers=[],events={};let network=0,storage=0,pulses=0,scrolls=0;const media={matches:true,addEventListener(n,f){this.listener=f;}};const reduced={matches:false,addEventListener(n,f){this.listener=f;}};
 const context=new Proxy({measureText:t=>({width:t.length*7}),createLinearGradient:()=>({addColorStop(){}})},{get(o,k){return k in o?o[k]:(()=>{});},set(o,k,v){o[k]=v;return true;}});
 function elem(id){return elements[id]??={id,innerHTML:'',textContent:'',value:'',style:{},classList:{names:new Set(),toggle(){},add(name){this.names.add(name);if(id==="mapEvent"&&name==="event-arrival")pulses++;},remove(name){this.names.delete(name);},contains(name){return this.names.has(name);}},querySelectorAll:()=>[],attrs:{},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},append(child){if(child)child.parentElement=this;},prepend(child){if(child)child.parentElement=this;},scrollIntoView(){this.revealed=true;},getContext:()=>context,listeners:{},addEventListener(n,f){this.listeners[n]=f;},getBoundingClientRect:()=>({width:1000,height:660,left:0,top:0,bottom:660})};}
 const mobileTabs=["town","residents","events","news"].map(view=>Object.assign(elem("tab-"+view),{dataset:{mobileTab:view}}));
 const box={EVERMERE_LIVE:live,console,Math:Object.create(Math),Date,performance:{now:()=>0},sessionStorage:{getItem(){storage++;throw Error('must not read');},setItem(){storage++;},removeItem(){storage++;}},document:{body:elem('body'),getElementById:elem,querySelector:q=>elem(q),createElement:t=>elem(t+Math.random()),querySelectorAll:q=>q==="[data-mobile-tab]"?mobileTabs:[],addEventListener:(n,f)=>events[n]=f},window:{location:{search},scrollTo(){scrolls++;},matchMedia:q=>q.includes("max-width")?media:reduced},requestAnimationFrame:f=>frames.push(f),setTimeout:(f,ms)=>{timers.push(f);f.delay=ms;return timers.length;},clearTimeout(){},confirm:()=>true,alert:m=>{throw Error(m)},Blob,URL,crypto,fetch:async()=>{network++;throw Error('must not fetch');}};
 vm.createContext(box);vm.runInContext(['chronicle.js','engine.js','motion.js','sandbox.js','guide.js','app.js'].map(f=>fs.readFileSync(path.join(__dirname,'../public',f),'utf8')).join('\n'),box);
 assert.equal(elem('cloudGate').hidden,true);assert.equal(elem('sandboxPanel').hidden,false);assert.equal(elem('sandboxExit').hidden,!live);assert.equal(elem('townTitle').textContent,'Evermere');assert.match(elem('saveStatus').textContent,/local only/);
 elem('step').onclick();assert.equal(elem('time').textContent,'8:30 AM');elem('devLocation').value='river';elem('devMove').onclick();assert.equal(vm.runInContext('s.people[0].loc',box),'river');
 elem('devWeather').value='Rain';elem('devWeather').onchange();assert.equal(vm.runInContext('s.weather',box),'Rain');elem('devGather').onclick();assert.equal(vm.runInContext('s.people.every(p=>p.loc==="square")',box),true);
 assert.match(elem('profile').innerHTML,/Chapter 1/);assert.match(elem('residentMood0').innerHTML,/status-chip/);assert.match(elem('quickEnergy').innerHTML,/Energized/);
 // Every relationship tier uses the same visitor-facing icon and label as the guide,
 // with exact values restricted to the sandbox Inspector.
 const originalRel=vm.runInContext('JSON.stringify(s.rel)',box);
 for(const score of [-80,-20,0,20,50,80]){
  vm.runInContext('s.rel[pair(0,1)]='+score+';refresh()',box);
  const label=vm.runInContext('Town.relation('+score+')',box);
  const chip=vm.runInContext('TownGuide.chip(Town.relation('+score+'))',box);
  const profile=elem('profile').innerHTML;
  assert.ok(profile.includes(chip));assert.ok(profile.includes('aria-label="'+label+'"'));
  assert.doesNotMatch(profile,/aria-valuenow|What changed|<details/);
  assert.ok(elem("devScores").textContent.includes("Finn "+score));
  assert.ok(!profile.includes('>'+score+'</'));
 }
 vm.runInContext('s.rel='+originalRel+';refresh()',box);

 const beforeViews=vm.runInContext('JSON.stringify(s)',box);
 for(const view of ["events","news","residents","town"]){
  const button=mobileTabs.find(b=>b.dataset.mobileTab===view);button.onclick();
  assert.equal(elem('body').attrs['data-mobile-view'],view);
  assert.equal(button.attrs['aria-current'],'page');assert.equal(mobileTabs.filter(b=>b.attrs['aria-current']==='page').length,1);
 }
 assert.equal(scrolls,4);assert.equal(vm.runInContext('JSON.stringify(s)',box),beforeViews);
 // One existing profile moves immediately below the selected mobile card.
 mobileTabs[1].onclick();assert.equal(elem('profile').hidden,true);
 const profileNode=elem('profile'),peopleMarkup=elem('people').innerHTML;
 elem('residentButton0').onclick();
 assert.equal(profileNode.hidden,false);assert.equal(profileNode.parentElement,elem('residentSlot0'));assert.equal(elem('residentButton0').attrs['aria-expanded'],'true');
 assert.equal(elem('residentButton0').revealed,true);
 vm.runInContext('refresh()',box);assert.equal(elem('people').innerHTML,peopleMarkup);assert.equal(profileNode.parentElement,elem('residentSlot0'));
 elem('residentButton0').onclick();assert.equal(profileNode.hidden,true);assert.equal(elem('residentButton0').attrs['aria-expanded'],'false');
 assert.equal(vm.runInContext('selected',box),0);
 elem('residentButton2').onclick();assert.equal(profileNode.parentElement,elem('residentSlot2'));
 elem('residentButton4').onclick();assert.equal(profileNode.parentElement,elem('residentSlot4'));assert.equal(elem('residentButton2').attrs['aria-expanded'],'false');assert.equal(elem('residentButton4').attrs['aria-expanded'],'true');
 media.matches=false;media.listener();assert.equal(profileNode.hidden,false);assert.equal(profileNode.parentElement,elem('residentSlot4'));assert.equal(elem('residentButton4').attrs['aria-expanded'],'true');
 elem('residentButton4').onclick();assert.equal(profileNode.hidden,true);assert.equal(elem('interventionBody').hidden,false);
 elem('interventionToggle').onclick();assert.equal(elem('interventionBody').hidden,true);
 elem('residentButton4').onclick();assert.equal(profileNode.parentElement,elem('residentSlot4'));
 media.matches=true;media.listener();assert.equal(profileNode.parentElement,elem('residentSlot4'));assert.equal(elem('residentButton4').attrs['aria-expanded'],'true');
 assert.equal(vm.runInContext('JSON.stringify(s)',box),beforeViews);
 mobileTabs[0].onclick();

 elem('quickResident').value='4';elem('quickResident').onchange();assert.equal(elem('followedName').textContent,'Bea');assert.match(elem('profile').innerHTML,/Bea/);
 elem('quickProfile').onclick();assert.equal(elem('body').attrs['data-mobile-view'],'residents');assert.equal(elem('profile').parentElement,elem('residentSlot4'));assert.equal(elem('profile').hidden,false);
 mobileTabs[0].onclick();assert.equal(elem('quickResident').value,'4');assert.match(elem('quickGoal').textContent,/history/i);
 elem('quickResident').value='0';elem('quickResident').onchange();assert.equal(vm.runInContext('JSON.stringify(s)',box),beforeViews);

 vm.runInContext('action("event",{event:"letter"})',box);assert.match(elem('mapEvent').textContent,/Mysterious letter/);assert.equal(elem('mapEvent').hidden,false);assert.doesNotMatch(elem('eventOptions').innerHTML,/disabled/);
 assert.equal(pulses,1);vm.runInContext('refresh(); refresh()',box);assert.equal(pulses,1);
 const banner=elem('mapEvent'),isPulsing=()=>banner.classList.contains('event-arrival');
 assert.equal(isPulsing(),true);
 // Completion removes the class instead of merely relying on refresh deduplication.
 banner.listeners.animationend({target:banner,animationName:'event-arrival'});
 assert.equal(isPulsing(),false);
 for(const view of ['residents','events','news','town']){
  mobileTabs.find(b=>b.dataset.mobileTab===view).onclick();
  vm.runInContext('refresh()',box);assert.equal(isPulsing(),false);assert.equal(pulses,1);
 }

 // An accepted repeat in the same tick has the same event expiry but a new event story.
 vm.runInContext('action("event",{event:"letter"})',box);assert.equal(pulses,2);
 // Leaving while the animation is still running clears it synchronously.
 assert.equal(isPulsing(),true);mobileTabs[1].onclick();assert.equal(isPulsing(),false);
 mobileTabs[0].onclick();vm.runInContext('refresh()',box);assert.equal(isPulsing(),false);assert.equal(pulses,2);

 assert.equal(elem('followedName').textContent,'Mara');
 vm.runInContext('action("event",{event:"rain"})',box);assert.match(elem('mapEvent').textContent,/Sudden rainstorm/);assert.equal(pulses,3);
 const obsoleteTimer=timers.at(-1);

 elem('devEvent').value='market';elem('devForceEvent').onclick();assert.equal(vm.runInContext('s.event.id',box),'market');assert.match(elem('mapEvent').textContent,/Traveling market/);assert.equal(pulses,4);
 obsoleteTimer();assert.equal(isPulsing(),true); // An older timer cannot clear the newer occurrence.
 timers.at(-1)();assert.equal(isPulsing(),false); // Fallback cleanup when no animationend arrives.
 // Events first observed in another pane animate there once, without replay on navigation.
 mobileTabs[2].onclick();vm.runInContext('action("event",{event:"letter"})',box);
 assert.match(banner.textContent,/Mysterious letter/);assert.equal(banner.hidden,false);assert.equal(isPulsing(),true);assert.equal(pulses,5);
 mobileTabs[0].onclick();vm.runInContext('refresh()',box);assert.equal(isPulsing(),false);assert.equal(pulses,5);
 // The banner remains visible across breakpoints; resize does not restart the pulse.
 media.matches=false;mobileTabs[1].onclick();vm.runInContext('action("event",{event:"market"})',box);
 assert.equal(isPulsing(),true);assert.equal(pulses,6);
 media.matches=true;vm.runInContext("refresh()",box);assert.equal(isPulsing(),true);assert.equal(pulses,6);mobileTabs[0].onclick();assert.equal(isPulsing(),false);
 // Respect reduced motion even without waiting for CSS animation events.
 reduced.matches=true;vm.runInContext('action("event",{event:"letter"})',box);
 assert.equal(isPulsing(),false);assert.equal(pulses,6);reduced.matches=false;

 // Real engine natural event scheduled at midnight: deterministic chance and first event.
 box.Math.random=()=>0;
 vm.runInContext('s.tick=47; while(s.tick<64)Town.tick(s); refresh()',box);
 assert.match(elem('mapEvent').textContent,/Sudden rainstorm/);assert.equal(pulses,7);
 assert.equal(elem("mapClockDay").textContent,"Day 2");assert.equal(elem("mapClockTime").textContent,elem("time").textContent);
 vm.runInContext('refresh()',box);assert.equal(pulses,7);
 // Advance the engine to the actual event expiration, without a new midnight.
 vm.runInContext('s.tick=s.event.until-1; Town.tick(s); refresh()',box);
 assert.equal(elem('mapEvent').hidden,true);assert.equal(elem('mapEvent').textContent,'');assert.equal(pulses,7);assert.equal(isPulsing(),false);
 delete box.Math.random;
 frames.shift()(2500);timers.shift()();events.visibilitychange();await elem('accessForm').onsubmit({preventDefault(){}});elem('signOut').onclick();
 elem('devReset').onclick();assert.equal(elem('time').textContent,'8:00 AM');assert.equal(elem('mapClockDay').textContent,elem('date').textContent);assert.equal(elem('mapClockTime').textContent,'8:00 AM');assert.equal(elem('mapEvent').hidden,true);assert.equal(network,0);assert.equal(storage,0);
});

test('event status strip follows the map and precedes resident label; pulse respects reduced motion',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../public/style.css'),'utf8');
 assert.match(html,/<\/canvas><div id="mapCues"><\/div><div id="mapTip" [^>]*hidden>.*?<\/div><\/div><div class="map-status" id="mapStatus"><div class="map-event" id="mapEvent" role="status"[^>]*hidden><\/div><div class="maphint" id="mapHint">/);
 assert.match(css,/animation:event-arrival 850ms ease-out 1/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.map-event\.event-arrival\{animation:none\}/);
});

test('mobile navigation uses existing unique sections and remains mobile-only',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../public/style.css'),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 for(const [tab,id] of [["town","worldPanel"],["residents","residentsPanel"],["events","eventsPanel"],["news","newsPanel"]])assert.ok(html.includes('data-mobile-tab="'+tab+'" aria-controls="'+id+'"'));
 assert.match(html,/id="mobileGuide" data-guide-topic="welcome"/);
 assert.match(css,/\.mobile-only,\.mobile-brand,\.mobile-nav\{display:none\}/);
 assert.match(css,/body\[data-mobile-view="town"\] #residentsPanel,body\[data-mobile-view="town"\] #eventsPanel,body\[data-mobile-view="town"\] #newsPanel\{display:none\}/);
 assert.match(css,/\.locked \.mobile-nav\{display:none\}/);
});

test('secondary mobile panes retain a single sticky map, clock and event notice',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../public/style.css'),'utf8');
 assert.equal([...html.matchAll(/<canvas\b/g)].length,1);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.world\{display:contents\}/);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.mapwrap\{\s*position:sticky;top:0/);
 assert.match(css,/padding:calc\(18px \+ env\(safe-area-inset-top,0px\)\) 0 9px/);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.mapwrap \.map-scene\{\s*width:min\(100%,330px,40vh\)/);
 assert.match(html,/<div class="mapwrap"><div class="mobile-map-clock"[^>]*>.*?id="mapClockDay".*?id="mapClockTime".*?<\/div><div class="map-scene"><canvas/);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.map-status \.maphint,/);
 assert.doesNotMatch(css,/body:not\(\[data-mobile-view="town"\]\) \.map-status,/);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.mobile-map-clock\{\s*display:flex/);
 assert.doesNotMatch(css,/body\[data-mobile-view="events"\] \.mapwrap,|body\[data-mobile-view="residents"\] \.world,|body\[data-mobile-view="news"\] \.world,/);
});

test('sandbox local store preserves snapshots, isolates scopes, detects stale saves, and falls back without storage',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const a=openLocalStore(storage,"preview:phase-3"),b=openLocalStore(storage,"preview:phase-3");
 const t=Town.fresh();assert.equal(a.sync().status,"empty");assert.equal(a.save(t).status,"saved");
 assert.deepEqual(b.sync().town,t);
 const next=apply(t,{type:"step"},t.lastReal);a.save(next);
 const conflict=b.save(Town.fresh());assert.equal(conflict.changed,true);assert.equal(conflict.town.tick,next.tick);
 assert.equal(openLocalStore(storage,"preview:phase-3b").sync().status,"empty");
 assert.equal(openLocalStore(storage,"production-sandbox").sync().status,"empty");
 const broken=openLocalStore({getItem(){throw Error("blocked");}},"preview:phase-3");
 assert.equal(broken.sync().status,"unavailable");assert.equal(broken.save(t).status,"unavailable");
 const corrupted=openLocalStore(storage,"corrupted");data.set(corrupted.key,"bad JSON");assert.equal(corrupted.sync().status,"invalid");assert.equal(corrupted.save(t).status,"saved");
});
test('elapsed catch-up keeps backlog and does not discard the time beyond the batch limit',()=>{
 const t=Town.fresh(),now=1700000000000;t.lastReal=now;
 const later=now+1500*300000;advanceClock(t,later);assert.equal(t.tick,16+1440);assert.equal(t.lastReal,now+1440*300000);
 advanceClock(t,later);assert.equal(t.tick,16+1500);assert.equal(t.lastReal,later);
});
test('jump to encounter cannot discard outstanding elapsed time at 12x',()=>{
 const t=Town.fresh(),start=1700000000000,interval=25000,now=start+10000*interval;
 t.speed=12;t.lastReal=start;
 advanceClock(t,now);advanceClock(t,now);
 const before=structuredClone(t);
 assert.equal(pendingTicks(t,now),7120);
 assert.throws(()=>apply(t,{type:"nextEncounter"},now),/catching up/);
 assert.deepEqual(t,before);
 while(pendingTicks(t,now)>0)advanceClock(t,now);
 assert.equal(t.tick,16+10000);assert.equal(t.lastReal,now);
 const caught=t.tick;
 apply(t,{type:"nextEncounter"},now);
 assert(t.tick>caught&&t.tick<=caught+48);assert.equal(t.lastReal,now);
 assert.equal(advanceClock(t,now+interval-1),false);
 assert.equal(advanceClock(t,now+interval),true);
});
test('browser sandbox reload catches up, preserves pause and resets only the active branch, with no live access',()=>{
 const data=new Map();let now=1700000000000,writes=0,network=0,session=0;
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{writes++;data.set(k,v);}};
 const scripts=['chronicle.js','engine.js','motion.js','sandbox.js','guide.js','app.js'].map(f=>fs.readFileSync(path.join(__dirname,'../public',f),'utf8')).join('\n');
 function browser(scope,live=false){
  const elements={},frames=[],handlers={};
  const ctx=new Proxy({measureText:t=>({width:t.length*7}),createLinearGradient:()=>({addColorStop(){}})},{get(o,k){return k in o?o[k]:(()=>{});},set(o,k,v){o[k]=v;return true;}});
  function elem(id){return elements[id]??={id,innerHTML:'',textContent:'',value:'',style:{},classList:{toggle(){},add(){},remove(){}},querySelectorAll:()=>[],setAttribute(){},removeAttribute(){},append(child){if(child)child.parentElement=this;},prepend(child){if(child)child.parentElement=this;},getContext:()=>ctx,addEventListener(){},getBoundingClientRect:()=>({width:1000,height:660,left:0,top:0,bottom:660})};}
  const clock=class extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}};
  const box={EVERMERE_LIVE:live,EVERMERE_SANDBOX_SCOPE:scope,console,Math:Object.create(Math),Date:clock,performance:{now:()=>0},sessionStorage:{getItem(){session++;throw Error("must not read live key");}},document:{body:elem('body'),getElementById:elem,querySelector:q=>elem(q),querySelectorAll:()=>[],createElement:t=>elem(t),addEventListener:(n,f)=>handlers[n]=f},window:{location:{search:live?'?sandbox=1':''},localStorage:storage,addEventListener:(n,f)=>handlers[n]=f},requestAnimationFrame:f=>frames.push(f),setTimeout:()=>1,clearTimeout(){},confirm:()=>true,alert:m=>{throw Error(m)},Blob,URL,crypto,fetch:async()=>{network++;throw Error("must not use cloud");}};
  box.Math.random=()=>0.01;vm.createContext(box);vm.runInContext(scripts,box);
  return {run:js=>vm.runInContext(js,box),elem,handlers,snapshot:()=>JSON.parse(vm.runInContext("JSON.stringify(s)",box))};
 }
 const first=browser("preview:phase-3");assert.equal(first.snapshot().tick,16);assert.match(first.elem('saveStatus').textContent,/saved locally/);
 const count=writes;first.run('refresh();advanceSandbox()');assert.equal(writes,count);
 first.run('action("forceEvent",{event:"letter"})');const before=first.snapshot();assert.ok(before.news.some(n=>n.title==="Mysterious letter"));
 now+=48*300000;
 const again=browser("preview:phase-3");const caught=again.snapshot();assert.equal(caught.tick,64);assert.equal(caught.lastReal,now);assert.ok(caught.news.some(n=>n.title==="Mysterious letter"));assert.ok(caught.news.length>before.news.length);assert.ok(caught.people.some(p=>p.progress>0||p.mem.length>0));
 again.run('action("pause",{paused:true})');now+=12*300000;
 const paused=browser("preview:phase-3");assert.equal(paused.snapshot().tick,64);assert.equal(paused.snapshot().paused,true);
 paused.run('action("pause",{paused:false})');now+=300000;paused.handlers.visibilitychange();assert.equal(paused.snapshot().tick,65);
 const nextPhase=browser("preview:phase-3b");assert.equal(nextPhase.snapshot().tick,16);
 const productionSandbox=browser("production-sandbox",true);assert.equal(productionSandbox.snapshot().tick,16);
 paused.run('action("reset",{confirm:true})');assert.equal(browser("preview:phase-3").snapshot().tick,16);
 assert.equal(browser("preview:phase-3b").snapshot().tick,16);
 const long=browser("preview:long-absence");
 long.run('action("speed",{speed:12})');
 const start=long.snapshot();
 now+=10000*25000;
 const returning=browser("preview:long-absence");
 assert.equal(returning.snapshot().tick,start.tick+2880);
 assert.equal(returning.elem("devNextEncounter").disabled,true);
 assert.match(returning.elem("encounterHelp").textContent,/Town catching up/);
 const stillCatching=returning.snapshot(),writesBefore=writes;
 // A stale click or direct dispatch must be safe even if it bypasses disabled.
 returning.run('action("nextEncounter")');
 assert.deepEqual(returning.snapshot(),stillCatching);assert.equal(writes,writesBefore);
 assert.match(returning.elem("devStatus").textContent,/catching up/);
 for(let i=0;i<5;i++)returning.run("advanceSandbox()");
 assert.equal(returning.snapshot().tick,start.tick+10000);
 assert.equal(returning.snapshot().lastReal,now);
 assert.equal(returning.elem("devNextEncounter").disabled,false);
 assert.doesNotMatch(returning.elem("encounterHelp").textContent,/catching up/);
 assert.match(returning.elem("devStatus").textContent,/Catch-up complete/);
 assert.deepEqual(JSON.parse(data.get("evermere.sandbox.v1:preview:long-absence")),returning.snapshot());
 assert.equal(network,0);assert.equal(session,0);
});

test('staged encounters use the chosen speaker order, memories and linked repairs',()=>{
 const s=Town.fresh(),now=s.lastReal,stage=kind=>apply(s,{type:'stageEncounter',kind,first:5,second:0,loc:'garden'},now);
 const old=s.rel['0-5'];
 stage('chat');
 assert.deepEqual(s.chats.at(-1).ids,[5,0]);
 assert.equal(s.rel['0-5'],old);
 assert.equal(s.people[5].mem.length,0);
 stage('moment');
 assert.ok(s.rel['0-5']>old);
 stage('dispute');
 const dispute=s.social.at(-1);
 assert.equal(dispute.kind,'dispute');
 assert.deepEqual(dispute.ids,[5,0]);
 assert.ok(dispute.bonds[0][3]<dispute.bonds[0][2]);
 for(const i of dispute.ids)assert.equal(s.people[i].mem[0].socialId,dispute.id);
 assert.equal(s.news[0].socialId,dispute.id);
 stage('repair');
 const repair=s.social.at(-1);
 assert.equal(repair.kind,'repair');
 assert.equal(repair.source,dispute.id);
 assert.equal(repair.topic,dispute.topic);
 assert.equal(s.sandboxTests.at(-1),repair.id);
 assert.equal(s.tick,20);
 assert.ok(Town.valid(JSON.parse(JSON.stringify(s))));
});
test('random sandbox pairs are distinct, bounded and survive save validation',()=>{
 const s=Town.fresh(),action={type:'stageEncounter',kind:'chat',first:null,second:null,loc:'river'};
 for(let i=0;i<145;i++){
  apply(s,action,s.lastReal);
  const chat=s.chats.at(-1);
  assert.notEqual(chat.ids[0],chat.ids[1]);
  assert.equal(chat.loc,action.loc);assert.equal(chat.id,s.sandboxTests.at(-1));
 }
 assert.equal(s.sandboxTests.length,128);
 assert.ok(Town.valid(s));
});
test('invalid staging, paused time and deferred catch-up cannot replace a sandbox tick',()=>{
 const s=Town.fresh(),action={type:'stageEncounter',kind:'repair',first:0,second:1,loc:'square'};
 for(const bad of [{first:1},{first:null},{loc:'home0'},{kind:'unknown'},{second:6}])
  assert.throws(()=>apply(s,{...action,...bad},s.lastReal),/Choose/);
 s.paused=true;assert.throws(()=>apply(s,action,s.lastReal),/Resume/);
 s.paused=false;assert.throws(()=>apply(s,action,s.lastReal+365*86400000),/catching up/);
 assert.equal(s.tick,16);
 apply(s,action,s.lastReal);
 assert.equal(s.social.at(-1).kind,'apology');
 assert.equal(s.social.at(-1).source,undefined);
});
