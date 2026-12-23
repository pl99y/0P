// Procedural optical depth in a spiralling flow. Build once and composite at two speeds.
import {hash,clamp} from './surface.js?v=engine1'
const mix=(a,b,t)=>a+(b-a)*t
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),n=i+917*j
 const a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b)
 return mix(mix(hash(n),hash(n+1),u),mix(hash(n+917),hash(n+918),u),v)
}
function texture(size){
 const c=document.createElement('canvas')
 c.height=c.width=size
 const ctx=c.getContext('2d'),im=ctx.createImageData(size,size),p=im.data
 const height=new Float32Array(size*size)
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=2*i/size-1,y=2*j/size-1,r=Math.hypot(x,y)
  if(r>1)continue
  const a=Math.atan2(y,x)+5.6*r+.42*noise(x*4+24,y*4)
  const u=Math.cos(a)*r,v=Math.sin(a)*r
  let n=0
  for(let f=6,w=.49;f<=192;f*=2,w*=.54)n+=w*noise(41+u*f,v*f+8)
  const b=a*3+n*3.8
  const bands=.17*Math.cos(b)+.1*Math.sin(2*b+1.7)+.055*Math.cos(4*b+r*12)
  const ring=Math.exp(-((r-.082)**2)/.0013)
  const wall=clamp((r-.043+.006*(n-.5))/.016)
  const d=.95*Math.exp(-r*r*7)+.24-r*.36+bands*clamp((r-.14)*5)+(n-.5)*1.55
  height[j*size+i]=clamp((d+.28*ring)*1.04)*wall*clamp((1-r)*4)
  const shadow=height[j*size+i]-(height[(j-2)*size+i-1]||0)
  const value=clamp(.33+.46*d+.22*ring+shadow*.55+(n-.5)*.53)
  const k=(j*size+i)*4
  p[k]=104+151*value;p[k+1]=124+131*value;p[k+2]=148+107*value;p[k+3]=255*height[j*size+i]
 }
 ctx.putImageData(im,0,0)
 return c
}
let clouds,smoke,glow,buffer
function layer(){
 if(!buffer){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=338
  buffer=canvas.getContext('2d')
 }
 buffer.setTransform(.25,0,0,.25,0,0)
 buffer.clearRect(0,0,2048,1352)
 return buffer
}
export function cyclone(dest,t,power,lat){
 const ctx=layer()
 clouds=clouds||texture(512)
 const turn=lat<0?1:-1
 ctx.save()
 dest.save();dest.globalCompositeOperation='source-atop'
 ctx.imageSmoothingEnabled=true
 ctx.translate(1024+230*Math.sin(t*.11),663+44*Math.sin(t*.16));ctx.scale(1,.56*turn)
 ctx.fillStyle='#08182988';ctx.fillRect(-1700,-1550,3400,3100)
 ctx.rotate(t*.095)
 const r=990+power*320
 ctx.globalAlpha=.89+.11*power;ctx.drawImage(clouds,-r,-r,2*r,2*r)
 ctx.rotate(t*.041+.23);ctx.globalAlpha=.39;ctx.drawImage(clouds,-r,-r,2*r,2*r)
 ctx.restore()
 dest.imageSmoothingEnabled=true
 dest.drawImage(ctx.canvas,0,0,2048,1352)
 dest.restore()
}
function puff(center,edge){
 const c=document.createElement('canvas')
 c.width=c.height=64
 const d=c.getContext('2d'),g=d.createRadialGradient(32,32,1,32,32,32)
 g.addColorStop(0,center);g.addColorStop(.6,edge);g.addColorStop(1,'transparent')
 d.fillStyle=g;d.fillRect(0,0,64,64)
 return c
}
let source,fronts
function clusters(points){
 const ignition=[]
 for(let i=0;i<points.length;i+=Math.max(1,Math.floor(points.length/100))){
  const p=points[i]
  if(!ignition.some(q=>Math.hypot(p.x-q.x,2*(p.y-q.y))<450))ignition.push(p)
  if(ignition.length===5)break
 }
 return points.map(p=>{
  let d=Infinity
  for(const q of ignition)d=Math.min(d,Math.hypot(p.x-q.x,1.9*(p.y-q.y))+50*Math.sin(p.y*.024)+q.r*170)
  return {p,d}
 })
}
export function wildfire(ctx,t,points){
 if(!points.length)return
 if(source!==points){source=points;fronts=clusters(points)}
 smoke=smoke||puff('#514b4ae0','#93837e72')
 glow=glow||puff('#ffda51ff','#ff480080')
 ctx.save()
 ctx.imageSmoothingEnabled=true
 const front=340+140*Math.sin(t*.26)
 const haze=layer()
 haze.save()
 const active=fronts.filter(v=>Math.abs(v.d-front)<48)
 for(const {p,d} of active){
  if(p.r<.7)continue
  for(let i=0;i<5;i++){
   const age=((p.r*31+t*.21)%1+i)/5
   const u=p.x+age*age*170+Math.sin(age*8+p.r*40)*9,v=p.y-age*169
   const w=42+age*137
   haze.globalAlpha=.5*(1-age)**1.4
   haze.drawImage(smoke,u-w*.55,v-w*.63,w*1.1,w)
  }
 }
 haze.restore()
 ctx.drawImage(haze.canvas,0,0,2048,1352)
 for(const {p,d} of active){
  const heat=1-Math.abs(d-front)/48
  const h=(.8+.22*Math.sin(t*11+p.n))*heat
  ctx.globalAlpha=.44*h;ctx.drawImage(glow,p.x-23,p.y-20,46,34)
  ctx.globalAlpha=.93;ctx.fillStyle='#cc3212'
  ctx.fillRect(p.x-6,p.y-4*h,13,3+5*h)
  ctx.fillStyle='#ff721e';ctx.fillRect(p.x-5,p.y-8*h,10,2+7*h)
  ctx.fillStyle='#ffda70';ctx.fillRect(p.x-3,p.y-5*h,5,1+5*h)
  if(p.r>.75){ctx.globalAlpha=h;ctx.fillRect(p.x+3,p.y-13*h,2,3)}
 }
 ctx.restore()
}
