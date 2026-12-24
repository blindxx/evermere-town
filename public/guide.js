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
function content(topic,T){
 switch(topic){
 case "welcome":return '<h3>Welcome to Evermere</h3><p>Evermere is a little town with six independent neighbors. They work, rest, meet each other and develop relationships and ambitions. The live town keeps track of elapsed time even while nobody is watching, and catches up when you return.</p><h4>How to explore</h4><ul><li>Select a resident on the map or in the neighbor list to see their current activity and profile.</li><li>Read their relationships and memories to learn about their life.</li><li>Browse the Evening Post to discover stories you missed.</li></ul><h4>The town clock</h4><p>At 1×, five real minutes equal half an hour in town. 3× and 12× advance the whole town faster. Pause and the step button control time for the shared world; preview sandbox controls affect only a disposable local town.</p><p class="guide-note">The map shows visual activity between simulation updates. Small strolls help the town feel alive; the profile shows the resident’s actual simulated location and activity.</p>';
 case "residents":return '<h3>Meet the neighbors</h3><p>Each resident has a role, personality, workplace, favorite place and personal ambition. They choose activities based on their routines, energy, events and social connections.</p><div class="guide-residents">'+T.PEOPLE.map(p=>'<article><span class="guide-portrait" style="background:'+escape(p.color)+'">'+escape(p.icon)+'</span><div><strong>'+escape(p.name)+' · '+escape(p.role)+'</strong><small>'+escape(p.trait)+' · '+escape(T.LOC[p.job].name)+'</small><p>'+escape(p.bio)+'</p><p class="guide-goal">Ambition: '+escape(p.goal)+'</p></div></article>').join("")+'</div>';
 case "wellbeing":return '<h3>Understanding a resident</h3><h4>Mood</h4><p>Mood reflects their current emotional state. Pleasant moments can lift it; disagreements can lower it.</p><div class="guide-scale">'+bands(n=>T.mood({mood:n}),0,100).reverse().map(b=>'<div><strong>'+escape(b.label)+'</strong><span>'+rangeText(b)+'</span></div>').join("")+'</div><h4>Energy</h4><p>Energy decreases while residents are out and rises when they rest at home. Low energy makes them more likely to return home.</p><h4>Personal ambition</h4><p>Progress grows as a resident works toward their own goal. Reaching 100% earns an achievement, creates a milestone story and begins another chapter of that ambition.</p><h4>Personal memories</h4><p>Memories record meaningful encounters, milestones and experiences from that resident’s perspective. Recent memories are retained even when you leave the town.</p>';
 case "relationships":return '<h3>How relationships work</h3><p>Every pair of residents has a shared relationship score from −100 to +100. Positive moments can strengthen it; disagreements can weaken it. Their personalities, existing relationship and moods influence how encounters unfold. Relationship scores also drift slightly toward neutral each town day.</p><div class="guide-scale guide-relationships">'+bands(T.relation,-100,100).reverse().map(b=>'<div><strong>'+escape(b.label)+'</strong><span>'+rangeText(b)+'</span><p>'+escape(relationDescriptions[b.label]||"Their connection changes through encounters.")+'</p></div>').join("")+'</div><p class="guide-note">Look at personal memories and the newspaper to understand recorded moments behind changing relationships. Not every conversation becomes a headline.</p>';
 case "town":return '<h3>Events and town traditions</h3><h4>Small interventions</h4><p>You can introduce one normal event per town day. Events shape residents’ activities, but their reactions are their own. Events can also occur naturally.</p><div class="guide-events">'+T.EVENTS.map(e=>'<div><strong>'+escape(e.icon)+' '+escape(e.name)+'</strong><p>'+escape(e.desc)+'</p></div>').join("")+'</div><h4>Traditions</h4><p>When friends share memorable moments, a recurring gathering may take root. A tradition has a place, time, repeat interval, founders and gathering count. Check back to see whether neighbors continue it.</p><h4>Seasons and weather</h4><p>Seasons follow the town calendar. Weather can change daily or during events, influencing what residents choose to do.</p>';
 case "newspaper":return '<h3>The Evermere Evening Post</h3><p>The newspaper records significant town moments, from friendships and disagreements to discoveries, traditions and personal achievements.</p><ul><li>The newest available day is shown first. Choose Earlier or Later to revisit recorded days.</li><li>Read the headline and expand the rest of the day’s stories.</li><li>Compare newspaper events with a resident’s memories to discover how their life is unfolding.</li></ul><p class="guide-note">The town retains up to 600 recent stories and 35 memories per resident. Older records may eventually roll off.</p>';
 default:return content("welcome",T);
 }
}
function init(doc,T){
 const dialog=doc.getElementById("townGuide"),nav=doc.getElementById("guideNav"),panel=doc.getElementById("guideContent"),close=doc.getElementById("guideClose");
 if(!dialog||!nav||!panel||!close)return;
 let opener=null;
 nav.innerHTML=TOPICS.map(([id,label])=>'<button type="button" data-guide-nav="'+id+'" aria-pressed="false">'+label+'</button>').join("");
 function select(topic){if(!TOPICS.some(([id])=>id===topic))topic="welcome";panel.innerHTML=content(topic,T);panel.scrollTop=0;nav.querySelectorAll("[data-guide-nav]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.guideNav===topic)));}
 function open(topic,trigger){if(!dialog.open){opener=trigger;select(topic);dialog.showModal();close.focus();}else select(topic);}
 close.onclick=()=>dialog.close();
 dialog.addEventListener("close",()=>{const target=opener?.isConnected?opener:doc.getElementById("mainHelp");target?.focus?.();opener=null;});
 doc.addEventListener("click",event=>{
  const target=event.target?.closest?.("[data-guide-topic],[data-guide-nav]");
  if(!target)return;
  event.preventDefault();
  if(target.dataset.guideTopic)open(target.dataset.guideTopic,target);else select(target.dataset.guideNav);
 });
 return {open,select};
}
const api={TOPICS,bands,content,init};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
root.TownGuide=api;
if(typeof document!=="undefined")init(document,root.Town);
})(globalThis);
