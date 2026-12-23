import {hash,clamp,surface,spread} from './surface.js?v=engine1'
const $=s=>document.querySelector(s), canvas=$('canvas'), ctx=canvas.getContext('2d')
const names={peak:'喜马拉雅山 · 珠峰附近',fjord:'阿拉斯加 · 海岸',reef:'波拉波拉 · 环礁',isle:'拉罗汤加 · 孤岛'}
const N=129*129, layer=document.createElement('canvas')
layer.width=2048;layer.height=1350
const lc=layer.getContext('2d'), out=$('output')
let loop=0,data,angle=0,x=0,y=0,z=1,focus,request,frame=0
const mode=$('#mode'), phase=$('#phase'), pause=$('#pause')
const labels={storm:'风暴',heavy_rain:'持续暴雨',quake:'地震',aftershock:'余震',shock:'震动',slide:'滑坡',debris:'下游堆积',typhoon:'台风',wave:'海浪',fire:'林火',dust:'风沙',eruption:'火山喷发',lava:'熔岩',ash:'火山灰',tectonic:'地壳位移',shore:'海陆转换',storm_power:'风暴',gust:'阵风'}
const cases={wind:'斐济 · 台风',volcano:'巴塔哥尼亚 · 火山',fire:'安哥拉 · 林火',slide:'安第斯 · 地震与滑坡',debris:'安第斯 · 下游堆积',dust:'西亚 · 风沙',shore:'北美东岸 · 隆起'}
Object.assign(names,cases)
let state,previous,terrain,flows,autoplay=false,index=0,stepTime=0
const local=document.documentElement.dataset.local?new URLSearchParams(location.search).get('tile'):null
if(document.documentElement.dataset.local){
 document.querySelector("nav").hidden=true;document.querySelector("nav").style.display="none"
 document.querySelector("header small").textContent="128 × 128 · 本地只读"
}
if(local&&/^cube1:[0-5]:7:\d{1,3}:\d{1,3}$/.test(local))names[local]=local
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*clamp(t))
let water,coast,land,hot,forest,burned,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,elapsed=0,last=0
function bake(){
 const t=performance.now()
 const {min,max,site}=data
 terrain=surface(data,state)
 const {h,m,green,snow,wet}=terrain
 const image=lc.createImageData(2048,1350),pix=new Uint32Array(image.data.buffer)
 const alpine=min>2500,cold=Math.abs(site.lat)>48,base=Math.max(0,min+Math.min(0,state.delta-site.sea))
 const scale=Math.min(cold?.15:.105,215/Math.max(1,max+state.delta-site.sea-base))
 const idx=(a,b)=>[a+(128-b)*129,b+a*129,128-a+b*129,128-b+(128-a)*129][angle]
 const byte=v=>Math.min(255,Math.max(0,v|0))
 const color=([r,g,b],k)=>0xff000000|byte(r*k)|byte(g*k)<<8|byte(b*k)<<16
 const H=new Float32Array(N),grid=new Array(N)
 for(let i=0;i<N;i++)H[i]=m[i]>=128?Math.max(0,h[i]-base)*scale:0
 // Limit the rendered cliff at a mixed vertex. Elevation data stays untouched.
 if(!alpine)for(let i=0;i<N;i++){
  if(H[i]>0&&(m[i-1]<128||m[i+1]<128||m[i-129]<128||m[i+129]<128))
   H[i]=Math.min(H[i],cold?8:3)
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
  grid[n]=point
  if(dry){land.push(point);fx+=u;fy+=point.y}
  else if(seed<.075)water.push(point)
  if(edge)coast.push(point)
  const shade=dry?.63+.61*clamp(.57+((H[i]-H[l])*.5+(H[k]-H[j]))*.054):1
  const patch=hash((n%129>>2)+41*(n/516|0))*.6+seed*.4
  const tree=green[n]&&!snow[n]&&!wet[n]&&!edge&&height<Math.max(600,4100-Math.abs(site.lat)*42)&&patch>.22
  if(prior?.[n]&&!green[n])burned.push(point)
  if(tree)forest.push(point)
  let c
  if(!dry){
   const depth=Math.max(0,-height)
   c=depth<120?mix(cold?[132,201,192]:[123,231,211],cold?[43,115,133]:[21,151,171],depth/120):
    mix(cold?[43,115,133]:[21,151,171],[17,55,92],Math.log(depth/120)/3.5)
  }else{
   const bare=mix([193,155,100],[105,111,114],clamp(height/2700+slope*.013+state.damage*.5))
   c=green[n]?mix([161,178,88],[61,125,86],state.moisture):bare
   if(tree)c=mix(cold?[30,77,74]:[21,95,66],cold?[106,155,124]:[112,179,79],patch)
   if(edge)c=cold?[166,168,147]:[247,220,155]
   if(wet[n])c=mix(c,[53,134,155],.7)
   if(snow[n])c=mix([173,201,222],[248,252,255],patch)
   if(prior?.[n]&&!green[n])c=[86,68,52]
  }
  const light=shade*(dry?(.96+seed*.08)*(1-.14*state.damage-.12*state.water):.989+seed*.022)
  const wall=color(c,.51),darker=color(c,.42),top=color(c,light)
  const dark=color(c,light*.84),pale=color(c,light*1.16)
  const sand=cold?0xff92a69d:0xffa6daf7
  const surf=cold?0xffb7c781:0xffcae676
  // A vertical strip interpolates the two opposing edges of a projected diamond.
  for(let dx=-8;dx<8;dx++){
   const f=Math.abs(dx+.5)/8,mid=dx<0?H[k]:H[j]
   const topY=Math.round(v+4*f-(H[i]*(1-f)+mid*f))
   const bottomY=Math.round(v+8-4*f-(H[l]*(1-f)+mid*f))
   const front=dx<0?b===127:a===127
   let p=topY*2048+u+dx
   for(let r=topY;r<bottomY;r++,p+=2048){
    const grain=hash(p+n)
    if(edge){
     const midMask=dx<0?m[k]:m[j],q=(r+.5-topY)/(bottomY-topY)
     const weight=((1-q)*m[i]+q*m[l])*(1-f)+f*midMask+(grain-.5)*24
     pix[p]=weight>186?(dry?top:sand):weight>124?sand:weight>105?0xffe1fff4:surf
    }else if(tree){
     const crown=hash(((u+dx)>>1)+1024*(r>>1))
     pix[p]=crown<.26?dark:crown>.76?pale:top
    }else pix[p]=dry&&grain<.24?(grain<.12?dark:pale):top
   }
   if(front)for(let r=bottomY,p=bottomY*2048+u+dx;r<v+44-4*f;r++,p+=2048)
    pix[p]=r<v+14-4*f?wall:darker
  }
  if(tree){
   // One two-pixel fleck is a canopy patch. Never draw a tree-sized sprite.
   for(let q=0;q<7;q++){
    const p=(Math.round(point.y+hash(n+q*83)*3-1.5))*2048+u+Math.floor(hash(n+q*13)*9-4)
    pix[p]=color(c,light*.65);pix[p-2048]=color(c,light*1.28)
   }
  }
 }
 lc.putImageData(image,0,0)
 focus=land.length?[fx/land.length,fy/land.length]:[1024,764]
 hot=land.length?land.reduce((a,b)=>a.h>b.h?a:b):null
 flows=[]
 for(const k of ['slide','debris','lava']){
  const power=state.events[k]||(k==='lava'?state.events.eruption:0)
  if(power)flows.push({kind:k,power,cells:spread(grid,land,k,power,state.events.entry)})
 }
 data.ms=performance.now()-t
}
function atmosphere(t,s){
 const e=state.events,storm=e.typhoon||e.storm_power||e.storm
 const precip=Math.max(state.precip,storm||0)
 const snow=precip>.01&&state.temp<1
 const rain=precip>.01&&state.temp>-1
 const quake=e.quake||e.aftershock||e.shock
 const px=Math.max(.8,1/s)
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
 if(storm){
  // A block samples only a portion of the cyclone. Extend the spiral past its edges.
  ctx.save()
  ctx.globalCompositeOperation='source-atop'
  const eye=1024+Math.sin(.27*t)*900
  ctx.translate(eye,690);ctx.scale(1,.54)
  const cloud=ctx.createRadialGradient(0,0,90,0,0,1420)
  cloud.addColorStop(0,'#d9f5ff00');cloud.addColorStop(.1,'#f5fcff82');cloud.addColorStop(1,'#9bbad500')
  ctx.fillStyle=cloud;ctx.globalAlpha=storm;ctx.fillRect(-1450,-1450,2900,2900)
  for(let i=0;i<1500;i++){
   const r=105+hash(i+7)*1460,a=t*.48+r*.0039+i%3*2.094+hash(i+4)*.72
   ctx.globalAlpha=storm*(.07+hash(i+33)*.26)
   ctx.fillStyle='#eaf8ff';ctx.fillRect(Math.cos(a)*r,Math.sin(a)*r,28+r*.02,20+r*.015)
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
 if(e.fire){
  for(const p of burned.length?burned:forest){
   if(Math.abs(p.x-(t*245%2300))>95)continue
   ctx.globalAlpha=.9;ctx.fillStyle='#fd752d';ctx.fillRect(p.x,p.y-4,5,5)
   ctx.fillStyle='#ffe28c';ctx.fillRect(p.x+1,p.y-5-4*Math.sin(t*8+p.x),2,5)
   ctx.globalAlpha=.3;ctx.fillStyle='#b3a19a';ctx.fillRect(p.x+p.r*26,p.y-45*p.r,9,11)
  }
 }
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
function draw(){
 frame=0
 if(!data)return
 const s=Math.min(canvas.width/2160,canvas.height/1420)*z
 ctx.clearRect(0,0,canvas.width,canvas.height)
 ctx.imageSmoothingEnabled=false
 const shake=elapsed<2?4*(state.events.quake||state.events.aftershock||state.events.shock||0):0
 ctx.save()
 ctx.translate(canvas.width/2+x+shake*Math.sin(elapsed*45),canvas.height/2+y+shake*Math.cos(elapsed*50))
 ctx.scale(s,s);ctx.translate(-1024,-675)
 ctx.drawImage(layer,0,0)
 atmosphere(elapsed,s)
 ctx.restore()
 const metrics=data.kib+' KiB　请求 '+data.net+' ms　解码 '+data.decode.toFixed(1)+' ms　绘制 '+data.ms.toFixed(1)+' ms　×'+z.toFixed(1)
 if(out.value!==metrics)out.value=metrics
}
function animate(now){
 if(!paused&&data&&now-last>=49){
  if(autoplay&&now-stepTime>2300){
   if(index+1<data.frames.length)show(index+1)
   else stop()
  }
  elapsed+=Math.min(.1,(now-last)/1000);last=now;paint()
 }
 if(!paused)loop=requestAnimationFrame(animate)
}
function playback(){
 pause.textContent=paused?'继续':'暂停'
 cancelAnimationFrame(loop)
 if(!paused){last=performance.now();loop=requestAnimationFrame(animate)}
}
pause.onclick=()=>{paused=!paused;playback()}
function stop(){autoplay=false;$('#run').textContent='连续观察'}
function label(f){
 const list=Object.keys(f.events).filter(k=>!['gust','storm_power','shock','lava','entry'].includes(k)).map(k=>labels[k]||k)
 if(f.events.lava&&!f.events.eruption)list.push('熔岩')
 if(!list.length&&f.precip>.01)list.push(f.temp<0?'降雪':'降雨')
 return list.join(' · ')||(f.tick?'地表状态':'初始状态')
}
function show(i){
 index=i;mode.selectedIndex=i;stepTime=performance.now();elapsed=0
 state=data.frames[i];previous=data.frames[i-1]
 bake()
 const pct=v=>(v*100).toFixed(1)+'%'
 const diff=previous?(state.cover-previous.cover)*100:0
 $('aside span').textContent='植被 '+pct(state.cover)+(Math.abs(diff)>.05?'（'+(diff>0?'+':'')+diff.toFixed(1)+' 个百分点）':'')+' · 积雪 '+pct(state.snow)
 $('#soil').textContent='地表水 '+pct(state.water)+' · 湿度 '+pct(state.moisture)+' · 损伤 '+pct(state.damage)
 $('#air').textContent=state.temp.toFixed(1)+' °C · 降水 '+pct(state.precip)+' · 高程偏移 '+state.delta.toFixed(1)+' m'
 phase.textContent='第 '+state.tick+' 刻 · '+label(state)
 $('#before').disabled=i===0;$('#next').disabled=i===data.frames.length-1
 paint()
}
mode.onchange=()=>{stop();show(mode.selectedIndex)}
$('#before').onclick=()=>{stop();show(index-1)}
$('#next').onclick=()=>{stop();show(index+1)}
$('#run').onclick=()=>{
 if(autoplay)return stop()
 if(paused){paused=false;playback()}
 if(index===data.frames.length-1)show(0)
 autoplay=true;stepTime=performance.now();$('#run').textContent='停止切换'
}
playback()
function paint(){if(data&&!frame)frame=requestAnimationFrame(draw)}
function reset(){x=y=0;z=1;paint()}
new ResizeObserver(()=>{
 canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight;reset()
}).observe(canvas)
async function load(id){
 request?.abort();request=new AbortController()
 const signal=request.signal
 stop();out.value='读取地形中…'
 try{
  const start=performance.now()
  const res=await fetch(encodeURIComponent(id)+'.bin?v=engine1',{signal})
  if(!res.ok)throw Error(res.status)
  const buf=await res.arrayBuffer(),t=performance.now()
  const stream=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  const raw=new Uint8Array(await new Response(stream).arrayBuffer())
  if(signal.aborted)return
  if(raw.length<=3*N)throw Error('数据长度异常')
  const h=new Int16Array(N),m=raw.subarray(2*N,3*N)
  let count=0
  for(let i=0;i<N;i++){h[i]=raw[i]|raw[i+N]<<8;count+=m[i]>=128}
  const doc=JSON.parse(new TextDecoder().decode(raw.subarray(3*N)))
  if(doc.format!==1||!doc.frames.length)throw Error('未知版本')
  data={...doc,rawH:h,rawM:m,min:Math.min(...h),max:Math.max(...h),kib:(buf.byteLength/1024).toFixed(1),
        net:Math.round(t-start),decode:performance.now()-t}
  stop();angle=0
  mode.replaceChildren(...data.frames.map((f,i)=>new Option('T'+f.tick+' · '+label(f),String(i))))
  const major=['typhoon','eruption','fire','tectonic','quake','debris','dust'].map(k=>data.frames.findIndex(f=>f.events[k])).find(i=>i>=0)??0
  show(Math.max(0,major));reset()
  for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.id===id)
  $('#cases').value=cases[id]?id:''
  $('strong').textContent=names[id]
  $('#location').textContent=data.site.key+' · 初始陆地 '+(100*count/N).toFixed(2)+'%'
  history.replaceState(null,'','#'+id)
 }catch(e){if(!signal.aborted){data=null;out.value='读取失败，请重试 · '+e.message}}
}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>load(b.id)
for(const [id,name] of Object.entries(cases))$('#cases').add(new Option(name,id))
$('#cases').onchange=e=>{if(e.target.value)load(e.target.value)}
function zoom(f,a=0,b=0){
 const next=Math.max(.5,Math.min(14,z*f))
 x=a+(x-a)*next/z;y=b+(y-b)*next/z;z=next;paint()
}
$('#reset').onclick=reset
$('#plus').onclick=()=>zoom(1.4)
$('#minus').onclick=()=>zoom(1/1.4)
$('#focusTile').onclick=()=>{
 if(!data)return
 z=Math.min(6,Math.max(flows.length?4:2,.65/Math.sqrt(Math.max(.001,land.length/16384))))
 const s=Math.min(canvas.width/2160,canvas.height/1420)*z
 const target=flows[0]?.cells[0]?.p
 x=(1024-(target?.x??focus[0]))*s;y=(675-(target?.y??focus[1]))*s;paint()
}
for(const [sel,d] of [['#left',3],['#right',1]])$(sel).onclick=()=>{
 if(data){angle=(angle+d)%4;bake();reset()}
}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.offsetX-canvas.width/2,e.offsetY-canvas.height/2)}
const pointers=new Map()
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)}
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
canvas.onpointermove=e=>{
 const old=pointers.get(e.pointerId)
 if(!old)return
 pointers.set(e.pointerId,e)
 if(pointers.size===1){x+=e.clientX-old.clientX;y+=e.clientY-old.clientY;paint()}
 else{
  const q=[...pointers.values()].find(v=>v!==e)
  const dist=p=>Math.max(1,Math.hypot(p.clientX-q.clientX,p.clientY-q.clientY))
  zoom(dist(e)/dist(old),(q.offsetX+e.offsetX-canvas.width)/2,(q.offsetY+e.offsetY-canvas.height)/2)
 }
}
const id=location.hash.slice(1)
load(Object.hasOwn(names,local)?local:Object.hasOwn(names,id)?id:'peak')
