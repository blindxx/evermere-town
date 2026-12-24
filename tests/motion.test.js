const test=require('node:test'),assert=require('node:assert/strict');
require('../public/engine');
const {LOC,fresh}=globalThis.Town;
const {ROADS,route,create,advance}=require('../public/motion');
const at=(loc)=>[LOC[loc].x,LOC[loc].y];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function onRoad(p){return ROADS.some(({points})=>points.slice(1).some((b,i)=>{const a=points[i];return Math.abs(dist(a,p)+dist(p,b)-dist(a,b))<.001;}));}
test('every location has a connected road route to every other location',()=>{
 for(const a of Object.keys(LOC))for(const b of Object.keys(LOC)){
  if(a===b)continue;const points=route(at(a),at(b));assert.deepEqual(points.at(-1),at(b));
  assert.ok(points.every(onRoad),a+' to '+b);
  const segments=[at(a),...points];for(let i=1;i<segments.length;i++){const [x,y]=segments[i-1], [u,v]=segments[i];assert.ok(onRoad([(x+u)/2,(y+v)/2]),'segment left the road');}
 }
});
test('a destination change advances progressively rather than jumping, and arrives',()=>{
 const town=fresh(),p=create(town.people,LOC);town.people[0].loc='river';const before=[p[0].x,p[0].y];
 advance(p,town.people,LOC,100,1,false);assert.ok(dist(before,[p[0].x,p[0].y])<=2.301);assert.equal(p[0].arrived,false);assert.equal(p[0].moving,true);
 for(let i=0;i<1000&&!p[0].arrived;i++)advance(p,town.people,LOC,100,1,false);
 assert.equal(p[0].arrived,true);assert.deepEqual([p[0].x,p[0].y],at('river'));
});
test('destination changes mid-walk reroute without teleporting',()=>{
 const town=fresh(),p=create(town.people,LOC);town.people[0].loc='river';
 for(let i=0;i<40;i++)advance(p,town.people,LOC,100,1,false);const before=[p[0].x,p[0].y];town.people[0].loc='inn';
 advance(p,town.people,LOC,100,1,false);assert.ok(dist(before,[p[0].x,p[0].y])<=2.301);
 for(let i=0;i<1000&&!p[0].arrived;i++)advance(p,town.people,LOC,100,1,false);
 assert.deepEqual([p[0].x,p[0].y],at('inn'));
});
test('local activity is visible without changing authoritative state or requiring new ticks',()=>{
 const town=fresh(),p=create(town.people,LOC),snapshot=JSON.stringify(town),before=[p[0].x,p[0].y];
 for(let i=0;i<100;i++)advance(p,town.people,LOC,100,1,false);
 assert.notDeepEqual([p[0].x,p[0].y],before);assert.equal(JSON.stringify(town),snapshot);assert.ok(dist([p[0].x,p[0].y],at(town.people[0].loc))<=13);
});
test('pause freezes movement and reduced motion uses stable destination positions',()=>{
 const town=fresh(),p=create(town.people,LOC);town.people[0].loc='river';advance(p,town.people,LOC,100,1,false);const before=JSON.stringify(p);
 advance(p,town.people,LOC,100,1,true);assert.equal(JSON.stringify(p),before);
 advance(p,town.people,LOC,100,1,false,true);const reduced=JSON.stringify(p);advance(p,town.people,LOC,100,1,false,true);
 assert.equal(JSON.stringify(p),reduced);assert.equal(p[0].moving,false);assert.ok(dist([p[0].x,p[0].y],at('river'))<=13);
});
