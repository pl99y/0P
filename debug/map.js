const $=id=>document.getElementById(id)
const normal = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const right = [[0,1,0],[0,-1,0],[-1,0,0],[1,0,0],[0,1,0],[0,1,0]];
const up = [[0,0,1],[0,0,1],[0,0,1],[0,0,1],[-1,0,0],[1,0,0]];
const rad=Math.PI/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=x=>((x+180)%360+360)%360-180;
const around=(lon,reference)=>reference+wrap(lon-reference);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function cube(lat,lon){
  const a=lat*rad,b=wrap(lon)*rad;
  const direction=Math.abs(lat)===90?[0,0,Math.sign(lat)]:[Math.cos(a)*Math.cos(b),Math.cos(a)*Math.sin(b),Math.sin(a)];
  const face=normal.reduce((best,v,i)=>dot(v,direction)>dot(normal[best],direction)?i:best,0);
  const idx=axis=>clamp(Math.floor((1+dot(axis,direction)/dot(normal[face],direction))*64),0,127);
  return [face,idx(right[face]),idx(up[face])];
}
function key([face,x,y]) {return `cube1:${face}:7:${x}:${y}`;}
function point(face,x,y) {
  const u=x/64-1,v=y/64-1;
  const p=normal[face].map((n,i)=>n+u*right[face][i]+v*up[face][i]);
  return [Math.atan2(p[2],Math.hypot(p[0],p[1]))/rad,Math.atan2(p[1],p[0])/rad];
}
export function installMap(open){
 const canvas=$('map'),ctx=canvas.getContext('2d')
 let lat=0,lon=0,z=1,drag=null,frame=0,hover
 const atlas=new Image()
 atlas.onload=redraw
 atlas.onerror=()=>{$('coords').textContent='地形底图加载失败，请刷新'}
 atlas.src=new URL('../terrain-v1/relief.webp',import.meta.url)
 const span=()=>Math.min(canvas.width/360,canvas.height/180)*z
 function geo(x,y){return [lat+(canvas.height/2-y)/span(),wrap(lon+(x-canvas.width/2)/span())]}
 function draw(){
  frame=0
  const w=canvas.width,h=canvas.height,s=span()
  ctx.clearRect(0,0,w,h)
  const left=Math.max(0,w/2-180*s),rightEdge=w-left
  const top=Math.max(0,h/2+(lat-90)*s),bottom=Math.min(h,h/2+(lat+90)*s)
  ctx.save();ctx.beginPath();ctx.rect(left,top,rightEdge-left,bottom-top);ctx.clip()
  ctx.fillStyle='#535d64';ctx.fillRect(0,0,w,h)
  if(atlas.naturalWidth){
   const period=360*s,y=h/2+(lat-90)*s
   for(let n=-1;n<=1;n++){
    const x=w/2+(-180-lon+360*n)*s
    const a=Math.max(x,left),b=Math.min(x+period,rightEdge)
    if(b>a&&bottom>top)ctx.drawImage(atlas,(a-x)*6/s,(top-y)*6/s,(b-a)*6/s,(bottom-top)*6/s,a,top,b-a+.25,bottom-top)
   }
  }
  const step=z<3?30:z<10?10:2
  ctx.strokeStyle='#ddf9ff36';ctx.font='11px monospace';ctx.fillStyle='#f4ffff'
  for(let a=-90;a<=90;a+=step){
   const y=h/2+(lat-a)*s
   ctx.fillRect(left,y,5,1);ctx.fillText(a+'°',left+9,y-4)
   ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(rightEdge,y);ctx.stroke()
  }
  for(let a=-180;a<180;a+=step){
   const x=w/2+wrap(a-lon)*s
   ctx.fillText(a+'°',x+5,top+15)
   ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke()
  }
  if(z>=4||hover){
   const seen=new Set(),jump=z>=4?Math.max(2,Math.floor(s*.32)):1
   const paint=cell=>{
    const id=key(cell)
    if(seen.has(id))return
    seen.add(id)
    const [f,x,y]=cell,ref=around(point(f,x+.5,y+.5)[1],lon)
    ctx.beginPath()
    for(const [a,b] of [[x,y],[x+1,y],[x+1,y+1],[x,y+1]]){
     const [la,lo]=point(f,a,b)
     ctx.lineTo(w/2+(around(lo,ref)-lon)*s,h/2+(lat-la)*s)
    }
    ctx.closePath()
    ctx.strokeStyle='#26353d80';ctx.stroke()
    if(hover===id){ctx.fillStyle='#ffdf8e66';ctx.fill();ctx.strokeStyle='#fff2a6';ctx.stroke()}
   }
   if(z>=4)for(let y=top;y<bottom;y+=jump)for(let x=left;x<rightEdge;x+=jump)paint(cube(...geo(x,y)))
   if(hover)paint(hover.split(':').slice(1).filter((_,i)=>i!==1).map(Number))
  }
  for(const opt of Array.from($('go').options).slice(1)){
   const [a,b]=opt.value.split(',').map(Number)
   const x=w/2+wrap(b-lon)*s,y=h/2+(lat-a)*s
   if(x<left||x>rightEdge||y<top||y>bottom)continue
   ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle='#ffdc83';ctx.fill()
   ctx.strokeStyle='#152833';ctx.lineWidth=1.6;ctx.stroke()
   if(w>650||z>2){
    ctx.font='bold 12px system-ui';ctx.lineWidth=3;ctx.lineJoin='round'
    ctx.textAlign=x+105>rightEdge?'right':'left'
    const label=x+(ctx.textAlign==='right'?-9:9)
    ctx.strokeText(opt.text,label,y+4);ctx.fillText(opt.text,label,y+4)
   }
  }
  ctx.restore()
 }
 function redraw(){if(!frame)frame=requestAnimationFrame(draw)}
 new ResizeObserver(()=>{canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight;redraw()}).observe(canvas)
 function zoom(f){z=clamp(z*f,1,80);redraw()}
 $('home').onclick=()=>{lat=lon=0;z=1;redraw()}
 $('wide').onclick=()=>zoom(.6);$('narrow').onclick=()=>zoom(1.8)
 $('go').onchange=e=>{if(e.target.value){[lat,lon]=e.target.value.split(',').map(Number);z=22;e.target.value='';redraw();open(key(cube(lat,lon)))}}
 canvas.onwheel=e=>{
  e.preventDefault()
  const old=geo(e.offsetX,e.offsetY);zoom(Math.exp(-e.deltaY*.0015))
  const now=geo(e.offsetX,e.offsetY);lat=clamp(lat+old[0]-now[0],-90,90);lon=wrap(lon+old[1]-now[1])
 }
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.offsetX,e.offsetY,lat,lon]}
 function locate(e){
  const [a,b]=geo(e.offsetX,e.offsetY)
  if(Math.abs(a)>90||Math.abs(e.offsetX-canvas.width/2)>180*span())return null
  const id=key(cube(a,b))
  $('coords').textContent=id+'　'+a.toFixed(2)+'°, '+b.toFixed(2)+'°'
  return id
 }
 canvas.onpointermove=e=>{
  if(drag){lat=clamp(drag[2]+(e.offsetY-drag[1])/span(),-90,90);lon=wrap(drag[3]-(e.offsetX-drag[0])/span())}
  hover=locate(e);redraw()
 }
 canvas.onpointerup=e=>{
  let id=locate(e)
  for(const opt of Array.from($('go').options).slice(1)){
   const [a,b]=opt.value.split(',').map(Number)
   if(Math.hypot(e.offsetX-canvas.width/2-wrap(b-lon)*span(),e.offsetY-canvas.height/2-(lat-a)*span())<7)id=key(cube(a,b))
  }
  if(id&&drag&&Math.hypot(e.offsetX-drag[0],e.offsetY-drag[1])<5)open(id)
  drag=null
 }
 canvas.onpointercancel=()=>{drag=null}
}

// Unfold adjacent cube faces. A cube corner has only three incident faces.
export function region(id){
 const [,f,,x,y]=id.split(':').map(Number),list=[]
 for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
  const a=x+i,b=y+j,dx=a<0?-1:a>127?1:0,dy=b<0?-1:b>127?1:0
  if(dx&&dy)continue
  let face=f,u=a,v=b,turn=0
  if(dx||dy){
   const axis=dx?right[f]:up[f]
   face=normal.findIndex(n=>dot(n,axis)===(dx||dy))
   const ex=dx?normal[f].map(t=>-dx*t):right[f]
   const ey=dy?normal[f].map(t=>-dy*t):up[f]
   const coord=t=>Math.round(63.5+63.5*dot(t,normal[f])+(dx?b-63.5:a-63.5)*dot(t,dx?ey:ex))
   u=coord(right[face]);v=coord(up[face])
   turn=[right[face],up[face],right[face].map(t=>-t),up[face].map(t=>-t)].findIndex(t=>dot(t,ex)===1)
  }
  list.push({id:key([face,u,v]),i,j,turn})
 }
 return list.sort((a,b)=>Math.abs(a.i)+Math.abs(a.j)-Math.abs(b.i)-Math.abs(b.j))
}
