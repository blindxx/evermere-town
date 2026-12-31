const test=require("node:test"),assert=require("node:assert/strict");
const {validImport,processTown,BASE_MS}=require("../lib/cloud-town");
const {openLocalStore}=require("../public/sandbox");
const {pairHistory,linkedHistory}=require("../public/guide");
const {encounterCues,create,advance}=require("../public/motion");
const T=globalThis.Town;
function run(tick=162,n=14){
 const random=Math.random;
 try{
  Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
  const s=T.fresh();
  while(s.tick<tick)T.tick(s);
  return {s,n};
 }finally{Math.random=random;}
}
function readLocal(s){
 return openLocalStore({getItem:()=>JSON.stringify(s)},"preview:test").sync();
}
test("quiet moments, friendship and rivalry share a cause with memories and any headlines",()=>{
 const {s}=run(130,3),quiet=s.social.find(e=>e.id===1),friend=s.social.find(e=>e.id===52),rival=s.social.find(e=>e.id===35);
 assert.equal(quiet.kind,"moment");
 assert(!s.news.some(x=>x.socialId===quiet.id));
 for(const e of [quiet,friend,rival]){
  for(const i of e.ids)assert.equal(s.people[i].mem.filter(x=>x.socialId===e.id).length,1);
 }
 for(const [e,label] of [[friend,/new friendship/],[rival,/rivalry/]]){
  const stories=s.news.filter(x=>x.socialId===e.id);
  assert.equal(stories.length,1);assert.match(stories[0].title,label);
  assert.doesNotMatch(stories[0].body,/avoid/);
 }
});
test("same free choice with and without recorded history, no invented past on v1",()=>{
 const {s,n}=run(426,88),legacy=structuredClone(s);
 delete legacy.social;delete legacy.socialSeq;
 for(const m of [...legacy.news,...legacy.people.flatMap(p=>p.mem)])delete m.socialId;
 assert(validImport(legacy));assert.equal(readLocal(legacy).status,"saved");
 assert.match(pairHistory(legacy,T,String,3,5),/No recent record/);
 const random=Math.random;
 try{
  for(const town of [s,legacy]){
   let seed=n;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   T.tick(town);
  }
 }finally{Math.random=random;}
 assert.equal(legacy.people[3].loc,"river");assert.equal(s.people[3].loc,"library");
 const choice=s.social.find(e=>e.kind==="space"&&e.tick===427);
 assert.deepEqual(choice.ids,[3,5]);assert.deepEqual(choice.bonds,[[3,5,-76,-76]]);
 assert.equal(choice.from,"river");assert.equal(choice.source,184);
 assert.equal(legacy.rel["3-5"],s.rel["3-5"]);
});
test("dispute, taking space, intervening drift and a repair are traceable from both profiles",()=>{
 const {s}=run(451,88),repair=s.social.at(-1);
 assert.equal(repair.kind,"repair");assert.equal(repair.source,184);
 assert.deepEqual(repair.bonds,[[3,5,-71,-58]]);
 const profile=pairHistory(s,T,String,3,5);
 assert.equal(profile,pairHistory(s,T,String,5,3));
 for(const id of [184,185,194,197,198,202,205])assert.equal(profile.split('data-encounter="'+id+'"').length,2);
 for(const item of [s.news[0],s.people[3].mem[0],s.people[5].mem[0]]){
  assert.equal(item.socialId,repair.id);
  if(item.title){
   assert.match(item.body,/strain eased, though they remained rivals/);
   assert.equal(linkedHistory(s,T,String,item),"");
  }else assert.match(linkedHistory(s,T,String,item),/tension eased, though they remained rivals/);
 }
});
test("gatherings have a single record for all participants, drift is separate, mood stays bounded",()=>{
 const {s}=run(1456,2);
 assert.equal(s.social.length,128);assert(s.socialSeq>128);
 const group=s.social.find(e=>e.kind==="gathering"&&e.ids.length>=3);
 assert(group);assert.equal(group.bonds.length,group.ids.length*(group.ids.length-1)/2);
 assert.equal(s.news.filter(x=>x.socialId===group.id&&x.kind==="Town traditions").length,1);
 assert(s.social.some(e=>e.kind==="drift"&&e.tick%48===0));
 // Making amends near the top stops at 100, whatever its usual effect.
 const random=Math.random;
 try{
  Math.random=()=>.99;
  Object.assign(s.people[2],{mood:99,energy:80});
  T.tick(s,{kind:"repair",ids:[2,3],loc:"garden"});
 }finally{Math.random=random;}
 const [before,after]=s.social.at(-1).moods[0];
 assert(before<100);assert.equal(after,100);
 assert(validImport(s));assert.deepEqual(readLocal(s).town,s);
 const old=s.news.find(x=>x.socialId&&x.socialId<s.social[0].id);
 assert(old.body);assert.equal(linkedHistory(s,T,String,old),"");
});
test("response versions on gatherings and taking space are rejected without throwing",()=>{
 const {s}=run(1456,2);
 assert(validImport(s));
 for(const kind of ["gathering","space"]){
  const row=s.social.find(e=>e.kind===kind);
  assert(row);
  for(const version of [2,3]){
   row.response=version;
   assert.equal(validImport(s),false);
   assert.equal(readLocal(s).status,"invalid");
  }
  delete row.response;
 }
});
test("malformed history cannot be restored through either save path",()=>{
 const {s}=run();
 for(const mutate of [
  t=>t.social.reverse(),t=>t.social[0].tick=999,t=>t.social[0].id=0,t=>t.socialSeq++,
  t=>t.social[0].loc="home0",t=>t.social[0].topic="a".repeat(97),t=>t.social[0].bonds[0][3]=101,
  t=>t.social[0].moods[0][1]=101,t=>t.social[0].ids=[2,2],t=>t.social[0].energy[0]=-1,
  t=>t.social.at(-1).source=1,t=>t.social[33].bonds[0][3]=-57,t=>t.news[0].socialId=999,
  t=>t.social[0].bonds=[null],t=>t.social[0].ids[0]=7,t=>t.social[0].bonds[0][0]=5,
  t=>t.social[0].conflict=2,t=>t.social[0].unexpected=true,t=>t.social=null
 ]){
  const bad=structuredClone(s);mutate(bad);
  assert(!validImport(bad),String(mutate));assert.equal(readLocal(bad).status,"invalid");
 }
});
test("export, concurrent identical steps and catch-up preserve ordering without extra writes",async()=>{
 const {s}=run();let raw=null,writes=0;
 const db={async get(){return raw;},async compareAndSet(key,old,next){if(old!==raw)return false;raw=next;writes++;return true;}};
 const now=s.lastReal;
 const restored=await processTown(db,{type:"import",confirm:true,town:JSON.parse(JSON.stringify(s)),id:"restore"},now);
 assert.deepEqual(restored.body.town.social,s.social);
 await Promise.all([1,2].map(()=>processTown(db,{type:"step",id:"same-step"},now)));
 const later=now+1440*BASE_MS;
 const caught=(await processTown(db,null,later)).body.town;
 assert.equal(caught.tick,s.tick+1441);assert(validImport(caught));
 assert.equal(caught.social.length,128);assert(caught.socialSeq>s.socialSeq);
 await processTown(db,null,later);assert.equal(writes,3);
});
test("cues wait for arrival, respect route changes, pause, catch-up and one cue per resident",()=>{
 const {s}=run(25,119),q=encounterCues(),pos=create(s.people,T.LOC);
 const before=JSON.stringify(s),show=now=>q.visible(s,pos,T.LOC,now);
 assert.equal(show(0).length,0);
 q.observe(s,24,0);pos[3].arrived=false;
 assert(!show(1).some(e=>e.id===2));pos[3].arrived=true;
 assert(show(2).some(e=>e.id===2));assert.equal(show(30002).length,0);
 assert.equal(JSON.stringify(s),before);
 for(const args of [[24,2],[21,0],[24,0,true]]){
  q.observe(s,...args);assert.deepEqual(show(8100).map(e=>e.id),args[1]===2?["chat-25"]:[]);
 }
 s.paused=true;q.observe(s,24,0);s.paused=false;assert.equal(show(8200).length,0);
 q.observe(s,24,0);s.people[3].loc="home3";assert(!show(8300).some(e=>e.id===2));
 s.people.forEach(p=>p.loc="square");
 s.social=[{id:3,ids:[0,1],kind:"moment"},{id:4,ids:[1,2],kind:"dispute"},{id:5,ids:[3,4],kind:"repair"}].map(e=>({...e,tick:25,loc:"square"}));
 q.observe(s,24,2);
 assert.deepEqual(q.visible(s,create(s.people,T.LOC),T.LOC,9000).map(e=>e.id),[4,5]);
 assert.equal(s.social.length,3);
});

test("actual walking residents return from local strolls and hold a readable cue at each speed",()=>{
 for(const speed of [1,3,12]){
  const {s}=run(25,119),q=encounterCues();
  const e=s.social.find(e=>e.kind==="dispute"&&e.tick===25);
  s.people[e.ids[0]].loc=e.loc;s.people[e.ids[1]].loc=e.loc;
  const pos=create(s.people,T.LOC),before=JSON.stringify(s);
  // Start in a decorative outing and a real trip from another building.
  pos[e.ids[0]].x+=55;pos[e.ids[0]].waypoints=[[pos[e.ids[0]].x+10,pos[e.ids[0]].y]];
  const traveler=pos[e.ids[1]];
  Object.assign(traveler,{...create(s.people.map((p,i)=>i===e.ids[1]?{loc:"home5"}:p),T.LOC)[e.ids[1]]});
  q.observe(s,24,0);
  let start=null,shown=0;
  for(let ms=0;ms<90000;ms+=100){
   advance(pos,s.people,T.LOC,100,speed,false,false,q.participants(s));
   if(q.visible(s,pos,T.LOC,ms).some(x=>x.id===e.id)){start??=ms;shown+=100;}
  }
  assert(start>0,"Waited for both arrivals");assert.equal(shown,30000,"Cue stays visible for its full duration");
  assert.equal(q.participants(s),null);assert.equal(JSON.stringify(s),before);
 }
});
test("headcounts exclude passers-by and only observed meetings count as recent",()=>{
 const {neighborsAt}=require("../public/motion");
 const {s}=run(25,119),q=encounterCues(),pos=create(s.people,T.LOC);
 const meeting=s.social.find(e=>e.tick===25&&e.kind==="dispute");
 const [i,j]=meeting.ids;
 assert(neighborsAt(s,pos).get(meeting.loc).includes(i));
 pos[i].arrived=false;
 assert(!neighborsAt(s,pos).get(meeting.loc)?.includes(i));
 assert.deepEqual(q.recent(s),[]);
 q.observe(s,24,0);
 q.visible(s,pos,T.LOC,0);
 assert(!q.recent(s).includes(meeting));
 pos[i].arrived=true;
 q.visible(s,pos,T.LOC,1000);
 assert.equal(q.visible(s,pos,T.LOC,31000).length,0);
 assert(q.recent(s).includes(meeting));
 s.people[j].loc="home"+j;
 assert(!q.recent(s).includes(meeting));
 q.clear();assert.deepEqual(q.recent(s),[]);
});
test("sandbox jump matches ordinary simulation through the first real pair outcome",()=>{
 const {apply}=require("../public/sandbox");
 const random=Math.random;
 try{
  for(let seed=1;seed<=30;seed++){
   let n=seed;
   Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
   const s=T.fresh(),expected=structuredClone(s),roll=n;
   do{T.tick(expected);}while(expected.tick<s.tick+48&&!expected.social?.some(e=>e.tick===expected.tick&&T.isEncounter(e)));
   n=roll;apply(s,{type:"nextEncounter"},s.lastReal);
   assert.deepEqual(s,expected);assert(validImport(s));
   s.paused=true;assert.throws(()=>apply(s,{type:"nextEncounter"},s.lastReal),/Resume/);
  }
 }finally{Math.random=random;}
});

test("Founders’ Day welcomes the town each spring without taking a resident tradition slot",()=>{
 const s=run(34).s;
 assert.deepEqual(T.foundersDay(s),{name:"Founders’ Day",loc:"square",first:1,every:80,hour:17.5,last:0,gatherings:0});
 T.tick(s);
 assert.deepEqual(s.founding,{last:1,gatherings:1});
 assert.equal(s.social.at(-1).ids.length,6);
 assert.equal(s.social.at(-1).topic,"Founders’ Day");
 assert(!s.traditions.some(t=>t.name==="Founders’ Day"));
 T.tick(s);T.tick(s);
 assert.equal(s.founding.gatherings,1);
 const old=structuredClone(s);delete old.founding;
 assert(validImport(old));assert.equal(T.foundersDay(old).gatherings,0);
 for(const town of [old,s]){
  town.tick=80*48+34;town.people.forEach(p=>p.energy=80);T.tick(town);
  assert.equal(town.founding.last,81);
  assert.equal(town.founding.gatherings,town===old?1:2);
  assert(validImport(town));
  town.founding.gatherings=3;assert(!validImport(town));
 }
});
test("a scheduled holiday with fewer than two attendees is never recorded as a gathering",()=>{
 const s=run(34).s;s.people.forEach(p=>p.energy=1);T.tick(s);
 assert.equal(T.foundersDay(s).gatherings,0);
});

test("each encounter holds a distinct pose, then releases the pair without replay",()=>{
 for(const kind of ["chat","moment","dispute","repair","apology"]){
  const s=T.fresh(),q=encounterCues(),ids=[0,1];
  for(const i of ids)s.people[i].loc="square";
  const e={kind,ids,tick:s.tick,loc:"square",id:1};
  s[kind==="chat"?"chats":"social"]=[e];
  const pos=create(s.people,T.LOC);
  q.observe(s,s.tick-1,0);
  let first,hold;
  for(let ms=0;ms<40000;ms+=100){
   advance(pos,s.people,T.LOC,100,1,false,false,q.participants(s));
   if(q.visible(s,pos,T.LOC,ms).length){
    first??=ms;
    const coords=ids.map(i=>[pos[i].x,pos[i].y]);
    hold??=coords;
    assert.deepEqual(coords,hold);
    assert.equal(coords[1][0]-coords[0][0],{chat:34,moment:28,dispute:42,repair:26,apology:26}[kind]);
   }else if(first!==undefined)assert(ms-first>=30000);
  }
  assert(hold);assert(!pos[0].meeting);
  assert.notDeepEqual([pos[0].x,pos[0].y],hold[0]);
 }
});
