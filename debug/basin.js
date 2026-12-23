// One stable 5×5 drainage domain per sample. Indices increase east and north.
const N=161,L=N*N,dirs=[1,N,-1,-N,1+N,N-1,1-N,-1-N]
const edge=k=>k<N||k>=L-N||k%N===0||k%N===N-1
const smooth=t=>t*t*(3-2*t)
const clamp=t=>Math.max(0,Math.min(1,t))
export function position(doc,site){
 const [,f,,x,y]=site.key.split(':').map(Number)
 return [x-doc.x+2,y-doc.y+2]
}
// A block impulse tapers over a warped ellipse, including its neighbours.
function displacement(x,y,sources){
 let dz=0
 for(const [a,b,amount] of sources){
  const dx=x-a,dy=y-b
  if(Math.abs(dx)>26||Math.abs(dy)>26)continue
  const u=dx+.28*dy+1.7*Math.sin(.42*dy)
  const v=dy-.14*dx+1.9*Math.sin(.35*dx)
  const radius=Math.hypot(u/23,v/18)
  dz+=amount*(1-smooth(clamp((radius-.18)/.82)))
 }
 return dz
}
export function solve(doc,parts){
 const tick=parts[0].state.tick
 if(doc.tick!==tick||!doc.observed){
  doc.tick=tick
  doc.observed=new Map()
 }
 const delta=new Float32Array(25),supply=new Float32Array(25)
 supply.fill(.3)
 for(const [n,p] of doc.observed){delta[n]=p.delta;supply[n]=p.supply}
 for(const {tile,state} of parts){
  const [x,y]=position(doc,tile.site)
  if(x<0||y<0||x>4||y>4)continue
  delta[x+y*5]=state.delta-tile.site.sea
  supply[x+y*5]=clamp(.15+.4*state.water+.25*state.moisture+.2*state.precip)
  if(!state.preview)doc.observed.set(x+y*5,{delta:delta[x+y*5],supply:supply[x+y*5]})
 }
 const key=delta.join()
 if(doc.flow?.key===key)return {...doc.flow,supply,ms:0}
 const start=performance.now(),offset=new Float32Array(L),bed=new Float32Array(L)
 const level=new Float64Array(L),next=new Int32Array(L).fill(-1),area=new Uint32Array(L)
 const sea=new Uint8Array(L),order=new Int32Array(L),heap=new Int32Array(L+1)
 let size=0,count=0,tail=0
 function push(k){
  let i=++size
  while(i>1&&level[heap[i>>1]]>level[k]){heap[i]=heap[i>>1];i>>=1}
  heap[i]=k
 }
 function pop(){
  const root=heap[1],last=heap[size--]
  let i=1
  while(2*i<=size){
   let j=i*2
   if(j<size&&level[heap[j+1]]<level[heap[j]])j++
   if(level[heap[j]]>=level[last])break
   heap[i]=heap[j];i=j
  }
  heap[i]=last
  return root
 }
 const sources=[]
 for(let i=0;i<25;i++)if(delta[i])sources.push([(i%5)*32+16,(i/5|0)*32+16,delta[i]])
 let z=0
 for(let k=0;k<L;k++){
  offset[k]=displacement(k%N,k/N|0,sources)
  z+=doc.diff[k]
  bed[k]=z+offset[k]
  if(edge(k)&&bed[k]<=0){sea[k]=1;order[tail++]=k}
 }
 // Only salt water connected by cardinal edges to the exterior can invade.
 for(let i=0;i<tail;i++){
  const k=order[i]
  for(let j=0;j<4;j++){
   const v=k+dirs[j]
   if(v<0||v>=L||Math.abs(k%N-v%N)>1||sea[v]||bed[v]>0)continue
   sea[v]=1;order[tail++]=v
  }
 }
 for(let k=0;k<L;k++){
  if(sea[k]||edge(k)){
   level[k]=sea[k]?0:bed[k]
   next[k]=k
   push(k)
  }
  area[k]=sea[k]?0:1
 }
 // Priority flood assigns each upstream vertex an already visited downstream
 // parent. The small grade breaks ties on flats without cutting through ridges.
 while(size){
  const k=pop()
  order[count++]=k
  for(let j=0;j<8;j++){
   const v=k+dirs[j]
   if(v<0||v>=L||next[v]!==-1||Math.abs(k%N-v%N)>1)continue
   next[v]=k
   level[v]=Math.max(bed[v],level[k]+(j<4?.001:.001414)*(1+((Math.imul(v,2654435761)>>>16)%61)/100))
   push(v)
  }
 }
 const trunk=new Int32Array(L).fill(-1),queue=new Int32Array(L)
 for(let i=L-1;i>=0;i--){
  const k=order[i],v=next[k]
  if(k===v)continue
  area[v]+=area[k]
  if(trunk[v]<0||area[k]>area[trunk[v]])trunk[v]=k
 }
 // A closed depression only fills part way. Keep a level lake surface per pool.
 const basin=new Int32Array(L).fill(-1),pools=[]
 for(let k=0;k<L;k++){
  if(sea[k]||level[k]-bed[k]<.5||basin[k]>=0)continue
  let floor=bed[k],bottom=k,inflow=0,end=1
  queue[0]=k;basin[k]=pools.length
  for(let i=0;i<end;i++){
   const v=queue[i]
   if(bed[v]<floor){floor=bed[v];bottom=v}
   inflow=Math.max(inflow,area[v])
   for(const d of dirs){
    const u=v+d
    if(sea[u]||basin[u]>=0||level[u]-bed[u]<.5||Math.abs(level[u]-level[k])>.45)continue
    basin[u]=basin[k];queue[end++]=u
   }
  }
  pools.push({floor,bottom,spill:level[k],inflow,size:end})
 }
 const paths=[],bank=new Float32Array(L)
 for(let k=0;k<L;k++){
  if(area[k]<85||next[k]===k||area[trunk[k]]>=85)continue
  const coords=[]
  let v=k
  for(;;){
   const a=v%N,b=v/N|0
   coords.push([a*4,b*4,Math.min(1,Math.sqrt(area[v]/1400)),v])
   bank[v]=1
   if(next[v]===v||v!==k&&trunk[v]!==coords.at(-2)[3])break
   v=next[v]
  }
  if(coords.length>2)paths.push(coords)
 }
 doc.flow={key,offset,sea,bed,basin,pools,paths,bank,next}
 return {...doc.flow,supply,ms:performance.now()-start}
}
export function hydrate(flow,doc,tile,state){
 const [x,y]=position(doc,tile.site)
 if(x<0||y<0||x>4||y>4)return null
 const count=129*129,mask=tile.rawM.slice(),h=new Float32Array(count),lake=new Float32Array(count),bank=new Float32Array(count)
 let marine=0,fresh=0,dry=0
 const stages=flow.pools.map(({bottom,floor,spill,inflow,size})=>{
  const local=flow.supply[Math.min(4,(bottom%N)>>5)+5*Math.min(4,(bottom/N|0)>>5)]
  return size>=3&&inflow>=20?Math.min(spill-.15,floor+(.8+Math.log2(inflow))*(.16+local)): -Infinity
 })
 for(let b=0;b<=128;b++)for(let a=0;a<=128;a++){
  const i=a+b*129,X=Math.min(159.999999,x*32+a/4),Y=Math.min(159.999999,y*32+b/4)
  const u=X|0,v=Y|0,r=X-u,t=Y-v,k=u+v*N
  const interp=m=>((1-r)*m[k]+r*m[k+1])*(1-t)+((1-r)*m[k+N]+r*m[k+N+1])*t
  const shift=interp(flow.offset)
  const oldLand=tile.rawM[i]>=128
  const bed=(oldLand?Math.max(1,tile.rawH[i]):Math.min(-1,tile.rawH[i]))+shift
  h[i]=bed
  bank[i]=interp(flow.bank)
  if(oldLand)dry++
  if(bed<=0&&(!oldLand||interp(flow.sea)>.001)){
   mask[i]=0
   if(oldLand)marine++
   continue
  }
  mask[i]=255
  if(bed>interp(flow.bed)+100)continue
  const id=flow.basin[k+(r>=.5?1:0)+(t>=.5?N:0)]
  if(id>=0&&stages[id]>bed){
   lake[i]=stages[id]-bed;h[i]=stages[id];mask[i]=0;fresh++
  }
 }
 return {h,mask,lake,bank,marine,fresh,dry}
}
