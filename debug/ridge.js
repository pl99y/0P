import {sketch,decorate} from './traces.js?v=water1'
import {solve,hydrate} from './basin.js?v=water1'
let doc,report
// Pixel rasterizer. Coordinates in the focus tile's projection, one sea datum.
import {hash,clamp,surface} from '../fine/surface.js?v=engine1'
let region=[],scale
const index=(a,b,q)=>q===0?a+(128-b)*129:q===1?b+a*129:q===2?128-a+b*129:128-b+(128-a)*129
const shade=(c,k)=>0xff000000|Math.min(255,(c&255)*k)|Math.min(255,(c>>8&255)*k)<<8|Math.min(255,(c>>16&255)*k)<<16
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*clamp(t))
// Packed ABGR. The exposed rim forms crust before the insulated core.
function lavaColor(heat,radius,sample){
 const t=clamp(heat*(1.04-.33*radius*radius+.22*(sample-.5)))
 const glow=t*t
 return (25+230*Math.min(1,t*1.62)) | (23-18*t+glow*glow*(sample>.68?215:81))<<8 |
        (28-20*t+glow*glow*(sample>.68?80:18))<<16
}
function noise(x,y,seed){
 const a=Math.floor(x),b=Math.floor(y),k=a+b*4099+seed
 let u=x-a,v=y-b
 u=u*u*(3-2*u);v=v*v*(3-2*v)
 return ((1-u)*hash(k)+u*hash(k+1))*(1-v)+((1-u)*hash(k+4099)+u*hash(k+4100))*v
}
function waterColor(depth,cold){
 return depth<120?blend(cold?[132,201,192]:[123,231,211],cold?[43,115,133]:[21,151,171],depth/120):
    blend(cold?[43,115,133]:[21,151,171],[17,55,92],Math.log(depth/120)/3.5)
}
function prepare(parts,angle){
 const flow=doc?solve(doc,parts):null
 let mapping=0
 report=null
 const old=new Map(region.map(p=>[p.site.key,p]))
 region=parts.map(({tile,state,i,j,turn})=>{
  const {site}=tile
  const cached=old.get(site.key)
  const t=performance.now()
  const cachedFlow=flow&&cached?.flowKey===flow.key&&cached?.supplyKey===flow.supply.join()
  const hydro=cachedFlow?cached.hydro:flow?hydrate(flow,doc,tile,state):null
  mapping+=performance.now()-t
  if(cached&&cached.hydro===hydro)tile.cache=cached.cache
  else if(hydro&&cached?.hydro){
   // Preserve growth and snow ranks if no coastline/lake cell has changed.
   const prior=cached.hydro.mask
   let same=true
   for(let k=0;k<prior.length;k++)if(prior[k]!==hydro.mask[k]){same=false;break}
   if(same&&hydro.h.every((v,k)=>v===cached.hydro.h[k]))tile.cache={...cached.cache,h:hydro.h,m:hydro.mask}
  }
  const local=hydro?{...tile,rawH:hydro.h,rawM:hydro.mask}:tile
  const {h,m,green,snow,wet}=surface(local,hydro?{...state,delta:site.sea}:state)
  if(hydro&&!i&&!j){
   const {marine,fresh,dry}=hydro
   report={marine,fresh,dry,h,m,green,snow,wet}
  }
  const deposits=new Map((state.deposits||[]).map(r=>[r[0],r]))
  const [x,y]=[[i,-j],[j,i],[-i,j],[-j,-i]][angle]
  const q=(turn+angle)%4
  const Z=new Float32Array(129*129),mask=new Uint8Array(Z.length)
  for(let b=0;b<=128;b++)for(let a=0;a<=128;a++){
   const n=index(a,b,q),o=b*129+a
   Z[o]=hydro?(m[n]>=128||hydro.lake[n]?h[n]*scale:0):m[n]>=128?Math.max(0,h[n])*scale:0
   const d=deposits.get((n%129>>3)+16*Math.floor(n/1032))
   if(d&&m[n]>=128){
    const taper=Math.min(n%129%8,Math.floor(n/129)%8,8-n%129%8,8-Math.floor(n/129)%8)/4
    Z[o]=Math.max(0,Z[o]+(d[2]+d[3]+d[4]-d[5])*scale*taper)
   }
   mask[o]=m[n]
  }
  if(hydro&&!i&&!j){
   report.z=new Float32Array(Z.length)
   for(let n=0;n<h.length;n++)report.z[n]=m[n]>=128||hydro.lake[n]?h[n]*scale:0
  }
  let canopy
  if(doc){
   canopy=cached?.canopy
   if(!canopy){
    const [,face,,gx,gy]=site.key.split(':').map(Number)
    canopy=new Float32Array(Z.length)
    for(let n=0;n<Z.length;n++){
     const x=gx*128+n%129,y=gy*128+(n/129|0)
     canopy[n]=noise(x/14,y/14,face)*.52+noise(x/5,y/5,face+13)*.33+noise(x/2,y/2,face+71)*.15
    }
   }
  }
  return {deposits,flowKey:flow?.key,supplyKey:flow?.supply.join(),canopy,hydro,site,cache:local.cache,h,m,green,snow,wet,state,x,y,q,Z,mask}
 }).sort((a,b)=>a.x+a.y-b.x-b.y)
 if(report)report.ms=flow.ms+mapping
}
function raster({width:w,height:h,left,top,ratio}){
 const pix=new Uint32Array(w*h),hit=new Uint16Array(w*h)
 const D=ratio>=8?16:ratio>=2?4:1,half=8*ratio/D
 let cells=0
 for(const p of region){
  const owner=region.indexOf(p)+1
  const {site,Z,mask,green,snow,wet,state,x,y,q}=p
  const cold=Math.abs(site.lat)>48
  const ox=Math.round((1024+(x-y)*1024-left)*ratio)
  const oy=Math.round((255+(x+y)*512-top)*ratio)
  if(ox+1024*ratio<0||ox-1024*ratio>=w||oy-230*ratio>=h||oy+1068*ratio<0)continue
  const sides=[region.find(t=>t.x===x&&t.y===y+1),region.find(t=>t.x===x+1&&t.y===y)]
  for(let b=0;b<128;b++)for(let a=0;a<128;a++){
   const X=ox+(a-b)*8*ratio,Y=oy+(a+b)*4*ratio
   if(X+8*ratio<0||X-8*ratio>=w)continue
   const n=b*129+a,I=Z[n],J=Z[n+1],K=Z[n+129],L=Z[n+130]
   const low=Math.min(I,J,K,L),high=Math.max(I,J,K,L),relief=high-low
   if(Y-(high+10)*ratio>=h||Y+(a===127||b===127?44:10-low)*ratio<0)continue
   const u=index(a,b,q),v=index(a+1,b,q),f=index(a,b+1,q),g=index(a+1,b+1,q)
   const id=Math.min(u,v,f,g),seed=id+site.seed*16741
   const dxCell=id%129,dyCell=Math.floor(id/129)
   const cell=(dxCell>>3)+16*(dyCell>>3)
   const deposit=p.deposits.get(cell)
   const heat=deposit?.[2]?clamp(((state.coolUntil?.[cell]??state.tick+12)-state.tick)/12):0
   const height=(p.h[u]+p.h[v]+p.h[f]+p.h[g])*.25
   const depth=Math.max(0,-height)
   const ocean=waterColor(depth,cold)
   const patch=hash((id%129>>2)+41*(id/516|0))*.6+hash(seed)*.4
   const trees=green[id]&&!snow[id]&&!wet[id]&&height<Math.max(600,4100-Math.abs(site.lat)*42)
   let c=green[id]?blend([161,178,88],[61,125,86],state.moisture):
    blend([193,155,100],[105,111,114],height/2700+relief*.013+state.damage*.5)
   if(trees)c=blend(cold?[30,77,74]:[21,95,66],cold?[106,155,124]:[112,179,79],patch)
   if(wet[id])c=blend(c,[53,134,155],.7)
   if(snow[id])c=blend([173,201,222],[248,252,255],patch)
   const ground=c[0]|c[1]<<8|c[2]<<16,sea=ocean[0]|ocean[1]<<8|ocean[2]<<16
   const mixed=Math.min(mask[n],mask[n+1],mask[n+129],mask[n+130])<128&&Math.max(mask[n],mask[n+1],mask[n+129],mask[n+130])>=128
   const amp=Math.max(0,Math.min(3,.18*relief+.17,low*.25))
   const origin=site.seed*3451
   const ax=u%129,ay=u/129|0,bx=v%129-ax,by=(v/129|0)-ay,cx=f%129-ax,cy=(f/129|0)-ay
   const detail=(i,j)=>{
    const r=i/D,t=j/D
    const base=(I+(J-I)*r)*(1-t)+(K+(L-K)*r)*t
    if(!i||!j||i===D||j===D)return base
    const ex=ax+r*bx+t*cx,ey=ay+r*by+t*cy
    const wave=noise(ex*3,ey*3,origin)-.5+.33*(noise(ex*9,ey*9,origin)-.5)
    return base+amp*16*r*(1-r)*t*(1-t)*wave
   }
   for(let j=0;j<D;j++)for(let i=0;i<D;i++){
    const U=X+(i-j)*half,V=Y+(i+j)*half*.5
    if(U+half<=0||U-half>=w)continue
    const A=D===1?I:detail(i,j),B=D===1?J:detail(i+1,j),C=D===1?K:detail(i,j+1),E=D===1?L:detail(i+1,j+1)
    const r=(i+.5)/D,t=(j+.5)/D
    const sample=hash(seed*313+((v-u)*(2*i+1)+(f-u)*(2*j+1)))
    const land=((1-r)*mask[n]+r*mask[n+1])*(1-t)+((1-r)*mask[n+129]+r*mask[n+130])*t+(mixed?(sample-.5)*22:0)
    const lit=(.63+.61*clamp(.57+((A-E)*.5+C-B)*D*.054))*(1-.14*state.damage-.12*state.water)
    let water=sea,soil=ground
    if(D>1&&land<170){
     const z=(p.h[u]*(1-r)+p.h[v]*r)*(1-t)+(p.h[f]*(1-r)+p.h[g]*r)*t
     const rgb=waterColor(Math.max(0,-z),cold)
     water=rgb[0]|rgb[1]<<8|rgb[2]<<16
    }
    if(D>1&&land>=128){
     const ex=ax+r*bx+t*cx,ey=ay+r*by+t*cy
     const grove=noise(ex*2,ey*2,origin)+.4*noise(ex*7,ey*7,origin+37)
     if(trees&&grove<.43)soil=0x6b9f92
     if(snow[id]&&relief>3&&grove<.39)soil=0x908577
     soil=shade(soil,.78+.32*grove)
    }
    if(p.canopy&&land>=128&&!wet[id]&&height<3900){
     const m=p.canopy
     const belt=((1-r)*m[u]+r*m[v])*(1-t)+((1-r)*m[f]+r*m[g])*t
     const canopy=belt+.055*(sample-.5)+.48*(state.cover-.5)+.08*(state.moisture-.5)
     const micro=D===1?sample:noise((ax+r*bx+t*cx)*3,(ay+r*by+t*cy)*3,origin+15)
     const frost=state.snow+(belt-.5)*1.6+(micro-.5)*.32+(height-site.base)/1900
     if(state.snow>0&&(state.snow>=.99||frost>.5)){
      soil=shade(0xede0ce,.86+micro*.16)
     }else if(canopy>.48&&state.cover>.02){
      const crown=canopy>.64?0x415d24:canopy>.56?0x477e38:0x58974e
      soil=shade(crown,.74+micro*.36+sample*.14)
     }else if(state.cover>.15){
      soil=shade(canopy>.40?0x75b08a:0x87bfc5,.86+micro*.21+sample*.06)
     }
    }
    if(p.hydro){
     const {bank,lake}=p.hydro
     const riparian=bank[u]*(1-r)*(1-t)+bank[v]*r*(1-t)+bank[f]*(1-r)*t+bank[g]*r*t
     const deep=lake[u]*(1-r)*(1-t)+lake[v]*r*(1-t)+lake[f]*(1-r)*t+lake[g]*r*t
     if(deep>0){
      water=shade(0x968237,.86+.26/(1+deep))
      if(land>=128)soil=0x648568
     }else if(land>=128&&riparian>.51&&!snow[id]&&state.cover>.1){
      soil=shade(soil,.80+.15*sample)
     }
    }
    let color=mixed&&land<170&&land>94?(land<128?0xffe1fff4:0xffa6daf7):
     land<128?shade(water,.98+sample*.04):shade(soil,lit*(trees?.8+sample*.4:.94+sample*.12))
    if(deposit){
     const [,pool,hot,rock,soil,pit]=deposit
     const dx=ax+bx*r+cx*t,dy=ay+by*r+cy*t
     const rim=noise(dx*1.3,dy*1.3,origin)-.5
     const radius=Math.hypot(dx%8-4,dy%8-4)+rim*.92
     const size=Math.min(3.6,1.6+Math.sqrt(pool+hot+rock+soil+pit)*.43)
     if(radius<size+sample*.25){
      const surface=hot?lavaColor(heat,radius/size,sample):pool&&radius<size*((rock||soil)?.58:.86)?(radius<size*.45?0xb48029:0xdfc65a):
       soil&&(!rock||sample>.4)?0x558bba:rock?0x1c1719:radius<size*.61?0x312331:0x708ca3
      color=shade(surface,.73+sample*.41)
     }
    }
    cells++
    for(let dx=-half;dx<half;dx++){
     const xx=U+dx
     if(xx<0||xx>=w)continue
     const frac=Math.abs(dx+.5)/half,mid=dx<0?C:B
     let start=Math.round(V+half*.5*frac-((1-frac)*A+frac*mid)*ratio)
     let end=Math.round(V+half*(1-.5*frac)-((1-frac)*E+frac*mid)*ratio)
     const front=dx<0?b===127&&j===D-1:a===127&&i===D-1
     const other=sides[dx<0?0:1]
     if(front&&(!other||(!p.hydro&&other.state.delta!==state.delta))){
      const stop=other?end+Math.ceil(Math.max(0,state.delta-other.state.delta)*scale*ratio):Math.round(V+half*(1-.5*frac)+36*ratio)
      for(let yy=Math.max(0,end);yy<Math.min(h,stop);yy++)pix[yy*w+xx]=shade(color,yy-end<3*ratio?.68:.44)
     }
     for(let yy=Math.max(0,start);yy<Math.min(h,end);yy++){
      const grain=hash((yy-V)*257+dx+seed+i*2571+j*331)
      hit[yy*w+xx]=(owner<<8)|cell
      pix[yy*w+xx]=land>=128&&grain<.22?shade(color,grain<.11?.8:1.16):color
     }
    }
   }
  }
 }
 return {pix,cells,D,hit}
}
// Draw actual sites only. The gold locator is symbolic; structures use local metre pitch.
function landmarks(view,pix,hit){
 const {width:w,height:h,ratio:r,left,top}=view
 for(const [idx,p] of region.entries()){
  const [,face,,gx,gy]=p.site.key.split(':').map(Number)
  for(const site of p.state.sites){
   const i=site.point,u=4+8*(i%16),v=4+8*(i>>4)
   const [a,b]=[[u,128-v],[v,u],[128-u,v],[128-v,128-u]][p.q]
   const x=Math.round((1024+(p.x-p.y)*1024+8*(a-b)-left)*r)
   const y=Math.round((255+(p.x+p.y)*512+4*(a+b)-p.Z[a+b*129]-top)*r)
   const pitch=6371000/8192/(1+((gx+u/128)/64-1)**2+((gy+v/128)/64-1)**2)**.75
   const size=Math.max(1,Math.round(8*r*site.span_m/pitch))
   const d=p.deposits.get(i)
   const buried=d&&(d[1]||d[2]||d[4])
   const mark=!site.remaining?0xff919891:buried?0xff8792ec:0xff97d9ff
   function dot(dx,dy,c){
    const X=x+dx,Y=y+dy,n=Y*w+X
    if(X>=0&&Y>=0&&X<w&&Y<h&&hit[n]===(((idx+1)<<8)|i))pix[n]=c
   }
   const radius=Math.max(3,size+2)
   for(let j=-radius;j<=radius;j++){
    const b=Math.round((radius-Math.abs(j))*.55)
    dot(j,b,mark);dot(j,-b,mark)
   }
   if(buried)continue
   for(let n=0;n<(site.kind==='village'?7:3);n++){
    const dx=Math.round((hash(i*101+n)-.5)*size)
    const dy=Math.round((hash(i*151+30+n)-.5)*size*.55)
    const half=Math.floor(size/(site.kind==='factory'?5:9))
    const high=site.remaining?Math.max(1,half*2):0
    for(let a=-half;a<=half;a++)for(let b=-high;b<=0;b++)
     dot(dx+a,dy+b,b===-high?mark:a<0?0xff415361:0xff536f86)
   }
  }
 }
}

self.onmessage=async({data})=>{
 const t=performance.now()
 if(data.parts){
  try{doc=data.parts[0].state.player?null:await sketch(data.parts[0].tile.site)}catch{doc=null}
  scale=data.scale;prepare(data.parts,data.angle)}
 const {pix,cells,D,hit}=raster(data.view)
 const details=doc?decorate({...doc,towns:[]},region,data.view,pix):null
 const buffer=details?.pixels.data.buffer??pix.buffer
 landmarks(data.view,new Uint32Array(buffer),hit)
 self.postMessage({hydro:data.parts?report:null,buffer,targets:details?.targets??[],owners:region.map(p=>p.site.key),hit:hit.buffer,cells,D,ms:performance.now()-t,view:data.view,id:data.id},[buffer,hit.buffer])
}
