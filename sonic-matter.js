"use strict";
// An elastic, locally forced displacement field for the pigment, independent of the paper.
// In the browser the texture is warped on the GPU; the inverse-sampled Canvas fallback uses the same field.
class SonicMatter{
 constructor(w,h){
  this.w=w;this.h=h;this.nx=27;this.ny=19;this.n=this.nx*this.ny;this.max=114;
  this.x=new Float32Array(this.n);this.y=new Float32Array(this.n);this.rx=new Float32Array(this.n);this.ry=new Float32Array(this.n);this.buf=new Uint8Array(this.n*4);
  this.reset();this.canvas=document.createElement("canvas");this.canvas.width=w;this.canvas.height=h;
  this.gpu=this.openGPU();this.canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();this.gpu=null});this.canvas.addEventListener("webglcontextrestored",()=>{this.gpu=this.openGPU()});
 }
 reset(){this.x.fill(0);this.y.fill(0);this.rx.fill(0);this.ry.fill(0);this.clock=0;this.pulses=[];this.serial=null;this.energy=0;this.low=0;this.mid=0;this.high=0;this.attack=0;this.strength=0;this.maxMotion=0;this.center={x:this.w*.5,y:this.h*.5};this.second={...this.center};this.encode();}
 clamp(v,a,b){return Math.max(a,Math.min(b,v))}
 smooth(a,b,dt,speed){return a+(b-a)*(1-Math.exp(-dt*speed))}
 update(dt,signal,origin,second){
  const c=(v,a,b)=>this.clamp(v,a,b);this.clock+=dt;
  const response=c(signal.response??.78,0,1)*1.16,amp=signal.quiet?0:c(signal.level,0,1);
  this.energy=this.smooth(this.energy,amp,dt,amp>this.energy?15:4.7);
  this.low=this.smooth(this.low,amp*Math.sqrt(c(signal.low,0,1)),dt,8.5);
  this.mid=this.smooth(this.mid,amp*Math.sqrt(c(signal.mid,0,1)),dt,9.5);
  this.high=this.smooth(this.high,amp*Math.sqrt(c(signal.high,0,1)),dt,13);
  this.attack=this.smooth(this.attack,signal.quiet?0:c(signal.pulse||0,0,1),dt,16);
  this.strength=response;
  this.center.x=this.smooth(this.center.x,origin.x,dt,4);this.center.y=this.smooth(this.center.y,origin.y,dt,4);
  this.second.x=this.smooth(this.second.x,second.x,dt,3);this.second.y=this.smooth(this.second.y,second.y,dt,3);
  let emitted=null;
  if(signal.id!==this.serial){
   this.serial=signal.id;
   if(!signal.quiet&&signal.attack>.13&&response>.01){
    emitted={x:origin.x,y:origin.y,power:c(signal.attack,0,1),low:c(signal.low,0,1),mid:c(signal.mid,0,1),high:c(signal.high,0,1),age:0,turn:Math.sin(this.clock*7.31+signal.id*2.7)>0?1:-1};
    this.pulses.push(emitted);if(this.pulses.length>5)this.pulses.shift();
   }
  }
  for(const p of this.pulses)p.age+=dt;
  this.pulses=this.pulses.filter(p=>p.age<1.38);
  let most=0;
  for(let j=0;j<this.ny;j++)for(let i=0;i<this.nx;i++){
   let k=i+j*this.nx,px=i/(this.nx-1)*this.w,py=j/(this.ny-1)*this.h;
   let dx=px-this.center.x,dy=py-this.center.y,d=Math.hypot(dx,dy)+.01,ux=dx/d,uy=dy/d;
   let r=Math.exp(-d*d/(480*480)),r2=Math.exp(-((px-this.second.x)**2+(py-this.second.y)**2)/(480*480));
   let phase=this.clock*.9,breath=.60+.40*Math.sin(phase*1.9+d*.007);
   // Broad swelling is strongest for bass; midrange shears the stroke along a moving fluid current.
   let core=d/(d+95),radial=(23+32*breath)*this.low*r*core,swirl=this.mid*(23+15*Math.sin(phase+d*.009))*r*core;
   let hi=this.high*16*(.6*r+.4*r2),tx=ux*radial-uy*swirl+hi*Math.sin(py*.046+px*.016+this.clock*8.6),
    ty=uy*radial+ux*swirl+hi*Math.cos(px*.041-py*.013-this.clock*8.1);
   // A second, slower flow moves different parts of the painting in opposing directions.
   tx+=this.mid*26*r2*Math.sin(py*.011+phase*1.8);ty+=this.mid*18*r2*Math.cos(px*.013-phase*1.4);
   // Percussive transients travel through existing pigment; no graphic ring is drawn.
   for(const p of this.pulses){
    let xx=px-p.x,yy=py-p.y,dd=Math.hypot(xx,yy)+.01,a=p.age,
      radius=a*(330+170*p.low),spread=119+110*p.low+32*a,
      wave=Math.exp(-(((dd-radius)/spread)**2))*Math.exp(-a*2.0)*p.power*(66+44*p.low)*(dd/(dd+86)),
      scatter=wave*(.13+.28*p.high)*Math.sin(dd*.022+this.clock*7+p.turn*2);
    tx+=(xx/dd)*wave+(-yy/dd)*scatter*p.turn;
    ty+=(yy/dd)*wave+(xx/dd)*scatter*p.turn;
   }
   // Taper at the sheet's margins; retain a small amount of irreversible displacement.
   let edge=c(Math.min(px,this.w-px,py,this.h-py)/86,0,1);
   tx*=response*edge;ty*=response*edge;
   let persistence=(amp>.05||this.pulses.length)?(.037+.018*this.low):0;
   this.rx[k]=c(this.rx[k]*Math.exp(-dt*.0025)+tx*dt*persistence,-28,28);
   this.ry[k]=c(this.ry[k]*Math.exp(-dt*.0025)+ty*dt*persistence,-28,28);
   this.x[k]=this.smooth(this.x[k],c(tx+this.rx[k],-this.max,this.max),dt,tx||ty?18:6);
   this.y[k]=this.smooth(this.y[k],c(ty+this.ry[k],-this.max,this.max),dt,tx||ty?18:6);
   most=Math.max(most,Math.abs(this.x[k]),Math.abs(this.y[k]));
  }
  this.maxMotion=most;this.encode();return emitted;
 }
 encode(){
  for(let i=0;i<this.n;i++){let k=i*4;this.buf[k]=Math.round(this.clamp(this.x[i]/this.max*.5+.5,0,1)*255);this.buf[k+1]=Math.round(this.clamp(this.y[i]/this.max*.5+.5,0,1)*255);this.buf[k+2]=0;this.buf[k+3]=255}
 }
 point(px,py){
  let x=this.clamp(px/this.w*(this.nx-1),0,this.nx-1.00001),y=this.clamp(py/this.h*(this.ny-1),0,this.ny-1.00001),i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,k=i+j*this.nx;
  const sample=u=>(u[k]*(1-a)+u[k+1]*a)*(1-b)+(u[k+this.nx]*(1-a)+u[k+this.nx+1]*a)*b;
  return {x:px+sample(this.x),y:py+sample(this.y)};
 }
 openGPU(){
  try{
   const gl=this.canvas.getContext("webgl",{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true,powerPreference:"high-performance"});
   if(!gl||!gl.createShader)return null;
   function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
   const vs=shader(gl.VERTEX_SHADER,"attribute vec2 a_pos; varying vec2 uv; void main(){uv=a_pos*.5+.5;gl_Position=vec4(a_pos,0.,1.);}");
   const fs=shader(gl.FRAGMENT_SHADER,`
precision mediump float;
varying vec2 uv;
uniform sampler2D matter;
uniform sampler2D motion;
uniform vec2 res;
uniform float span;
uniform float bleed;
uniform float treble;
uniform float phase;
void main(){
 vec2 d=(texture2D(motion,vec2(uv.x,1.-uv.y)).rg*2.-1.)*span/ res;
 d.y=-d.y;
 vec2 src=uv-d;
 vec2 dryGrain=vec2(sin(uv.y*174.+uv.x*38.+phase*7.9),cos(uv.x*161.-uv.y*58.-phase*7.1))*treble/res;
 vec4 ink=texture2D(matter,src+dryGrain);
 // Drag the wet edge rather than drawing a superimposed effect.
 vec4 drag=texture2D(matter,src-d*.18);
 vec4 tail=texture2D(matter,src-d*.34);
 gl_FragColor=mix(ink,drag*.76+tail*.24,bleed);
}
`);
   let program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);let buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
   let pos=gl.getAttribLocation(program,"a_pos");gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
   function tex(unit,w,h){gl.activeTexture(gl.TEXTURE0+unit);let tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);return tex}
   let mt=tex(0,this.w,this.h),ft=tex(1,this.nx,this.ny);
   gl.uniform1i(gl.getUniformLocation(program,"matter"),0);gl.uniform1i(gl.getUniformLocation(program,"motion"),1);
   gl.uniform2f(gl.getUniformLocation(program,"res"),this.w,this.h);gl.uniform1f(gl.getUniformLocation(program,"span"),this.max);
   gl.viewport(0,0,this.w,this.h);
   return {gl,program,mt,ft,bleed:gl.getUniformLocation(program,"bleed"),treble:gl.getUniformLocation(program,"treble"),phase:gl.getUniformLocation(program,"phase")};
  }catch(e){return null}
 }
 draw(ctx,matter){
  if(this.maxMotion<1.2){ctx.drawImage(matter,0,0);return}
  if(this.gpu){
   try{
    let {gl,mt,ft,bleed,treble,phase}=this.gpu;
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,mt);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,matter);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,ft);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,this.nx,this.ny,gl.RGBA,gl.UNSIGNED_BYTE,this.buf);
    gl.uniform1f(bleed,this.clamp((this.low*.2+this.attack*.14)*this.strength,0,.24));
    gl.uniform1f(treble,this.high*this.strength*6.8);gl.uniform1f(phase,this.clock%120);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);ctx.drawImage(this.canvas,0,0);return;
   }catch(e){this.gpu=null}
  }
  // The CPU path uses inverse sampling instead of independently clipped triangles.
  // This preserves the pigment's continuity, including on devices with no WebGL.
  this.drawRaster(ctx,matter);
 }
 drawRaster(ctx,matter){
  if(!this.fallback){
   const ratio=(typeof innerWidth!=="undefined"&&innerWidth<700)?.48:.62;
   const source=document.createElement("canvas"),out=document.createElement("canvas");
   source.width=out.width=Math.round(this.w*ratio);source.height=out.height=Math.round(this.h*ratio);
   const a=source.getContext("2d",{willReadFrequently:true}),b=out.getContext("2d");
   this.fallback={source,out,a,b,result:b.createImageData(out.width,out.height)};
  }
  const {source,out,a,b,result}=this.fallback,sw=source.width,sh=source.height,scaleX=sw/this.w,scaleY=sh/this.h;
  a.clearRect(0,0,sw,sh);a.drawImage(matter,0,0,sw,sh);
  const input=a.getImageData(0,0,sw,sh).data,dst=result.data,nx=this.nx,ny=this.ny,fx=this.x,fy=this.y;
  const stepX=(nx-1)/(sw-1),stepY=(ny-1)/(sh-1);
  let k=0;
  for(let y=0;y<sh;y++){
   let gy=Math.min(ny-1.00001,y*stepY),j=gy|0,by=gy-j,j0=j*nx,j1=j0+nx;
   for(let x=0;x<sw;x++,k+=4){
    let gx=Math.min(nx-1.00001,x*stepX),i=gx|0,bx=gx-i;
    let u=j0+i,v=j1+i,dx0=fx[u]+(fx[u+1]-fx[u])*bx,dx1=fx[v]+(fx[v+1]-fx[v])*bx;
    let dy0=fy[u]+(fy[u+1]-fy[u])*bx,dy1=fy[v]+(fy[v+1]-fy[v])*bx;
    let sx=x-(dx0+(dx1-dx0)*by)*scaleX,sy=y-(dy0+(dy1-dy0)*by)*scaleY;
    if(sx<0||sy<0||sx>=sw-1||sy>=sh-1){dst[k]=dst[k+1]=dst[k+2]=dst[k+3]=0;continue}
    const ix=sx|0,iy=sy|0,tx=sx-ix,ty=sy-iy,A=(iy*sw+ix)*4,B=A+4,C=A+sw*4,D=C+4;
    const wa=(1-tx)*(1-ty)*input[A+3],wb=tx*(1-ty)*input[B+3],wc=(1-tx)*ty*input[C+3],wd=tx*ty*input[D+3],alpha=wa+wb+wc+wd;
    if(alpha<.4){dst[k]=dst[k+1]=dst[k+2]=dst[k+3]=0;continue}
    dst[k]=(input[A]*wa+input[B]*wb+input[C]*wc+input[D]*wd)/alpha;
    dst[k+1]=(input[A+1]*wa+input[B+1]*wb+input[C+1]*wc+input[D+1]*wd)/alpha;
    dst[k+2]=(input[A+2]*wa+input[B+2]*wb+input[C+2]*wc+input[D+2]*wd)/alpha;dst[k+3]=alpha;
   }
  }
  b.putImageData(result,0,0);ctx.drawImage(out,0,0,this.w,this.h);
 }
}
