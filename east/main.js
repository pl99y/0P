'use strict'
const $=id=>document.getElementById(id), canvas=$('map'),ctx=canvas.getContext('2d',{alpha:false})
let maps,choices,current,grid,angle=0,zoom=1,x0=0,y0=0,flat=false,request=0,ctrl,worker,clock,frames=[],hour=0,revision=0,pick=-1
const palette={8:'669787',85:'477457',86:'83a367',16:'98ad66',17:'a9ae70',18:'6c8b55',33:'b3654a',69:'588593',11:'d6be90',12:'c7b494',13:'c6bda9',10:'afaca3',62:'5489a0',46:'7d7773',38:'efefe9',77:'c0d1d5',31:'ae7254',45:'574e48',75:'b6b2a5',39:'a49785',48:'7f99a4',76:'777b7a',65:'d4d0bb',68:'cdc5ba',100:'d8cfb6',101:'335f48'}
const colors=Array.from({length:256},(_,i)=>(palette[i]||'c5ba9e').match(/../g).map(n=>parseInt(n,16)))
const clamp=(x,a,b)=>Math.min(b,Math.max(x,a))
function msg(s,bad=false){$('status').textContent=s;$('status').className=bad?'error':'muted'}
function stop(){clearInterval(clock);clock=null;$('play').textContent=hour===24?'重新试演':hour?'继续':'开始试演'}
function display(t){
 hour=t;const r=frames[t/2]
 $('seek').value=t;$('hour').textContent=t+' / 24 h'
 $('stats').innerHTML=[['最大陆面积水',Math.round((r?.peak||0)*100)+' cm'],['积水超 12 cm', (r?.wet||0)+' 格'],['最大风速',Math.round(r?.wind||0)+' m/s'],['道路风险',(r?.closed||0)+' 格']].map(([name,num])=>'<span>'+name+'<b>'+num+'</b></span>').join('')
 $('hint').textContent=($('mode').value==='snow'?'前 8 小时降雪，随后融化。积雪 '+(r?.snow||0)+' 格。':$('mode').value==='storm'?'前 6 小时每小时降雨 36 毫米，随后退水。':'风暴中心穿越本图，内陆也可手动试演。')+'结构完整度低于 75 的有 '+(r?.damaged||0)+' 格。'
 if(!clock)stop()
 render()
}
function simulate(){
 stop();worker?.terminate();frames=[];display(0)
 $('play').disabled=$('step').disabled=$('seek').disabled=true
 if(!grid)return
 msg('计算本图天气…')
 const w=worker=new Worker('east/weather.js')
 w.onmessage=({data:r})=>{
  if(w!==worker)return
  frames[r.hour/2]=r
  if(r.hour===24){$('play').disabled=$('step').disabled=$('seek').disabled=false;msg('已就绪 · 仅加载当前地点');w.terminate()}
 }
 w.onerror=()=>msg('天气计算失败，请重试',true)
 w.postMessage({mode:$('mode').value,id:current[0],n:grid.n,rows:grid.rows,step:grid.step})
}
function advance(){
 if(hour===24)hour=0
 display(hour+2)
 if(hour===24)stop()
}
$('play').onclick=()=>{if(clock)return stop();if(hour===24)display(0);clock=setInterval(advance,800);$('play').textContent='暂停';advance()}
$('step').onclick=()=>{stop();advance()}
$('seek').oninput=e=>{stop();display(+e.target.value)}
$('mode').onchange=simulate
$('reset').onclick=()=>{stop();display(0)}
function home(){if(!grid)return;if(grid.district)return preset(0);angle=-.38;zoom=1;flat=false;pick=-1;x0=y0=grid.n/2;render()}
function render(fast=false){
 if(!grid)return
 if(grid.district)return present(grid.district,fast)
 const {n,z,m,step}=grid,rect=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,(fast?540:1540)/Math.max(rect.width,rect.height))
 const W=Math.max(1,Math.round(rect.width*ratio)),H=Math.max(1,Math.round(rect.height*ratio))
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
 const image=ctx.createImageData(W,H),pixels=new Uint32Array(image.data.buffer)
 pixels.fill(replay?0xff211509:0xffe9ece7)
 const si=Math.sin(angle),co=Math.cos(angle),pitch=flat?1:.61,rise=flat?0:.79
 const k=.89*Math.min(W,H/pitch)/n*zoom,base=z[clamp(Math.floor(y0),0,n-1)*n+clamp(Math.floor(x0),0,n-1)]
 const hscale=k*rise/(4*step),skip=Math.max(fast?2:1,Math.floor(.65/k)),d=frames[hour/2]?.data,idx=new Int32Array(W*H)
 idx.fill(-1)
 const offset=H*(flat?.5:.54),span=Math.min(n*1.55,(H/k/pitch+n*.6)/2)
 for(let x=0;x<W;x++){
  const u=(x-W/2)/k,ox=x0+u*co,oy=y0-u*si
  let ceiling=H,last=-1
  for(let v=span;v>=-span&&ceiling>0;v-=skip){
   const a=Math.floor(ox+v*si),b=Math.floor(oy+v*co)
   if(a<0||b<0||a>=n||b>=n){last=-1;continue}
   const i=a+b*n,mat=m[i]
   if(!mat){last=-1;continue}
   const y=offset+v*k*pitch-(z[i]-base)*hscale
   const top=Math.max(0,Math.round(y-k*pitch*skip*.51)),bottom=last<0?Math.min(ceiling,Math.round(y+k*pitch*skip*.51)):ceiling
   if(last<0)ceiling=bottom
   last=i
   if(top>=bottom)continue
   const light=clamp(1+((z[i]-(z[i-1]??z[i]))*.04+(z[i]-(z[i-n]??z[i]))*.065)/step,.69,1.12)
   let [r,g,b0]=colors[mat]
   const tile=Math.floor(b/10)*(n/10)+Math.floor(a/10),p=tile*4
   if(d){
    let tint,blend
    if(d[p+3]&&d[p+3]<75){tint=[187,54,41];blend=.77}
    else if(d[p]>0){tint=[16,120,192];blend=.23+.62*Math.min(1,d[p]/20)}
    else if(d[p+1]){tint=[249,252,255];blend=.88*d[p+1]/255}
    else if(d[p+2]>=18){tint=[240,149,59];blend=.38}
    if(tint){r+=(tint[0]-r)*blend;g+=(tint[1]-g)*blend;b0+=(tint[2]-b0)*blend}
   }
   if(tile===pick){r=245;g=203;b0=65}
   const gain=replay?strength(a,b,step,[5,5,10]):0
   const rgb=l=>replay?lit(r*l,g*l,b0*l,gain):0xff000000|Math.min(255,r*l)|Math.min(255,g*l)<<8|Math.min(255,b0*l)<<16
   const roof=rgb(light),wall=rgb(.68+.08*Math.sin(angle)),edge=y+k*pitch*skip*.55
   for(let j=top;j<bottom;j++){pixels[j*W+x]=j<edge?roof:wall;idx[j*W+x]=tile}
   ceiling=top
  }
 }
 ctx.putImageData(image,0,0)
 grid.idx=idx;grid.k=k/ratio;grid.pitch=pitch
 annotate(step,d)
}
function annotate(step,d){
 const n=grid.n
 canvas.dataset.site=current[0]
 canvas.dataset.tick=replay?replay.index:hour
 $('flat').textContent=flat?'斜视':'俯视'
 $('north').textContent='北 '+['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8]
 const limit=85*step/grid.k,scale=10**Math.floor(Math.log10(limit)),dist=(limit>=5*scale?5:limit>=2*scale?2:1)*scale
 $('bar').style.width=dist*grid.k/step+'px';$('scale').firstChild.textContent=dist>=1000?dist/1000+' km':dist+' m'
 $('read').textContent=''
 if(pick>=0){
  const c=grid.rows.find(a=>a[0]+a[1]*n/10===pick),j=pick*4
  if(c&&replay)$('read').textContent='环境格 '+c[0]+' · '+c[1]
  else if(c)$('read').textContent=(c[3]?'水体':c[5]?'建筑覆盖格':c[4]?'道路':'地面')+' · '+(c[3]?'常水':('积水 '+(d?.[j]===255?'≥':'')+(d?.[j]||0)+' cm'))+' · 积雪 '+Math.round((d?.[j+1]||0)/2.55)+'%'+(c[5]?' · 完整度 '+(d?.[j+3]??100):'')
 }
}
function magnify(x){zoom=clamp(zoom*x,.6,90);render()}
$('plus').onclick=()=>magnify(1.5);$('minus').onclick=()=>magnify(1/1.5)
$('north').onclick=()=>{angle=0;render()}
$('left').onclick=()=>{angle-=Math.PI/8;render()}
$('right').onclick=()=>{angle+=Math.PI/8;render()}
$('home').onclick=home;$('flat').onclick=()=>{flat=!flat;render()}
let raf=0,timer
function moving(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;render(true)});clearTimeout(timer);timer=setTimeout(()=>render(),160)}
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0014),.6,90);moving()}
const fingers=new Map()
let drag=false,first
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e);drag=fingers.size>1;first=e}
const dist=()=>{const [a,b]=fingers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1}
canvas.onpointermove=e=>{
 const p=fingers.get(e.pointerId)
 if(!p||!grid?.k)return
 if(fingers.size>1){const d=dist();fingers.set(e.pointerId,e);zoom=clamp(zoom*dist()/d,.6,90);moving();return}
 if(!drag&&Math.hypot(e.clientX-first.clientX,e.clientY-first.clientY)<4)return
 drag=true;fingers.set(e.pointerId,e)
 const u=(e.clientX-p.clientX)/grid.k,v=(e.clientY-p.clientY)/(grid.k*grid.pitch)
 x0=clamp(x0-u*Math.cos(angle)-v*Math.sin(angle),0,grid.district?.W??grid.n)
 y0=clamp(y0+u*Math.sin(angle)-v*Math.cos(angle),0,grid.district?.W??grid.n);moving()
}
canvas.onpointerup=e=>{
 fingers.delete(e.pointerId)
 if(!drag&&grid?.idx){
  const b=canvas.getBoundingClientRect(),i=Math.floor((e.clientX-b.left)*canvas.width/b.width),j=Math.floor((e.clientY-b.top)*canvas.height/b.height)
  const a=grid.idx[i+j*canvas.width];pick=a===pick?-1:a;render()
 }
}
canvas.onpointercancel=e=>fingers.delete(e.pointerId)
async function inflate(data){return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()}
async function load(item,nightMode=false){
 if(!item)return
 stop();worker?.terminate();ctrl?.abort();ctrl=new AbortController()
 const ticket=++request
 pauseNight();replay=null;canvas.dataset.site=''
 $('night').hidden=$('views').hidden=true
 $('weather').hidden=nightMode
 worker=null
 current=item;grid=null;frames=[];pick=-1
 ctx.clearRect(0,0,canvas.width,canvas.height)
 $('read').textContent='';$('place').value=item[0]
 $('play').disabled=$('step').disabled=$('seek').disabled=true
 const [id,area,name,n,step,notes,len]=item
 $('count').textContent=(choices.indexOf(item)+1)+' / '+choices.length
 $('title').textContent=name;$('area').textContent=id+'　'+area
 $('detail').textContent=step+' 米 / 柱　·　'+Number((10*step).toFixed(2))+' 米 / 环境格'
 $('notes').textContent=notes
 const url='east/'+id+'.bin'
 $('data').href=url;msg('读取 '+Math.ceil(len/1024)+' KiB…')
 history.replaceState(null,'',location.pathname+(nightMode?'?night=1':'')+'#'+id)
 try{
  const res=await fetch(url,{signal:ctrl.signal})
  if(!res.ok)throw Error('地图未就绪')
  const buf=await res.arrayBuffer()
  if(buf.byteLength!==len)throw Error('地图版本不匹配')
  const split=4+new DataView(buf).getUint32(0,true)
  const [body,raw]=await Promise.all([inflate(buf.slice(4,split)),inflate(buf.slice(split))])
  if(ticket!==request)return
  const g={n,step,z:new Int16Array(body,0,n*n),m:new Uint8Array(body,2*n*n),rows:JSON.parse(new TextDecoder().decode(raw))}
  const signal=ctrl.signal
  await prepareDistrict(g,id,buf,signal)
  const record=nightMode?await readJSON(id+'-night',signal):null
  if(ticket!==request)return
  if(nightMode&&(record.key!==id||record.base!==g.lightHash||record.frames.length!==360))throw Error('回放与底图不匹配')
  grid=g
  if(g.district){
   $('views').hidden=false
   $('spot').replaceChildren(...g.district.views.map(([title],i)=>new Option(title,i)))
  }
  if(nightMode){
   $('night').hidden=false;replay=record;angle=-.38;flat=false;x0=y0=n/2;zoom=1
   nightAt(Math.max(0,record.frames.findIndex(f=>f[2].length)),true)
   msg('首月记录 · 每刻两小时')
  }else{home();simulate()}
 }catch(e){if(ticket===request)msg('加载失败 · '+e.message+'，请刷新页面',true)}
}
$('choose').onclick=e=>{e.preventDefault();$('find').focus()}
function filter(){
 const s=$('find').value.trim().toLowerCase()
 choices=maps.filter(m=>m.slice(0,3).join(' ').toLowerCase().includes(s))
 $('place').replaceChildren(...choices.map(([k,a,b])=>new Option(k+' '+a+' · '+b,k)))
 $('place').value=choices.includes(current)?current[0]:''
 $('count').textContent=choices.length+' 图'
 $('prev').disabled=$('next').disabled=!choices.length
}
function move(i){if(choices?.length)load(choices[(Math.max(0,choices.indexOf(current))+i+choices.length)%choices.length])}
$('find').oninput=()=>{filter();if(choices.length===1)load(choices[0])}
$('find').onkeydown=e=>{if(e.key==='Enter')load(choices[0])}
$('place').onchange=()=>load(maps.find(m=>m[0]===$('place').value))
$('next').onclick=()=>move(1);$('prev').onclick=()=>move(-1)
onkeydown=e=>{if(['INPUT','SELECT'].includes(e.target.tagName))return;if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)}
new ResizeObserver(()=>render()).observe($('view'))
fetch('east/maps.json').then(r=>r.json()).then(data=>{
 maps=data;filter();const item=maps.find(m=>m[0]===location.hash.slice(1))||maps.find(m=>m[0]==='EA117');load(item,location.search==='?night=1'&&lamps.includes(item[0]))
}).catch(()=>msg('地点列表加载失败，请刷新',true))
bindNight()
