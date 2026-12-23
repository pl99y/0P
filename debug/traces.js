// Synthetic vectors share one coordinate frame across the whole sample.
import {hash} from '../fine/surface.js?v=engine1'
const samples=[['plain',2,93,112],['ridge',3,79,65],['bay',2,103,105]]
const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]
let cached
export async function sketch(site){
 const [,f,,x,y]=site.key.split(':').map(Number)
 const name=samples.find(([,g,a,b])=>g===f&&Math.abs(a-x)<=2&&Math.abs(b-y)<=2)?.[0]
 if(!name)return null
 if(cached?.name===name)return cached
 const r=await fetch(new URL('./'+name+'-sites.json',import.meta.url))
 if(!r.ok)throw Error('sample unavailable')
 const doc=await r.json()
 const paths=[]
 function unpack(width,a,b,line){
  const coords=[[a,b]]
  let l=a,t=b,h=a,k=b
  for(const d of line){
   a+=dirs[d][0];b+=dirs[d][1]
   l=Math.min(l,a);h=Math.max(h,a);t=Math.min(t,b);k=Math.max(k,b)
   coords.push([a,b])
  }
  paths.push({width,coords,l,t,h,k})
 }
 for(const row of doc.rivers)unpack(...row)
 for(const row of doc.roads)unpack(0,...row)
 return cached={...doc,name,paths}
}
export function decorate(doc,region,view,pix){
 const center=region.find(p=>!p.x&&!p.y)
 const [,f,,tx,ty]=center.site.key.split(':').map(Number)
 const {width:w,height:h,left,top,ratio:R}=view
 const x0=(tx-doc.x+2)*128,y0=(ty-doc.y+2)*128
 const tiles=new Map(region.map(p=>[p.x+8*p.y,p]))
 const layer=new OffscreenCanvas(w,h),c=layer.getContext('2d',{willReadFrequently:true})
 c.putImageData(new ImageData(new Uint8ClampedArray(pix.buffer),w,h),0,0)
 c.lineCap=c.lineJoin='round'
 function project(a,b){
  const x=a-x0,y=b-y0,dx=Math.floor(x/128),dy=Math.floor(y/128)
  if(Math.abs(dx)>1||Math.abs(dy)>1)return
  const p=tiles.get(dx-dy*8)
  if(!p)return
  const u=x-dx*128,v=128-y+dy*128,i=Math.min(127,Math.floor(u)),j=Math.min(127,Math.floor(v)),n=i+j*129
  const mix=m=>(m[n]*(1-u+i)+m[n+1]*(u-i))*(1-v+j)+(m[n+129]*(1-u+i)+m[n+130]*(u-i))*(v-j)
  if(mix(p.mask)<128)return
  return [(1024+(x+y-128)*8-left)*R,(255+(x-y+128)*4-mix(p.Z)-top)*R,p]
 }
 function stroke(color,width){
  c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 const targets=[]
 for(const path of doc.paths){
  const {width:g,coords,l,t,h:hi,k}=path
  if((1024+(hi+k-x0-y0-128)*8-left)*R< -10||(1024+(l+t-x0-y0-128)*8-left)*R>w+10||
     (255+(hi-t-x0+y0+128)*4-top)*R< -10||(35+(l-k-x0+y0+128)*4-top)*R>h+10)continue
  if(R<.4&&g===1)continue
  const width=g?Math.max(.55+g*.17,[0,.42,.86,1.65,2.6][g]*R):Math.max(.75,.29*R)
  c.beginPath()
  let last=null
  for(const [a,b] of coords){
   const bend=g?.32:.08
   const p=project(a+bend*(hash(a*779+b)-.5),b+bend*(hash(b*337+a)-.5))
   if(!p){if(last)c.lineTo(last[0],last[1]);last=null;continue}
   if(!last)c.moveTo(p[0],p[1])
   else {
    if(g&&R>1){
     const sign=(hash(17*a+479*b)-.5)*R
     c.quadraticCurveTo(last[0]+sign,last[1]-sign,(p[0]+last[0])/2,(p[1]+last[1])/2)
    }else c.quadraticCurveTo(last[0],last[1],(p[0]+last[0])/2,(p[1]+last[1])/2)
   }
   last=p
  }
  if(last)c.lineTo(last[0],last[1])
  if(g){
   stroke('#244e42a8',width*1.9)
   stroke(g>2?'#328ca5':'#397e90',width)
   if(R>=1)stroke('#ade9daae',width*.26)
  }else{
   stroke('#493e33bf',width*2.3)
   stroke('#d5b68b',width)
   if(R>=2){c.setLineDash([1.5*R,3.6*R]);stroke('#72614d',width*.7);c.setLineDash([])}
  }
 }
 for(const [a,b,hub] of doc.towns){
  const point=project(a,b)
  if(!point)continue
  const [X,Y,p]=point
  if(p===center)targets.push([(X/R+left),(Y/R+top),hub])
  if(X< -50*R||Y< -50*R||X>w+50*R||Y>h+50*R)continue
  const seed=7919*a+b
  const rnd=i=>hash(seed+i*131)
  // Area-equivalent local cell pitch in metres on a cube face.
  const pitch=6371000/8192/(1+((doc.x-2+a/128)/64-1)**2+((doc.y-2+b/128)/64-1)**2)**.75
  const unit=8*R/pitch
  c.save();c.transform(unit,unit*.5,-unit,unit*.5,X,Y)
  if(R<1){
   c.fillStyle='#977e61bf'
   c.fillRect(-600,-470,1200,940)
   c.restore();continue
  }
  const overgrowth=p.state.cover
  // Old service roads, overgrown foundations and individual roofs (metres).
  for(let j=-3;j<=3;j++)for(let i=-4;i<=4;i++){
   const id=(j+3)*9+i+4,px=i*205,py=j*180
   if(i*i+j*j*1.3>(hub?15:8)+rnd(id)*5)continue
   const check=project(a+px/pitch,b-py/pitch)
   if(!check)continue
   const rise=check[1]-Y-unit*(px+py)*.5
   if(Math.abs(rise)>R*4)continue
   c.save();c.translate(rise/unit,rise/unit)
   if(rnd(id+271)>.78&&id!==31){
    c.fillStyle='#acaa6380';c.fillRect(px-90,py-78,185,155)
    c.fillStyle='#486a4270'
    for(let r=0;r<6;r++)c.fillRect(px-90,py-70+r*24,185,9)
    c.restore();continue
   }
   c.fillStyle=rnd(id+110)>.4?'#786e5480':'#b99e7294'
   c.fillRect(px-90,py-76,181,153)
   c.fillStyle='#d4b88d';c.fillRect(px-99,py-90,197,8);c.fillRect(px-102,py-90,7,180)
   if(R<2){c.restore();continue}
   for(let n=0;n<6;n++){
    const q=500+id*100+n*9
    if(rnd(q)<.1+overgrowth*.32)continue
    const industrial=hub&&i===0&&j===0
    const x=px-80+(n%3)*54+10*rnd(q+1),y=py-65+Math.floor(n/3)*65
    const W=industrial?46:13+26*rnd(q+2),H=industrial?53:15+29*rnd(q+3)
    c.fillStyle='#343f39';c.fillRect(x+9,y+9,W,H)
    c.fillStyle=rnd(q+4)<.4?'#9d5537':'#b9b5a1';c.fillRect(x,y,W,H)
    c.fillStyle='#e2d1ac';c.fillRect(x,y,W,H*.22)
    if(rnd(q+5)<.42){
     c.fillStyle='#454b40';c.fillRect(x+W*.22,y+H*.25,W*.62,H*.58)
    }
   }
   c.fillStyle='#344c36a6'
   for(let t=0;t<overgrowth*7;t++)c.fillRect(px-92+rnd(id*31+t)*162,py-75+rnd(id*41+t)*132,19,18)
   c.restore()
  }
  if(hub&&R>=2){
   for(let m=0;m<3;m++){
    c.beginPath();c.arc(95,18+m*42,17,0,Math.PI*2)
    c.fillStyle='#c1bba9';c.fill();stroke('#595444',5)
   }
   c.fillStyle='#463f37';c.fillRect(-83,-65,155,112)
   c.fillStyle='#cb7447';c.fillRect(-95,-79,155,112)
   for(let i=0;i<4;i++){
    c.fillStyle='#ecc194';c.fillRect(-95,-79+i*28,155,6)
    c.fillStyle='#824233';c.fillRect(-95,-65+i*28,155,11)
   }
   c.fillStyle='#42473e';c.fillRect(-62,-52,28,34)
  }
  c.restore()
 }
 const pixels=c.getImageData(0,0,w,h)
 return {targets:targets.sort((a,b)=>b[2]-a[2]),pixels}
}
