(function(root){
const LOC={
 square:{name:"Bellflower Square",x:498,y:326,icon:"⛲"},bakery:{name:"Crumb & Clover",x:292,y:220,icon:"🥐"},garden:{name:"Sunpatch Garden",x:731,y:202,icon:"🌻"},workshop:{name:"The Tinkery",x:228,y:413,icon:"🔧"},library:{name:"The Book Nook",x:708,y:401,icon:"📚"},river:{name:"Whisperbank",x:505,y:525,icon:"🌊"},inn:{name:"Firefly Inn",x:498,y:137,icon:"☕"},
 home0:{name:"Mara's cottage",x:103,y:177},home1:{name:"Finn's cottage",x:94,y:472},home2:{name:"Juniper's cottage",x:862,y:138},home3:{name:"Otto's cottage",x:113,y:320},home4:{name:"Bea's cottage",x:881,y:431},home5:{name:"Pip's cottage",x:863,y:310}
};
const PEOPLE=[
 {name:"Mara",role:"Baker",icon:"🥐",color:"#d79a72",hair:"#a94d35",trait:"Generous · stubborn",bio:"Believes there is no sorrow a warm loaf cannot soften. Hates wasting anything.",job:"bakery",favorite:"square",social:.83,temper:.43,goal:"Perfect a signature honey loaf",work:["kneading dough","testing a honey loaf","packing warm rolls"]},
 {name:"Finn",role:"Fisher",icon:"🐟",color:"#6596a0",hair:"#5a4638",trait:"Quiet · observant",bio:"Keeps a pocket full of river stones and remembers the things others forget.",job:"river",favorite:"inn",social:.42,temper:.14,goal:"Find the river's legendary blue fish",work:["casting a line","watching kingfishers","comparing river stones"]},
 {name:"Juniper",role:"Gardener",icon:"🌻",color:"#8caa6d",hair:"#754d34",trait:"Optimistic · impulsive",bio:"Plants seeds everywhere, including in boots. Thinks every problem deserves a flower.",job:"garden",favorite:"river",social:.74,temper:.28,goal:"Grow a garden everyone can share",work:["planting bulbs","watering seedlings","saving seeds"]},
 {name:"Otto",role:"Inventor",icon:"🛠",color:"#c4a067",hair:"#675e53",trait:"Curious · prickly",bio:"Fixes broken clocks and creates inventions nobody asked for. Secretly loves compliments.",job:"workshop",favorite:"garden",social:.36,temper:.76,goal:"Build a self-ringing weather bell",work:["sorting brass gears","testing a contraption","sketching blueprints"]},
 {name:"Bea",role:"Librarian",icon:"📚",color:"#a88cb4",hair:"#4d3a44",trait:"Thoughtful · orderly",bio:"Collects stories, straightens crooked signs, and knows more gossip than she admits.",job:"library",favorite:"inn",social:.63,temper:.37,goal:"Write the first history of Evermere",work:["cataloguing books","writing town history","mending old pages"]},
 {name:"Pip",role:"Wanderer",icon:"🪁",color:"#dfb45f",hair:"#bf7742",trait:"Playful · adventurous",bio:"An enthusiastic explorer with a knack for losing things and finding better ones.",job:"square",favorite:"river",social:.93,temper:.49,goal:"Map every secret corner of town",work:["drawing a treasure map","looking for lost buttons","inventing a game"]}
];
const EVENTS=[
 {id:"rain",icon:"🌧",name:"Sudden rainstorm",desc:"Rain sends the neighbors searching for shelter.",weather:"Rain"},
 {id:"market",icon:"🧺",name:"Traveling market",desc:"A cart full of unusual trinkets rolls into the square."},
 {id:"letter",icon:"✉",name:"Mysterious letter",desc:"An unsigned letter appears at the library, inviting anyone curious to solve a riddle."},
 {id:"fireflies",icon:"✨",name:"Firefly night",desc:"Hundreds of fireflies appear along the river. Someone has brought a lantern."},
 {id:"power",icon:"🕯",name:"Lights go out",desc:"The inn's lamps go dark. The neighbors gather by candlelight."},
 {id:"kitten",icon:"🐈",name:"Stray kitten",desc:"A tiny ginger kitten is spotted near the garden, looking very pleased with itself."}
];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), pick=(a)=>a[Math.floor(Math.random()*a.length)], chance=p=>Math.random()<p;
const pair=(a,b)=>[Math.min(a,b),Math.max(a,b)].join("-");
const day=s=>Math.floor(s.tick/48)+1, hour=s=>(s.tick%48)/2;
function story(s,title,body,kind="Around town",ids=[],socialId){s.news.unshift({id:++s.seq,day:day(s),hour:hour(s),title,body,kind,...(socialId?{socialId}:{})});if(s.news.length>600)s.news.length=600;ids.forEach(i=>remember(s,i,body,socialId));}
function remember(s,i,t,socialId){let m=s.people[i].mem;m.unshift({day:day(s),text:t,...(socialId?{socialId}:{})});if(m.length>35)m.length=35;}
function fresh(){let s={version:1,tick:16,seq:0,lastReal:Date.now(),paused:false,speed:1,weather:"Clear",event:null,lastEvent:0,news:[],traditions:[],interactions:{},rel:{},people:PEOPLE.map((p,i)=>({loc:p.job,activity:pick(p.work),energy:80,mood:65,progress:0,accomplished:0,mem:[],lastSocial:0}))};for(let i=0;i<6;i++)for(let j=i+1;j<6;j++)s.rel[pair(i,j)]=Math.floor(Math.random()*23)-5;s.rel["0-2"]=22;s.rel["1-4"]=18;s.rel["3-5"]=-8;story(s,"A little town wakes up","Six neighbors begin a new chapter in Evermere. Mara has opened the bakery, the river is glinting, and nobody knows quite what today will bring.","First edition");return s;}
function mood(p){return p.mood>=85?"Delighted":p.mood>=65?"Content":p.mood>=45?"Quiet":p.mood>=25?"Uneasy":"Grumpy"}
function relation(n){return n>=65?"Dear friends":n>=35?"Friends":n>=10?"Warm":n>=-10?"Acquainted":n>=-35?"Tense":"Rivals"}
// Entries are oldest first. A gathering or midnight adjustment has many
// bond changes but only one cause. No reconstruction from old prose.
const HISTORY_LIMIT=128;
function record(s,kind,ids,loc,topic,bonds,extra={}){
 const entry={id:(s.socialSeq??0)+1,tick:s.tick,kind,ids,loc,topic,bonds,...extra};
 s.socialSeq=entry.id;
 const history=s.social??=[];
 history.push(entry);
 if(history.length>HISTORY_LIMIT)history.shift();
 return entry;
}
function bond(s,i,j,amount){
 const k=pair(i,j),old=s.rel[k],next=clamp(old+amount,-100,100);
 s.rel[k]=next;
 return [Math.min(i,j),Math.max(i,j),old,next];
}
function milestone([i,j,old,next]){
 const names=PEOPLE[i].name+" and "+PEOPLE[j].name;
 if(old<35&&next>=35)return names+" became friends";
 if(old<65&&next>=65)return names+" became dear friends";
 if(old>=-35&&next< -35)return names+" became rivals";
 return "";
}
function recentDispute(s,i,j){
 const history=s.social||[];
 for(let n=history.length-1;n>=0;n--){
  const e=history[n];
  if(s.tick-e.tick>48)break;
  if(!e.ids.includes(i)||!e.ids.includes(j))continue;
  if(e.kind==="repair")break;
  if(e.kind==="dispute")return e;
 }
 return null;
}
const freePlaces=["square","inn","river","garden","library"];
function freeChoice(s,i,choice){
 const [loc]=choice,p=PEOPLE[i],a=s.people[i];
 for(let j=0;j<s.people.length;j++){
  if(j===i||s.people[j].loc!==loc)continue;
  const dispute=recentDispute(s,i,j);
  if(!dispute||s.social.some(e=>e.kind==="space"&&e.source===dispute.id&&e.ids[0]===i))continue;
  const score=s.rel[pair(i,j)];
  const odds=clamp(.32+p.temper*.27-p.social*.18-score/400+(100-a.mood)/550+(100-a.energy)/700,.1,.8);
  if(!chance(odds))continue;
  const alternate=pick(freePlaces.filter(place=>place!==loc));
  const entry=record(s,"space",[i,j],alternate,dispute.topic,[[Math.min(i,j),Math.max(i,j),score,score]],{
   source:dispute.id,from:loc,odds,energy:[a.energy],moods:[[a.mood,a.mood]]
  });
  remember(s,i,p.name+" chose "+LOC[alternate].name+" instead of "+LOC[loc].name+" to give "+PEOPLE[j].name+" space after their disagreement about "+dispute.topic+".",entry.id);
  return [alternate,"taking some space"];
 }
 return choice;
}
function drift(s){
 const changes=[];
 for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
  const old=s.rel[pair(i,j)],next=Math.round(old*.97);
  if(next!==old)changes.push(bond(s,i,j,next-old));
 }
 if(changes.length)record(s,"drift",[],null,"Midnight drift",changes);
}
function gathering(s,t,ids){
 const changes=[];
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)changes.push(bond(s,ids[i],ids[j],4));
 const e=record(s,"gathering",ids,t.loc,t.name,changes,{moods:ids.map(i=>[s.people[i].mood,s.people[i].mood])});
 const text=ids.map(i=>PEOPLE[i].name).join(", ")+" gathered at "+LOC[t.loc].name+" for "+t.name+".";
 story(s,t.name+" brings neighbors together",text,"Town traditions",ids,e.id);
 for(const change of changes){
  const headline=milestone(change);
  if(headline)story(s,headline,"Their bond changed during "+t.name+" at "+LOC[t.loc].name+".","Connections",[],e.id);
 }
}
function introduce(s,id){let e=EVENTS.find(x=>x.id===id);if(!e||s.lastEvent===day(s))return false;s.lastEvent=day(s);s.event={id,until:s.tick+12};if(e.weather)s.weather=e.weather;story(s,e.name,e.desc,"A little intervention");return true;}
function destination(s,i){let p=PEOPLE[i],a=s.people[i],h=hour(s);if(h<6.5||h>=22.5||a.energy<17)return ["home"+i,"resting at home"];let e=s.event?.id;if(e&&chance(.72)){let d={rain:["inn","sharing a dry corner"],market:["square","browsing the market"],letter:["library","investigating the letter"],fireflies:["river","watching fireflies"],power:["inn","holding a candle"],kitten:["garden","looking for the kitten"]};return d[e];}
 let tradition=s.traditions.find(t=>day(s)>=t.first+1&&day(s)%t.every===t.first%t.every&&h>=t.hour&&h<t.hour+1.5);if(tradition&&chance(.85))return [tradition.loc,"joining "+tradition.name];
 if(h<8)return [chance(.55)?"inn":p.favorite,"starting the day"];
 if(h<12||h>=14&&h<17.5){if(chance(.82))return [p.job,pick(p.work)];}
 if(h>=12&&h<14){return [chance(.55)?"bakery":"inn","taking a lunch break"];}
 let candidates=s.people.map((x,j)=>j).filter(j=>j!==i&&s.rel[pair(i,j)]>34&&!s.people[j].loc.startsWith("home"));
 if(candidates.length&&chance(.45*p.social)){return freeChoice(s,i,[s.people[pick(candidates)].loc,"looking for a friend"]);}
 let dest=pick([p.favorite,p.favorite,"square","inn","river","garden","library"]);return freeChoice(s,i,[dest,pick({square:["strolling around","watching the fountain"],inn:["drinking tea","listening to conversation"],river:["skipping stones","enjoying the water"],garden:["admiring flowers","enjoying the fresh air"],library:["reading a book","looking through old maps"]}[dest])]);
}
 const moments={square:["invented a silly fountain game","shared a piece of good news","watched clouds and made up names for them"],bakery:["split the last cinnamon roll","helped carry a tray of fresh bread","exchanged a treasured recipe"],garden:["planted a row of flowers together","saved a wilting seedling","debated the merits of sunflowers"],workshop:["repaired a tiny music box","laughed at an invention that went wrong","found a surprising use for a broken gear"],library:["discovered an anonymous note in a book","read aloud from an old travel journal","traded book recommendations"],river:["held a pebble-skipping contest","watched a heron in comfortable silence","discovered a smooth heart-shaped stone"],inn:["shared a pot of tea","invented a peculiar toast","swapped childhood stories"]};
 const special={rain:"shared an umbrella and laughed at the puddles",market:"bought matching little wooden charms",letter:"pieced together a clue in the strange letter",fireflies:"made paper lanterns and watched the fireflies",power:"told stories together by candlelight",kitten:"coaxed the little kitten out with scraps of food"};
function interaction(s,a,b,loc){
 const A=PEOPLE[a],B=PEOPLE[b],pa=s.people[a],pb=s.people[b],k=pair(a,b),r=s.rel[k],place=LOC[loc].name;
 if(s.tick-(s.interactions[k]??-100)<4)return;
 s.interactions[k]=s.tick;
 const event=s.event?.id,dispute=recentDispute(s,a,b);
 const friction={"0-2":-.10,"0-3":.12,"0-5":-.07,"1-3":.10,"1-4":-.12,"2-3":.13,"2-5":-.06,"3-5":.16,"4-5":.10}[k]||0;
 const conflict=clamp(.20+(A.temper+B.temper)*.16-r/550+friction+(pa.mood<40||pb.mood<40?.12:0),.07,.72);
 const repair=dispute?clamp(.22+(A.social+B.social)*.09+(pa.energy+pb.energy)/1600-(A.temper+B.temper)*.045,.18,.55):r<0?.45:0;
 const names=A.name+" and "+B.name,topicList=["whose turn it was to sweep the square","an overambitious idea for the town","a badly timed joke","the right way to do things","where a missing garden tool went"];
 let kind,topic,delta,lift,body,title,section,publish=true,trigger;
 if(chance(conflict)){
  kind="dispute";topic=pick(topicList);delta=-7-Math.floor(Math.random()*13);lift=[-8,-6];
  title="A small disagreement at "+place;section="Town gossip";
  body=names+" argued about "+topic+" at "+place+".";
 }else if(repair&&chance(repair)){
  kind=dispute?"repair":"apology";topic=dispute?.topic??"an apology";delta=13;lift=[7,7];
  title="An olive branch at "+place;section="Connections";
  body=A.name+" apologized to "+B.name+" at "+place+(dispute?" after their disagreement about "+topic:"")+".";
 }else{
  kind="moment";
  if(event&&chance(.7)){topic=special[event];trigger=event;}
  else topic=pick(moments[loc]||moments.square);
  delta=3+Math.floor(Math.random()*7);lift=[5,5];
  publish=chance(.44)||!!event;
  title="Good company at "+place;section="Little moments";
  body=names+" "+topic+" at "+place+".";
 }
 const moods=[pa,pb].map((p,i)=>{
  const old=clamp(p.mood,0,100);
  p.mood=clamp(old+lift[i],0,100);
  return [old,p.mood];
 });
 const change=bond(s,a,b,delta),headline=milestone(change);
 const entry=record(s,kind,[a,b],loc,topic,[change],{
  moods,energy:[pa.energy,pb.energy],conflict,repair,
  ...(trigger?{trigger}:{}),...(kind==="repair"?{source:dispute.id}:{})
 });
 if(publish||headline)story(s,headline||title,body,headline?"Connections":section,[a,b],entry.id);
 else for(const i of [a,b])remember(s,i,body,entry.id);
 if(kind!=="moment")return;
 if(s.rel[k]>43&&s.traditions.length<9&&chance(.12)&&!s.traditions.some(x=>x.loc===loc)){let name=({square:"Fountain wishes",bakery:"The shared loaf",garden:"Seed-swap afternoon",workshop:"Make-do club",library:"The secret story circle",river:"Whisperbank lantern walk",inn:"Teatime tales"})[loc];if(name){let every=pick([2,3,4]);s.traditions.push({name,loc,every,first:day(s),hour:Math.max(8,Math.min(20,Math.floor(hour(s)))),founders:[a,b],gatherings:0,last:day(s)});story(s,"A tradition is born: "+name,A.name+" and "+B.name+" have decided to meet at "+place+" every "+every+" days. They hope others will join in.","Town traditions",[],entry.id);}}
}
function tick(s){s.tick++;let h=hour(s);if(h===0){drift(s);s.weather=pick(["Clear","Clear","Cloudy","Mist","Rain","Clear"]);if(chance(.45)){let e=pick(EVENTS);s.event={id:e.id,until:s.tick+28};if(e.weather)s.weather=e.weather;story(s,e.name,e.desc,"Chance encounter");}}
 if(s.event&&s.tick>=s.event.until)s.event=null;
 for(let i=0;i<6;i++){let a=s.people[i],p=PEOPLE[i];a.mood=clamp(a.mood,0,100);a.energy=clamp(a.energy,0,100);if(h===0||h===6.5||h===12||h===14||h===17.5||h===22.5||s.event&&chance(.65)||chance(.28)){let [loc,act]=destination(s,i);a.loc=loc;a.activity=act;}
 if(a.loc.startsWith("home")){a.energy=clamp(a.energy+6,0,100);a.mood=clamp(a.mood+.3,0,100);}else{a.energy=clamp(a.energy-1.6,0,100);a.mood=clamp(a.mood+(a.loc===p.favorite?.8:-.15),0,100);}
 if(a.loc===p.job&&h>=8&&h<18&&chance(.72)){a.progress+=Math.floor(Math.random()*3)+1;if(a.progress>=100){a.progress=0;a.accomplished++;a.mood=clamp(a.mood+20,0,100);let completion=["Mara's signature honey loaf emerges from the oven to rave reviews.","Finn caught a remarkable blue fish, sketched it, and released it.","Juniper opens a new community flower bed to everyone.","Otto's self-ringing bell actually works. Mostly.","Bea completes a new volume of the town's history.","Pip reveals a new hidden corner on the secret map."];story(s,p.name+"'s big little achievement",(a.accomplished===1?completion[i]:p.name+" reached a new chapter in their ambition: "+p.goal.toLowerCase()+".")+" The neighbors are rather proud.","Milestones",[i]);}}
 }
 for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){let l=s.people[i].loc;if(l===s.people[j].loc&&!l.startsWith("home")&&chance(.085+(PEOPLE[i].social+PEOPLE[j].social)*.08))interaction(s,i,j,l);}
 for(let t of s.traditions){if(day(s)>t.last&&day(s)%t.every===t.first%t.every&&h>=t.hour&&h<t.hour+1.5){let ids=s.people.map((p,i)=>p.loc===t.loc?i:-1).filter(i=>i>=0);if(ids.length>=2){t.last=day(s);t.gatherings++;gathering(s,t,ids);}}}
 return s;
}
const inRange=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const residentId=n=>Number.isInteger(n)&&n>=0&&n<PEOPLE.length;
const publicPlace=loc=>typeof loc==="string"&&Object.hasOwn(LOC,loc)&&!loc.startsWith("home");
const socialKinds=["moment","dispute","apology","repair","space","drift","gathering"];
function validSocial(s){
 const rows=s.social===undefined?[]:s.social,total=s.socialSeq===undefined?0:s.socialSeq;
 if(!Array.isArray(rows)||!Number.isSafeInteger(total)||total<0||total>=Number.MAX_SAFE_INTEGER||
    rows.length!==Math.min(total,HISTORY_LIMIT))return false;
 const byId=new Map();
 let previousTick=0;
 for(const e of rows){
  if(!e||e.id!==total-rows.length+byId.size+1||!Number.isSafeInteger(e.tick)||e.tick<previousTick||e.tick>s.tick||
     !socialKinds.includes(e.kind)||typeof e.topic!=="string"||!e.topic.trim()||e.topic.length>96||
     !Array.isArray(e.ids)||e.ids.length>6||!e.ids.every(residentId)||new Set(e.ids).size!==e.ids.length||
     !Array.isArray(e.bonds)||!e.bonds.length||e.bonds.length>15)return false;
  const isDrift=e.kind==="drift",group=e.kind==="gathering",space=e.kind==="space";
  const keys=["id","tick","kind","topic","loc","ids","bonds"];
  if(isDrift){
   if(e.loc!==null||e.ids.length||e.tick%48!==0||e.topic!=="Midnight drift")return false;
  }else{
   keys.push("moods");
   if(!publicPlace(e.loc)||e.ids.length<2||(!group&&e.ids.length!==2)||
      e.bonds.length!==e.ids.length*(e.ids.length-1)/2||!Array.isArray(e.moods)||
      e.moods.length!==(space?1:e.ids.length)||!e.moods.every(m=>Array.isArray(m)&&m.length===2&&m.every(v=>inRange(v,0,100))))return false;
   if(!group){
    keys.push("energy");
    if(!Array.isArray(e.energy)||e.energy.length!==e.moods.length||!e.energy.every(v=>inRange(v,0,100)))return false;
    if(space){
     keys.push("from","odds");
     if(!publicPlace(e.from)||e.from===e.loc||!inRange(e.odds,0,1))return false;
    }else{
     keys.push("conflict","repair");
     if(!inRange(e.conflict,0,1)||!inRange(e.repair,0,1))return false;
     if(e.kind==="moment"&&e.trigger!==undefined){
      keys.push("trigger");
      if(!EVENTS.some(x=>x.id===e.trigger)||e.topic!==special[e.trigger])return false;
     }
    }
    if(space||e.kind==="repair"){
     keys.push("source");
     const source=byId.get(e.source);
     if(!Number.isSafeInteger(e.source)||e.source<1||e.source>=e.id||
       (source&&(source.kind!=="dispute"||source.topic!==e.topic||!e.ids.every(i=>source.ids.includes(i))||e.tick-source.tick>48)))return false;
    }
   }
   const lift={dispute:[-8,-6],moment:[5,5],repair:[7,7],apology:[7,7]}[e.kind];
   if(e.moods.some(([old,next],i)=>next!==clamp(old+(lift?.[i]??0),0,100)))return false;
  }
  if(Object.keys(e).some(k=>!keys.includes(k)))return false;
  const seen=new Set();
  for(const change of e.bonds){
   if(!Array.isArray(change)||change.length!==4)return false;
   const [a,b,old,next]=change,k=pair(a,b);
   if(!residentId(a)||!residentId(b)||a>=b||seen.has(k)||(!isDrift&&(!e.ids.includes(a)||!e.ids.includes(b)))||
      !inRange(old,-100,100)||!inRange(next,-100,100))return false;
   const [min,max]={moment:[3,9],dispute:[-19,-7],repair:[13,13],apology:[13,13],space:[0,0],gathering:[4,4],drift:[0,0]}[e.kind];
   if(isDrift?next!==Math.round(old*.97)||next===old:!inRange(next,clamp(old+min,-100,100),clamp(old+max,-100,100)))return false;
   seen.add(k);
  }
  previousTick=e.tick;byId.set(e.id,e);
 }
 function link(item,i){
  if(!item)return false;
  if(item.socialId===undefined)return true;
  const e=byId.get(item.socialId);
  return Number.isSafeInteger(item.socialId)&&item.socialId>=1&&item.socialId<=total&&
   (!e||(e.kind!=="drift"&&item.day===day(e)&&(i===undefined?item.hour===hour(e):e.ids.includes(i))));
 }
 return s.news.every(n=>link(n))&&s.people.every((p,i)=>p.mem.every(m=>link(m,i)));
}
function valid(s){return s&&s.version===1&&Number.isInteger(s.tick)&&s.tick>=0&&Number.isFinite(s.lastReal)&&Number.isInteger(s.seq)&&[1,3,12].includes(s.speed)&&Array.isArray(s.people)&&s.people.length===6&&s.people.every(p=>p&&Object.hasOwn(LOC,p.loc)&&Array.isArray(p.mem)&&Number.isFinite(p.energy)&&Number.isFinite(p.mood)&&Number.isFinite(p.progress))&&Array.isArray(s.news)&&Array.isArray(s.traditions)&&s.rel&&s.interactions&&Object.keys(s.rel).length===15&&Object.entries(s.rel).every(([k,v])=>/^[0-5]-[0-5]$/.test(k)&&k[0]<k[2]&&inRange(v,-100,100))&&
 Object.entries(s.interactions).every(([k,v])=>Object.hasOwn(s.rel,k)&&Number.isSafeInteger(v)&&v>=0&&v<=s.tick)&&
 s.traditions.every(t=>t&&publicPlace(t.loc)&&typeof t.name==="string"&&t.name.length<=96)&&validSocial(s);}
// Pair outcomes that can be shown as a map encounter.
const isEncounter=e=>["moment","dispute","repair","apology"].includes(e.kind);
root.Town={isEncounter,LOC,PEOPLE,EVENTS,fresh,tick,day,hour,mood,relation,introduce,valid,pair,HISTORY_LIMIT};
})(globalThis);

