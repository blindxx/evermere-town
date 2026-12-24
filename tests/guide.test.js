const test=require('node:test'),assert=require('node:assert/strict');
require('../public/engine');
const T=globalThis.Town,{TOPICS,bands,content,init}=require('../public/guide');
test('guide covers engine relationship and mood labels at every score',()=>{
 for(const [label,min,max,topic] of [[T.relation,-100,100,'relationships'],[n=>T.mood({mood:n}),0,100,'wellbeing']]){
  const ranges=bands(label,min,max),html=content(topic,T);
  assert.equal(ranges[0].min,min);assert.equal(ranges.at(-1).max,max);
  for(let n=min;n<=max;n++){const b=ranges.find(r=>n>=r.min&&n<=r.max);assert.equal(b.label,label(n));assert.ok(html.includes(b.label));}
 }
});
test('guide reflects all current residents, ambitions, and events',()=>{
 const roles=content('residents',T),events=content('town',T);
 for(const p of T.PEOPLE){assert.ok(roles.includes(p.name));assert.ok(roles.includes(p.role));assert.ok(roles.includes(T.LOC[p.job].name.replace(/&/g, "&amp;")));}
 for(const e of T.EVENTS)assert.ok(events.includes(e.name));
 for(const [topic] of TOPICS)assert.ok(content(topic,T).includes('<h3>'));
 assert.equal(content('unknown',T),content('welcome',T));
});
test('guide opens at the requested topic, navigates, closes, and restores focus',()=>{
 let listener,closed,focused='';
 const buttons=TOPICS.map(([id])=>({dataset:{guideNav:id},setAttribute(k,v){this[k]=v;}}));
 const dialog={open:false,showModal(){this.open=true;},close(){this.open=false;closed();},addEventListener(n,f){closed=f;}};
 const nav={querySelectorAll:()=>buttons},panel={scrollTop:99},close={focus(){focused='close';}},trigger={dataset:{guideTopic:'relationships'},isConnected:true,focus(){focused='trigger';}};
 const nodes={townGuide:dialog,guideNav:nav,guideContent:panel,guideClose:close,mainHelp:trigger};
 const doc={getElementById:id=>nodes[id],addEventListener(n,f){listener=f;}};
 init(doc,T);
 const click=target=>listener({target:{closest:()=>target},preventDefault(){}});
 click(trigger);assert.equal(dialog.open,true);assert.equal(focused,'close');assert.match(panel.innerHTML,/How relationships work/);assert.equal(panel.scrollTop,0);
 click(buttons[2]);assert.equal(buttons[2]['aria-pressed'],'true');assert.equal(buttons[3]['aria-pressed'],'false');assert.match(panel.innerHTML,/Understanding a resident/);
 close.onclick();assert.equal(dialog.open,false);assert.equal(focused,'trigger');
});

