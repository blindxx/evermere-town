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
 const elements={},frames=[],timers=[],events={};let network=0,storage=0;
 const context=new Proxy({measureText:t=>({width:t.length*7}),createLinearGradient:()=>({addColorStop(){}})},{get(o,k){return k in o?o[k]:(()=>{});},set(o,k,v){o[k]=v;return true;}});
 function elem(id){return elements[id]??={id,innerHTML:'',textContent:'',value:'',style:{},classList:{toggle(){},add(){},remove(){}},querySelectorAll:()=>[],setAttribute(){},append(){},getContext:()=>context,addEventListener(){},getBoundingClientRect:()=>({width:1000,height:660,left:0,top:0})};}
 const box={EVERMERE_LIVE:live,console,Math,Date,performance:{now:()=>0},sessionStorage:{getItem(){storage++;throw Error('must not read');},setItem(){storage++;},removeItem(){storage++;}},document:{body:elem('body'),getElementById:elem,createElement:t=>elem(t+Math.random()),querySelectorAll:()=>[],addEventListener:(n,f)=>events[n]=f},window:{location:{search}},requestAnimationFrame:f=>frames.push(f),setTimeout:f=>{timers.push(f);return 1;},clearTimeout(){},confirm:()=>true,alert:m=>{throw Error(m)},Blob,URL,crypto,fetch:async()=>{network++;throw Error('must not fetch');}};
 vm.createContext(box);vm.runInContext(['engine.js','motion.js','sandbox.js','guide.js','app.js'].map(f=>fs.readFileSync(path.join(__dirname,'../public',f),'utf8')).join('\n'),box);
 assert.equal(elem('cloudGate').hidden,true);assert.equal(elem('sandboxPanel').hidden,false);assert.equal(elem('sandboxExit').hidden,!live);assert.equal(elem('townTitle').textContent,'Evermere Sandbox');assert.match(elem('saveStatus').textContent,/local only/);
 elem('step').onclick();assert.equal(elem('time').textContent,'8:30 AM');elem('devLocation').value='river';elem('devMove').onclick();assert.equal(vm.runInContext('s.people[0].loc',box),'river');
 elem('devWeather').value='Rain';elem('devWeather').onchange();assert.equal(vm.runInContext('s.weather',box),'Rain');elem('devGather').onclick();assert.equal(vm.runInContext('s.people.every(p=>p.loc==="square")',box),true);
 assert.match(elem('profile').innerHTML,/Chapter 1/);assert.match(elem('people').innerHTML,/status-chip/);
 vm.runInContext('action("event",{event:"letter"})',box);assert.match(elem('mapEvent').textContent,/Mysterious letter/);assert.equal(elem('mapEvent').hidden,false);assert.doesNotMatch(elem('eventOptions').innerHTML,/disabled/);
 vm.runInContext('action("event",{event:"rain"})',box);assert.match(elem('mapEvent').textContent,/Sudden rainstorm/);
 elem('devEvent').value='market';elem('devForceEvent').onclick();assert.equal(vm.runInContext('s.event.id',box),'market');assert.match(elem('mapEvent').textContent,/Traveling market/);
 frames.shift()(2500);timers.shift()();events.visibilitychange();await elem('accessForm').onsubmit({preventDefault(){}});elem('signOut').onclick();
 elem('devReset').onclick();assert.equal(elem('time').textContent,'8:00 AM');assert.equal(network,0);assert.equal(storage,0);
});
