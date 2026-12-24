const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {isLive,clientConfig,sandboxScope}=require('../lib/deployment-mode');
const {createHandler}=require('../lib/cloud-town');
test('only production builds expose live mode; all other modes are sandbox',()=>{
 for(const [env,live] of [[{VERCEL_ENV:'production'},true],[{VERCEL_ENV:'preview'},false],[{VERCEL_ENV:'development'},false],[{VERCEL_ENV:'staging'},false],[{},false]]){
  assert.equal(isLive(env),live);const box={};vm.runInNewContext(clientConfig(env),box);assert.equal(box.EVERMERE_LIVE,live);
 }
});
test('non-production live API is blocked before authentication or Redis access',async()=>{
 for(const env of [{VERCEL_ENV:'preview'},{VERCEL_ENV:'development'},{VERCEL_ENV:'staging'},{}]){
  for(const method of ['GET','POST']){
   let reads=0,status,body;const handler=createHandler({env:{...env,TOWN_ACCESS_KEY:'correct-test-key'},dbFactory:()=>{reads++;throw Error('must never access Redis');}});
   const res={setHeader(){},status(n){status=n;return this;},json(data){body=data;return this;}};
   await handler({method,headers:{authorization:'Bearer correct-test-key'},body:{type:'reset',id:'test-request',confirm:true}},res);
   assert.equal(status,403);assert.match(body.error,/disabled outside production/);assert.equal(reads,0);
  }
 }
});

test('preview scope follows Git branch rather than commit; production sandbox and deployment fallback are separate',()=>{
 const env={VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"phase-3/town-guide",VERCEL_URL:"deployment-one.vercel.app",VERCEL_GIT_COMMIT_SHA:"one"};
 const next={...env,VERCEL_URL:"deployment-two.vercel.app",VERCEL_GIT_COMMIT_SHA:"two"};
 assert.equal(sandboxScope(env),sandboxScope(next));
 assert.notEqual(sandboxScope(env),sandboxScope({...env,VERCEL_GIT_COMMIT_REF:"phase-3b/events"}));
 assert.notEqual(sandboxScope(env),sandboxScope({...env,VERCEL_ENV:"production"}));
 assert.equal(sandboxScope({VERCEL_ENV:"preview",VERCEL_URL:"fallback.vercel.app"}),"preview-deployment:fallback.vercel.app");
 assert.equal(sandboxScope({VERCEL_ENV:"preview"}),null);
 const box={};vm.runInNewContext(clientConfig(env),box);assert.equal(box.EVERMERE_SANDBOX_SCOPE,"preview:phase-3/town-guide");
});
