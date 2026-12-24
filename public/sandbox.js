(function(root){
"use strict";
const BASE_MS=300000;
function advanceClock(town,now){
 if(town.paused)return false;
 const interval=BASE_MS/town.speed,n=Math.min(1440,Math.max(0,Math.floor((now-town.lastReal)/interval)));
 for(let i=0;i<n;i++)root.Town.tick(town);
 town.lastReal+=n*interval;
 return n>0;
}
function apply(town,action,now){
 const T=root.Town;
 advanceClock(town,now);
 switch(action.type){
 case "reset":if(action.confirm!==true)throw Error("Confirmation required.");town=T.fresh();town.lastReal=now;break;
 case "speed":if(![1,3,12].includes(action.speed))throw Error("Invalid speed.");if(!town.paused){const fraction=Math.max(0,Math.min(.999,(now-town.lastReal)/(BASE_MS/town.speed)));town.lastReal=now-fraction*(BASE_MS/action.speed);}town.speed=action.speed;break;
 case "pause":if(typeof action.paused!=="boolean")throw Error("Invalid pause state.");if(town.paused!==action.paused){town.paused=action.paused;town.lastReal=now;}break;
 case "step":T.tick(town);break;
 case "advance":if(![2,12,48].includes(action.ticks))throw Error("Invalid time jump.");for(let i=0;i<action.ticks;i++)T.tick(town);break;
 case "time":if(![6,12,18,22].includes(action.hour))throw Error("Invalid hour.");{const n=(action.hour*2-town.tick%48+48)%48;for(let i=0;i<n;i++)T.tick(town);}break;
 case "weather":if(!["Clear","Rain","Mist","Cloudy"].includes(action.weather))throw Error("Invalid weather.");town.weather=action.weather;break;
 case "move":if(!Number.isInteger(action.person)||!town.people[action.person]||!Object.hasOwn(T.LOC,action.loc))throw Error("Invalid resident or location.");town.people[action.person].loc=action.loc;town.people[action.person].activity="exploring "+T.LOC[action.loc].name;break;
 case "gather":for(const person of town.people){person.loc="square";person.activity="gathering in the square";}break;
 case "event":case "forceEvent":if(!T.EVENTS.some(e=>e.id===action.event))throw Error("Unknown event.");if(action.type==="forceEvent")town.lastEvent=0;if(!T.introduce(town,action.event))throw Error("Only one normal event is allowed per town day.");break;
 default:throw Error("Unknown sandbox action.");
 }
 return town;
}
const api={advanceClock,apply};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
root.TownSandbox=api;
})(globalThis);
