(function(root){
"use strict";
const TOPICS=[
 ["welcome","Getting started"],["residents","Residents & roles"],["wellbeing","Mood & ambitions"],
 ["relationships","Relationships"],["town","Events & traditions"],["newspaper","The newspaper"]
];
const escape=text=>String(text).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function bands(label,min,max){
 const result=[];
 for(let n=min;n<=max;n++){const value=label(n),last=result.at(-1);if(last&&last.label===value)last.max=n;else result.push({label:value,min:n,max:n});}
 return result;
}
function rangeText(b){return b.min===b.max?String(b.min):b.min+" to "+b.max;}
const relationDescriptions={
 "Rivals":"Relations are strained; awkward encounters and disagreements are more likely.",
 "Tense":"They have some friction. Positive encounters may repair the relationship.",
 "Acquainted":"They know one another, but the bond is still uncertain.",
 "Warm":"They are becoming comfortable with each other.",
 "Friends":"Friendship makes seeking each other out more likely.",
 "Dear friends":"A strong bond, built through repeated positive encounters."
};
const STATUS={
 "Delighted":["😃","great"],"Content":["🙂","good"],"Quiet":["😐","neutral"],"Uneasy":["😟","uneasy"],"Grumpy":["😠","low"],
 "Dear friends":["♥","great"],"Friends":["♡","good"],"Warm":["✧","good"],"Acquainted":["—","neutral"],"Tense":["∿","uneasy"],"Rivals":["⚡","low"],
 "Energized":["⚡","great"],"Steady":["●","good"],"Tired":["☾","uneasy"],"Needs rest":["!","low"]
};
function chip(label){const [icon,tone]=STATUS[label]||["","neutral"];return '<span class="status-chip tone-'+tone+'"><span aria-hidden="true">'+icon+'</span> '+escape(label)+'</span>';}
function track(value,label,min=0,max=100){
 const n=Math.max(min,Math.min(max,Number(value))),pos=(n-min)/(max-min)*100,zero=min<0?(-min)/(max-min)*100:0;
 const tone=STATUS[label]?.[1]||"neutral",score=(min<0&&n>0?"+":"")+Math.round(n);
 return '<div class="status-track tone-'+tone+(min<0?' bipolar':'')+'" role="meter" aria-label="'+escape(label)+'" aria-valuemin="'+min+'" aria-valuemax="'+max+'" aria-valuenow="'+Math.round(n)+'" title="'+escape(label)+': '+score+'"><i style="left:'+Math.min(pos,zero)+'%;width:'+Math.abs(pos-zero)+'%"></i>'+(min<0?'<span class="track-zero"></span>':'')+'</div>';
}
function energyLabel(value){return value>=75?"Energized":value>=45?"Steady":value>=17?"Tired":"Needs rest";}
function energyChip(value){const n=Math.round(Math.max(0,Math.min(100,value))),label=energyLabel(value);return '<span title="Energy: '+n+'%" aria-label="Energy: '+label+', '+n+'%">'+chip(label)+'</span>';}
function energyTrack(value){return track(value,energyLabel(value)).replace('aria-label="'+energyLabel(value)+'"','aria-label="Energy: '+energyLabel(value)+'"');}
function chapter(resident,person){const completed=resident.accomplished,goal=escape(person.goal);return '<div class="chapter-card"><div class="chapter-top"><span>Chapter '+(completed+1)+'</span><span class="chapter-count">'+completed+' achievement'+(completed===1?'':'s')+'</span></div><strong>'+goal+'</strong><div class="chapter-progress"><span>In progress</span><b>'+Math.round(resident.progress)+'%</b></div>'+track(resident.progress,"Ambition progress")+'<div class="chapter-awards">'+(completed?'<span class="award-mark" aria-hidden="true">&#9733;</span> <span>'+completed+' completed ambition chapter'+(completed===1?'':'s')+'</span>':'<span class="award-mark" aria-hidden="true">&#9734;</span> First achievement awaits')+'</div></div>';}
function traditionStage(count){return count>=10?3:count>=5?2:count>=1?1:0;}
function traditionCard(t,T,formatTime,day,hour,open=true,key=JSON.stringify([t.loc,t.first,t.name])){const stages=["New","Growing","Established","Beloved"],stage=traditionStage(t.gatherings),next=day+(t.every-(day-t.first)%t.every)%t.every;
 const nextDay=next===t.first||(next===day&&(t.last===day||hour>=t.hour+1.5))?next+t.every:next;
 return '<details class="trad-card" data-trad-key="'+escape(key)+'"'+(open?' open':'')+'><summary class="trad-summary"><span class="trad-top"><strong>'+escape(t.name)+'</strong><span class="trad-stage">'+stages[stage]+'</span></span><small>'+escape(T.LOC[t.loc].name)+' &middot; Every '+t.every+' days at '+formatTime(t.hour)+'</small><small class="trad-next">Next gathering: Day '+nextDay+'</small></summary><div class="trad-stats"><div><small>Founded</small><b>Day '+t.first+'</b></div><div><small>Gatherings</small><b>'+t.gatherings+'</b></div><div><small>Next gathering</small><b>Day '+nextDay+'</b></div></div><div class="trad-steps" aria-label="Tradition stage: '+stages[stage]+'">'+stages.map((x,i)=>'<span class="'+(i<=stage?'reached':'')+'">'+x+'</span>').join('')+'</div><small>Founders: '+t.founders.map(i=>escape(T.PEOPLE[i].name)).join(' &amp; ')+'</small></details>';
}
const HELP={welcome:"Learn how Evermere works.",residents:"Learn about each resident and their role.",wellbeing:"Mood, energy, and ambition explained.",relationships:"How encounters shape relationships.",town:"How interventions and traditions work.",newspaper:"Find and read past town stories."};
const TIPS={"What mood means":"Mood describes how the resident currently feels.","What energy means":"Energy falls during activities and recovers at home.","How ambition chapters and achievements work":"Complete an ambition to earn an achievement and begin the next chapter.","What relationship scores mean":"Open What changed? for recent encounters, time apart and midnight drift."};
function help(topic,label){return '<button type="button" class="info-button" data-guide-topic="'+topic+'" aria-label="'+escape(label)+'" title="'+escape(TIPS[label]||HELP[topic]||label)+'">i</button>';}
function content(topic,T){
 switch(topic){
 case "welcome":return '<h3>Welcome to Evermere</h3><p>Six neighbors live their own lives. Watch them work, make friends and chase ambitions. The live town catches up when you return.</p><h4>Explore the town</h4><ul><li>Select a resident to follow them. Select their card again to collapse the profile; choose another to switch.</li><li>On phones, switch between Town, Residents, Events, News and Guide. Residents, Events and News keep the map, clock and event notice in view.</li><li>On desktop, residents sit beside the full town map, sized to fit the first screen; scroll inside their panel to read profiles without moving the page. Events sit directly below the map. Scroll down for the full-width Evening Post. The smaller live map includes shortcuts to jump between sections. Use Hide or Show to collapse a section. Read the Evening Post for stories you missed.</li></ul><h4>The town clock</h4><p>At 1x, five real minutes equal half an hour in town. Owner access allows pause, 3x, 12x or step to control the shared clock. Sandbox controls affect only your local test town, saved in this browser. Reopen the same branch preview URL in the same browser to catch up unless paused. New pushes to that URL keep your save. In sandbox developer tools, Jump to next encounter advances up to one town day and saves the result. Resume the clock and wait for any elapsed-time catch-up to finish first.</p><p class="guide-note">Small strolls are visual; the resident profile shows their actual activity and location.</p>';
 case "residents":return '<h3>Meet the neighbors</h3><p>Each resident has a role, personality and goal. Routines, energy and friendships guide their choices.</p><div class="guide-residents">'+T.PEOPLE.map(p=>'<article><span class="guide-portrait" style="background:'+escape(p.color)+'">'+escape(p.icon)+'</span><div><strong>'+escape(p.name)+' &middot; '+escape(p.role)+'</strong><small>'+escape(p.trait)+' &middot; '+escape(T.LOC[p.job].name)+'</small><p class="guide-goal">Ambition: '+escape(p.goal)+'</p></div></article>').join("")+'</div>';
 case "wellbeing":return '<h3>Understanding a resident</h3><h4>Mood</h4><p>Good moments lift mood; disagreements can lower it.</p><div class="guide-scale">'+bands(n=>T.mood({mood:n}),0,100).reverse().map(b=>'<div>'+chip(b.label)+'<span>'+rangeText(b)+'</span>'+track(Math.round((b.min+b.max)/2),b.label,0,100)+'</div>').join("")+'</div><h4>Energy</h4><p>Activities drain energy; resting at home restores it. The energy meter shows how rested they are:</p><div class="guide-energy">'+["Energized","Steady","Tired","Needs rest"].map(chip).join(" ")+'</div><p>Residents with very low energy head home to rest.</p><h4>Personal ambition</h4><p>Reach 100% to earn an achievement and unlock the next chapter of the same goal.</p><h4>Personal memories</h4><p>See meaningful encounters and milestones from the resident&#39;s perspective.</p>';
 case "relationships":return '<h3>How relationships work</h3><p>Left means tension; right means friendship. Encounters, personality and mood shape each bond, which slowly drifts toward neutral each day.</p><div class="guide-scale guide-relationships">'+bands(T.relation,-100,100).reverse().map(b=>'<div>'+chip(b.label)+'<span>'+rangeText(b)+'</span>'+track(Math.round((b.min+b.max)/2),b.label,-100,100)+'<p>'+escape(relationDescriptions[b.label]||"Their connection changes through encounters.")+'</p></div>').join("")+'</div><p class="guide-note">Open What changed? under a relationship, memory or recent story to see the place, time and effect. Older accounts may have only their original text.</p><p>A disagreement can lead someone to choose a different place during free time for one town day. Giving space leaves the bond alone. Even friends can apologize. A repair may leave some tension.</p><p>A green group count means neighbors are at the same place. Look for … when neighbors chat or share a moment, ! for a disagreement and ♥ for an apology. These appear for eight seconds when both arrive. A smaller symbol with the time marks a meeting you saw until the next half hour or the pair leaves. Small talk leaves mood and relationships unchanged. The sandbox Inspector shows the latest chat. Jump to next encounter skips small talk and looks for a meeting that affects a pair. Strong bonds grow more gradually, and deep rivalries have room to recover.</p>';
 case "town":return '<h3>Events and town traditions</h3><h4>Small interventions</h4><ul><li>On desktop, scroll to Events, then open Small interventions to choose an event. Introduce one event per town day in the live town. In the sandbox, events are unlimited and replace the active event.</li><li>Events also happen naturally. See what is happening beside the desktop map clock, or beneath the map when scrolling or on phones.</li><li>Residents decide how to react. Their memorable moments appear in memories and the newspaper.</li></ul><div class="guide-events">'+T.EVENTS.map(e=>'<div><strong>'+escape(e.icon)+' '+escape(e.name)+'</strong><p>'+escape(e.desc)+'</p></div>').join("")+'</div><h4>Traditions</h4><p>Friends can start recurring gatherings. Open a tradition card for its founders and gathering history. Wide screens show traditions in pairs. Stages reflect gathering counts:</p><ul><li>New: 0</li><li>Growing: 1-4</li><li>Established: 5-9</li><li>Beloved: 10+</li></ul><h4>Seasons and weather</h4><p>Weather and seasons change as time passes, shaping daily life.</p>';
 case "newspaper":return '<h3>The Evermere Evening Post</h3><p>Catch up on friendships, discoveries, disagreements and milestones.</p><ul><li>Use Earlier or Later to browse recorded days. On desktop, scroll inside the newspaper to read longer editions without moving the page.</li><li>Expand other stories to see what happened.</li><li>Compare stories with personal memories.</li></ul><p class="guide-note">The town keeps up to 600 recent stories and 35 memories per resident.</p>';
 default:return content("welcome",T);
 }
}
function init(doc,T){
 const dialog=doc.getElementById("townGuide"),nav=doc.getElementById("guideNav"),panel=doc.getElementById("guideContent"),close=doc.getElementById("guideClose");
 if(!dialog||!nav||!panel||!close)return;
 let opener=null,backdropPress=false;
 doc.querySelectorAll?.("[data-guide-topic]").forEach(b=>{if(!b.title)b.title=({ "About events and interventions":"Introduce an event that influences resident activities.", "About town traditions":"Friendships can lead to recurring gatherings." })[b.getAttribute?.("aria-label")]||HELP[b.dataset.guideTopic]||"";});
 nav.innerHTML=TOPICS.map(([id,label])=>'<button type="button" data-guide-nav="'+id+'" aria-pressed="false">'+label+'</button>').join("");
 function select(topic){if(!TOPICS.some(([id])=>id===topic))topic="welcome";panel.innerHTML=content(topic,T);panel.scrollTop=0;nav.querySelectorAll("[data-guide-nav]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.guideNav===topic)));}
 function open(topic,trigger){if(!dialog.open){backdropPress=false;opener=trigger;select(topic);dialog.showModal();close.focus();}else select(topic);}
 close.onclick=()=>dialog.close();
 // The native backdrop retargets pointer events to the dialog. Only dismiss
 // when the press and click occur outside its actual box, not after a drag.
 function outside(event){
  if(event.target!==dialog)return false;
  const box=dialog.getBoundingClientRect();
  return event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom;
 }
 dialog.addEventListener("pointerdown",event=>{backdropPress=event.button===0&&outside(event);});
 dialog.addEventListener("pointercancel",()=>{backdropPress=false;});
 dialog.addEventListener("click",event=>{
  const dismiss=dialog.open&&backdropPress&&outside(event);
  backdropPress=false;
  if(dismiss){event.preventDefault();dialog.close();}
 });

 dialog.addEventListener("close",()=>{const target=opener?.isConnected?opener:(root.matchMedia?.("(max-width: 780px)").matches?doc.getElementById("mobileGuide"):doc.getElementById("mainHelp"));target?.focus?.();opener=null;backdropPress=false;});
 doc.addEventListener("click",event=>{
  const target=event.target?.closest?.("[data-guide-topic],[data-guide-nav]");
  if(!target)return;
  event.preventDefault();
  if(target.dataset.guideTopic)open(target.dataset.guideTopic,target);else select(target.dataset.guideNav);
 });
 return {open,select};
}
// One shared account for a pair, their memories and the Evening Post.
function account(e,T){
 const [a,b]=e.ids.map(i=>T.PEOPLE[i].name),names=a+" and "+b;
 switch(e.kind){
 case "chat":return T.dialogue(e).map(line=>T.PEOPLE[line.id].name+": “"+line.text+"”").join(" ");
 case "dispute":return names+" argued about "+e.topic+".";
 case "repair":return a+" apologized to "+b+" about "+e.topic+".";
 case "apology":return a+" apologized to "+b+".";
 case "space":return a+" chose "+T.LOC[e.loc].name+" instead of "+T.LOC[e.from].name+" to give "+b+" space after their disagreement about "+e.topic+".";
 case "gathering":return "Gathered for "+e.topic+".";
 case "drift":return "The bond moved toward neutral at midnight.";
 default:return names+" "+e.topic+".";
 }
}
function evidence(s,T,formatTime,rows,key,open=false){
 if(!rows.length)return "";
 const rendered=rows.map(e=>{
  const where=e.loc?" · "+T.LOC[e.loc].name:"";
  const when="Day "+T.day(e)+" · "+formatTime(T.hour(e))+where;
  const changes=e.bonds.filter(([a,b])=>!key||T.pair(a,b)===key).map(([a,b,old,next])=>{
   const who=key?"":T.PEOPLE[a].name+" & "+T.PEOPLE[b].name+" · ";
   const label=old===next?"No change · "+T.relation(next)+" ("+next+")":T.relation(old)+" ("+old+") → "+T.relation(next)+" ("+next+")";
   return '<span class="change-line">'+escape(who+label)+'</span>';
  }).join("");
  const moods=(e.moods||[]).map(([old,next],i)=>old===next?"":T.PEOPLE[e.ids[i]].name+" "+Math.round(old)+" → "+Math.round(next)).filter(Boolean);
  return '<div class="encounter" data-encounter="'+e.id+'"><small>'+escape(when)+'</small>'+escape(account(e,T))+changes+
   (moods.length?'<small>Mood · '+escape(moods.join(" · "))+'</small>':"")+'</div>';
 }).join("");
 return '<details class="evidence" data-evidence="'+(key||rows[0].id)+'"'+(open?" open":"")+'><summary>What changed?</summary>'+rendered+'</details>';
}
function pairHistory(s,T,formatTime,i,j,open){
 const key=T.pair(i,j),all=(s.social||[]).filter(e=>e.bonds.some(([a,b])=>T.pair(a,b)===key)).reverse();
 if(!all.length)return '<small class="no-encounter">No recent record for this pair.</small>';
 // Keep the last personal cause accessible even after several midnights.
 const recent=all.slice(0,3),last=all.find(e=>e.kind!=="drift"&&e.kind!=="space");
 if(last&&!recent.includes(last))recent.push(last);
 for(const e of recent.slice()){
  if(!e.source)continue;
  // Include the intervening choices and changes so the numbers reconcile.
  for(const step of all){
   if(step.id>=e.source&&step.id<e.id&&!recent.includes(step))recent.push(step);
  }
 }
 return evidence(s,T,formatTime,recent.sort((a,b)=>b.id-a.id),key,open);
}
function linkedHistory(s,T,formatTime,item,open=false){
 const row=item.socialId&&s.social?.find(e=>e.id===item.socialId);
 return row?evidence(s,T,formatTime,[row],null,open):"";
}
const api={account,pairHistory,linkedHistory,TOPICS,bands,content,init,chip,track,energyLabel,energyChip,energyTrack,chapter,traditionStage,traditionCard,help};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
root.TownGuide=api;
if(typeof document!=="undefined")init(document,root.Town);
})(globalThis);
