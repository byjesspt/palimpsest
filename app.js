"use strict";
const W=1440,H=960,GW=96,GH=64,N=GW*GH;
const $=id=>document.getElementById(id);
const canvas=$("canvas"),ctx=canvas.getContext("2d",{alpha:false});
const grid=new Float32Array(N),fx=new Float32Array(N),fy=new Float32Array(N);
const paper=document.createElement("canvas");paper.width=W;paper.height=H;
const pctx=paper.getContext("2d",{alpha:false});
const mapCanvas=document.createElement("canvas");mapCanvas.width=GW;mapCanvas.height=GH;const mapCtx=mapCanvas.getContext("2d",{willReadFrequently:true});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.floor(Math.random()*a.length)];
const hypot=Math.hypot; const TAU=Math.PI*2;
let archive=[],lost=0,t=0,last=performance.now(),running=true,view="art",mode="auto",dirty=true;
let pointer=null,redMoment=0,recording=null,recParts=[],recTime=0,toastTimer=0,statsAt=-1,phase=0;
const config={retention:.76,mutation:.34,density:.52,red:.27,reactivity:.90};
let sourceMode="auto", audioContext=null, analyser=null, audioSource=null, mutedGain=null, micStream=null, fileSource=null, audioURL=null, audioGeneration=0;
let timeSamples=null,byteTime=null,freqSamples=null,prevFreq=null, acoustic=emptyAcoustic(),audioLastEvent=-Infinity,audioLastText=0,audioRxCount=0,audioPulse=0,lastSignalAt=0,audioStartAt=0,audioPoint=null;
const audioPlayer=$("audioPlayer"),soundbar=document.querySelector(".soundbar");
const sourceButtons={auto:$("autonomous"),mic:$("mic"),file:$("audioFileButton")};
function emptyAcoustic(){return {level:0,rms:0,floor:.00025,lastRms:0,sustain:0,quiet:true,centroid:0,low:0,mid:0,high:0,flux:0,lastPeak:-99,attack:0,attackId:0,clock:0,db:-90}}
function selectSource(source){sourceMode=source;Object.entries(sourceButtons).forEach(([name,button])=>{button.classList.toggle("selected-source",name===source);button.setAttribute("aria-pressed",String(name===source));button.dataset.live=String(source!=="auto"&&name===source)});soundbar.classList.toggle("live",source!=="auto");soundbar.classList.remove("issue","signal");$("copySite").hidden=true;$("resumeAudio").hidden=true;$("sourceStatus").textContent=source==="mic"?"Microfone ativo":source==="file"?"Ficheiro selecionado":"Modo autónomo";$("audioHelp").textContent=source==="mic"?"Fala ou bate palmas para testar. O som é analisado localmente, sem gravação.":source==="file"?"O som do ficheiro orienta a pintura em tempo real.":"Seleciona Microfone ou Ficheiro áudio para reagir ao som."}
function setMeter(v,db){v=clamp(v,0,1);$("meterFill").style.width=Math.round(v*100)+"%";$("meter").setAttribute("aria-valuenow",Math.round(v*100));$("signalReadout").textContent=(Number.isFinite(db)?Math.max(-90,Math.round(db))+" dB":"— dB")+" · "+Math.floor(audioRxCount)+" s de reação"}
function audioIssue(title,detail){$("sourceStatus").textContent=title;$("audioHelp").textContent=detail;soundbar.classList.add("issue");$("copySite").hidden=false;showToast(detail)}
function releaseAudio(){if(audioSource)try{audioSource.disconnect()}catch(e){};if(analyser)try{analyser.disconnect()}catch(e){};if(mutedGain)try{mutedGain.disconnect()}catch(e){};if(micStream){micStream.getTracks().forEach(x=>x.stop());micStream=null}audioSource=null;analyser=null;mutedGain=null;audioPlayer.pause();audioPlayer.removeAttribute("src");audioPlayer.hidden=true;audioPlayer.load();if(audioURL){URL.revokeObjectURL(audioURL);audioURL=null}timeSamples=byteTime=freqSamples=prevFreq=null;acoustic=emptyAcoustic();audioLastEvent=-Infinity;audioPulse=0;audioRxCount=0;audioPoint=null;setMeter(0,NaN)}
function stopSound(){++audioGeneration;releaseAudio();selectSource("auto");eventText("Modo autónomo — a obra segue a sua própria memória.")}
async function ctxReady(){if(!audioContext||audioContext.state==="closed"){let C=window.AudioContext||window.webkitAudioContext;if(!C)throw new Error("AudioContext unavailable");audioContext=new C();fileSource=null;audioContext.addEventListener("statechange",()=>{if(sourceMode!=="auto"&&audioContext.state!=="running"){$("resumeAudio").hidden=false;$("sourceStatus").textContent="Áudio suspenso"}else $("resumeAudio").hidden=true})}if(audioContext.state!=="running"){let pending=audioContext.resume().catch(()=>{});await Promise.race([pending,new Promise(resolve=>setTimeout(resolve,1500))])}return audioContext}
function connectAnalysis(node,audible){
  analyser=audioContext.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.22;analyser.minDecibels=-100;analyser.maxDecibels=-20;
  audioSource=node;node.connect(analyser);
  if(audible)analyser.connect(audioContext.destination);
  else {mutedGain=audioContext.createGain();mutedGain.gain.value=0;analyser.connect(mutedGain);mutedGain.connect(audioContext.destination)}
  timeSamples=new Float32Array(analyser.fftSize);byteTime=new Uint8Array(analyser.fftSize);freqSamples=new Uint8Array(analyser.frequencyBinCount);prevFreq=new Float32Array(analyser.frequencyBinCount);
  acoustic=emptyAcoustic();audioStartAt=performance.now();lastSignalAt=audioStartAt;audioLastEvent=-Infinity;
}
function micError(e){const name=e?.name||"erro desconhecido";if(name==="NotAllowedError"||name==="PermissionDeniedError"||name==="SecurityError")return "A permissão foi bloqueada. Abre o endereço no Chrome/Safari e permite o microfone nas permissões do site.";if(name==="NotFoundError")return "Não foi encontrado um microfone. Liga um microfone ou experimenta um ficheiro áudio.";if(name==="NotReadableError"||name==="TrackStartError")return "O microfone está indisponível ou em utilização por outra aplicação. Fecha-a e tenta novamente.";return "Erro "+name+". Experimenta abrir o endereço diretamente no Chrome/Safari; podes também usar um ficheiro áudio."}
async function startMicrophone(){
 if(sourceMode==="mic"){stopSound();return}
 if(document.permissionsPolicy?.allowsFeature&& !document.permissionsPolicy.allowsFeature("microphone")){audioIssue("Microfone bloqueado","O navegador integrado não permite acesso ao microfone. Copia o endereço e abre-o diretamente no Chrome/Safari.");return}
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){audioIssue("Microfone não disponível","Este navegador não permite aceder ao microfone. Copia o endereço e abre-o diretamente no Chrome/Safari, depois autoriza o acesso.");return}
 const gen=++audioGeneration;releaseAudio();selectSource("auto");$("sourceStatus").textContent="A pedir permissão…";$("audioHelp").textContent="Confirma o pedido de acesso ao microfone no navegador.";
 try{
   // A captura simples é mais compatível com Android e WebViews. O gesto inicia o contexto.
   const contextPromise=ctxReady().catch(()=>null);
   // Pedir acesso enquanto ainda estamos no gesto do utilizador, sem aguardar o contexto.
   let stream;
   try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:{ideal:false},noiseSuppression:{ideal:false},autoGainControl:{ideal:true}},video:false})}catch(e){if(e.name==="OverconstrainedError"||e.name==="TypeError")stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});else throw e}
   if(gen!==audioGeneration){stream.getTracks().forEach(x=>x.stop());return}
   if(!await contextPromise){stream.getTracks().forEach(x=>x.stop());throw new Error("AudioContext unavailable")}
   if(gen!==audioGeneration){stream.getTracks().forEach(x=>x.stop());return}
   micStream=stream;connectAnalysis(audioContext.createMediaStreamSource(stream),false);selectSource("mic");if(!running)toggle(true);
   // Um diálogo de permissão pode suspender o contexto em alguns navegadores.
   if(audioContext.state!=="running"){audioContext.resume().catch(()=>{});$("resumeAudio").hidden=false}
   stream.getAudioTracks().forEach(track=>{track.addEventListener("ended",()=>{if(sourceMode==="mic"){stopSound();audioIssue("Microfone desligado","A entrada do microfone terminou. Ativa-a novamente.")}});track.addEventListener("mute",()=>{if(sourceMode==="mic")$("audioHelp").textContent="O microfone está temporariamente sem sinal. Verifica as permissões e a entrada de áudio."})});
   eventText("Microfone ativo. A tela escuta o espaço.");showToast("Microfone ativo — análise local, sem gravar áudio.");
 }catch(e){if(gen!==audioGeneration)return;releaseAudio();selectSource("auto");audioIssue("Microfone bloqueado",micError(e)+" ("+(e.name||"erro")+")")}
}
async function startFile(file){
 if(!file)return;const gen=++audioGeneration;releaseAudio();selectSource("auto");$("sourceStatus").textContent="A carregar áudio…";
 try{await ctxReady();if(gen!==audioGeneration)return;if(!fileSource)fileSource=audioContext.createMediaElementSource(audioPlayer);audioURL=URL.createObjectURL(file);audioPlayer.src=audioURL;audioPlayer.hidden=false;connectAnalysis(fileSource,true);selectSource("file");if(!running)toggle(true);eventText("O ficheiro sonoro orienta a inscrição visual.");
   try{await audioPlayer.play()}catch(e){$("sourceStatus").textContent="Carrega em reproduzir";$("audioHelp").textContent="Carrega em ▶ para iniciar o áudio.";showToast("Carrega em reproduzir para iniciar a análise do ficheiro.")}
 }catch(e){if(gen!==audioGeneration)return;releaseAudio();selectSource("auto");audioIssue("Erro no ficheiro","Não foi possível analisar este ficheiro de áudio. Tenta WAV ou MP3.")}
}
function soundFeatures(wave,spectrum,prior,sampleRate,dt,state,sensitivity){
 let e=0,peakSample=0;for(let i=0;i<wave.length;i++){e+=wave[i]*wave[i];peakSample=Math.max(peakSample,Math.abs(wave[i]))}
 const rms=Math.sqrt(e/wave.length),db=20*Math.log10(Math.max(rms,1e-5));state.clock+=dt;
 let energy=0,weighted=0,low=0,mid=0,high=0,flux=0,change=0;const hz=sampleRate/(2*spectrum.length);
 for(let i=1;i<spectrum.length;i++){
  let f=i*hz;if(f>11500)break;if(f<35)continue;
  const v=spectrum[i]/255;
  // Convert the analyser's logarithmic dB scale back into relative spectral power.
  let w=Math.max(0,Math.pow(10,(v-1)*8)-1e-8);
  energy+=w;weighted+=w*f;if(f<300)low+=w;else if(f<2600)mid+=w;else high+=w;
  let d=v-prior[i];flux+=Math.max(0,d);change+=Math.abs(d);prior[i]=v;
 }
 let centroid=energy>0?weighted/energy:0,lo=energy>0?low/energy:0,mi=energy>0?mid/energy:0,hi=energy>0?high/energy:0;
 const threshold=.00028+.018*Math.pow(1-sensitivity,2.1),gate=Math.max(threshold,state.floor*1.35);
 let quiet=rms<gate&&peakSample<gate*2.35;
 if(quiet)state.floor=mix(state.floor,Math.max(.00013,rms),Math.min(1,dt*.35));else if(rms<gate*1.4)state.floor=mix(state.floor,rms*.7,dt*.02);
 // A gradual compression curve preserves piano/forte contrast instead of clipping most sounds to full strength.
 const dbAbove=Math.max(0,db-20*Math.log10(gate)),crest=peakSample/Math.max(rms,.0001);
 let level=quiet?0:clamp(.06+.88*Math.pow(clamp(dbAbove/49,0,1),1.18)+.06*clamp((crest-2)/6,0,1),0,1);
 let rise=Math.max(0,rms-state.lastRms)/Math.max(gate*1.5,state.lastRms);
 let onset=clamp(rise*.48+flux*.115+clamp((crest-2.1)/5,0,1)*.20,0,1);
 let peak=!quiet&&state.clock-state.lastPeak>.070&&((rise>.34&&rms>gate*1.13)||(flux>2.25&&peakSample>gate*2.3))&&onset>.19;
 if(peak){state.attackId++;state.lastPeak=state.clock;state.attack=clamp(.24+.63*onset+.17*level,0,1)}
 else state.attack*=Math.exp(-dt*7.5);
 const smooth=(old,n,fast=13,slow=5)=>mix(old,n,1-Math.exp(-dt*(n>old?fast:slow)));
 state.level=smooth(state.level,level,19,6);state.lastRms=rms;state.rms=rms;state.centroid=smooth(state.centroid,quiet?0:centroid,14,7);
 state.low=smooth(state.low,quiet?0:lo);state.mid=smooth(state.mid,quiet?0:mi);state.high=smooth(state.high,quiet?0:hi);
 state.flux=flux;state.quiet=quiet;state.sustain=quiet?0:state.sustain+dt;state.db=db;
 return {peak,quiet,level,rms,centroid:state.centroid,low:state.low,mid:state.mid,high:state.high,sustain:state.sustain,db,peakSample,attack:state.attack};
}
function analyseSignal(dt,now){
 if(!analyser)return;
 if(audioContext.state!=="running"){$("resumeAudio").hidden=false;acoustic.quiet=true;acoustic.level*=Math.exp(-dt*5);audioPulse*=Math.exp(-dt*8);return}
 try{if(typeof analyser.getFloatTimeDomainData==="function")analyser.getFloatTimeDomainData(timeSamples);else{analyser.getByteTimeDomainData(byteTime);for(let i=0;i<byteTime.length;i++)timeSamples[i]=(byteTime[i]-128)/128}analyser.getByteFrequencyData(freqSamples)}catch(e){return}
 let sensitivity=+$("sensitivity").value/100,f=soundFeatures(timeSamples,freqSamples,prevFreq,audioContext.sampleRate,dt,acoustic,sensitivity);
 audioPulse*=Math.exp(-dt*6.2);if(!f.quiet){lastSignalAt=now;if(f.peak)audioPulse=Math.max(audioPulse,f.attack);if(running)audioRxCount+=dt;}
 if(!running)updateProfile({bandLow:Math.sqrt(f.low)*acoustic.level,bandMid:Math.sqrt(f.mid)*acoustic.level,bandHigh:Math.sqrt(f.high)*acoustic.level,bandAttack:audioPulse});
 // Este medidor mostra o sinal real antes do limiar de reação.
 setMeter(clamp((f.db+82)/72,0,1),f.db);soundbar.classList.toggle("signal",!f.quiet);
 if(now-audioLastText>220){audioLastText=now;let source=sourceMode==="mic"?"Mic":"Áudio";$("sourceStatus").textContent=source+" · "+(f.quiet?"silêncio":audioPulse>.45?"ataque":f.low>Math.max(f.mid,f.high)?"graves":f.high>f.mid?"agudos":"médios");if(!f.quiet){$("audioHelp").textContent=running?(audioPulse>.45?"Ataque · a pressão desloca o pigmento.":f.low>Math.max(f.mid,f.high)?"Graves · a tinta expande-se.":f.high>f.mid?"Agudos · os contornos vibram.":"Médios · as camadas arrastam-se."):"Sinal detetado — retoma a evolução para inscrever."}else if(sourceMode==="mic"&&now-lastSignalAt>3500){$("audioHelp").textContent=f.db<-75?"Sem entrada utilizável. Verifica a permissão do microfone no navegador.":"Sinal muito baixo — aumenta a sensibilidade ou aproxima-te do microfone."}else if(sourceMode==="file"&&audioPlayer.paused){$("audioHelp").textContent="O ficheiro está em pausa ou terminou. Carrega em reproduzir."}}
 // Os dados acústicos ficam no estado contínuo; o pincel lê-os em cada fotograma. 
}
$("autonomous").onclick=stopSound;$("mic").onclick=startMicrophone;$("audioFileButton").onclick=()=>$("audioFile").click();
$("audioFile").addEventListener("change",e=>{let file=e.target.files?.[0];e.target.value="";if(file)startFile(file)});
$("copySite").onclick=async()=>{try{await navigator.clipboard.writeText(new URL("./",location.href).href);showToast("Endereço copiado. Cola-o no Chrome ou Safari.")}catch(e){prompt("Copia o endereço e abre-o no navegador:",new URL("./",location.href).href)}};
$("resumeAudio").onclick=async()=>{try{await ctxReady();$("resumeAudio").hidden=audioContext.state==="running";if(sourceMode==="file"&&audioPlayer.paused)await audioPlayer.play()}catch(e){audioIssue("Áudio suspenso","O navegador bloqueou o contexto de áudio. Abre o programa diretamente no Chrome/Safari.")}};
audioPlayer.addEventListener("play",()=>{if(sourceMode==="file"&&audioContext?.state!=="running")audioContext.resume()});
audioPlayer.addEventListener("error",()=>{if(sourceMode==="file"&&audioURL){stopSound();audioIssue("Formato não suportado","Experimenta um ficheiro WAV ou MP3.")}});
window.addEventListener("pagehide",()=>{if(micStream)micStream.getTracks().forEach(track=>track.stop())});

const dry=document.createElement("canvas");dry.width=W;dry.height=H;
const compositeCtx=dry.getContext("2d");let dctx=compositeCtx;const pastDry=document.createElement("canvas");pastDry.width=W;pastDry.height=H;const pastCtx=pastDry.getContext("2d");let pastDirty=true,pastAt=0;
const sonicMatter=new SonicMatter(W,H);const pigmentSheet=document.createElement("canvas");pigmentSheet.width=W;pigmentSheet.height=H;const pigmentCtx=pigmentSheet.getContext("2d");
const stain=document.createElement("canvas");stain.width=W;stain.height=H;
const sctx=stain.getContext("2d");
const smear=document.createElement("canvas");smear.width=smear.height=128;
const smctx=smear.getContext("2d");
const WW=280,WH=188,WN=WW*WH;
const opacityTable=Uint8Array.from({length:1025},(_,i)=>Math.min(190,(1-Math.exp(-i/128*1.7))*230));
const wet=document.createElement("canvas");wet.width=WW;wet.height=WH;const wctx=wet.getContext("2d");
let ink=new Float32Array(WN),redInk=new Float32Array(WN),inkNext=new Float32Array(WN),redNext=new Float32Array(WN);
let sediment=new Float32Array(WN),redSediment=new Float32Array(WN);
let wetImage=wctx.createImageData(WW,WH),wetClock=0,heads=[],operation=null,autoAt=10,forceUntil=0,archiveId=0,manualPath=null,previousTime=0,settleUntil=0;
let sonicOrigin={x:720,y:480},lastSonicSource="",autoSerial=0,autoWasPeak=false,lastAnalysisAt=performance.now();
let memoryFocus=null,memoryResult=null,selectedMemory=null,quietTime=0,soundTime=0,lastSource="auto",flowDrive=0,flowBrightness=0,smearAt=0,lastMemoryAt=-99;
const toneMap=new Float32Array(N),redToneMap=new Float32Array(N);let coverage=0,compositionAt=0,pigmentBudget=1,focal={x:720,y:480},agingClock=0;
const LAYER_PIXEL_LIMIT=8_500_000;
function newSurface(w,h){let c=document.createElement("canvas");c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c}
function ensureLayer(p,a,b=a,extra=0){
 if(!p||!a)return;let pad=Math.max(a.w||4,b.w||4)*1.02+34+extra;
 let x=Math.max(0,Math.floor((Math.min(a.x,b.x)-pad)/64)*64),y=Math.max(0,Math.floor((Math.min(a.y,b.y)-pad)/64)*64),r=Math.min(W,Math.ceil((Math.max(a.x,b.x)+pad)/64)*64),bot=Math.min(H,Math.ceil((Math.max(a.y,b.y)+pad)/64)*64);
 if(p.rect){let o=p.rect;if(x>=o.x&&y>=o.y&&r<=o.x+o.w&&bot<=o.y+o.h)return;x=Math.min(x,o.x);y=Math.min(y,o.y);r=Math.max(r,o.x+o.w);bot=Math.max(bot,o.y+o.h)}
 let next=newSurface(r-x,bot-y),cx=next.getContext("2d");if(p.layer)cx.drawImage(p.layer,p.rect.x-x,p.rect.y-y);
 p.layer=next;p.rect={x,y,w:next.width,h:next.height};
}
function onLayer(p,a,b,fn,expand=true){
 if(expand)ensureLayer(p,a,b);
 if(!p?.layer)return;
 const old=dctx;dctx=p.layer.getContext("2d");dctx.save();dctx.setTransform(1,0,0,1,-p.rect.x,-p.rect.y);
 try{fn()}finally{dctx.restore();dctx=old}
}
function layers(){
 const a=[...archive,...heads.map(h=>h.path),manualPath,operation?.target].filter(p=>p?.layer);
 return [...new Set(a)].sort((a,b)=>a.id-b.id);
}
function composeDry(){
 if(pastDirty||t>=pastAt){
  pastCtx.clearRect(0,0,W,H);for(let p of archive.slice().sort((a,b)=>a.id-b.id)){if(!p.layer)continue;pastCtx.globalAlpha=clamp(p.opacity??1,0,1);pastCtx.drawImage(p.layer,p.rect.x,p.rect.y)}
  pastCtx.globalAlpha=1;pastDirty=false;pastAt=t+.25;
 }
 compositeCtx.clearRect(0,0,W,H);compositeCtx.globalAlpha=1;compositeCtx.drawImage(pastDry,0,0);
 for(let p of layers().filter(p=>!p.archived)){compositeCtx.globalAlpha=clamp(p.opacity??1,0,1);compositeCtx.drawImage(p.layer,p.rect.x,p.rect.y)}
 compositeCtx.globalAlpha=1;
}
function layerPixels(p){return (p.layer?.width||0)*(p.layer?.height||0)+(p.original?.width||0)*(p.original?.height||0)}
function forgetLayer(i){
 let p=archive[i];if(!p)return;
 if(p.layer){sctx.save();sctx.globalAlpha=(p.opacity??1)*(.18+.19*config.retention);sctx.drawImage(p.layer,p.rect.x,p.rect.y);sctx.restore()}
 archive.splice(i,1);pastDirty=true;lost++;
 if(p===memoryFocus)$("memoryCaption").textContent="A imagem individual perdeu-se; resta pigmento absorvido no papel.";
 if(p===selectedMemory)selectedMemory=null;
 p.layer=null;p.original=null;
}
function budgetLayers(){
 let cap=Math.round(10+config.retention*24),pixels=archive.reduce((n,p)=>n+layerPixels(p),0);
 while(archive.length>cap||pixels>LAYER_PIXEL_LIMIT){let i=archive.findIndex(p=>p!==operation?.source&&p!==memoryFocus&&p!==selectedMemory);
  if(i<0)break;pixels-=layerPixels(archive[i]);forgetLayer(i)
 }
}
function sampleTone(x,y){let i=clamp(Math.round(x/W*(GW-1)),0,GW-1)+clamp(Math.round(y/H*(GH-1)),0,GH-1)*GW;return toneMap[i]}
function measureComposition(){
 mapCtx.clearRect(0,0,GW,GH);mapCtx.drawImage(wet,0,0,GW,GH);mapCtx.drawImage(stain,0,0,GW,GH);mapCtx.drawImage(dry,0,0,GW,GH);
 let data=mapCtx.getImageData(0,0,GW,GH).data,occupied=0,load=0;
 for(let i=0;i<N;i++){let k=i*4,a=(data[k+3]||0)/255,d=a*(1-((data[k]||0)+(data[k+1]||0)+(data[k+2]||0))/765);toneMap[i]=d;redToneMap[i]=a*clamp(((data[k]||0)-(data[k+1]||0))/130,0,1);load+=d;if(d>.23)occupied++}
 coverage=occupied/N;const target=.17+.29*config.density;let excess=clamp((coverage-target)/.27,0,1);
 pigmentBudget=mix(pigmentBudget,1-excess*.79,.42);compositionAt=t+.72;
}
function ageMaterials(dt){
 let excess=clamp((coverage-(.17+.29*config.density))/.25,0,1);
 for(let p of archive){if(p===operation?.source)continue;let age=Math.max(0,t-p.born-9),fade=(.0028+.018*excess)*(1-config.retention*.68);
  p.opacity=Math.max(.16,(p.opacity??1)*Math.exp(-dt*fade*clamp(age/18,0,1)));
 }
 agingClock+=dt;
 if(agingClock>=1){
  sctx.save();sctx.globalCompositeOperation="destination-out";sctx.globalAlpha=1-Math.exp(-agingClock*(.002+.016*excess));sctx.fillRect(0,0,W,H);sctx.restore();
  agingClock=0;
 }
}

const elapsed=v=>String(Math.floor(v/60)).padStart(2,"0")+":"+String(Math.floor(v%60)).padStart(2,"0");
function eventText(s){$("activity").textContent=s}
function showToast(s){$("toast").textContent=s;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),3500)}
function createPaper(){
 const im=pctx.createImageData(W,H),a=im.data;
 const fiber=Array.from({length:W},()=>rand(-1.3,1.3));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=(x+y*W)*4;
  let wave=1.2*Math.sin(x*.012+y*.008)+1.2*Math.cos(y*.028-x*.018)+.7*Math.sin(x*.063+y*.045);
  let n=rand(-6.0,6.0)+wave+fiber[x]+(Math.random()<.028?-rand(6,17):0);
  let edge=4.2*(Math.pow((x-W/2)/(W/2),4)+Math.pow((y-H/2)/(H/2),4));a[i]=244+n-edge;a[i+1]=242+n-edge;a[i+2]=235+n-edge;a[i+3]=255}
 pctx.putImageData(im,0,0);
 pctx.save();pctx.strokeStyle="rgba(88,68,46,.045)";pctx.lineWidth=.55;
 for(let i=0;i<10500;i++){let x=rand(0,W),y=rand(0,H);pctx.beginPath();pctx.moveTo(x,y);pctx.lineTo(x+rand(-4,7),y+rand(-4,4));pctx.stroke()}pctx.restore();
}
const nibs={};
function createNib(pattern,color,variant){
 let c=document.createElement("canvas");c.width=220;c.height=164;let cx=c.getContext("2d"),im=cx.createImageData(c.width,c.height),a=im.data;
 const nx=16,ny=13,noise=Array.from({length:nx*ny},()=>Math.random()),fines=Array.from({length:34*27},()=>Math.random());
 function n2(x,y,arr,nx,ny){let i=clamp(x,0,nx-1.001),j=clamp(y,0,ny-1.001),u=Math.floor(i),v=Math.floor(j),fx=i-u,fy=j-v;return mix(mix(arr[v*nx+u],arr[v*nx+u+1],fx),mix(arr[(v+1)*nx+u],arr[(v+1)*nx+u+1],fx),fy)}
 let coarseRows=Array.from({length:13},()=>rand(.08,1)),fineRows=Array.from({length:49},()=>rand(.08,1));
 const rowValue=(arr,u)=>{let j=clamp(u*(arr.length-1),0,arr.length-1.0001),i=Math.floor(j);return mix(arr[i],arr[i+1],j-i)};
 let bristles=Array.from({length:164},(_,i)=>clamp(.15+.49*rowValue(coarseRows,i/163)+.52*rowValue(fineRows,i/163)+rand(-.13,.14),.035,1));
 let rgb=color==="red"?[141,27,24]:[22,20,18],phase=rand(0,6);
 for(let y=0;y<164;y++)for(let x=0;x<220;x++){
  const u=(x-110)/101,v=(y-82)/75;
  let coarse=n2(x/219*15,y/163*12,noise,nx,ny),fine=n2(x/219*33,y/163*26,fines,34,27);
  let warp=.38*(coarse-.5)+.18*(fine-.5)+.08*Math.sin(u*12+v*7+phase),vv=v+warp;
  let rect=pattern==="scrape"?.60:pattern==="impact"?.28:.06;
  let edge=1-(Math.pow(Math.abs(u),2.15+rect*5)+Math.pow(Math.abs(vv),1.7+rect*5))+.94*(coarse-.50)+.30*(fine-.5);
  let shape=clamp(edge*(pattern==="wash"?1.6:pattern==="impact"?8.5:5.9),0,1);
  let fibers=bristles[y]*(.64+.36*fine);
  let granular=clamp(.20+fine*.76+rand(-.39,.31),0,1);
  let island=clamp((coarse-.25)*2.75,0,1);
  let alpha=0;
  if(pattern==="wash")alpha=shape*(.13+.44*coarse)*(.40+.60*granular)+(edge>-.035&&edge<.085?.27*granular:0);
  else if(pattern==="scrape")alpha=shape*(.1+.9*fibers)*island*granular*(fine>.39?1:.13);
  else if(pattern==="threads")alpha=shape*fibers**2*granular*(fine>.31?1:.06);
  else if(pattern==="fracture")alpha=shape*island*granular*(Math.abs(Math.sin(v*18+u*5+coarse*4))>.40?1:.08);
  else if(pattern==="impact")alpha=shape*island*(.5+.5*granular)*(fine>.18?1:.16);
  else alpha=shape*(.36+.64*fibers)*granular*island*(fine>.2?1:.14);
  let pin=rand(0,1);if(pin<(pattern==="scrape"?.21:.07))alpha*=.06;
  let i=(x+y*220)*4;a[i]=rgb[0]+rand(-6,7);a[i+1]=rgb[1]+rand(-5,6);a[i+2]=rgb[2]+rand(-5,6);a[i+3]=255*clamp(alpha*1.35,0,1);
 }
 cx.putImageData(im,0,0);return c;
}
function nib(pattern,color,variant){let key=pattern+color;if(!nibs[key])nibs[key]=[0,1,2].map(v=>createNib(pattern,color,v));return nibs[key][variant%3]}
function gridTouch(x,y,amount,dx,dy){
 let ix=clamp(Math.floor(x/W*GW),0,GW-1),iy=clamp(Math.floor(y/H*GH),0,GH-1);for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){let gx=ix+ox,gy=iy+oy;if(gx<0||gx>=GW||gy<0||gy>=GH)continue;let i=gy*GW+gx;grid[i]=clamp(grid[i]+amount/(1+ox*ox+oy*oy),0,1);fx[i]=mix(fx[i],dx,.08);fy[i]=mix(fy[i],dy,.08)}
}
function wetDeposit(x,y,width,amount,color,remove=false){
 let u=x/W*WW,v=y/H*WH,r=clamp(width/W*WW*.51,1.1,17),r2=r*r;
 for(let yy=Math.max(1,Math.floor(v-r));yy<Math.min(WH-1,v+r+1);yy++)for(let xx=Math.max(1,Math.floor(u-r));xx<Math.min(WW-1,u+r+1);xx++){
  let d=((u-xx)**2+(v-yy)**2)/r2;if(d>=1)continue;let k=xx+yy*WW,f=(1-d)**1.35*amount;
  if(remove){ink[k]*=1-clamp(f,0,.92);redInk[k]*=1-clamp(f,0,.92);sediment[k]*=1-clamp(f*.13,0,.14);redSediment[k]*=1-clamp(f*.11,0,.13)}else{
   ink[k]=Math.min(3.2,ink[k]+f*(1-color));redInk[k]=Math.min(3.2,redInk[k]+f*color);
  }
 }
}
function stamp(x,y,angle,w,pressure,color,pattern,variant,wetness,remove=false){
 let width=clamp(w,2,290);if(x<0||y<0||x>W||y>H)return;
 let a=clamp(pressure,0,1),length=width*(pattern==="threads"?1.2:pattern==="wash"?1.24:pattern==="scrape"?1.03:.78),height=width;
 let black=!remove&&color<.97?nib(pattern,"black",variant):null,red=!remove&&color>.025?nib(pattern,"red",variant+1):null;
 dctx.save();dctx.translate(x,y);dctx.rotate(angle+(remove?0:.055*Math.sin(x*.028+y*.061+variant)));
 dctx.globalCompositeOperation=remove?"destination-out":"source-over";
 if(remove){
  dctx.globalAlpha=a*.66;
  dctx.drawImage(nib("scrape","black",variant),-length*.63,-height*.53,length*1.26,height*1.06);
  dctx.globalAlpha=a*.40;dctx.drawImage(nib("wash","black",variant+1),-length*.68,-height*.56,length*1.36,height*1.12);
 }else{
  if(wetness>.28){
   dctx.globalAlpha=a*wetness*.38*(1-color);if(color<.96)dctx.drawImage(nib("wash","black",variant),-length*.62,-height*.62,length*1.24,height*1.24);
   if(color>.02){dctx.globalAlpha=a*wetness*.38*color;dctx.drawImage(nib("wash","red",variant+1),-length*.62,-height*.62,length*1.24,height*1.24)}
  }
  dctx.globalAlpha=a*(1-wetness*.48)*(1-color);
  if(black)dctx.drawImage(black,-length*.5,-height*.5,length,height);
  if(red){dctx.globalAlpha=a*color*(1-wetness*.24);dctx.drawImage(red,-length*.49,-height*.48,length*.98,height*.96)}
 }
 dctx.restore();
 if(!remove&&pattern!=="wash"&&width>15){
  const u=Math.cos(angle),v=Math.sin(angle);dctx.save();
  dctx.fillStyle=color>.45?"#a42b24":"#211b17";dctx.globalAlpha=a*.34;
  let count=Math.min(34,Math.floor(width*.17));for(let n=0;n<count;n++){
   let lateral=rand(-.77,.77)*width,along=rand(-.61,.61)*width;
   if(Math.abs(lateral)<width*.33&&Math.random()<.54)continue;
   dctx.fillRect(x+along*u-lateral*v,y+along*v+lateral*u,rand(.4,2.4),rand(.3,1.9));
  }
  // Dry pigment breaks into tapered surface fibres at the edges of a moving stroke.
  if((pattern==="scrape"||pattern==="threads"||pattern==="brush")&&width>30&&a>.16){
   let count2=pattern==="scrape"?3:1;
   for(let j=0;j<count2;j++){let off=rand(.31,.60)*width*(Math.random()<.5?-1:1),l=rand(.14,.64)*width,p0=x-v*off-u*l*.44,p1=y+u*off-v*l*.44;
    dctx.globalAlpha=a*rand(.12,.34);dctx.strokeStyle=color>.45?"#942d26":"#211e1a";dctx.lineWidth=rand(.45,1.8);
    dctx.beginPath();dctx.moveTo(p0,p1);dctx.lineTo(p0+u*l-v*rand(-2,3),p1+v*l+u*rand(-2,3));dctx.stroke();
   }
  }
  dctx.restore();
 }
 if(!remove&&wetness>.02)wetDeposit(x,y,width*1.16,a*wetness*.23,color);
}
function segment(a,b,remove=false,strength=1,path=null){
 if(path){onLayer(path,a,b,()=>segment(a,b,remove,strength),!remove);return}
 const len=hypot(b.x-a.x,b.y-a.y),width=(a.w+b.w)*.5,ang=Math.atan2(b.y-a.y,b.x-a.x);
 const step=Math.max(3.0,width*(b.pattern==="wash"?.21:.14)),n=Math.max(1,Math.ceil(len/step));let pat=b.pattern;
 for(let j=1;j<=n;j++){let q=j/n,x=mix(a.x,b.x,q),y=mix(a.y,b.y,q),w=mix(a.w,b.w,q),pressure=mix(a.p,b.p,q)*strength,col=mix(a.c,b.c,q),wetness=mix(a.wet,b.wet,q);
  stamp(x,y,ang,w,pressure,col,pat,Math.abs(Math.floor(x*.043+y*.029+t*12+j))%3,wetness,remove);
  if(!remove)gridTouch(x,y,pressure*.035,Math.cos(ang),Math.sin(ang))
 }
}
function edgeInkOrigin(){
 let h=heads[0],x=h?.x??focal.x,y=h?.y??focal.y,best=sampleTone(x,y)*1.25,bx=x,by=y;
 for(let n=0;n<16;n++){let px=clamp(x+rand(-210,210),70,W-70),py=clamp(y+rand(-175,175),70,H-70),score=sampleTone(px,py)-hypot(px-x,py-y)*.0004;
  if(score>best){best=score;bx=px;by=py}}
 if(best<.04&&archive.length){let p=pick(archive),q=p?.points?.length?pick(p.points):null;if(q){bx=q.x;by=q.y}}
 return {x:bx,y:by};
}
function displaceWetInk(p){
 if(!p||p.power<.33||coverage<.01)return;
 for(let k=0;k<15;k++){let ang=rand(0,TAU),r=rand(14,150),x=clamp(p.x+Math.cos(ang)*r,4,W-4),y=clamp(p.y+Math.sin(ang)*r,4,H-4),tone=sampleTone(x,y);
  if(tone<.07)continue;
  if(k<6&&p.power>.57&&config.reactivity>.1){
   let size=rand(14,32)*(1+p.low*.62),sx=clamp(x-size/2,0,W-size),sy=clamp(y-size/2,0,H-size);
   smctx.clearRect(0,0,128,128);smctx.globalAlpha=1;smctx.globalCompositeOperation="source-over";smctx.drawImage(dry,sx,sy,size,size,0,0,128,128);
   smctx.globalCompositeOperation="destination-in";let grad=smctx.createRadialGradient(64,64,3,64,64,62);grad.addColorStop(0,"#000");grad.addColorStop(.55,"#000a");grad.addColorStop(1,"#0000");smctx.fillStyle=grad;smctx.fillRect(0,0,128,128);smctx.globalCompositeOperation="source-over";
   let shift=(18+p.power*(32+p.low*37))*config.reactivity;
   sctx.save();sctx.translate(x+Math.cos(ang)*shift,y+Math.sin(ang)*shift);sctx.rotate(ang);sctx.globalAlpha=.22*p.power;sctx.drawImage(smear,-size*.7,-size*.25,size*1.4,size*.50);sctx.restore();
  }
  let gi=clamp(Math.round(x/W*(GW-1)),0,GW-1)+clamp(Math.round(y/H*(GH-1)),0,GH-1)*GW,red=clamp(redToneMap[gi]*1.4,0,1),push=(25+p.low*44+p.high*18)*p.power*config.reactivity;
  wetDeposit(x+Math.cos(ang)*push,y+Math.sin(ang)*push,12+p.low*42+p.power*14,p.power*tone*.67,red);
 }
}
function wetStep(dt){
 let decay=Math.exp(-dt*(.52+(1-config.retention)*.38)),diff=.105+config.density*.045,sedDecay=Math.exp(-dt*(.003+.025*clamp((coverage-.28)/.3,0,1)));
 // Move the existing liquid pigment: bass spreads it laterally and upper partials disturb the edges.
 let strength=.012+flowDrive*.077,dy=.010+.044*flowDrive,ax=Array.from({length:WH},(_,i)=>Math.sin(i*.112+t*.83)*strength),ay=Array.from({length:WW},(_,i)=>Math.sin(i*.08-t*.62)*dy);
 for(let y=1;y<WH-1;y++)for(let x=1;x<WW-1;x++){let i=x+y*WW,vx=ax[y],vy=ay[x],l=diff+vx,r=diff-vx,u=diff+vy,b=diff-vy;
  let black=Math.max(0,ink[i]*(1-4*diff)+l*ink[i-1]+r*ink[i+1]+u*ink[i-WW]+b*ink[i+WW]),red=Math.max(0,redInk[i]*(1-4*diff)+l*redInk[i-1]+r*redInk[i+1]+u*redInk[i-WW]+b*redInk[i+WW]);
  inkNext[i]=black*decay;redNext[i]=red*decay;
  sediment[i]=Math.min(1.7,sediment[i]*sedDecay+black*(1-decay)*.078);redSediment[i]=Math.min(1.7,redSediment[i]*sedDecay+red*(1-decay)*.075);
 }
 [ink,inkNext]=[inkNext,ink];[redInk,redNext]=[redNext,redInk];
 const a=wetImage.data;for(let i=0;i<WN;i++){let bl=ink[i]+sediment[i],re=redInk[i]+redSediment[i],den=bl+re,r=den>.0001?re/den:0,k=i*4;
  a[k]=mix(35,156,r);a[k+1]=mix(30,34,r);a[k+2]=mix(27,30,r);a[k+3]=opacityTable[Math.min(1024,Math.max(0,Math.round(den*128)))]
 }
 wctx.putImageData(wetImage,0,0);
}
function dragPigment(x,y,angle,width,force){
 // Feathered local displacement of pigment that is already on the canvas, not just another stroke.
 let size=clamp(width*1.65,32,220),half=size*.5,sx=clamp(x-half,0,W-size),sy=clamp(y-half,0,H-size);
 smctx.clearRect(0,0,128,128);smctx.globalCompositeOperation="source-over";smctx.globalAlpha=1;
 smctx.drawImage(dry,sx,sy,size,size,0,0,128,128);
 smctx.globalCompositeOperation="destination-in";let g=smctx.createRadialGradient(64,64,7,64,64,63);g.addColorStop(0,"#000");g.addColorStop(.58,"#000a");g.addColorStop(1,"#0000");smctx.fillStyle=g;smctx.fillRect(0,0,128,128);smctx.globalCompositeOperation="source-over";
 let shift=4+force*18;dctx.save();dctx.globalAlpha=.16+force*.23;dctx.drawImage(smear,sx+Math.cos(angle)*shift,sy+Math.sin(angle)*shift,size,size);dctx.restore();
}
function makePoint(x,y,w,p,c,wet,pattern){return {x,y,w,p,c,wet,pattern}}
function pathObject(){return {id:++archiveId,points:[],born:t,last:t,uses:0,eroded:false,opacity:1,layer:null,rect:null,generation:0}}
function archivePath(path){
 if(!path?.layer||!path.points.length||path.archived)return;
 path.last=t;path.archived=true;archive.push(path);pastDirty=true;budgetLayers();
}
function closeHeads(){for(let h of heads){archivePath(h.path);h.path=pathObject();if(h.last)h.path.points.push({...h.last})}}
function selectPattern(level,high){if(mode!=="auto")return mode;return high>.75?"threads":mode==="auto"&&level<.17?"wash":"brush"}
function makeHead(x,y,accent){
 return {x,y,vx:0,vy:0,tx:x,ty:y,change:t,turn:rand(0,TAU),w:accent?12:65,p:0,c:accent?1:0,accent,phase:rand(0,TAU),path:pathObject(),last:null,clock:0,pattern:"brush",liftUntil:t,life:2,started:t,wide:1,shear:0}
}
function chooseTarget(h,level,initial=false){
 if(h.path.layer)archivePath(h.path);h.path=pathObject();
 // An actual lift of the brush prevents every movement becoming an uninterrupted doodle.
 let recent=archive.length&&Math.random()<.52+config.retention*.26?pick(archive):null;
 let q=recent?.points?.length?pick(recent.points):null;
 let x=initial?h.x:q?clamp(q.x+rand(-210,210),125,W-125):clamp(focal.x+rand(-350,350),150,W-150),y=initial?h.y:q?clamp(q.y+rand(-185,185),110,H-110):clamp(focal.y+rand(-270,270),130,H-130);
 if(!initial&&coverage>.08){let best=Infinity,bx=x,by=y;
  for(let n=0;n<11;n++){let px=clamp(x+rand(-210,210),100,W-100),py=clamp(y+rand(-180,180),90,H-90),tone=sampleTone(px,py);
   let score=Math.abs(tone-(coverage>.35?.15:.34))+.00022*hypot(px-focal.x,py-focal.y)+rand(0,.15);
   if(score<best){best=score;bx=px;by=py}}
  x=bx;y=by;
 }
 let phi=rand(-1.5,.9)+(Math.random()<.47?Math.PI:0)+rand(-.35,.35),len=rand(110,480)*(h.accent?.62:1);
 if(q&&Math.random()<.48){let i=clamp(recent.points.indexOf(q)+Math.floor(rand(9,28)),0,recent.points.length-1),target=recent.points[i];if(hypot(target.x-x,target.y-y)>80)phi=Math.atan2(target.y-y,target.x-x)+rand(-.42,.42)}
 h.x=x;h.y=y;h.tx=clamp(x+Math.cos(phi)*len,90,W-90);h.ty=clamp(y+Math.sin(phi)*len,85,H-85);h.vx=0;h.vy=0;h.last=null;h.p=0;
 h.liftUntil=t+(initial?0:h.accent?rand(.75,2.1):rand(.26,1.0));h.started=h.liftUntil;h.life=h.accent?rand(1.4,3.8):rand(2.3,6.0);h.change=h.started+h.life;
 h.wide=h.accent?rand(.55,1.8):rand(.58,1.62)*(.68+.32*pigmentBudget);h.shear=rand(-1.45,1.45);
 h.pattern=h.accent?pick(["scrape","fracture","wash","threads"]):pick(["scrape","brush","wash","wash","fracture"]);
}
function paintHead(h,dt,level,high,bass,pulse,quiet,attenuation=1){
 if(quiet){h.p*=Math.exp(-dt*5);if(quietTime>.45&&h.path.layer){archivePath(h.path);h.path=pathObject();h.last=null;h.change=t;}return}
 if(t>=h.change||hypot(h.tx-h.x,h.ty-h.y)<18)chooseTarget(h,level,h.change===0);
 if(t<h.liftUntil)return;
 let strength=clamp(level*.94+pulse*.38+.02,0,1),e=clamp((t-h.started)/h.life,0,1),gesture=Math.sin(Math.PI*clamp(e,.01,.99))**.75;
 let distance=hypot(h.tx-h.x,h.ty-h.y),speed=(23+strength*205+pulse*188)*(h.accent?1.12:1)*( .66+gesture*.44 ),angle=Math.atan2(h.ty-h.y,h.tx-h.x);
 // Sound acts continuously on inertia, pressure, fluidity and the length of the stroke.
 let bend=h.shear*Math.sin(e*Math.PI)+.28*Math.sin(t*1.4+h.phase)+.34*high*Math.sin(t*4+h.phase);
 let ix=clamp(Math.floor(h.x/W*GW),0,GW-1),iy=clamp(Math.floor(h.y/H*GH),0,GH-1),gi=iy*GW+ix;
 let vx=Math.cos(angle+bend)*speed+fx[gi]*grid[gi]*37*config.retention,vy=Math.sin(angle+bend)*speed+fy[gi]*grid[gi]*37*config.retention;
 let ease=1-Math.exp(-dt*(4.4+pulse*9));h.vx=mix(h.vx,vx,ease);h.vy=mix(h.vy,vy,ease);
 let x=clamp(h.x+h.vx*dt,35,W-35),y=clamp(h.y+h.vy*dt,35,H-35);
 let pattern=mode==="auto"?h.pattern:mode;
 let width=h.accent?(4+strength*43+bass*28+high*6):(7+strength*90+bass*115+pulse*108);
 width*=h.wide*(.10+gesture*.90)*(1+.21*Math.sin(t*2.7+h.phase)+.12*Math.sin(t*7.9));
 if(pattern==="threads")width*=.19;if(pattern==="wash")width*=1.57;if(pattern==="impact")width*=1.28;if(pattern==="scrape")width*=1.12;if(pattern==="fracture")width*=.68;
 h.w=mix(h.w,clamp(width,2,270),1-Math.exp(-dt*(6+pulse*17)));
 let tooth=.72+.28*Math.sin(t*5.2+h.phase)**2;
 let redPermission=h.accent?clamp(config.red*(1.3+2.2*pulse+1.1*high)*(.45+.55*Math.sin(t*.78+h.phase)**2),0,1):1;
 let pigment=(.045+strength*.83+pulse*.20)*(.34+config.density*.92)*(.06+gesture*.94)*attenuation*pigmentBudget*redPermission*tooth;
 if(pattern==="wash")pigment*=.46;if(pattern==="fracture")pigment*=.76;
 h.p=mix(h.p,pigment,1-Math.exp(-dt*(8.5+pulse*18)));
 let c=h.accent?1:clamp(config.red*.12*(.43+.58*Math.sin(t*.62+h.phase)**2),0,.35);h.c=mix(h.c,c,ease);
 let wetness=clamp(.10+bass*.63+pulse*.18+config.density*.31-high*.23,0,.94);if(pattern==="wash")wetness=.85;if(pattern==="scrape"||pattern==="threads")wetness*=.32;
 let pt=makePoint(x,y,h.w,h.p,h.c,wetness,pattern);
 if(!h.last){h.last=pt;h.path.points.push(pt)}
 if(h.p>.04&&(!h.accent||config.red>.01)&&hypot(x-h.last.x,y-h.last.y)>2.2){
  segment(h.last,pt,false,1,h.path);h.path.points.push(pt);h.last=pt;
  if(!h.accent&&pulse>.42&&t>=smearAt){onLayer(h.path,pt,pt,()=>dragPigment(x,y,Math.atan2(h.vy,h.vx),h.w,pulse));smearAt=t+.15}
  if(h.path.points.length>=155){archivePath(h.path);h.path=pathObject();h.path.points.push(pt)}
 }else if(h.p<=.04||(h.accent&&config.red<=.01))h.last=pt;
 h.x=x;h.y=y;
}
function seedStroke(points,width,color,offset,pattern="brush",pressure=.74,wetness=.35){
 const path=pathObject();for(let i=0;i<points.length-1;i++){let a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
  for(let k=0;k<14;k++){let q=k/14,q2=q*q,q3=q2*q,xy=j=>.5*((2*b[j])+(-a[j]+c[j])*q+(2*a[j]-5*b[j]+4*c[j]-d[j])*q2+(-a[j]+3*b[j]-3*c[j]+d[j])*q3);
   let pos=(i+q)/(points.length-1),env=Math.pow(Math.sin(Math.PI*clamp(pos,.02,.98)),.52);
   let p=makePoint(xy(0),xy(1),Math.max(2,width*(.14+.86*env)*(.84+.16*Math.sin(pos*21+offset))),pressure*(.37+.63*env),color,wetness,pattern);
   if(path.points.length)segment(path.points.at(-1),p,false,1,path);path.points.push(p);
  }
 }
 archivePath(path);
 return path.points.at(-1);
}
// A pigment deposit is a unique raster stratum made from multiscale granular noise.
// Unlike a stroke, its mass has torn margins, pools, pale holes and mineral flecks.
function seedPatch(x,y,angle,wx,hy,color,press,grain){
 const p=pathObject(),rad=Math.ceil(Math.hypot(wx,hy)*.68+20);
 const left=Math.max(0,Math.floor(x-rad)),top=Math.max(0,Math.floor(y-rad)),right=Math.min(W,Math.ceil(x+rad)),bottom=Math.min(H,Math.ceil(y+rad));
 p.layer=newSurface(right-left,bottom-top);p.rect={x:left,y:top,w:p.layer.width,h:p.layer.height};
 const c=p.layer.getContext("2d"),im=c.createImageData(p.rect.w,p.rect.h),a=im.data,co=Math.cos(angle),si=Math.sin(angle);
 const grids=[7,17,43,91].map(n=>({n,a:Float32Array.from({length:n*n},()=>Math.random())}));
 const noise=(grid,u,v)=>{let n=grid.n,xx=clamp(u*(n-1),0,n-1.00001),yy=clamp(v*(n-1),0,n-1.00001),i=xx|0,j=yy|0,fx=xx-i,fy=yy-j,k=i+j*n;return mix(mix(grid.a[k],grid.a[k+1],fx),mix(grid.a[k+n],grid.a[k+n+1],fx),fy)};
 let phase=rand(0,TAU),rx=wx*.5,ry=hy*.5;
 for(let j=0,k=0;j<p.rect.h;j++)for(let i=0;i<p.rect.w;i++,k+=4){
  const dx=left+i-x,dy=top+j-y,u=(dx*co+dy*si)/rx,v=(-dx*si+dy*co)/ry;
  if(Math.abs(u)>1.43||Math.abs(v)>1.43)continue;
  const X=(u+1.5)/3,Y=(v+1.5)/3,g0=noise(grids[0],X,Y),g1=noise(grids[1],X,Y),g2=noise(grids[2],X,Y),g3=noise(grids[3],X,Y);
  const contour=1-Math.pow(Math.abs(u),2.1)-Math.pow(Math.abs(v+(.22*Math.sin(u*4+phase))),1.65)+(g0-.5)*.8+(g1-.5)*.40+(g2-.5)*.19;
  const shape=clamp(contour*2.7,0,1),pools=clamp((g0*.53+g1*.31+g2*.16-.28)*2.1,0,1);
  const tooth=clamp(.17+g3*.65+rand(-.48,.41),0,1);
  const fiss=grain>.6&&Math.abs(Math.sin(v*17+u*5+g1*5+phase))<.085?.22:1;
  let alpha=press*(shape*pools*(.3+.7*tooth)*fiss+(contour>-.045&&contour<.07?.19*tooth:0));
  if(Math.random()<.10+grain*.08)alpha*=.20;
  if(alpha<.005)continue;
  a[k]=mix(rand(18,34),rand(128,156),color);a[k+1]=mix(rand(17,29),rand(22,34),color);a[k+2]=mix(rand(15,26),rand(20,29),color);a[k+3]=255*clamp(alpha,0,.92);
 }
 c.putImageData(im,0,0);
 for(let i=0;i<19;i++){let q=i/18,v=mix(-.43,.43,q)*wx,px=x+co*v,py=y+si*v;
  p.points.push(makePoint(px,py,clamp(hy*(.25+.75*Math.sin(q*Math.PI)),6,270),press,color,.16,"scrape"));
  gridTouch(px,py,.052,co,si);
 }
 archivePath(p);return p;
}
function startPainting(blank=false){
 createPaper();sonicMatter.reset();redToneMap.fill(0);autoSerial=0;autoWasPeak=false;lastSonicSource="";compositeCtx.clearRect(0,0,W,H);sctx.clearRect(0,0,W,H);ink.fill(0);redInk.fill(0);inkNext.fill(0);redNext.fill(0);sediment.fill(0);redSediment.fill(0);wctx.clearRect(0,0,WW,WH);grid.fill(0);fx.fill(0);fy.fill(0);archive=[];lost=0;t=0;archiveId=0;operation=null;settleUntil=0;previousTime=0;autoAt=10;forceUntil=0;manualPath=null;pointer=null;wetClock=0;quietTime=0;soundTime=0;lastSource=sourceMode;lastMemoryAt=-99;memoryFocus=null;memoryResult=null;selectedMemory=null;smearAt=0;pastDirty=true;pastAt=0;flowDrive=0;flowBrightness=0;
 $("memoryComparison").hidden=true;ledgerKey=null;ledgerAt=-1;updateProfile({bandLow:0,bandMid:0,bandHigh:0,bandAttack:0});coverage=0;compositionAt=0;pigmentBudget=1;toneMap.fill(0);agingClock=0;focal={x:rand(630,810),y:rand(420,540)};heads=[];
 // Compose every initial sheet from an asymmetric axis and independent counter-gestures.
 // The marks are real archived pigment, not a loaded image or a fixed template.
 const angle=rand(-1.10,.62)+(Math.random()<.5?Math.PI:0),ux=Math.cos(angle),uy=Math.sin(angle),vx=-uy,vy=ux;
 const cx=rand(620,820),cy=rand(415,545),span=rand(260,380),bend=rand(-175,175),wave=rand(-1,1);
 focal={x:cx,y:cy};
 const pos=(u,v)=>[clamp(cx+ux*u+vx*v,95,W-95),clamp(cy+uy*u+vy*v,85,H-85)];
 const curve=(a,b,n,offset,amp)=>Array.from({length:n},(_,i)=>{let q=i/(n-1),u=mix(a,b,q),v=offset+Math.sin(q*Math.PI)*amp+Math.sin(q*TAU+wave)*22+rand(-18,18);return pos(u,v)});
 let a={x:cx-95,y:cy+85},b={x:cx+42,y:cy+25};
 if(!blank){
  let washCenter=pos(rand(-span*.34,span*.25),rand(15,75));
  seedPatch(washCenter[0],washCenter[1],angle+rand(-.27,.27),rand(440,625),rand(235,365),0,rand(.46,.79),.33);
  let darkCenter=pos(rand(-span*.70,-span*.22),rand(-65,30));
  seedPatch(darkCenter[0],darkCenter[1],angle+rand(-.45,.45),rand(220,385),rand(135,235),0,rand(.72,.93),.80);
  seedStroke(curve(-span*.72,span*.86,6,rand(32,72),bend*.70),rand(155,215),0,1,"wash",rand(.16,.27),.69);
  a=seedStroke(curve(-span,span*.90,7,-24,bend),rand(85,150),0,2,"scrape",rand(.48,.75),.11);
  let cross=rand(-80,110),side=Math.random()<.5?-1:1;
  const branch=Array.from({length:6},(_,i)=>{let q=i/5;return pos(cross+Math.sin(q*2.6)*rand(80,145),side*mix(-140,240,q)+Math.sin(q*4)*65)});
  seedStroke(branch,rand(35,105),0,3,pick(["brush","fracture","scrape"]),.66,.15);
  seedStroke(curve(-span*.66,span*.63,6,rand(-94,-58),bend*.82),rand(7,24),0,7,"threads",.52,.04);
  if(config.red>0){
   let redStart=rand(-span*.68,-span*.1),redEnd=redStart+rand(140,310);
   b=seedStroke(curve(redStart,redEnd,5,rand(-82,100),rand(-100,55)),rand(24,65),.98,7,"scrape",clamp(config.red*2.05,.05,.80),.20);
   if(config.red>.14){let redCenter=pos(redEnd+rand(-28,64),rand(12,115));seedPatch(redCenter[0],redCenter[1],angle+rand(-.6,.6),rand(110,230),rand(58,125),.95,clamp(config.red*2.0,.10,.7),.68);}
  }
  else b={x:a.x+42,y:a.y+25};
 }
 heads=[makeHead(a.x,a.y,false),makeHead(b.x,b.y,true)];
 for(let h of heads)chooseTarget(h,.5,true);
 setPhase(blank?"Tela em branco":"Inscrição",blank?"A primeira inscrição surgirá do som ou do teu gesto.":"A tinta continua a mover-se e deixa vestígios.",0);
 eventText(blank?"A tela está disponível para os primeiros gestos.":"Os primeiros gestos ficam inscritos na matéria.");composeDry();measureComposition();dirty=true;
}
function setPhase(name,detail,q){
 $("memoryPhase").textContent=name;$("phaseDetail").textContent=detail;$("phaseFill").style.width=(clamp(q,0,1)*100).toFixed(1)+"%";
}
function fragmentBounds(p){
 if(p.originalRect)return {...p.originalRect};
 if(p.rect){let x=Math.max(0,p.rect.x-12),y=Math.max(0,p.rect.y-12);return {x,y,w:Math.min(W,p.rect.x+p.rect.w+12)-x,h:Math.min(H,p.rect.y+p.rect.h+12)-y}}
 let xs=p.points.map(q=>q.x),ys=p.points.map(q=>q.y),x=clamp(Math.min(...xs)-35,0,W-1),y=clamp(Math.min(...ys)-35,0,H-1);return {x,y,w:Math.min(W-x,Math.max(...xs)-x+35),h:Math.min(H-y,Math.max(...ys)-y+35)}
}
function drawFragment(target,box){
 let c=target.getContext("2d"),w=target.width,h=target.height,k=Math.min(w/box.w,h/box.h),dw=box.w*k,dh=box.h*k,dx=(w-dw)*.5,dy=(h-dh)*.5;
 c.fillStyle="#f1eee8";c.fillRect(0,0,w,h);
 c.drawImage(paper,box.x,box.y,box.w,box.h,dx,dy,dw,dh);
 c.drawImage(wet,box.x/W*WW,box.y/H*WH,box.w/W*WW,box.h/H*WH,dx,dy,dw,dh);
 c.drawImage(stain,box.x,box.y,box.w,box.h,dx,dy,dw,dh);c.drawImage(dry,box.x,box.y,box.w,box.h,dx,dy,dw,dh);
}
function drawLayerPreview(target,p,box,original=false){
 let c=target.getContext("2d"),w=target.width,h=target.height,k=Math.min(w/box.w,h/box.h),dw=box.w*k,dh=box.h*k,dx=(w-dw)*.5,dy=(h-dh)*.5;
 c.fillStyle="#f1eee8";c.fillRect(0,0,w,h);
 c.drawImage(paper,box.x,box.y,box.w,box.h,dx,dy,dw,dh);
 let image=original&&p?.original?p.original:p?.layer,r=original&&p?.original?p.originalRect:p?.rect;
 if(!image||!r)return;
 c.save();c.beginPath();c.rect(dx,dy,dw,dh);c.clip();c.globalAlpha=original?1:p.opacity??1;
 c.drawImage(image,dx+(r.x-box.x)*k,dy+(r.y-box.y)*k,r.w*k,r.h*k);c.restore();
}
function updateMemoryComparison(){
 if(memoryFocus?.bounds)drawLayerPreview($("memoryNow"),memoryResult||memoryFocus,memoryFocus.bounds);
}
function focusMemory(p,kind){
 if(!p.before){p.bounds=fragmentBounds(p);p.before=newSurface(180,110);drawLayerPreview(p.before,p,p.bounds,true)}
 memoryFocus=p;memoryResult=null;$("memoryComparison").hidden=false;$("memoryMeta").textContent="Inscrito aos "+elapsed(p.born)+(p.generation?" · Evocação "+p.generation:" · Gesto original");
 let target=$("memoryBefore");target.getContext("2d").drawImage(p.before,0,0,target.width,target.height);
 $("memoryCaption").textContent=kind==="erode"?"O estrato escolhido perde tinta, sem apagar os outros.":kind==="recall"?"O pigmento guardado reaparece, incompleto, sobre a própria história.":"Gesto guardado — pode ser erodido ou recordado.";
 updateMemoryComparison();
}
function preserveOriginal(p){
 if(p.original)return;
 p.original=newSurface(p.layer.width,p.layer.height);p.original.getContext("2d").drawImage(p.layer,0,0);p.originalRect={...p.rect};
}
function makeReplay(source,pts){
 preserveOriginal(source);
 const r=source.originalRect,dist=clamp(config.mutation*70+Math.min(14,(t-source.born)*.10)*(1-config.retention),0,74),pad=Math.ceil(dist+22),x=Math.max(0,r.x-pad),y=Math.max(0,r.y-pad),rr=Math.min(W,r.x+r.w+pad),bb=Math.min(H,r.y+r.h+pad),q=pathObject();
 q.rect={x,y,w:rr-x,h:bb-y};q.layer=newSurface(q.rect.w,q.rect.h);q.replay=newSurface(q.rect.w,q.rect.h);q.mask=newSurface(q.rect.w,q.rect.h);q.points=pts;q.recalled=true;q.generation=(source.generation||0)+1;q.opacity=.72+config.retention*.16;
 let c=q.replay.getContext("2d"),seed=rand(0,TAU);
 c.save();c.translate(r.x-x+r.w*.5,r.y-y+r.h*.5);
 c.rotate(Math.sin(seed)*config.mutation*.12);
 c.transform(1+config.mutation*.045,Math.sin(seed)*config.mutation*.07,Math.cos(seed)*config.mutation*.10,1-config.mutation*.065,Math.sin(seed)*dist*.47,Math.cos(seed)*dist*.25);
 c.globalAlpha=1-config.mutation*.10;c.drawImage(source.original,-r.w*.5,-r.h*.5);c.restore();
 if(config.red>0){c.save();c.globalCompositeOperation="source-atop";c.globalAlpha=config.red*config.mutation*.24;c.fillStyle="#a12b24";c.fillRect(0,0,q.rect.w,q.rect.h);c.restore()}
 return q;
}
function revealReplay(o,a,b){
 let q=o.target,r=q.rect,c=q.mask.getContext("2d"),angle=Math.atan2(b.y-a.y,b.x-a.x),len=hypot(b.x-a.x,b.y-a.y),width=Math.max(a.w,b.w)*(1.06+config.mutation*.3)+44;
 let n=Math.max(1,Math.ceil(len/Math.max(5,width*.17)));for(let j=1;j<=n;j++){let v=j/n,x=mix(a.x,b.x,v)-r.x,y=mix(a.y,b.y,v)-r.y;c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha=1;c.drawImage(nib("brush","black",j%3),-width*.7,-width*.66,width*1.4,width*1.32);c.restore()}
}
function compositeReplay(q){
 let c=q.layer.getContext("2d");c.clearRect(0,0,q.rect.w,q.rect.h);c.globalCompositeOperation="source-over";c.drawImage(q.replay,0,0);c.globalCompositeOperation="destination-in";c.drawImage(q.mask,0,0);c.globalCompositeOperation="source-over";
}
function startOperation(kind,manual=false){
 if(operation){if(manual)showToast("Deixa terminar este gesto de memória.");return false}
 let candidates=archive.filter(p=>p.layer&&p.points.length>3);if(!candidates.length){closeHeads();candidates=archive.filter(p=>p.layer&&p.points.length>3)}if(!candidates.length){if(manual)showToast("Ainda não há gestos guardados. Deixa a pintura evoluir.");return false}
 let pool=candidates.slice(0,Math.max(1,candidates.length-1));
 let erased=candidates.filter(q=>q.eroded&&!q.restored),fresh=pool.filter(q=>!q.eroded);
 let substantial=(fresh.length?fresh:pool).slice().sort((a,b)=>{let weight=p=>p.points.length*(p.points.reduce((v,q)=>v+q.w,0)/p.points.length);return weight(b)-weight(a)});
 let selected=manual&&selectedMemory&&candidates.includes(selectedMemory)?selectedMemory:null;
 let p=selected||(kind==="erode"?pick(substantial.slice(0,Math.min(3,substantial.length))):erased.length?erased.at(-1):pick(pool));
 if(!p)return false;focusMemory(p,kind);selectedMemory=null;preserveOriginal(p);
 if(kind==="erode"&&!p.ghosted){sctx.save();sctx.globalAlpha=.09+config.retention*.059;sctx.drawImage(p.original,p.originalRect.x,p.originalRect.y);sctx.restore();p.ghosted=true;}
 let pts=p.points.map((q,i)=>({...q})),delta=config.mutation*52,n=pts.length,seed=rand(0,TAU);
 if(kind==="recall"){
  for(let i=0;i<n;i++){let q=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)],ang=Math.atan2(b.y-a.y,b.x-a.x)+Math.PI/2,offset=Math.sin(i/(n-1)*Math.PI)*delta*Math.sin(i*.07+seed);q.x+=Math.cos(ang)*offset;q.y+=Math.sin(ang)*offset;q.w*=.92+config.mutation*.15;q.p=clamp(q.p*.69+.17,0,.87);q.c=clamp(Math.max(q.c,config.red*2.8),0,1);q.wet=.37+config.mutation*.25;q.pattern=config.mutation>.55?"wash":q.pattern}
 }else for(let q of pts){q.w*=1.4;q.p=1;q.wet=0}
 operation={kind,source:p,pts,target:kind==="recall"?makeReplay(p,pts):null,progress:0,done:0,startOpacity:p.opacity??1,duration:Math.min(5.5,Math.max(2.5,pts.length*.048)),manual};p.uses++;p.last=t;if(operation.target){memoryResult=operation.target;updateMemoryComparison();}
 
 setPhase(kind==="recall"?"Evocação":"Erosão",kind==="recall"?"O pigmento guardado reaparece, com a sua textura original transformada.":"Só o estrato escolhido perde tinta; os outros gestos ficam.",0);
 eventText(kind==="recall"?"Uma memória regressa à superfície.":"A memória perde pigmento, mas conserva o percurso.");
 if(manual&&!running)toggle(true);
 return true;
}
function evolveMemory(dt){
 if(!operation)return false;
 let o=operation;o.progress=clamp(o.progress+dt/o.duration,0,1);let to=Math.floor(o.progress*(o.pts.length-1));
 let moved=false;while(o.done<to){
  if(o.kind==="erode")segment(o.pts[o.done],o.pts[o.done+1],true,1,o.source);
  else revealReplay(o,o.pts[o.done],o.pts[o.done+1]);
  o.done++;moved=true
 }
 if(moved&&o.target)compositeReplay(o.target);if(o.kind==="erode"){o.source.opacity=o.startOpacity*(1-.48*o.progress);pastDirty=true;}
 $("phaseFill").style.width=(o.progress*100).toFixed(1)+"%";
 if(o.progress>=1){
  if(o.kind==="recall"){
   o.source.restored=true;let q=o.target;
   q.replay=null;q.mask=null;archivePath(q);eventText("O pigmento antigo regressou, transformado, numa nova camada.")
  }
  else {o.source.eroded=true;eventText("A tinta foi erodida. O vestígio continua na memória. Usa Recordar para o recuperar.");}
  composeDry();updateMemoryComparison();operation=null;settleUntil=t+2.1;lastMemoryAt=t;autoAt=t+rand(7,13);setPhase("Assentamento","A tela conserva as consequências da transformação.",1);
 }
 return true;
}
function evolve(dt){
 t+=dt;
 let auto=sourceMode==="auto",cycle=t%9.4;
 // In autonomous mode, a slowly articulated silent demonstration of different gestures.
 let demoBeat=Math.max(0,Math.sin(t*2.82))**12,demoRest=cycle>8.6;
 let lvl=auto?(demoRest?0:clamp(.35+.25*Math.sin(t*.68)+.17*Math.sin(t*1.67)+demoBeat*.38,.09,.93)):acoustic.level,
 high=auto?clamp(.28+.26*Math.sin(t*.49+.5)+demoBeat*.21,.04,.68):acoustic.high,
 bass=auto?clamp(.45+.28*Math.sin(t*.77)-high*.17,.07,.87):acoustic.low,
 mid=auto?clamp(1-bass-high,.05,.80):acoustic.mid,
 pulse=auto?(demoRest?0:demoBeat*.82):audioPulse;
 let quiet=auto?demoRest:acoustic.quiet&&t>=forceUntil;
 if(t<forceUntil){lvl=Math.max(lvl,.63);quiet=false}
 if(auto){let peak=demoBeat>.53&&!demoRest;if(peak&&!autoWasPeak)autoSerial++;autoWasPeak=peak;}
 let id=auto?autoSerial:acoustic.attackId,attack=auto?pulse:acoustic.attack;
 if(lastSonicSource!==sourceMode){lastSonicSource=sourceMode;sonicMatter.serial=id-1;sonicOrigin=edgeInkOrigin()}
 if(id!==sonicMatter.serial)sonicOrigin=edgeInkOrigin();
 let emitted=sonicMatter.update(dt,{level:lvl,low:bass,mid,high,pulse,attack,id,quiet,response:config.reactivity},sonicOrigin,{x:heads[1]?.x??focal.x,y:heads[1]?.y??focal.y});
 updateProfile({bandLow:quiet?0:Math.sqrt(bass)*lvl,bandMid:quiet?0:Math.sqrt(mid)*lvl,bandHigh:quiet?0:Math.sqrt(high)*lvl,bandAttack:quiet?0:pulse});
 if(emitted)displaceWetInk(emitted);

 flowDrive=mix(flowDrive,quiet?0:lvl*(.55+bass*.45),1-Math.exp(-dt*2.6));flowBrightness=mix(flowBrightness,high,dt*2);
 quietTime=quiet?quietTime+dt:0;soundTime=quiet?0:soundTime+dt;
 if(sourceMode!==lastSource){lastSource=sourceMode;quietTime=soundTime=0;autoAt=t+3;lastMemoryAt=t-3}
 // In sound mode memory follows the actual alternation of silence and renewed energy.
 if(!operation){
  let eroded=archive.some(p=>p.eroded&&!p.restored);
  if(auto&&t>=autoAt){if(!startOperation(eroded&&coverage<.48?"recall":"erode"))autoAt=t+4;}
  else if(!auto&&t-lastMemoryAt>4.5){
   if(eroded&&soundTime>.38)startOperation("recall");
   else if((!eroded&&quietTime>1.8||coverage>.48&&soundTime>10)&&t>=autoAt)startOperation("erode");
  }
 }
 const memory=evolveMemory(dt);
 // The memory and the present are superimposed; audible pigment does not stop while a trace is recalled.
 for(let h of heads)paintHead(h,dt,lvl,high,bass,pulse,quiet,memory?.55:1);
 if(!operation&&t>=settleUntil&&t-previousTime>.35){setPhase(quiet?"Repouso":"Inscrição",quiet?"No silêncio, o pigmento assenta e os gestos antigos desgastam-se.":coverage>.43?"A pintura abranda a acumulação para preservar espaço e contraste.":auto?"O pincel desloca a tinta; os gestos anteriores orientam os novos.":"O som desloca a tinta; os gestos anteriores orientam os novos.",Math.min(1,Math.max(...heads.map(h=>h.path.points.length))/145));previousTime=t;}
 wetClock+=dt;if(wetClock>=.08){wetStep(wetClock);wetClock=0;}
 let decay=Math.exp(-dt*(.006+(1-config.retention)*.025));for(let i=0;i<N;i++)grid[i]*=decay;
 ageMaterials(dt);
 let life=18+config.retention*155;for(let i=archive.length-1;i>=0;i--){let p=archive[i];if(p!==operation?.source&&t-p.last>life)forgetLayer(i)}
 budgetLayers();
 dirty=true;
}
function pathLine(p,style,width,alpha,dash=[],limit=null){
 if(!p||!p.points||p.points.length<2)return;let a=p.points;let count=limit===null?a.length:Math.min(a.length,Math.max(2,limit));ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle=style;ctx.lineWidth=width;ctx.lineCap="round";ctx.lineJoin="round";ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(a[0].x,a[0].y);for(let i=1;i<count;i++)ctx.lineTo(a[i].x,a[i].y);ctx.stroke();ctx.restore()
}
function render(){
 composeDry();if(t>=compositionAt)measureComposition();
 ctx.globalAlpha=1;ctx.drawImage(paper,0,0);
 if(view==="art"){
  pigmentCtx.clearRect(0,0,W,H);pigmentCtx.drawImage(wet,0,0,W,H);pigmentCtx.drawImage(stain,0,0);pigmentCtx.drawImage(dry,0,0);
  sonicMatter.draw(ctx,pigmentSheet);
 }else{ctx.globalAlpha=.32;ctx.drawImage(wet,0,0,W,H);ctx.drawImage(stain,0,0);ctx.drawImage(dry,0,0);ctx.globalAlpha=1;}
 if(view==="field"){
  for(let p of archive){pathLine(p,p.recalled?"#9f2926":p.eroded?"#876457":"#716c63",p.recalled?3:2.4,p.recalled?.78:p.eroded?.65:.44,p.eroded?[8,9]:[])}
  if(selectedMemory&&archive.includes(selectedMemory))pathLine(selectedMemory,"#a32725",5.5,.92,[8,5]);
  for(let h of heads)pathLine(h.path,"#302b27",3.9,.95);
  if(manualPath)pathLine(manualPath,"#302b27",3.4,.95);
  if(operation){let o=operation;pathLine(o.source,o.kind==="erode"?"#a46147":"#a32725",3,.55,[9,8]);pathLine({points:o.pts},o.kind==="erode"?"#b47b60":"#a32725",5.5,.95,[],o.done+1);let p=o.pts[o.done];ctx.beginPath();ctx.arc(p.x,p.y,8,0,TAU);ctx.fillStyle=o.kind==="erode"?"#ac775b":"#a32725";ctx.fill();}
 }
 dirty=false;
}
let ledgerKey=null,ledgerAt=-1;
function memoryLedger(){
 const now=performance.now()/1000;if(ledgerAt>=0&&now-ledgerAt<.6)return;ledgerAt=now;
 const list=$("memoryLedger"),active=memoryFocus&&archive.includes(memoryFocus)?memoryFocus:null;
 const erased=archive.filter(p=>p.eroded&&!p.restored);
 const recent=archive.slice().reverse().filter(p=>p.layer&&p.points.length>3);
 const weight=p=>p.points.reduce((n,q)=>n+q.w,0);
 const substantial=recent.slice(0,10).sort((a,b)=>weight(b)-weight(a));
 const chosen=[...new Set([active,erased.at(-1),substantial[0],recent[0],...substantial].filter(Boolean))].slice(0,3);
 const key=chosen.map(p=>[p.id,p.eroded,p.restored,p.recalled,p===active].join(":")).join("|");
 if(key===ledgerKey)return;ledgerKey=key;list.replaceChildren();
 if(!chosen.length){let small=document.createElement("p");small.className="empty-memory";small.textContent="Os primeiros gestos ficam aqui guardados.";list.append(small);return}
 for(const p of chosen){
  let button=document.createElement("button");button.className="memory-card"+(p===active?" selected":"");button.setAttribute("aria-pressed",String(p===active));
  let thumb=newSurface(150,84);thumb.setAttribute("aria-hidden","true");drawLayerPreview(thumb,p,fragmentBounds(p),true);
  let text=document.createElement("span");text.className="memory-card-info";
  let state=document.createElement("strong");state.textContent=p.eroded&&!p.restored?"Erodido":p.restored?"Evocado":p.recalled?"Regresso":"Inscrito";
  let age=document.createElement("small");age.textContent=elapsed(p.born);text.append(state,age);button.append(thumb,text);
  button.onclick=()=>{selectedMemory=p;focusMemory(p,"select");ledgerKey=null;ledgerAt=-1;memoryLedger();eventText("Estrato selecionado. Erodir ou Recordar transforma este gesto.");dirty=true};
  list.append(button);
 }
}
function updateProfile(levels){
 for(const [id,value] of Object.entries(levels)){$(id).style.transform="scaleX("+clamp(value||0,0,1)+")";}
}
function stats(){
 memoryLedger();
 $("time").textContent=elapsed(t);$("visible").textContent=archive.length;let n=0;for(let i=0;i<N;i++)if(grid[i]>.06)n++;$("latent").textContent=archive.filter(p=>p.eroded&&!p.restored).length;$("lost").textContent=lost;
 if(memoryFocus?.bounds&&running)updateMemoryComparison();
 if(recording)$("recordStatus").textContent=elapsed((performance.now()-recTime)/1000);
}
function frame(now){
 let adt=clamp((now-lastAnalysisAt)/1000,.001,.12);lastAnalysisAt=now;analyseSignal(adt,now);
 if(now-last<29){requestAnimationFrame(frame);return}let dt=clamp((now-last)/1000,.001,.12);last=now;
 if(running)evolve(dt);
 if(dirty)render();if(now-statsAt>350){statsAt=now;stats()}
 requestAnimationFrame(frame);
}
function toggle(value){running=value??!running;$("status").textContent=running?"A evoluir":"Em pausa";$("statusDot").classList.toggle("paused",!running);$("playText").textContent=running?"Pausar evolução":"Retomar evolução";$("playIcon").textContent=running?"Ⅱ":"▶"}
$("play").onclick=()=>toggle();
$("inscribe").onclick=()=>{settleUntil=0;autoAt=t+12;forceUntil=t+5;if(!running)toggle(true);eventText("O pincel é reativado.")}
$("recall").onclick=()=>startOperation("recall",true);
$("erode").onclick=()=>startOperation("erode",true);
$("reset").onclick=()=>{startPainting();toggle(true);render();stats();eventText("Uma nova pintura começa.")};
$("blank").onclick=()=>{startPainting(true);if(sourceMode==="auto")toggle(false);else toggle(true);render();stats();eventText("Tela em branco. Retoma a evolução ou intervém com o dedo.")}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view;document.querySelectorAll("[data-view]").forEach(x=>x.classList.toggle("active",x===b));$("memoryLegend").hidden=view!=="field";$("hint").textContent=view==="field"?"Toca num percurso para escolher uma memória.":"Arrasta sobre a tela para intervir na pintura.";$("hint").classList.remove("hidden");dirty=true});
document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{mode=b.dataset.mode;document.querySelectorAll("[data-mode]").forEach(x=>{x.classList.toggle("selected",x===b);x.setAttribute("aria-pressed",String(x===b))});});
Object.keys(config).forEach(id=>{$(id).oninput=()=>{config[id]=+$(id).value/100;$("out-"+id).textContent=$(id).value+"%"}});
function pointerPoint(e){let r=canvas.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width*W,0,W),y=clamp((e.clientY-r.top)/r.height*H,0,H);
 if(view==="art"){let q=sonicMatter.point(x,y);x=clamp(x-(q.x-x),0,W);y=clamp(y-(q.y-y),0,H)}
 return {x,y}}
canvas.addEventListener("pointerdown",e=>{e.preventDefault();let p=pointerPoint(e);
 if(view==="field"){let best=null,dist=48;for(let a of archive)if(a.layer)for(let q of a.points){let d=hypot(p.x-q.x,p.y-q.y);if(d<dist){dist=d;best=a}}if(best){selectedMemory=best;focusMemory(best,"select");eventText("Gesto selecionado: podes erodir ou recordar.");dirty=true}else showToast("Toca sobre um dos percursos guardados.");return}
 canvas.setPointerCapture(e.pointerId);$("hint").classList.add("hidden");manualPath=pathObject();pointer=makePoint(p.x,p.y,22+config.density*75,.68,config.red,.29,mode==="auto"?"brush":mode);manualPath.points.push(pointer);onLayer(manualPath,pointer,pointer,()=>stamp(pointer.x,pointer.y,rand(0,TAU),pointer.w,.7,pointer.c,pointer.pattern,0,.4));eventText("Intervenção manual — um novo gesto.");dirty=true});
canvas.addEventListener("pointermove",e=>{if(!pointer)return;let p=pointerPoint(e),distance=hypot(p.x-pointer.x,p.y-pointer.y);if(distance<1.6)return;let q=makePoint(p.x,p.y,mix(pointer.w,clamp(15+config.density*68-distance*.25,8,95),.3),.65,config.red,.34,mode==="auto"?"brush":mode);segment(pointer,q,false,1,manualPath);manualPath.points.push(q);if(manualPath.points.length>250){archivePath(manualPath);manualPath=pathObject();manualPath.points.push(q)}pointer=q;dirty=true});
function releasePointer(){if(!pointer)return;archivePath(manualPath);manualPath=null;pointer=null;dirty=true;eventText("O gesto manual ficou guardado.")}
canvas.addEventListener("pointerup",releasePointer);canvas.addEventListener("pointercancel",releasePointer);

function dl(blob,name){let url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000)}
$("saveImg").onclick=()=>{let old=view;view="art";render();canvas.toBlob(b=>{if(b){dl(b,"Palimpsest-"+Date.now()+".png");showToast("Imagem exportada.")}},"image/png");view=old;dirty=true};
$("record").onclick=()=>{
 if(recording){recording.stop();$("record").classList.remove("recording");$("record").innerHTML='<span class="rec-dot"></span> Gravar evolução';return}
 if(!canvas.captureStream||!window.MediaRecorder){showToast("Este navegador não suporta gravação de vídeo.");return}
 try{if(view!=="art")document.querySelector('[data-view="art"]').click();let stream=canvas.captureStream(24),mime=["video/webm;codecs=vp9","video/webm","video/mp4"].find(m=>MediaRecorder.isTypeSupported(m));let r=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:5000000}:{});recParts=[];r.ondataavailable=e=>{if(e.data.size)recParts.push(e.data)};r.onstop=()=>{let type=r.mimeType||"video/webm";dl(new Blob(recParts,{type}),"Palimpsest-"+Date.now()+(type.includes("mp4")?".mp4":".webm"));stream.getTracks().forEach(x=>x.stop());recording=null;$("recordStatus").textContent="";showToast("Vídeo exportado.")};r.onerror=()=>{recording=null;$("record").classList.remove("recording");$("record").innerHTML='<span class="rec-dot"></span> Gravar evolução';showToast("Não foi possível gravar.")};r.start(500);recording=r;recTime=performance.now();$("record").classList.add("recording");$("record").innerHTML='<span class="rec-dot"></span> Terminar gravação';showToast("A gravar a tela, sem som.")}catch(e){showToast("Não foi possível iniciar a gravação.")}
};
$("presentation").onclick=()=>{$("artWrap").classList.add("projection");$("hint").classList.add("hidden")};$("closeProjection").onclick=()=>$("artWrap").classList.remove("projection");window.addEventListener("keydown",e=>{if(e.key==="Escape")$("artWrap").classList.remove("projection")});
$("info").onclick=()=>$("about").showModal();$("closeInfo").onclick=$("closeInfo2").onclick=()=>$("about").close();
selectSource("auto");startPainting();render();stats();requestAnimationFrame(frame);
