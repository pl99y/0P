const $=s=>document.querySelector(s), canvas=$('canvas'), ctx=canvas.getContext('2d')
const names={peak:'喜马拉雅山 · 珠峰附近',fjord:'阿拉斯加 · 海岸',reef:'波拉波拉 · 环礁',isle:'拉罗汤加 · 孤岛'}
const N=129*129, layer=document.createElement('canvas')
layer.width=2048;layer.height=1350
const lc=layer.getContext('2d'), out=$('output')
let loop=0,current,data,angle=0,x=0,y=0,z=1,focus,request,frame=0
const mode=$('#mode'), phase=$('#phase'), pause=$('#pause')
const effects={calm:'晴间多云',rain:'暴雨',snow:'暴雪',chain:'暴雨 → 地震 → 滑坡',storm:'台风与风暴潮',fire:'林火',volcano:'火山喷发'}
const choices={peak:['calm','snow','chain','rain'],fjord:['calm','chain','rain','snow','fire'],reef:['calm','storm','rain','volcano','chain'],isle:['calm','storm','rain','chain','fire','volcano']}
const clamp=v=>Math.min(1,Math.max(0,v))
function hash(i){
 i=Math.imul(i^i>>>16,0x45d9f3b);i=Math.imul(i^i>>>16,0x45d9f3b)
 return ((i^i>>>16)>>>0)/4294967296
}
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*clamp(t))
let water,coast,land,trail,hot,forest,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,elapsed=0,last=0
function bake(){
 const t=performance.now(),{h,m,min,max}=data
 const image=lc.createImageData(2048,1350),pix=new Uint32Array(image.data.buffer)
 const alpine=current==='peak',cold=current==='fjord',base=Math.max(0,min)
 const scale=Math.min(cold?.15:.105,215/(max-base))
 const idx=(a,b)=>[a+(128-b)*129,b+a*129,128-a+b*129,128-b+(128-a)*129][angle]
 const byte=v=>Math.min(255,Math.max(0,v|0))
 const color=([r,g,b],k)=>0xff000000|byte(r*k)|byte(g*k)<<8|byte(b*k)<<16
 const H=new Float32Array(N),grid=new Array(N)
 // Limit the rendered cliff at a mixed vertex. Elevation data stays untouched.
 if(!alpine)for(let i=0;i<N;i++){
  if(H[i]>0&&(m[i-1]<128||m[i+1]<128||m[i-129]<128||m[i+129]<128))
   H[i]=Math.min(H[i],cold?8:3)
 }
 let fx=0,fy=0
 water=[];coast=[];land=[];forest=[]
 // Keep all 129² samples. Project the slopes between vertices, with no extra terrain grid.
 for(let i=0;i<N;i++)H[i]=m[i]>=128?Math.max(0,h[i]-base)*scale:0
 for(let b=0;b<128;b++)for(let a=0;a<128;a++){
  const i=idx(a,b),j=idx(a+1,b),k=idx(a,b+1),l=idx(a+1,b+1)
  const n=Math.min(i,j,k,l),seed=hash(n+197)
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
  const tree=dry&&!alpine&&!edge&&height>9&&height<(cold?475:410)&&patch>.2
  if(tree)forest.push(point)
  let c
  if(!dry){
   const depth=Math.max(0,-height)
   c=depth<120?mix(cold?[132,201,192]:[123,231,211],cold?[43,115,133]:[21,151,171],depth/120):
    mix(cold?[43,115,133]:[21,151,171],[17,55,92],Math.log(depth/120)/3.5)
  }else if(alpine){
   const snow=clamp((height-4900+patch*310-slope*28)/580)
   c=mix(mix([99,114,110],[169,142,118],patch),[230,244,255],snow)
  }else if(edge||height<9)c=cold?[166,168,147]:[247,220,155]
  else if(tree)c=mix(cold?[36,83,79]:[24,110,83],cold?[112,155,119]:[115,181,82],patch)
  else c=mix([164,185,109],cold?[187,201,202]:[146,131,98],height/(cold?690:430))
  const light=shade*(dry?.96+seed*.08:.989+seed*.022)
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
 focus=[fx/land.length,fy/land.length]
 hot=land.reduce((a,b)=>a.h>b.h?a:b)
 const offsets=[-129,129,-1,1,-130,-128,128,130]
 // Longest descending route, with the steepest available local drop at each step.
 trail=[]
 for(const p of land){
  if(p.slope<1||p.r*land.length>160)continue
  const route=[p]
  let q=p
  while(route.length<45){
   let next=q
   for(const d of offsets){
    const v=grid[q.n+d]
    if(v?.dry&&v.h<next.h&&Math.abs(v.n%129-q.n%129)<=1)next=v
   }
   if(next===q)break
   route.push(next);q=next
  }
  if(route.length>trail.length)trail=route
 }
 if(!trail.length)trail=[hot]
 data.ms=performance.now()-t
}
function atmosphere(t,s){
 const event=mode.value,cycle=t%14,chain=event==='chain'
 const rain=event==='rain'||event==='storm'||chain&&cycle<8
 const quake=chain&&cycle>=5&&cycle<7
 const slide=chain&&cycle>=7
 const snow=event==='snow',storm=event==='storm'
 const px=Math.max(.8,1/s)
 const label=chain?(slide?'滑坡沿低处下移':quake?'强震 · 坡面失稳':'暴雨浸润坡面'):
   storm?'旋风过境 · 沿岸涌浪':event==='volcano'?'高处喷发 · 熔岩沿坡下流':effects[event]
 const msg=event==='calm'?'真实地形 · 植被与海色示意':'局部演示 · '+label
 if(phase.textContent!==msg)phase.textContent=msg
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
  ctx.fillRect(p.x-3,p.y+w*2,3+5*w,storm?3:px)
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
  for(let i=0;i<1050;i++){
   const a=hash(i+63)*128,b=hash(i+1473)*128
   const q=(hash(i+49)+t*(snow?.13:.85))%1
   const xx=1024+8*(a-b)+(snow?Math.sin(i+q*9)*6:16*(1-q))
   const yy=255+4*(a+b)-(1-q)*235
   ctx.globalAlpha=.64*Math.sin(q*Math.PI)
   if(snow)ctx.fillRect(xx,yy,2*px,2*px)
   else for(let r=0;r<3;r++)ctx.fillRect(xx-r,yy+4*r,px,4)
  }
 }
 if(storm){
  ctx.fillStyle='#e7fcff'
  for(let i=0;i<760;i++){
   const r=22+hash(i+7)*355,a=t*1.7+r*.012+i%3*2.094+hash(i+4)*.65
   ctx.globalAlpha=.12+hash(i+33)*.4
   ctx.fillRect(focus[0]+Math.cos(a)*r+Math.sin(t*.45)*80,focus[1]+Math.sin(a)*r*.48-36,9,3)
  }
 }
 if(quake){
  ctx.strokeStyle='#ffd596';ctx.lineWidth=3*px
  for(let i=0;i<3;i++){
   ctx.beginPath();ctx.ellipse(trail[0].x,trail[0].y,30+((cycle*180+i*80)%240),15+((cycle*90+i*40)%120),0,0,Math.PI*2);ctx.stroke()
  }
 }
 if(slide||event==='volcano'){
  const lava=!slide,head=clamp((lava?cycle:cycle-7)/5)*(trail.length-1)
  ctx.globalAlpha=1
  ctx.lineCap='round';ctx.lineJoin='round'
  ctx.beginPath()
  for(let i=0;i<=head;i++)ctx.lineTo(trail[i].x,trail[i].y)
  ctx.lineWidth=10;ctx.strokeStyle=lava?'#af3522':'#886140';ctx.stroke()
  ctx.lineWidth=4;ctx.strokeStyle=lava?'#ffae43':'#d6ad78';ctx.stroke()
  const p=trail[lava?0:Math.floor(head)]
  for(let i=0;i<100;i++){
   const q=(hash(i+6)+t*.62)%1
   ctx.fillStyle=lava&&q<.25?'#ff9325':lava?'#8f8580':'#e5c59b'
   ctx.globalAlpha=1-q
   ctx.fillRect(p.x+(hash(i+51)-.5)*(14+q*55)+q*q*28,p.y-q*(lava?105:36),6,6)
  }
 }
 if(event==='fire'){
  const center=forest[Math.floor(forest.length/2)]||hot
  for(const p of forest){
   const d=Math.hypot(p.x-center.x,p.y-center.y)
   const front=cycle*(current==='isle'?12:66)
   if(d>front||d<front-110)continue
   ctx.globalAlpha=.9;ctx.fillStyle='#fd752d';ctx.fillRect(p.x,p.y-4,5,5)
   ctx.fillStyle='#ffe28c';ctx.fillRect(p.x+1,p.y-5-4*Math.sin(t*8+p.x),2,5)
   ctx.globalAlpha=.3;ctx.fillStyle='#b3a19a';ctx.fillRect(p.x+p.r*26,p.y-45*p.r,9,11)
  }
 }
 ctx.globalAlpha=1
}
function draw(){
 frame=0
 const s=Math.min(canvas.width/2160,canvas.height/1420)*z
 ctx.clearRect(0,0,canvas.width,canvas.height)
 ctx.imageSmoothingEnabled=false
 const shake=mode.value==='chain'&&elapsed%14>=5&&elapsed%14<7?4:0
 ctx.save()
 ctx.translate(canvas.width/2+x+shake*Math.sin(elapsed*45),canvas.height/2+y+shake*Math.cos(elapsed*50))
 ctx.scale(s,s);ctx.translate(-1024,-675)
 ctx.drawImage(layer,0,0)
 atmosphere(elapsed,s)
 ctx.restore()
 const metrics=data.kib+' KiB　解码 '+data.decode.toFixed(1)+' ms　绘制 '+data.ms.toFixed(1)+' ms　×'+z.toFixed(1)
 if(out.value!==metrics)out.value=metrics
}
function animate(now){
 if(!paused&&data&&now-last>=49){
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
mode.onchange=()=>{elapsed=0;paint()}
playback()
function paint(){if(data&&!frame)frame=requestAnimationFrame(draw)}
function reset(){x=y=0;z=1;paint()}
new ResizeObserver(()=>{
 canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight;reset()
}).observe(canvas)
async function load(id){
 request?.abort();request=new AbortController()
 const signal=request.signal
 out.value='读取地形中…'
 try{
  const res=await fetch(id+'.bin',{signal})
  if(!res.ok)throw Error(res.status)
  const buf=await res.arrayBuffer(),t=performance.now()
  const stream=new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  const raw=new Uint8Array(await new Response(stream).arrayBuffer())
  if(signal.aborted)return
  if(raw.length!==3*N)throw Error('数据长度异常')
  const h=new Int16Array(N),m=raw.subarray(2*N)
  let count=0
  for(let i=0;i<N;i++){h[i]=raw[i]|raw[i+N]<<8;count+=m[i]>=128}
  data={h,m,min:Math.min(...h),max:Math.max(...h),kib:(buf.byteLength/1024).toFixed(1),decode:performance.now()-t}
  elapsed=0;mode.replaceChildren(...choices[id].map(k=>new Option(effects[k],k)))
  current=id;angle=0;bake();reset()
  for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.id===id)
  $('strong').textContent=names[id]
  $('aside span').textContent='陆地 '+(100*count/N).toFixed(2)+'%　'+data.min+' ～ '+data.max+' m'
  history.replaceState(null,'','#'+id)
 }catch(e){if(!signal.aborted)out.value='读取失败，请重试 · '+e.message}
}
for(const id of Object.keys(names))$('#'+id).onclick=()=>load(id)
function zoom(f,a=0,b=0){
 const next=Math.max(.5,Math.min(14,z*f))
 x=a+(x-a)*next/z;y=b+(y-b)*next/z;z=next;paint()
}
$('#reset').onclick=reset
$('#plus').onclick=()=>zoom(1.4)
$('#minus').onclick=()=>zoom(1/1.4)
$('#focusTile').onclick=()=>{
 if(!data)return
 z=current==='isle'?4:current==='reef'?3:2
 const s=Math.min(canvas.width/2160,canvas.height/1420)*z
 const target=['chain','volcano'].includes(mode.value)?trail[Math.floor(trail.length/2)]:null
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
load(Object.hasOwn(names,id)?id:'peak')
