import {cyclone,wildfire} from '../fine/weather.js?v=cloud1'
import {hash,clamp,surface,spread} from '../fine/surface.js?v=engine1'
const $=s=>document.querySelector(s), canvas=$('#land'), ctx=canvas.getContext('2d')
const pause=$('#pause')
const N=129*129, layer=document.createElement('canvas')
layer.width=1;layer.height=1
const overview=document.createElement("canvas")
let destinations=[],cursor=0,backdrop,frames=0,since=0,fps=0
const lc=layer.getContext('2d'), out=$('output')
let loop=0,data,angle=0,x=0,y=0,z=1,focus,frame=0
let state,previous,terrain,flows
let parts=[],scale,outline=[],ghost=[],worker,stamp=0,job=0,queued=false,dirty=true,view,lastCost=0,level=1,lost=[],priorLand=0
const scaleView=()=>Math.min(canvas.width/2160,canvas.height/1420)*z
function request(){
 if(!data||!canvas.width||!canvas.height)return
 if(job){queued=true;return}
 const s=scaleView(),ratio=s<.2?.25:s<.72?.5:s<1.4?1:s<2.8?2:s<5.6?4:8
 const width=Math.min(6144*ratio+8,Math.ceil(canvas.width*ratio/s)+192),height=Math.min(3640*ratio+8,Math.ceil(canvas.height*ratio/s)+192)
 const left=Math.max(-2048,Math.min(4096-width/ratio,Math.round((1024-x/s)*ratio-width/2)/ratio))
 const top=Math.max(-1024,Math.min(2616-height/ratio,Math.round((675-y/s)*ratio-height/2)/ratio))
 if(view&&!dirty&&view.ratio===ratio&&Math.abs(view.left-left)*ratio<65&&Math.abs(view.top-top)*ratio<65&&view.width===width&&view.height===height)return
 if(!worker){
  worker=new Worker(new URL('./ridge.js?v=water1',import.meta.url),{type:'module'})
  worker.onerror=()=>{$('#notice').textContent='地形绘制失败，请刷新页面';job=0}
  worker.onmessage=({data:r})=>{
   job=0
   if(r.id===stamp&&data){
    data.waterMs=null
    if(r.hydro){
     bake(r.hydro)
     data.waterMs=r.hydro.ms
    }
    destinations=r.targets
    $('#ruins').hidden=!destinations.length
    view={...r.view,owners:r.owners,hit:new Uint8Array(r.hit)};level=r.D;data.ms=r.ms
    layer.width=view.width;layer.height=view.height
    lc.putImageData(new ImageData(new Uint8ClampedArray(r.buffer),view.width,view.height),0,0)
    if(view.ratio<=.5&&z<=.36){
     overview.width=view.width;overview.height=view.height
     overview.getContext('2d').drawImage(layer,0,0)
     backdrop=view
    }
    paint()
   }
   if(queued){queued=false;request()}
  }
 }
 const samples=dirty?parts.map(({tile,state,i,j,turn})=>({i,j,turn,state,tile:{site:tile.site,rawH:tile.rawH,rawM:tile.rawM}})):null
 job=++stamp
 worker.postMessage({parts:samples,angle,scale,view:{left,top,width,height,ratio},id:job})
 dirty=false
}
let wait
function move(){paint();clearTimeout(wait);wait=setTimeout(request,85)}
let water,coast,land,hot,forest,burned,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,elapsed=0,last=0
function bake(model){
 const {site}=data
 terrain=model||surface(data,state)
 const {h,m,green,snow,wet}=terrain
 scale=Math.min(.105,215/Math.max(1,...parts.map(p=>p.tile.max+Math.max(0,p.state.delta))))
 const idx=(a,b)=>[a+(128-b)*129,b+a*129,128-a+b*129,128-b+(128-a)*129][angle]
 const H=new Float32Array(N),grid=new Array(N)
 for(let i=0;i<N;i++)H[i]=model?model.z[i]:m[i]>=128?Math.max(0,h[i])*scale:0
 outline=[];ghost=[];lost=[];priorLand=0
 const drop=state.events.tectonic<0?-state.events.tectonic:0
 for(let edge=0;edge<4;edge++)for(let step=0;step<128;step++){
  const [a,b]=[[step,0],[128,step],[128-step,128],[0,128-step]][edge],n=idx(a,b)
  const u=1024+8*(a-b),v=255+4*(a+b)
  outline.push([u,v-H[n]])
  ghost.push([u,v-Math.max(0,data.rawH[n]+state.delta-site.sea+drop)*scale])
 }
 let fx=0,fy=0
 water=[];coast=[];land=[];forest=[];burned=[]
 const prior=state.events.fire&&previous?surface(data,previous).green:null

 for(let b=0;b<128;b++)for(let a=0;a<128;a++){
  const i=idx(a,b),j=idx(a+1,b),k=idx(a,b+1),l=idx(a+1,b+1)
  const n=Math.min(i,j,k,l),seed=hash(n+197+site.seed)
  const dry=m[i]+m[j]+m[k]+m[l]>=510
  const height=(h[i]+h[j]+h[k]+h[l])/4
  const hill=(H[i]+H[j]+H[k]+H[l])/4
  const u=1024+8*(a-b),v=255+4*(a+b)
  const edge=Math.min(m[i],m[j],m[k],m[l])<128&&Math.max(m[i],m[j],m[k],m[l])>=128
  const slope=Math.max(H[i],H[j],H[k],H[l])-Math.min(H[i],H[j],H[k],H[l])
  const point={x:u,y:v+4-hill,h:height,n,r:seed,dry,edge,slope}
  if(drop){
   const before=z=>data.rawM[z]>=128&&Math.max(1,data.rawH[z])+state.delta+drop-site.sea>0
   const count=Number(before(i))+Number(before(j))+Number(before(k))+Number(before(l))
   if(count>=2){priorLand++;if(!dry)lost.push(point)}
  }
  grid[n]=point
  if(dry){land.push(point);fx+=u;fy+=point.y}
  else if(seed<.075)water.push(point)
  if(edge)coast.push(point)
  const patch=hash((n%129>>2)+41*(n/516|0))*.6+seed*.4
  const tree=green[n]&&!snow[n]&&!wet[n]&&!edge&&height<Math.max(600,4100-Math.abs(site.lat)*42)&&patch>.22
  if(prior?.[n]&&!green[n])burned.push(point)
  if(tree)forest.push(point)
 }
 const sinking=drop>0
 $('#fall').hidden=!sinking
 if(sinking)$('#fall').textContent='↓ '+drop+' m · 虚线为原高度'+(model?' · 海侵 '+(model.marine*100/Math.max(1,model.dry)).toFixed(1)+'% · 湖泊 '+(model.fresh*100/Math.max(1,model.dry)).toFixed(1)+'%':'')

 if(!model){backdrop=null;dirty=true;stamp++;request()}
 focus=land.length?[fx/land.length,fy/land.length]:[1024,764]
 hot=land.length?land.reduce((a,b)=>a.h>b.h?a:b):null
 flows=[]
 for(const k of ['slide','debris','lava']){
  const power=state.events[k]||(k==='lava'?state.events.eruption:0)
  if(power)flows.push({kind:k,power,cells:spread(grid,land,k,power,state.events.entry)})
 }
 data.ms??=0
}
function atmosphere(t,s){
 const e=state.events,storm=e.typhoon||e.storm_power||e.storm
 const precip=Math.max(state.precip,storm||0)
 const snow=!storm&&precip>.01&&state.temp<1
 const rain=precip>.01&&!snow
 const quake=e.quake||e.aftershock||e.shock
 const px=Math.max(.38,1/s)
 // Clip travelling cloud shadows to the projected block.
 ctx.save()
 ctx.globalCompositeOperation='source-atop'
 ctx.scale(1,.54)
 for(let i=0;i<4;i++){
  const cx=((t*17+761*i)%2650)-280,cy=1160+350*Math.sin(i*47+t*.09)
  const fog=ctx.createRadialGradient(cx,cy,18,cx,cy,290)
  fog.addColorStop(0,rain?'#0818296b':'#0b253b38')
  fog.addColorStop(1,'#0b253b00')
  ctx.fillStyle=fog;ctx.fillRect(cx-290,cy-290,580,580)
 }
 ctx.restore()
 ctx.fillStyle='#acf6ef'
 for(const p of water){
  const w=Math.sin(t*1.6+p.r*893)*.5+.5
  if(w<.66)continue
  ctx.globalAlpha=(w-.66)*.83
  ctx.fillRect(p.x+Math.sin(t+p.r*65)*3,p.y,2+4*p.r,px)
 }
 ctx.fillStyle='#f0fff4'
 for(const p of coast){
  const w=(1+Math.sin(t*(storm?4:1.8)+p.x*.07+p.y*.12))/2
  ctx.globalAlpha=.25+.58*w
  ctx.fillRect(p.x-3,p.y+w*2,3+5*w,storm||e.wave?3+4*(e.wave||0):px)
 }
 // Sparse moving haze follows elevations. Avoid filling the ocean outside the tile.
 ctx.fillStyle=rain?'#122a45':'#f4ffff'
 for(let i=0;i<land.length;i+=Math.max(1,Math.floor(land.length/420))){
  const p=land[i],v=Math.sin(p.x*.014+p.y*.019+t*.23)
  if(v<.35)continue
  ctx.globalAlpha=(v-.35)*(rain?.26:.13)
  ctx.fillRect(p.x-6,p.y-2,12,5)
 }
 ctx.globalAlpha=1
 if(rain||snow){
  ctx.fillStyle=snow?'#fff':'#b1e7ff'
  for(let i=0;i<1300*precip;i++){
   const a=hash(i+63)*128,b=hash(i+1473)*128
   const q=(hash(i+49)+t*(snow?.13:.85))%1
   const xx=1024+8*(a-b)+(snow?Math.sin(i+q*9)*6:16*(1-q))
   const yy=255+4*(a+b)-(1-q)*235
   ctx.globalAlpha=.64*Math.sin(q*Math.PI)
   if(snow)ctx.fillRect(xx,yy,2*px,2*px)
   else for(let r=0;r<3;r++)ctx.fillRect(xx-r,yy+4*r,px,4)
  }
 }
 ctx.globalAlpha=1
 if(e.typhoon)cyclone(ctx,t,e.typhoon,data.site.lat)
 else if(storm){
  ctx.save()
  ctx.beginPath();for(const [a,b] of outline)ctx.lineTo(a,b);ctx.closePath();ctx.clip()
  for(let i=0;i<14;i++){
   const u=((i*533+t*52)%3000)-500,v=350+hash(i)*680
   const cloud=ctx.createRadialGradient(u,v,0,u,v,440)
   cloud.addColorStop(0,'#22385252');cloud.addColorStop(1,'#31496200')
   ctx.fillStyle=cloud;ctx.fillRect(u-440,v-440,880,880)
  }
  if(!paused&&t%7<.16){
   ctx.strokeStyle='#e2f4ff';ctx.lineWidth=px*2
   ctx.beginPath();ctx.moveTo(970,440);ctx.lineTo(905,563);ctx.lineTo(949,548);ctx.lineTo(883,689);ctx.stroke()
  }
  ctx.restore()
 }
 if(quake){
  ctx.strokeStyle='#ffd596';ctx.lineWidth=3*px
  for(let i=0;i<3;i++){
   const r=(t*130+i*135)%405
   ctx.beginPath();ctx.ellipse(...focus,r,r*.5,0,0,Math.PI*2);ctx.stroke()
  }
 }
 for(const {kind,cells,power} of flows){
  if(!cells.length)continue
  const lava=kind==='lava',stage=t%9
  const head=stage/5*cells.reduce((d,v)=>Math.max(d,v.d),1)
  for(const {p,d,weight,end,parent} of cells){
   if(d>head)continue
   const a=stage-d*5/(cells.at(-1).d||1)
   const r=(end?10:7)*(weight+.4)
   ctx.fillStyle=lava?(a<2?'#ff822c':a<4?'#a93b25':'#493d40'):(end?'#d3a069':'#926342')
   const steps=parent?Math.ceil(Math.hypot(parent.x-p.x,parent.y-p.y)/4):0
   for(let n=0;n<=steps;n++){
    const q=n/(steps+1),width=r*(.75+.35*hash(p.n+n))
    const x=p.x+(parent?parent.x-p.x:0)*q,y=p.y+(parent?parent.y-p.y:0)*q
    ctx.fillRect(x-width,y-width*.6,width*2,width*1.2)
   }
   for(let i=0;i<8;i++){
    ctx.fillStyle=lava&&a<2?'#ffe48a':i%2?'#513e33':'#cda578'
    ctx.fillRect(p.x+(hash(i+p.n)-.5)*r*2,p.y+(hash(i*3+p.n)-.5)*r,2,2)
   }
  }
  const p=cells[lava?0:Math.min(cells.length-1,Math.floor(stage/5*cells.length))].p
  for(let i=0;i<100*power;i++){
   const q=(hash(i+6)+t*.62)%1
   ctx.fillStyle=lava&&q<.25?'#ff9325':lava?'#8f8580':'#e5c59b'
   ctx.globalAlpha=1-q
   ctx.fillRect(p.x+(hash(i+51)-.5)*(14+q*55)+q*q*28,p.y-q*(lava?105:36),6,6)
  }
  ctx.globalAlpha=1
 }
 if(e.fire)wildfire(ctx,t,burned.length?burned:forest)
 if(e.dust||e.ash){
  ctx.fillStyle=e.dust?'#f6ce81':'#877e76'
  ctx.globalCompositeOperation='source-atop'
  for(let i=0;i<700;i++){
   ctx.globalAlpha=.12+hash(i)*.28
   ctx.fillRect((hash(i+28)*2200+t*140)%2200-120,hash(i+77)*1350,e.dust?96:6,e.dust?6:4)
  }
 }
 ctx.globalAlpha=1
}
function boundary(s){
 const sink=state.events.tectonic<0
 ctx.save()
 ctx.lineJoin='round'
 function line(points,c,width){
  ctx.strokeStyle=c;ctx.lineWidth=width/s
  ctx.beginPath();for(const [a,b] of points)ctx.lineTo(a,b)
  ctx.closePath();ctx.stroke()
 }
 line(outline,'#25170570',3)
 line(outline,sink?'#ff9166':'#ffe299ce',1.3)
 if(sink){
  ctx.setLineDash([5/s,4/s]);line(ghost,'#fff6db',1.7);ctx.setLineDash([])
  for(let i=32;i<512;i+=64){
   const [a,b]=outline[i],v=ghost[i][1]
   if(b-v<1)continue
   ctx.strokeStyle='#ffad76';ctx.lineWidth=2/s;ctx.beginPath()
   ctx.moveTo(a,v-15/s);ctx.lineTo(a,b);ctx.lineTo(a-4/s,b-6/s);ctx.moveTo(a,b);ctx.lineTo(a+4/s,b-6/s);ctx.stroke()
  }
 }
 ctx.restore()
}
function draw(){
 const start=performance.now()
 frame=0
 if(!data)return
 const s=Math.min(canvas.width/2160,canvas.height/1420)*z
 ctx.clearRect(0,0,canvas.width,canvas.height)
 ctx.imageSmoothingEnabled=false
 const shake=elapsed<2?4*(state.events.quake||state.events.aftershock||state.events.shock||0):0
 ctx.save()
 ctx.translate(canvas.width/2+x+shake*Math.sin(elapsed*45),canvas.height/2+y+shake*Math.cos(elapsed*50))
 ctx.scale(s,s);ctx.translate(-1024,-675)
 if(view){
  if(backdrop&&view!==backdrop){
   const v=backdrop
   const u=1024-x/s,w=675-y/s
   if(Math.abs(view.left+view.width/view.ratio/2-u)+canvas.width/(2*s)>view.width/view.ratio/2||
      Math.abs(view.top+view.height/view.ratio/2-w)+canvas.height/(2*s)>view.height/view.ratio/2)
    ctx.drawImage(overview,v.left,v.top,v.width/v.ratio,v.height/v.ratio)
  }
  ctx.imageSmoothingEnabled=s<view.ratio
  ctx.drawImage(layer,view.left,view.top,view.width/view.ratio,view.height/view.ratio)
  atmosphere(elapsed,s)
  boundary(s)
 }
 ctx.restore()
 lastCost=.9*lastCost+.1*(performance.now()-start)
 frames++
 if(start-since>=1000){fps=Math.round(frames*1000/(start-since));frames=0;since=start}
 const metrics=parts.length+' 块 · '+data.kib+' KiB · '+data.net+' ms · 细分 ×'+level+' · 制图 '+Math.round(data.ms)+' ms'+(data.waterMs!=null?'（水文 '+Math.round(data.waterMs)+' ms）':'')+' · 绘制 '+lastCost.toFixed(1)+' ms'+(paused?'':' · '+fps+' FPS')
 if(out.value!==metrics)out.value=metrics
}
function animate(now){
 if(!paused&&data&&now-last>=49){
  elapsed+=Math.min(.1,(now-last)/1000);last=now;paint()
 }
 if(!paused)loop=requestAnimationFrame(animate)
}
function playback(){
 pause.textContent=paused?'继续动画':'暂停动画'
 cancelAnimationFrame(loop)
 frames=0;since=performance.now();paint()
 if(!paused){last=performance.now();loop=requestAnimationFrame(animate)}
}
pause.onclick=()=>{paused=!paused;playback()}
playback()
export function render(tile,sample,prior,fit,around){
 parts=[{tile,state:sample,i:0,j:0,turn:0},...around]
 data=tile;state=sample;previous=prior;elapsed=0
 if(fit){cursor=0;destinations=[];$("#ruins").hidden=true;angle=0;view=null;x=y=0;z=.35;frames=0;since=performance.now()}
 bake()
 if(fit)reset()
 else paint()
}
export function hide(){
 data=null;state=null;previous=null;backdrop=null;view=null;parts=[];worker?.terminate();worker=null;job=0;stamp++
 ctx.clearRect(0,0,canvas.width,canvas.height)
}
function paint(){if(data&&!frame)frame=requestAnimationFrame(draw)}
function reset(){x=y=0;z=.35;move()}
new ResizeObserver(()=>{
 canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight;reset()
}).observe(canvas)
function zoom(f,a=0,b=0){
 const next=Math.max(.32,Math.min(64,z*f))
 x=a+(x-a)*next/z;y=b+(y-b)*next/z;z=next;move()
}
$('#reset').onclick=reset
$('#center').onclick=()=>{x=y=0;z=1;move()}
$('#plus').onclick=()=>zoom(1.4)
$('#minus').onclick=()=>zoom(1/1.4)
$('#ruins').onclick=()=>{
 if(!destinations.length)return
 const [a,b,hub]=destinations[cursor++%destinations.length]
 const base=Math.min(canvas.width/2160,canvas.height/1420)
 z=Math.min(64,Math.min(canvas.width/63,canvas.height/32)/base)
 x=(1024-a)*base*z;y=(675-b)*base*z;move()
 $('#notice').textContent=(hub?'旧工业聚落':'废弃村落')+' · '+((cursor-1)%destinations.length+1)+' / '+destinations.length+' · 合成示意，再点切换'
}
$('#focusTile').onclick=()=>{
 if(!data)return
 z=Math.min(32,2.2/Math.min(canvas.width/2160,canvas.height/1420))
 const s=Math.min(canvas.width/2160,canvas.height/1420)*z
 const near=(a,b)=>Math.hypot(a.x-focus[0],a.y-focus[1])<Math.hypot(b.x-focus[0],b.y-focus[1])?a:b
 const target=flows[0]?.cells[0]?.p||(lost.length?lost.reduce(near):land.length?land.reduce(near):null)
 x=(1024-(target?.x??focus[0]))*s;y=(675-(target?.y??focus[1]))*s;move()
}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.offsetX-canvas.width/2,e.offsetY-canvas.height/2)}
const pointers=new Map()
let tap
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId)
 tap=!pointers.size&&e.button===0?e:null
 pointers.set(e.pointerId,e)
}
canvas.onpointerup=e=>{
 const start=tap
 tap=null
 if(!start||start.pointerId!==e.pointerId||!view||!data||Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>6)return
 const u=1024+(e.offsetX-canvas.width/2-x)/scaleView()
 const v=675+(e.offsetY-canvas.height/2-y)/scaleView()
 const a=Math.floor((u-view.left)*view.ratio),b=Math.floor((v-view.top)*view.ratio)
 if(a<0||b<0||a>=view.width||b>=view.height)return
 const id=view.owners[view.hit[b*view.width+a]-1]
 if(id&&id!==data.site.key)canvas.dispatchEvent(new CustomEvent('recenter',{detail:id}))
}
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
canvas.onpointermove=e=>{
 const old=pointers.get(e.pointerId)
 if(!old)return
 if(tap&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)<=6)return
 tap=null
 pointers.set(e.pointerId,e)
 if(pointers.size===1){x+=e.clientX-old.clientX;y+=e.clientY-old.clientY;move()}
 else{
  const q=[...pointers.values()].find(v=>v!==e)
  const dist=p=>Math.max(1,Math.hypot(p.clientX-q.clientX,p.clientY-q.clientY))
  zoom(dist(e)/dist(old),(q.offsetX+e.offsetX-canvas.width)/2,(q.offsetY+e.offsetY-canvas.height)/2)
 }
}
