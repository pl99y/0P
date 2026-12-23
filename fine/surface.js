// All placement uses unrotated tile coordinates. Rotation only changes projection.
export function hash(i){
 i=Math.imul(i^i>>>16,0x45d9f3b);i=Math.imul(i^i>>>16,0x45d9f3b)
 return ((i^i>>>16)>>>0)/4294967296
}
export const clamp=x=>Math.max(0,Math.min(1,x))
export function surface(data,state){
 if(data.cache?.delta===state.delta)return paint(data.cache,state)
 const {site,rawH,rawM}=data,h=new Float32Array(rawH.length),m=rawM.slice()
 const shift=state.delta-site.sea
 let cnt=0
 for(let i=0;i<h.length;i++){
  const dry=rawM[i]>=128
  h[i]=rawH[i]+shift
  // Keep the surveyed outlines until the local elevation crosses sea level.
  if(dry&&shift<0&&Math.max(1,rawH[i])+shift<=0)m[i]=0
  if(!dry&&shift>0&&Math.min(-1,rawH[i])+shift>0)m[i]=255
  if(m[i]>=128)cnt++
 }

 const rank=[],frost=[],low=[],land=[]
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const i=y*129+x
  if(m[i]+m[i+1]+m[i+129]+m[i+130]<510)continue
  const r=hash(i+site.seed*131),g=hash(((x>>2)+32*(y>>2))^site.seed)
  const alt=(h[i]+h[i+1]+h[i+129]+h[i+130])*.25
  rank[i]=g*.68+r*.32+alt*.000024
  frost[i]=alt+r*120
  low[i]=alt+r*20
  land.push(i)
 }
 data.cache={h,m,count:cnt,delta:state.delta,rank:land.slice().sort((a,b)=>rank[a]-rank[b]),
  frost:land.slice().sort((a,b)=>frost[b]-frost[a]),low:land.sort((a,b)=>low[a]-low[b])}
 return paint(data.cache,state)
}
function paint({h,m,count,rank,frost,low},state){
 const mark=(order,f)=>{
  const a=new Uint8Array(h.length),end=Math.round(order.length*clamp(f))
  for(let j=0;j<end;j++)a[order[j]]=1
  return a
 }
 return {h,m,count,green:mark(rank,state.cover),snow:mark(frost,state.snow),
  wet:mark(low,Math.max(0,state.water-.48)**2*.65)}
}
// Branching footprints, separate sources for slope failure and lava.
// Each front descends to a lower land cell. Deposits terminate at local minima.
export function spread(grid,land,kind,power,entry){
 if(!land.length||!(power>0))return []
 const lava=kind==='lava',incoming=kind==='debris'
 const score=p=>{
  if(lava)return p.h
  if(!incoming)return p.slope*(.85+.15*p.r)+p.h*.001
  const x=p.n%129,y=Math.floor(p.n/129)
  return ([x,127-x,y,127-y][entry]??0)*300+p.h
 }
 const first=land.reduce((best,p)=>score(p)>score(best)?p:best)
 const seen=new Set([first.n]),cells=[{p:first,d:0,weight:1}]
 const limit=Math.ceil((lava?400:260)*power)
 for(let j=0;j<cells.length&&cells.length<limit;j++){
  const node=cells[j],p=node.p
  const lower=[]
  for(const offset of [-129,129,-1,1,-130,-128,128,130]){
   const v=grid[p.n+offset]
   if(v?.dry&&Math.abs(v.n%129-p.n%129)<=1&&v.h<p.h&&!seen.has(v.n))lower.push(v)
  }
  lower.sort((a,b)=>a.h-b.h)
  node.end=!lower.length
  if(node.d>=(lava?33:19))continue
  for(const v of lower.slice(0,lava?(j%3===0?2:1):3)){
   seen.add(v.n)
   cells.push({p:v,d:node.d+1,parent:p,weight:node.weight*(lava?.96:.91)})
  }
 }
 return cells
}
