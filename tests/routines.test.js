const test=require("node:test"),assert=require("node:assert/strict");
const {validImport,BASE_MS,syncClock}=require("../lib/cloud-town");
const {openLocalStore,apply}=require("../public/sandbox");
const T=globalThis.Town;

function withRoll(roll,fn){
 const random=Math.random;
 try{Math.random=()=>roll;return fn();}
 finally{Math.random=random;}
}
function local(town){
 return openLocalStore({getItem:()=>JSON.stringify(town)},"preview:routines").sync();
}
function work(roll,progress=0){
 const town=T.fresh();
 for(const a of town.people)a.progress=progress;
 withRoll(roll,()=>T.tick(town));
 return town;
}
test("only work attempts can stall or advance an ambition and completion is earned",()=>{
 const good=work(.5),bad=work(.99),done=work(.5,99);
 for(const [i,a] of good.people.entries()){
  assert(a.progress>0&&a.mood>65);
  assert.equal(a.cause.kind,"progress");
  assert.equal(bad.people[i].progress,0);
  assert.equal(bad.people[i].cause.kind,"setback");
  assert(bad.people[i].mood<65);
  assert.equal(done.people[i].cause.kind,"achievement");
  assert.equal(done.people[i].accomplished,1);
  assert.equal(done.people[i].progress,0);
 }
 assert(bad.people[0].mood<bad.people[1].mood);
 const visit=T.fresh();
 visit.people[0].activity="taking a lunch break";
 withRoll(.5,()=>T.tick(visit));
 assert.equal(visit.people[0].progress,0);
 assert.equal(visit.people[0].cause,undefined);
});
test("quiet time suits Finn while Pip misses company, gets bored and tires",()=>{
 const s=T.fresh();
 s.people.forEach(p=>p.activity="enjoying the fresh air");
 withRoll(.99,()=>{for(let n=0;n<5;n++)T.tick(s);});
 assert.equal(s.people[1].cause.kind,"solitude");
 assert(s.people[1].mood>65);
 withRoll(.99,()=>T.tick(s));
 assert.equal(s.people[5].cause.kind,"boredom");
 assert(s.people[5].mood<60);
 s.people[5].activity="inventing a game";
 withRoll(.99,()=>T.tick(s));
 assert.equal(s.people[5].cause.kind,"setback");
 const tired=T.fresh();tired.people[5].activity="watching the fountain";
 tired.people[5].energy=20;
 withRoll(.99,()=>T.tick(tired));
 assert.equal(tired.people[5].cause.kind,"fatigue");
 const alone=T.fresh();
 alone.people[5].alone=5;alone.people[5].activity="watching the fountain";
 withRoll(.99,()=>T.tick(alone));
 assert.equal(alone.people[5].cause.kind,"loneliness");
 alone.people[0].loc="square";
 withRoll(.99,()=>T.tick(alone));
 assert.equal(alone.people[5].alone,0);
});
test("rain matters outside and sleep returns both extremes toward a personal baseline",()=>{
 const s=T.fresh();s.weather="Rain";
 s.people.forEach(a=>a.activity="out for a visit");
 withRoll(.99,()=>T.tick(s));
 assert.equal(s.people[1].cause.kind,"rain");
 assert(!s.people[0].cause);
 s.tick=47;s.people[0].mood=0;s.people[1].mood=100;
 withRoll(.99,()=>{for(let i=0;i<9;i++)T.tick(s);});
 assert(s.people[0].mood>25&&s.people[0].mood<69);
 assert(s.people[1].mood<85&&s.people[1].mood>67);
 assert.equal(s.people[1].cause,undefined);
});
test("each argument affects both participants once, with distinct responses, then repair",()=>{
 const s=T.fresh(),ids=[2,3],loc="inn";
 withRoll(.99,()=>{
  T.tick(s,{kind:"dispute",ids,loc});
  const dispute=s.social.at(-1);
  const [juniper,otto]=dispute.moods.map(([old,next])=>next-old);
  assert(otto<juniper&&juniper<0);
  for(const id of ids)assert.equal(s.people[id].cause.kind,"dispute");
  T.tick(s,{kind:"repair",ids,loc});
  const repair=s.social.at(-1);
  assert.equal(repair.source,dispute.id);
  assert(repair.moods.every(([a,b])=>b>a));
  assert(validImport(s));
  // v1 histories can contain both original and new meetings.
  delete dispute.response;
  dispute.moods=dispute.moods.map(([a],i)=>[a,a-(i?6:8)]);
  assert(validImport(s));
  repair.moods[0][1]--;
  assert(!validImport(s));
 });
});
test("the same friendly moment and argument have different weight in established bonds",()=>{
 function change(kind,score){
  const s=T.fresh();s.rel["0-1"]=score;
  withRoll(.99,()=>T.tick(s,{kind,ids:[0,1],loc:"garden"}));
  const [a,b]=s.social.at(-1).moods[0];return b-a;
 }
 assert(change("moment",50)>change("moment",0));
 assert(change("dispute",-50)<change("dispute",0));
});
test("night owls can stay up, sleep in, and return to their day without rerolling overnight",()=>{
 const s=T.fresh();s.tick=45;s.people[3].energy=31;
 withRoll(.1,()=>T.tick(s));
 withRoll(.99,()=>{
  T.tick(s);T.tick(s);
  assert.equal(s.people[3].activity,"tinkering by lamplight");
  assert.equal(s.people[3].loc,"workshop");
  assert.equal(s.people[0].activity,"sleeping at home");
  while(T.hour(s)<7)T.tick(s);
  assert.equal(s.people[3].activity,"sleeping at home");
  assert(!s.people[1].loc.startsWith("home"));
  while(T.hour(s)<9)T.tick(s);
  assert(!s.people[3].loc.startsWith("home"));
 });
});
test("daytime exhaustion leads to a sustained nap, including through a reload",()=>{
 let s=T.fresh();s.tick=25;s.people[1].energy=16;
 withRoll(.99,()=>{
  T.tick(s);
  assert.equal(s.people[1].activity,"napping at home");
  s=local(s).town;
  for(let i=0;i<5;i++)T.tick(s);
  assert.equal(s.people[1].loc,"home1");
  while(T.hour(s)<18)T.tick(s);
  assert(!s.people[1].loc.startsWith("home"));
 });
});
test("old saves acquire bounded state from play and reject malformed routine data",()=>{
 const s=T.fresh();assert(validImport(s));assert(!s.people[0].cause);
 withRoll(.99,()=>T.tick(s));
 assert.deepEqual(local(s).town,s);
 for(const bad of [{alone:-1},{repeating:49},{cause:null},{cause:{...s.people[0].cause,tick:999}},
  {cause:{...s.people[0].cause,kind:"speculation"}},{cause:{...s.people[0].cause,delta:0}}]){
  const copy=structuredClone(s);Object.assign(copy.people[0],bad);
  assert(!validImport(copy));assert.equal(local(copy).status,"invalid");
 }
});
test("a month of cloud catch-up agrees with uninterrupted play across a sandbox reload",()=>{
 const s=T.fresh(),now=s.lastReal,copy=structuredClone(s);
 withRoll(.75,()=>{
  apply(copy,{type:"pause",paused:true},now);
  const snapshot=structuredClone(copy);
  syncClock(copy,now+BASE_MS*48);
  assert.deepEqual(copy,snapshot);
  apply(copy,{type:"pause",paused:false},now);
 });
 const random=Math.random;
 try{
  let n=37;
  Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<1440;i++)T.tick(s);
  n=37;
  syncClock(copy,now+BASE_MS*720);
  const loaded=local(copy).town;
  syncClock(loaded,now+BASE_MS*1440);
  s.lastReal=now+BASE_MS*1440;
  assert(validImport(loaded));assert.deepEqual(loaded,s);
 }finally{Math.random=random;}
});
