const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const source = fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const featureCode = source.slice(source.indexOf("function soundFeatures"),source.indexOf("function analyseSignal"));
const empty = source.slice(source.indexOf("function emptyAcoustic"),source.indexOf("function selectSource"));
const {soundFeatures,emptyAcoustic}=new Function("const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;"+featureCode+empty+";return {soundFeatures,emptyAcoustic};")();
function run(hz,amp){
 const wave=Float32Array.from({length:2048},(_,i)=>amp*Math.sin(i*2*Math.PI*hz/48000)),spec=new Uint8Array(1024);
 spec[Math.round(hz/48000*2048)]=235;
 const prior=new Float32Array(1024),state=emptyAcoustic(); let result;
 for(let i=0;i<35;i++)result=soundFeatures(wave,spec,prior,48000,1/60,state,.82);
 return {result,state};
}
test("Distingue frequências, forte/fraco e um ataque sustentado",()=>{
 const lo=run(120,.24),hi=run(6500,.24),soft=run(120,.01);
 assert(lo.result.low>.96&&hi.result.high>.96);
 assert(lo.result.level>soft.result.level+.3);
 assert.equal(lo.state.attackId,1);
});
test("A matéria reage, assenta e conserva um pequeno vestígio",()=>{
 const ctx={document:{createElement:()=>({getContext:()=>null,addEventListener(){}})}};
 vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(path.join(__dirname,"../sonic-matter.js"),"utf8")+";globalThis.Field=SonicMatter",ctx);
 const bass=new ctx.Field(1440,960),treble=new ctx.Field(1440,960),origin={x:720,y:480},second={x:900,y:480};
 const sig={level:.85,low:1,mid:0,high:0,pulse:.9,attack:.9,id:1,quiet:false,response:.9};
 for(let i=0;i<16;i++){bass.update(.033,sig,origin,second);treble.update(.033,{...sig,low:0,high:1},origin,second)}
 const peak=bass.maxMotion;assert(peak>25&&peak>treble.maxMotion+4);
 for(let i=0;i<90;i++)bass.update(.033,{...sig,level:0,pulse:0,quiet:true},origin,second);
 assert(bass.maxMotion<peak/2&&bass.maxMotion>.1);
});
