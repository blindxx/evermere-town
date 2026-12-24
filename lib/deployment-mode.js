"use strict";
const fs=require("node:fs"),path=require("node:path");
// Only Vercel's production environment can access live town data.
// Preview, development, custom and missing env values fail closed.
function isLive(env){return env.VERCEL_ENV==="production";}
function clientConfig(env){return "globalThis.EVERMERE_LIVE = "+JSON.stringify(isLive(env))+";\n";}
if(require.main===module){
 fs.writeFileSync(path.join(__dirname,"../public/deployment-mode.js"),clientConfig(process.env));
 console.log("Evermere deployment mode: "+(isLive(process.env)?"live":"sandbox"));
}
module.exports={isLive,clientConfig};
