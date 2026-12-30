const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {processTown}=require('../lib/cloud-town');
const engine=fs.readFileSync(path.join(__dirname,'../public/chronicle.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'../public/engine.js'),'utf8'),app=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
test('browser client opens authenticated shared town, submits a step, and reloads same state',async()=>{
 let raw=null;const db={async get(){return raw},async compareAndSet(k,p,v){if(p!==raw)return false;raw=v;return true;}};
 const elements={},frames=[],session={}, calls=[];const context=new Proxy({measureText:t=>({width:t.length*7}),createLinearGradient:()=>({addColorStop(){}})},{get(o,k){return k in o?o[k]:(()=>{});},set(o,k,v){o[k]=v;return true;}});
 function elem(id){return elements[id]??={id,innerHTML:'',textContent:'',value:'',style:{},classList:{toggle(){},add(){},remove(){}},querySelectorAll:()=>[],setAttribute(){},append(child){if(child)child.parentElement=this;},prepend(child){if(child)child.parentElement=this;},getContext:()=>context,addEventListener(){},getBoundingClientRect:()=>({width:1000,height:660,left:0,top:0,bottom:660})};}
 const box={EVERMERE_LIVE:true,console,Math,Date,performance:{now:()=>0},sessionStorage:{getItem:k=>session[k]??null,setItem:(k,v)=>session[k]=v,removeItem:k=>delete session[k]},document:{body:elem('body'),getElementById:elem,querySelector:q=>elem(q),createElement:t=>elem(t+Math.random()),querySelectorAll:()=>[],addEventListener(){}},window:{},requestAnimationFrame:f=>frames.push(f),setTimeout:()=>1,clearTimeout(){},confirm:()=>true,alert:m=>{throw Error(m)},Blob,URL,crypto,fetch:async(url,init)=>{calls.push(init);if(init.headers.Authorization!=='Bearer correct-test-key')return{status:401,ok:false,json:async()=>({error:'invalid key'})};const x=await processTown(db,init.body?JSON.parse(init.body):null,1700000000000);return{status:x.status,ok:x.status===200,json:async()=>x.body};}};
 vm.createContext(box);vm.runInContext(engine+'\n'+fs.readFileSync(path.join(__dirname,'../public/motion.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'../public/guide.js'),'utf8')+'\n'+app,box);
 assert.equal(calls.length,0);elem('accessKey').value='correct-test-key';await elem('accessForm').onsubmit({preventDefault(){}});
 assert.equal(elem('cloudGate').hidden,true);assert.equal(elem('time').textContent,'8:00 AM');assert.match(elem('people').innerHTML,/Mara/);
 frames.shift()(2500);assert.equal(elem('time').textContent,'8:00 AM');
 elem('step').onclick();await vm.runInContext('queue',box);assert.equal(elem('time').textContent,'8:30 AM');
 assert.equal(JSON.parse(calls.at(-1).body).type,'step');assert.equal(elem('saveStatus').textContent,'Cloud synced');
 elem('signOut').onclick();assert.equal(elem('cloudGate').hidden,false);assert.equal(session['evermere.cloud.key'],undefined);
});
