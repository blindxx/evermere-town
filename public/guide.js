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
 "Dear friends":["♥","great"],"Friends":["♡","good"],"Warm":["✧","good"],"Acquainted":["—","neutral"],"Tense":["∿","uneasy"],"Rivals":["⚡","low"]
};
function chip(label){const [icon,tone]=STATUS[label]||["","neutral"];return '<span class="status-chip tone-'+tone+'"><span aria-hidden="true">'+icon+'</span> '+escape(label)+'</span>';}
function track(value,label,min=0,max=100){
 const n=Math.max(min,Math.min(max,Number(value))),pos=(n-min)/(max-min)*100,zero=min<0?(-min)/(max-min)*100:0;
 const tone=STATUS[label]?.[1]||"neutral",score=(min<0&&n>0?"+":"")+Math.round(n);
 return '<div class="status-track tone-'+tone+(min<0?' bipolar':'')+'" role="meter" aria-label="'+escape(label)+'" aria-valuemin="'+min+'" aria-valuemax="'+max+'" aria-valuenow="'+Math.round(n)+'" title="'+escape(label)+': '+score+'"><i style="left:'+Math.min(pos,zero)+'%;width:'+Math.abs(pos-zero)+'%"></i>'+(min<0?'<span class="track-zero"></span>':'')+'</div>';
}
function chapter(resident,person){const completed=resident.accomplished,goal=escape(person.goal);return '<div class="chapter-card"><div class="chapter-top"><span>Chapter '+(completed+1)+'</span><span class="chapter-count">'+completed+' achievement'+(completed===1?'':'s')+'</span></div><strong>'+goal+'</strong><div class="chapter-progress"><span>In progress</span><b>'+Math.round(resident.progress)+'%</b></div>'+track(resident.progress,"Ambition progress")+'<div class="chapter-awards">'+(completed?'<span class="award-mark" aria-hidden="true">&#9733;</span> <span>'+completed+' completed ambition chapter'+(completed===1?'':'s')+'</span>':'<span class="award-mark" aria-hidden="true">&#9734;</span> First achievement awaits')+'</div></div>';}
function traditionStage(count){return count>=10?3:count>=5?2:count>=1?1:0;}
function traditionCard(t,T,formatTime,day,hour){const stages=["New","Growing","Established","Beloved"],stage=traditionStage(t.gatherings),next=day+(t.every-(day-t.first)%t.every)%t.every;
 return '<article class="trad-card"><div class="trad-top"><strong>'+escape(t.name)+'</strong><span class="trad-stage">'+stages[stage]+'</span></div><small>'+escape(T.LOC[t.loc].name)+' &middot; Every '+t.every+' days at '+formatTime(t.hour)+'</small><div class="trad-stats"><div><small>Founded</small><b>Day '+t.first+'</b></div><div><small>Gatherings</small><b>'+t.gatherings+'</b></div><div><small>Next gathering</small><b>Day '+(next===t.first||(next===day&&(t.last===day||hour>=t.hour+1.5))?next+t.every:next)+'</b></div></div><div class="trad-steps" aria-label="Tradition stage: '+stages[stage]+'">'+stages.map((x,i)=>'<span class="'+(i<=stage?'reached':'')+'">'+x+'</span>').join('')+'</div><small>Founders: '+t.founders.map(i=>escape(T.PEOPLE[i].name)).join(' &amp; ')+'</small></article>';
}
const HELP={welcome:"Learn how Evermere works.",residents:"Learn about each resident and their role.",wellbeing:"Mood, energy, and ambition explained.",relationships:"How encounters shape relationships.",town:"How interventions and traditions work.",newspaper:"Find and read past town stories."};
const TIPS={"What mood means":"Mood describes how the resident currently feels.","What energy means":"Energy falls during activities and recovers at home.","How ambition chapters and achievements work":"Complete an ambition to earn an achievement and begin the next chapter.","What relationship scores mean":"Left means tension, right means friendship. Encounters change the bond."};
function help(topic,label){return '<button type="button" class="info-button" data-guide-topic="'+topic+'" aria-label="'+escape(label)+'" title="'+escape(TIPS[label]||HELP[topic]||label)+'">i</button>';}
function content(topic,T){
 switch(topic){
 case "welcome":return '<h3>Welcome to Evermere</h3><p>Evermere is a little town with six independent neighbors. They work, rest, meet each other and develop relationships and ambitions. The live town keeps track of elapsed time even while nobody is watching, and catches up when you return.</p><h4>How to explore</h4><ul><li>Select a resident on the map or in the neighbor list to see their current activity and profile.</li><li>Read their relationships and memories to learn about their life. On a phone, use Town, Residents, Events and News in the bottom navigation; the Guide opens from the same bar. On Town, choose a resident from the quick selector or the map, then open View profile for details. Residents, Events and News keep a smaller live map pinned above the scrolling content; return to Town for the full map and status details.</li><li>Browse the Evening Post to discover stories you missed.</li></ul><h4>The town clock</h4><p>At 1×, five real minutes equal half an hour in town. 3× and 12× advance the whole town faster. Pause and the step button control time for the shared world; preview sandbox controls affect only a disposable local town.</p><p class="guide-note">The map shows visual activity between simulation updates. Small strolls help the town feel alive; the profile shows the resident’s actual simulated location and activity.</p>';
 case "residents":return '<h3>Meet the neighbors</h3><p>Each resident has a role, personality, workplace, favorite place and personal ambition. They choose activities based on their routines, energy, events and social connections.</p><div class="guide-residents">'+T.PEOPLE.map(p=>'<article><span class="guide-portrait" style="background:'+escape(p.color)+'">'+escape(p.icon)+'</span><div><strong>'+escape(p.name)+' · '+escape(p.role)+'</strong><small>'+escape(p.trait)+' · '+escape(T.LOC[p.job].name)+'</small><p>'+escape(p.bio)+'</p><p class="guide-goal">Ambition: '+escape(p.goal)+'</p></div></article>').join("")+'</div>';
 case "wellbeing":return '<h3>Understanding a resident</h3><h4>Mood</h4><p>Mood reflects their current emotional state. Pleasant moments can lift it; disagreements can lower it.</p><div class="guide-scale">'+bands(n=>T.mood({mood:n}),0,100).reverse().map(b=>'<div>'+chip(b.label)+'<span>'+rangeText(b)+'</span>'+track(Math.round((b.min+b.max)/2),b.label,0,100)+'</div>').join("")+'</div><h4>Energy</h4><p>Energy decreases while residents are out and rises when they rest at home. Low energy makes them more likely to return home.</p><h4>Personal ambition</h4><p>Progress grows as a resident works toward their own goal. Reaching 100% earns an achievement, creates a milestone story and begins another chapter of the same ambition. The chapter card shows the real completed count and current progress; unique goals and named achievements are not yet a separate system.</p><h4>Personal memories</h4><p>Memories record meaningful encounters, milestones and experiences from that resident’s perspective. Recent memories are retained even when you leave the town.</p>';
 case "relationships":return '<h3>How relationships work</h3><p>The meter extends left for strained relationships and right for positive ones. Hover over it for the exact score. Every pair of residents has a shared relationship score from −100 to +100. Positive moments can strengthen it; disagreements can weaken it. Their personalities, existing relationship and moods influence how encounters unfold. Relationship scores also drift slightly toward neutral each town day.</p><div class="guide-scale guide-relationships">'+bands(T.relation,-100,100).reverse().map(b=>'<div>'+chip(b.label)+'<span>'+rangeText(b)+'</span>'+track(Math.round((b.min+b.max)/2),b.label,-100,100)+'<p>'+escape(relationDescriptions[b.label]||"Their connection changes through encounters.")+'</p></div>').join("")+'</div><p class="guide-note">Look at personal memories and the newspaper to understand recorded moments behind changing relationships. Not every conversation becomes a headline.</p>';
 case "town":return '<h3>Events and town traditions</h3><h4>Small interventions</h4><p>In the live town, you can introduce one normal event per town day. In the sandbox, interventions are unlimited; a new event replaces the currently active event. The event banner beneath the map sits above the followed resident label. It briefly highlights a newly observed active event when the status strip is visible, without replaying the highlight on return from another tab, and stays available until the event ends, whether it arose naturally or was introduced. Resident encounters and milestones are recorded separately in memories and the newspaper. Events shape residents’ activities, but their reactions are their own. Events can also occur naturally.</p><div class="guide-events">'+T.EVENTS.map(e=>'<div><strong>'+escape(e.icon)+' '+escape(e.name)+'</strong><p>'+escape(e.desc)+'</p></div>').join("")+'</div><h4>Traditions</h4><p>When friends share memorable moments, a recurring gathering may take root. A tradition has a place, time, repeat interval, founders and gathering count. Check back to see whether neighbors continue it. The visual stages are based only on recorded gatherings: New (0), Growing (1-4), Established (5-9), Beloved (10 or more). These labels do not change the simulation.</p><h4>Seasons and weather</h4><p>Seasons follow the town calendar. Weather can change daily or during events, influencing what residents choose to do.</p>';
 case "newspaper":return '<h3>The Evermere Evening Post</h3><p>The newspaper records significant town moments, from friendships and disagreements to discoveries, traditions and personal achievements.</p><ul><li>The newest available day is shown first. Choose Earlier or Later to revisit recorded days.</li><li>Read the headline and expand the rest of the day’s stories.</li><li>Compare newspaper events with a resident’s memories to discover how their life is unfolding.</li></ul><p class="guide-note">The town retains up to 600 recent stories and 35 memories per resident. Older records may eventually roll off.</p>';
 default:return content("welcome",T);
 }
}
function init(doc,T){
 const dialog=doc.getElementById("townGuide"),nav=doc.getElementById("guideNav"),panel=doc.getElementById("guideContent"),close=doc.getElementById("guideClose");
 if(!dialog||!nav||!panel||!close)return;
 let opener=null;
 doc.querySelectorAll?.("[data-guide-topic]").forEach(b=>{if(!b.title)b.title=({ "About events and interventions":"Introduce an event that influences resident activities.", "About town traditions":"Friendships can lead to recurring gatherings." })[b.getAttribute?.("aria-label")]||HELP[b.dataset.guideTopic]||"";});
 nav.innerHTML=TOPICS.map(([id,label])=>'<button type="button" data-guide-nav="'+id+'" aria-pressed="false">'+label+'</button>').join("");
 function select(topic){if(!TOPICS.some(([id])=>id===topic))topic="welcome";panel.innerHTML=content(topic,T);panel.scrollTop=0;nav.querySelectorAll("[data-guide-nav]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.guideNav===topic)));}
 function open(topic,trigger){if(!dialog.open){opener=trigger;select(topic);dialog.showModal();close.focus();}else select(topic);}
 close.onclick=()=>dialog.close();
 dialog.addEventListener("close",()=>{const target=opener?.isConnected?opener:(root.matchMedia?.("(max-width: 780px)").matches?doc.getElementById("mobileGuide"):doc.getElementById("mainHelp"));target?.focus?.();opener=null;});
 doc.addEventListener("click",event=>{
  const target=event.target?.closest?.("[data-guide-topic],[data-guide-nav]");
  if(!target)return;
  event.preventDefault();
  if(target.dataset.guideTopic)open(target.dataset.guideTopic,target);else select(target.dataset.guideNav);
 });
 return {open,select};
}
const api={TOPICS,bands,content,init,chip,track,chapter,traditionStage,traditionCard,help};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
root.TownGuide=api;
if(typeof document!=="undefined")init(document,root.Town);
})(globalThis);
