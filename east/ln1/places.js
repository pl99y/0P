'use strict'
const districtIDs=new Set(['EA037','EA038','EA039','EA118','EA119','EA121','EA122'])
const lamps=['EA117','EA039']
const basePath='east/ln1/'
async function readJSON(name,signal){
 const res=await fetch(basePath+name+'.json',{signal})
 if(!res.ok)throw Error('缺少展示分块')
 return res.json()
}
async function prepareDistrict(g,id,buf,signal){
 if(!districtIDs.has(id)&&!lamps.includes(id))return
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),v=>v.toString(16).padStart(2,'0')).join('')
 if(lamps.includes(id))g.lightHash=hash
 if(!districtIDs.has(id))return
 const m=(await readJSON('sites',signal))[id]
 if(m.base!==hash||m.step!==g.step)throw Error('底图与外观版本不匹配')
 const tiles=m.tiles.map(([name,min,max,batch])=>{
  const [lod,x,y]=name.split('_').map(Number)
  return {name,min,max,batch,lod,x,y,size:lod===1?32:lod===0?128:256}
 })
 g.district={...m,key:id,tiles,signal,cache:new Map(),packs:new Map(),seq:0}
}
function preset(i){
 const m=grid.district,[,x,y,span,yaw,base]=m.views[i]
 x0=x;y0=y;zoom=m.W/span;angle=yaw;m.baseZ=base;flat=false;pick=-1
 $('spot').value=i;render()
}
async function decodeTile(tile,s){
 const raw=Uint8Array.from(atob(s),ch=>ch.charCodeAt(0))
 const buf=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
 const n=tile.lod===1?256:128,N=n*n
 const o={k:tile.lod===1?8:tile.lod===0?1:.5,n,mask:n-1,H:new Int16Array(buf,0,N),C:new Uint16Array(buf,N*2,N),M:new Uint8Array(buf,N*4,N),size:buf.byteLength}
 if(buf.byteLength>N*5){
  const counts=new Uint8Array(buf,5*N,N),idx=new Uint32Array(N+1)
  for(let j=0;j<N;j++)idx[j+1]=idx[j]+counts[j]
  o.idx=idx;o.seg=new Uint32Array(buf,6*N);o.size+=idx.byteLength
  if(o.seg.length!==idx[N])throw Error('无效分层')
 }
 return o
}
function present(m,fast){
 const box=canvas.getBoundingClientRect(),w=box.width,h=box.height
 if(!w||!h)return
 const seq=++m.seq,span=m.W/zoom,co=Math.cos(angle),si=Math.sin(angle),lod=span>Math.min(800,w*1.05)?-1:0
 const visible=m.tiles.filter(o=>{
  if(o.lod!==lod&&!(o.lod===1&&span<=320))return false
  const a=o.x+o.size/2-x0,b=o.y+o.size/2-y0,r=(Math.abs(co)+Math.abs(si))*o.size/2
  const k=flat?0:.79/m.step,p=flat?1:.61,H=span*h/w
  return Math.abs(a*co-b*si)<=span*.5+r+1&&(a*si+b*co-r)*p-(o.max-m.baseZ)*k<H*.46+1&&(a*si+b*co+r)*p-(o.min-m.baseZ)*k>-H*.54-1
 })
 const missing=visible.filter(o=>!m.cache.has(o.name))
 if(missing.length){
  $('read').textContent='读取街区 · '+missing.length+' 块'
  const tickets=[...new Set(missing.map(t=>t.batch))]
  const load=async()=>{
   while(tickets.length&&seq===m.seq&&!m.signal.aborted){
    const id=tickets.shift()
    if(!m.packs.has(id))m.packs.set(id,readJSON(m.key+'-'+id,m.signal).catch(e=>{m.packs.delete(id);throw e}))
    const batch=await m.packs.get(id)
    for(const o of missing)if(o.batch===id&&!m.cache.has(o.name)){
     if(seq!==m.seq||m.signal.aborted)return
     m.cache.set(o.name,await decodeTile(o,batch[o.name]))
    }
   }
  }
  Promise.all(Array.from({length:Math.min(4,tickets.length)},load)).then(()=>{
   if(seq===m.seq&&!m.signal.aborted)render(fast)
  }).catch(e=>{if(!m.signal.aborted&&seq===m.seq)msg('街区读取失败，请复位重试',true)})
  return
 }
 const used=new Set(visible.map(o=>o.name)),lookup=new Array(48*48)
 let high=-Infinity,low=Infinity,bytes=0
 for(const t of visible){
  const tile=m.cache.get(t.name)
  for(let j=t.y>>5;j<(t.y+t.size)>>5;j++)for(let i=t.x>>5;i<(t.x+t.size)>>5;i++)lookup[j*48+i]=tile
  high=Math.max(high,t.max);low=Math.min(low,t.min)
 }
 for(const tile of m.cache.values())bytes+=tile.size
 for(const [name,tile] of m.cache)if(bytes>16*1048576&&!used.has(name)){bytes-=tile.size;m.cache.delete(name)}
 const ratio=Math.min(devicePixelRatio||1,(fast?368:1152)/Math.max(w,h))
 const W=Math.round(w*ratio),H=Math.round(h*ratio)
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
 const frame=ctx.createImageData(W,H),out=new Uint32Array(frame.data.buffer),idx=new Int32Array(W*H)
 idx.fill(-1)
 const [cx,cy,step]=m.center,side=grid.n/10,d=replay?null:frames[hour/2]?.data
 // 紫荆的物理格编号经主站 pack.cjs 平移，原点与显示柱保持不变。
 const offset=m.key==="EA121"?51:0
 let tile,gain
 function tone(x,y){
  const u=Math.floor((x-cx)/step+.5)+offset,v=Math.floor((y-cy)/step+.5)+offset
  tile=u>=0&&v>=0&&u<side&&v<side?u+side*v:-1
  gain=replay?strength(x,y,m.step,m.center):0
 }
 function put(j,c){
  idx[j]=tile
  if(tile===pick&&pick>=0){out[j]=0xff41cbf5;return}
  if(replay){out[j]=lit(c&255,c>>8&255,c>>16&255,gain);return}
  const k=tile*4
  if(!d||tile<0||!(d[k]||d[k+1]||d[k+2]>=18||d[k+3]&&d[k+3]<75)){out[j]=c;return}
  let a,b,z,f
  if(d[k+3]&&d[k+3]<75){a=187;b=54;z=41;f=.77}
  else if(d[k]){a=16;b=120;z=192;f=.23+.62*Math.min(1,d[k]/20)}
  else if(d[k+1]){a=249;b=252;z=255;f=.88*d[k+1]/255}
  else{a=240;b=149;z=59;f=.38}
  out[j]=0xff000000|((c&255)*(1-f)+a*f)|((c>>8&255)*(1-f)+b*f)<<8|((c>>16&255)*(1-f)+z*f)<<16
 }
 if(visible.length)drawPlace(frame,{x:x0,y:y0,span,yaw:angle,flat,base:m.baseZ},m,lookup,{fast,high,low,tone,put,bg:replay?0xff211509:0xffedece2})
 ctx.putImageData(frame,0,0)
 grid.idx=idx;grid.k=w/span;grid.pitch=flat?1:.61
 annotate(grid.step,d)
 m.drawn=seq
}
let replay=null,nightTimer
function strength(x,y,step,[cx,cy,stride]){
 let f=0
 for(const l of replay.frames[replay.index][2]){
  const a=(x-cx-l.i*stride)*step,b=(y-cy-l.j*stride)*step
  f=Math.max(f,1-(a*a+b*b)/(l.radius*l.radius))
 }
 return f*f
}
function lit(r,g,b,f){
 const a=replay.sun
 return 0xff000000|Math.min(255,r*(.10+.94*a)+232*f)|Math.min(255,g*(.19+.86*a)+157*f)<<8|Math.min(255,b*(.32+.73*a)+63*f)<<16
}
function pauseNight(){
 clearInterval(nightTimer);nightTimer=null;$('runNight').textContent='播放'
}
function nightAt(i,focus=false){
 if(!replay)return
 const [sun,cell,lights,work]=replay.frames[i]
 replay.index=i;replay.sun=Math.sqrt(sun)
 const names={fixed:'公共灯',personal:'自带灯',sun:'自然光',dark:'摸黑'},jobs={inspected:'巡检',maintain:'支护',build:'生产',load:'装货',unload:'卸货'}
 $('time').value=i
 $('when').textContent='第 '+(Math.floor(i/12)+1)+' 天　'+i%12*2+'–'+(i%12*2+2)+' 时 · '+(sun?'白天':'夜间')
 $('lamp').textContent=(lights.map(l=>names[l.kind]+' '+l.radius+' 米').join(' / ')||'无灯')+'　储电 '+cell
 $('job').textContent=work.map(a=>(a.actor+1)+' 号 '+names[a.mode]+jobs[a.kind]+(a.left?' · 完成一半':' · 完工')).join(' / ')||'本刻无照明相关作业'
 const l=lights[0]||work[0]
 if(focus&&l){
  const m=grid.district,[a,b,s]=m?.center||[5,5,10]
  x0=a+s*l.i;y0=b+s*l.j;pick=-1
  zoom=clamp((m?.W||grid.n)*grid.step/Math.max(150,(l.radius||15)*10),1,60)
  if(m)m.baseZ=grid.z[y0*grid.n+x0]/4
 }
 render()
}
function openNight(id){
 if(!maps)return
 $('find').value='';filter();load(maps.find(m=>m[0]===id),true)
}
function bindNight(){
$('bay').onclick=()=>openNight('EA117')
$('factory').onclick=()=>openNight('EA039')
$('leave').onclick=()=>load(current)
$('time').oninput=e=>{pauseNight();nightAt(+e.target.value)}
$('runNight').onclick=()=>{
 if(nightTimer)return pauseNight()
 $('runNight').textContent='暂停'
 nightTimer=setInterval(()=>{nightAt((replay.index+1)%360);if(replay.index===359)pauseNight()},850)
}
$('task').onclick=()=>{
 pauseNight()
 for(let k=1;k<=360;k++){
  const i=(replay.index+k)%360
  if(replay.frames[i][3].length){nightAt(i,true);break}
 }
}
$('spot').onchange=e=>preset(+e.target.value)
}
