"use strict";
const fs=require("node:fs"),path=require("node:path");
// Only Vercel's production environment can access live town data.
// Preview, development, custom and missing env values fail closed.
function isLive(env){return env.VERCEL_ENV==="production";}
function sandboxScope(env){
 if(isLive(env))return "production-sandbox";
 if(env.VERCEL_ENV==="preview"){
  if(env.VERCEL_GIT_COMMIT_REF)return "preview:"+env.VERCEL_GIT_COMMIT_REF;
  // Without branch metadata, isolate by deployment instead of sharing a save between phases.
  return env.VERCEL_URL?"preview-deployment:"+env.VERCEL_URL:null;
 }
 return "local:"+(env.VERCEL_ENV||"development");
}
function clientConfig(env){return "globalThis.EVERMERE_LIVE = "+JSON.stringify(isLive(env))+";\n"+"globalThis.EVERMERE_SANDBOX_SCOPE = "+JSON.stringify(sandboxScope(env))+";\n";}
if(require.main===module){
 fs.writeFileSync(path.join(__dirname,"../public/deployment-mode.js"),clientConfig(process.env));
 console.log("Evermere deployment mode: "+(isLive(process.env)?"live":"sandbox"));
 if(!isLive(process.env))console.log("Evermere sandbox scope: "+(sandboxScope(process.env)||"memory only"));
}
module.exports={isLive,clientConfig,sandboxScope};
