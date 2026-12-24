const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
require('../public/engine');const Town=globalThis.Town;
const {advanceClock,apply}=require('../public/sandbox');
test('sandbox controls alter only the local town; reset leaves another town intact',()=>{
 const now=1700000000000,live=Town.fresh(),before=JSON.stringify(live);let town=Town.fresh();town.lastReal=now;
 town=apply(town,{type:'pause',paused:true},now);
 town=apply(town,{type:'advance',ticks:12},now);assert.equal(town.tick,28);
 town=apply(town,{type:'time',hour:22},now);assert.equal(Town.hour(town),22);
 town=apply(town,{type:'weather',weather:'Rain'},now);assert.equal(town.weather,'Rain');
 town=apply(town,{type:'move',person:0,loc:'river'},now);assert.equal(town.people[0].loc,'river');
 town=apply(town,{type:'gather'},now);assert.ok(town.people.every(p=>p.loc==='square'));
 town=apply(town,{type:'forceEvent',event:'market'},now);assert.equal(town.event.id,'market');
 town=apply(town,{type:'forceEvent',event:'kitten'},now);assert.equal(town.event.id,'kitten');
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
 function elem(id){return elements[id]??={id,innerHTML:'',textContent:'',value:'',style:{},classList:{names:new Set(),toggle(){},add(name){this.names.add(name);if(id==="mapEvent"&&name==="event-arrival")pulses++;},remove(name){this.names.delete(name);},contains(name){return this.names.has(name);}},querySelectorAll:()=>[],attrs:{},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},append(child){if(child)child.parentElement=this;},scrollIntoView(){this.revealed=true;},getContext:()=>context,listeners:{},addEventListener(n,f){this.listeners[n]=f;},getBoundingClientRect:()=>({width:1000,height:660,left:0,top:0})};}
 const mobileTabs=["town","residents","events","news"].map(view=>Object.assign(elem("tab-"+view),{dataset:{mobileTab:view}}));
 const box={EVERMERE_LIVE:live,console,Math:Object.create(Math),Date,performance:{now:()=>0},sessionStorage:{getItem(){storage++;throw Error('must not read');},setItem(){storage++;},removeItem(){storage++;}},document:{body:elem('body'),getElementById:elem,createElement:t=>elem(t+Math.random()),querySelectorAll:q=>q==="[data-mobile-tab]"?mobileTabs:[],addEventListener:(n,f)=>events[n]=f},window:{location:{search},scrollTo(){scrolls++;},matchMedia:q=>q.includes("max-width")?media:reduced},requestAnimationFrame:f=>frames.push(f),setTimeout:(f,ms)=>{timers.push(f);f.delay=ms;return timers.length;},clearTimeout(){},confirm:()=>true,alert:m=>{throw Error(m)},Blob,URL,crypto,fetch:async()=>{network++;throw Error('must not fetch');}};
 vm.createContext(box);vm.runInContext(['engine.js','motion.js','sandbox.js','guide.js','app.js'].map(f=>fs.readFileSync(path.join(__dirname,'../public',f),'utf8')).join('\n'),box);
 assert.equal(elem('cloudGate').hidden,true);assert.equal(elem('sandboxPanel').hidden,false);assert.equal(elem('sandboxExit').hidden,!live);assert.equal(elem('townTitle').textContent,'Evermere Sandbox');assert.match(elem('saveStatus').textContent,/local only/);
 elem('step').onclick();assert.equal(elem('time').textContent,'8:30 AM');elem('devLocation').value='river';elem('devMove').onclick();assert.equal(vm.runInContext('s.people[0].loc',box),'river');
 elem('devWeather').value='Rain';elem('devWeather').onchange();assert.equal(vm.runInContext('s.weather',box),'Rain');elem('devGather').onclick();assert.equal(vm.runInContext('s.people.every(p=>p.loc==="square")',box),true);
 assert.match(elem('profile').innerHTML,/Chapter 1/);assert.match(elem('residentMood0').innerHTML,/status-chip/);assert.match(elem('quickEnergy').innerHTML,/Energized/);
 // Every relationship tier uses the same visitor-facing icon and label as the guide,
 // with the exact signed score available through meter metadata rather than inline text.
 const originalRel=vm.runInContext('JSON.stringify(s.rel)',box);
 for(const score of [-80,-20,0,20,50,80]){
  vm.runInContext('s.rel[pair(0,1)]='+score+';refresh()',box);
  const label=vm.runInContext('Town.relation('+score+')',box);
  const chip=vm.runInContext('TownGuide.chip(Town.relation('+score+'))',box);
  const profile=elem('profile').innerHTML;
  assert.ok(profile.includes(chip));assert.ok(profile.includes('aria-label="'+label+'"'));
  assert.ok(profile.includes('aria-valuenow="'+score+'"'));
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
 media.matches=false;media.listener();assert.equal(profileNode.hidden,false);assert.equal(profileNode.parentElement,elem('residentsPanel'));assert.equal(elem('residentButton4').attrs['aria-expanded'],undefined);
 media.matches=true;media.listener();assert.equal(profileNode.parentElement,elem('residentSlot4'));assert.equal(elem('residentButton4').attrs['aria-expanded'],'true');
 assert.equal(vm.runInContext('JSON.stringify(s)',box),beforeViews);
 mobileTabs[0].onclick();

 elem('quickResident').value='4';elem('quickResident').onchange();assert.match(elem('mapHint').textContent,/Following Bea/);assert.match(elem('profile').innerHTML,/Bea/);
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

 assert.match(elem('mapHint').textContent,/Following Mara/);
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

 // Real engine natural event at midnight: deterministic chance and first event.
 box.Math.random=()=>0;
 vm.runInContext('s.tick=47; Town.tick(s); refresh()',box);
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
 assert.match(html,/<\/canvas><div class="map-status"><div class="map-event" id="mapEvent" role="status"[^>]*hidden><\/div><div class="maphint" id="mapHint">/);
 assert.match(css,/animation:event-arrival 850ms ease-out 1/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.map-event\.event-arrival\{animation:none\}/);
});

test('mobile navigation uses existing unique sections and remains mobile-only',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../public/style.css'),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 for(const [tab,id] of [["town","worldPanel"],["residents","residentsPanel"],["events","eventsPanel"],["news","newsPanel"]])assert.ok(html.includes('data-mobile-tab="'+tab+'" aria-controls="'+id+'"'));
 assert.match(html,/id="mobileGuide" data-guide-topic="welcome"/);
 assert.match(css,/\.mobile-only,\.mobile-brand,\.mobile-nav\{display:none\}/);
 assert.match(css,/body\[data-mobile-view="town"\] \.below,body\[data-mobile-view="town"\] aside\{display:none\}/);
 assert.match(css,/\.locked \.mobile-nav\{display:none\}/);
});

test('secondary mobile panes retain a single sticky map, clock and event notice',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../public/style.css'),'utf8');
 assert.equal([...html.matchAll(/<canvas\b/g)].length,1);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.world\{display:contents\}/);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.mapwrap\{\s*position:sticky;top:0/);
 assert.match(css,/padding:calc\(18px \+ env\(safe-area-inset-top,0px\)\) 0 9px/);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.mapwrap canvas\{\s*width:min\(100%,330px,40vh\)/);
 assert.match(html,/<div class="mapwrap"><div class="mobile-map-clock"[^>]*>.*?id="mapClockDay".*?id="mapClockTime".*?<\/div><canvas/);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.map-status \.maphint,/);
 assert.doesNotMatch(css,/body:not\(\[data-mobile-view="town"\]\) \.map-status,/);
 assert.match(css,/body:not\(\[data-mobile-view="town"\]\) \.mobile-map-clock\{\s*display:flex/);
 assert.doesNotMatch(css,/body\[data-mobile-view="events"\] \.mapwrap,|body\[data-mobile-view="residents"\] \.world,|body\[data-mobile-view="news"\] \.world,/);
});
