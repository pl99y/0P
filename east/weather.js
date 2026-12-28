'use strict'
importScripts('events.js')
function trial(rows,n,id,step,mode,send){
 const size=n/10,mid=(size-1)/2,grid=[]
 const cells=rows.map(([i,j,initial,bed,road,structure,fragility,fuel,infiltration,seed])=>{
  const tile=i+j*size
  const c={i,j,tile,x:560+(i-mid)*20,y:380+(j-mid)*10,seed,initial,bed:!!bed,road:!!road,
   structure:structure?'block':'',fabric:structure||undefined,fragility,fuel,infiltration,adjacent:[]}
  grid[tile]=c;return c
 })
 for(const c of cells)for(const d of [-1,1,-size,size]){
  const a=grid[c.tile+d]
  if(a&&Math.abs(c.i-a.i)+Math.abs(c.j-a.j)===1)c.adjacent.push(a)
 }
 const model=siteEvents(cells,{areaId:id,cellMeters:step*10,aspect:2,openBoundary:true,flowSteps:2,wind:[1,0]},random)
 model.reset()
 let closed=0
 for(let hour=1;hour<=24;hour++){
  const scenario=mode==='snow'&&hour>8?'melt':mode
  model.step({scenario,age:hour-1,hour})
  if(hour%2)continue
  const data=new Uint8Array(size*size*4)
  let peak=0,wet=0,snow=0,wind=0,damaged=0
  closed=0
  for(const c of cells){
   const k=c.tile*4
   if(!Number.isFinite(c.depth+c.wind+c.snow+c.integrity))throw Error('环境状态异常')
   if(!c.bed){
    data[k]=Math.min(255,Math.round(c.depth*100))
    peak=Math.max(peak,c.depth)
    if(c.depth>.12)wet++
    if(c.snow>.05)snow++
   }
   data[k+1]=Math.round(c.snow*255)
   data[k+2]=Math.min(255,Math.round(c.wind*40))
   data[k+3]=c.structure?Math.round(c.integrity):255
   if(c.structure&&c.integrity<75)damaged++
   if(c.road&&(c.depth>.12||c.wind*40>=18||c.structure&&c.integrity<75))closed++
   wind=Math.max(wind,c.wind*40)
  }
  send({hour,peak,wet,snow,wind,closed,damaged,data})
 }
}
self.onmessage=e=>{
 const {rows,n,id,step,mode}=e.data
 trial(rows,n,id,step,mode,r=>postMessage(r,[r.data.buffer]))
}
