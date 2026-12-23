const $=s=>document.querySelector(s), canvas=$('canvas'), ctx=canvas.getContext('2d')
const names={peak:'喜马拉雅山 · 珠峰附近',fjord:'阿拉斯加 · 海岸',reef:'波拉波拉 · 环礁',isle:'拉罗汤加 · 孤岛'}
const N=129*129, layer=document.createElement('canvas')
layer.width=2048;layer.height=1350
const lc=layer.getContext('2d'), out=$('output')
let current,data,angle=0,x=0,y=0,z=1,focus,request,frame=0
function bake(){
 const t=performance.now(),{h,m,min,max}=data
 const image=lc.createImageData(2048,1350),pix=new Uint32Array(image.data.buffer)
 const base=Math.max(0,min),scale=Math.min(.15,215/(max-base))
 // Project each column once. Back-to-front painting clips buried walls.
 const idx=(a,b)=>[a+(128-b)*129,b+a*129,128-a+b*129,128-b+(128-a)*129][angle]
 const clamp=v=>Math.max(0,Math.min(255,Math.round(v)))
 const color=([r,g,b],k)=>0xff000000|clamp(r*k)|clamp(g*k)<<8|clamp(b*k)<<16
 const levels=new Int16Array(128*128)
 for(let b=0;b<128;b++)for(let a=0;a<128;a++){
  const i=idx(a,b),j=idx(a+1,b),k=idx(a,b+1),l=idx(a+1,b+1)
  if(m[i]+m[j]+m[k]+m[l]>=510)
   levels[b*128+a]=Math.round(Math.max(0,(h[i]+h[j]+h[k]+h[l])/4-base)*scale)
 }
 let fx=0,fy=0,count=0
 for(let b=0;b<128;b++)for(let a=0;a<128;a++){
  const i=idx(a,b),j=idx(a+1,b),k=idx(a,b+1),l=idx(a+1,b+1)
  const land=m[i]+m[j]+m[k]+m[l]>=510
  const height=(h[i]+h[j]+h[k]+h[l])/4
  const alt=land?Math.max(0,height-base):0
  const u=1024+8*(a-b),v=255+4*(a+b)-Math.round(alt*scale)
  const shade=land?Math.max(.50,Math.min(1.37,1+((h[i]-h[l])*.45+(h[k]-h[j]))*scale*.041)):1
  const c=!land?(height<-2500?[24,70,102]:height<-800?[28,85,117]:height<-250?[30,103,137]:height<-80?[37,130,152]:height<-24?[53,161,170]:[109,204,192]):
    base>0?(height>5650?[236,246,249]:height>5150?[179,201,212]:height>4760?[131,154,170]:height>4300?[145,139,128]:[111,123,111]):
    height<12?[236,210,149]:alt*scale<43?[157,184,100]:alt*scale<100?[85,151,101]:alt*scale<155?[57,117,96]:[144,151,129]
  const light=shade*(.97+.06*((i*73%113)/113)),top=color(c,light)
  if(land){fx+=u;fy+=v;count++}
  const n=b*128+a
  const left=b===127?levels[n]+36:Math.max(1,levels[n]-levels[n+128]+1)
  const right=a===127?levels[n]+36:Math.max(1,levels[n]-levels[n+1]+1)
  for(let dx=-8;dx<8;dx++){
   const rim=Math.floor(Math.abs(dx+.5)/2)
   const wall=color(c,light*(dx<0?.73:.53))
   let p=(v+rim)*2048+u+dx
   for(let r=rim;r<8-rim;r++,p+=2048)pix[p]=top
   const drop=dx<0?left:right
   for(let r=0;r<drop;r++,p+=2048)pix[p]=wall
  }
 }
 lc.putImageData(image,0,0)
 focus=[fx/count,fy/count]
 data.ms=performance.now()-t
}
function draw(){
 frame=0
 const s=Math.min(canvas.width/2160,canvas.height/1420)*z
 ctx.clearRect(0,0,canvas.width,canvas.height)
 ctx.imageSmoothingEnabled=false
 ctx.drawImage(layer,canvas.width/2+x-1024*s,canvas.height/2+y-675*s,2048*s,1350*s)
 out.value=data.kib+' KiB　解码 '+data.decode.toFixed(1)+' ms　绘制 '+data.ms.toFixed(1)+' ms　×'+z.toFixed(1)
}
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
 x=(1024-focus[0])*s;y=(675-focus[1])*s;paint()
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
