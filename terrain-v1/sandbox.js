import {initEra,evolve,positionRuins,stopEra,clearSite} from './era.js';
import {buildLand} from './relief.js?v=range1';

const $=id=>document.getElementById(id);
import {mosaic,loadTile,tileAt} from './range.js?v=era1';
let coastal=false,size=64,W,H,step,ox,oy,tiles=null,factor=5,lines=false;
const detail=$('detail');
const names={water:'水面',grass:'草甸',earth:'裸地',sand:'沙地',scar:'断层',rock:'岩带',snow:'雪地示意',pine:'林带',bush:'灌丛'};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function index(u,v,r){
 if(u<0||v<0||u>=size||v>=size)return -1;
 for(let i=0;i<r;i++)[u,v]=[v,size-1-u];
 return u+size*(tiles?size-1-v:v);
}
function project(id,r){
 let u=id%size,v=Math.floor(id/size);
 if(tiles)v=size-1-v;
 for(let i=0;i<r;i++)[u,v]=[size-1-v,u];
 return [ox+step*(u-v),oy+step/2*(u+v)];
}

// Pixel rasterizer. Each cell owns four facets sharing corners with its neighbors.
// Paint far to near, using the same spans for color and picking.
function render(grid,r,seed){
 step=tiles&&tiles.size>1?8:12;
 ox=oy=0;
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 grid.forEach((c,id)=>{
   const [x,y]=project(id,r);
   minX=Math.min(x,minX);maxX=Math.max(x,maxX);
   minY=Math.min(minY,y-c.h);maxY=Math.max(maxY,y);
 });
 ox=step+4-minX;oy=step+6-Math.floor(minY);
 W=maxX-minX+2*(step+4);H=maxY+oy+32;
 const layer=document.createElement('canvas');
 layer.width=W;layer.height=H;
 const g=layer.getContext('2d'), image=g.createImageData(W,H);
 const ids=new Uint16Array(W*H), rgba=image.data;
 const at=(u,v)=>grid[index(u,v,r)]?.h;
 // Each shared corner has exactly one elevation, even at a four-tile junction.
 const corners=new Float32Array((size+1)**2);
 for(let v=0;v<=size;v++)for(let u=0;u<=size;u++){
   let total=0,count=0;
   for(const h of [at(u,v),at(u-1,v),at(u,v-1),at(u-1,v-1)]){
     if(h!==undefined){total+=h;count++}
   }
   if(count)corners[v*(size+1)+u]=total/count;
 }
 const corner=(u,v)=>corners[v*(size+1)+u];
 let top=H,owner;
 function span(x,a,b,color,light,grain){
   const start=Math.round(a),end=Math.round(b);
   if(start>=end)return;
   top=Math.min(top,start);
   for(let y=start,p=start*W+x;y<end;y++,p+=W){
     const n=Math.imul(x+seed,374761393)^Math.imul(y,668265263);
     const noise=((Math.imul(n^(n>>>13),1274126177)>>>24)/255-.5)*grain;
     const l=light+noise, shade=Math.max(0,1-l);
     rgba[p*4]=color[0]*l+shade*10;
     rgba[p*4+1]=color[1]*l+shade*34;
     rgba[p*4+2]=color[2]*l+shade*67;
     rgba[p*4+3]=255;ids[p]=owner+1;
   }
 }
 const palette={sand:[227,197,135],grass:[148,171,89],pine:[51,107,75],
   earth:[172,142,95],scar:[96,66,54],rock:[151,145,132],snow:[227,240,246]};
 for(let d=0;d<=2*(size-1);d++)for(let u=Math.max(0,d-size+1);u<=Math.min(size-1,d);u++){
   const v=d-u;
   owner=index(u,v,r);
   if(!grid[owner])continue;
   const c=grid[owner], [x,y]=project(owner,r);
   const n=corner(u,v),s=corner(u+1,v+1),e=corner(u+1,v),w=corner(u,v+1);
   const water=c.material==='water';
   const distance=Math.min(1,Math.sqrt((depth?.[owner]||0)/12));
   const ocean=[89-61*distance,213-108*distance,192-54*distance];
   const color=water?ocean:palette[c.object==='pine'?'pine':c.material];
   // A high light from screen left, with a cool ambient component in shade.
   const gradient=(e-w)/(2*step), fall=(s-n)/(2*step);
   let shadow=1;
   if(!water)for(let k=1;k<=6;k++){
     if(at(u-k,v+k)>c.h+k*step*1.17){shadow=.75;break}
   }
   for(const dir of [-1,1]){
     const edge=dir<0?w:e;
     const light=(rise,across)=>{
       const dx=.52*gradient+.48*across, dy=.55*fall+.45*rise;
       return shadow*clamp(.66+(.34+dx*.57-dy*.18)/Math.hypot(1,dx,dy),.38,1.24);
     };
     const back=light((c.h-n)/step,dir*(edge-c.h)/step);
     const front=light((s-c.h)/step,dir*(edge-c.h)/step);
     for(let j=0;j<step;j++){
       const px=x+(dir<0?-j-1:j),t=(j+.5)/step;
       const a=y-edge*t-(n+step/2)*(1-t),b=y-edge*t-c.h*(1-t),f=y-edge*t-(s-step/2)*(1-t);
       if((dir<0?at(u,v+1):at(u+1,v))===undefined){
         const bottom=y+step/2*(1-t)+18;
         span(px,f,bottom-4,water?[20,81,101]:[117,92,69],dir<0?.95:.66,.12);
         span(px,bottom-4,bottom,[34,54,59],.85,0);
       }
       if(water){
         span(px,a,f,color,1,.025);
         if(depth[owner]===1&&j<7)span(px,b,b+1,[197,241,221],1,0);
         else if((Math.imul(owner+seed,1914533)>>>7)%29<6&&j<4)span(px,b,b+1,[108,180,193],1,0);
       }else{
         span(px,a,b,color,back,.095);
         span(px,b,f,color,front,.095);
       }
     }
   }
 }
 if(tiles&&lines){
   // Compare owners after occlusion so the overlay follows visible slopes.
   for(let p=W+1;p<ids.length;p++){
     if(!ids[p])continue;
     const t=tileAt(ids[p]-1);
     if((ids[p-1]&&tileAt(ids[p-1]-1)!==t)||(ids[p-W]&&tileAt(ids[p-W]-1)!==t)){
       for(const i of [p,p-1,p-W])rgba.set([255,120,52,255],i*4);
     }
   }
 }
 g.putImageData(image,0,0);
 return {layer,ids,top,bottom:H-5};
}
const canvas=$('pixel'),ctx=canvas.getContext('2d');
let summit,depth,grid,seed,cache,r,z,cx,cy,w,h,selected,frame;
const pointers=new Map();
function fit(){return Math.min(w/W,Math.max(60,h-82)/(cache.bottom-cache.top))*.97}
function reset(){
 cx=W/2;cy=(cache.top+cache.bottom)/2+14/fit();z=fit();paint();
}
function paint(){
 if(frame)return;
 frame=requestAnimationFrame(()=>{
   frame=0;
   if(!cache)return;
   cx=clamp(cx,0,W);cy=clamp(cy,0,H);
   ctx.clearRect(0,0,w,h);
   ctx.imageSmoothingEnabled=false;
   const dx=w/2-cx*z,dy=h/2-cy*z;
   ctx.drawImage(cache.layer,dx,dy,W*z,H*z);
   if(selected>=0){
     const [px,py]=project(selected,r);
     const x=dx+px*z,y=dy+(py-grid[selected].h)*z;
     ctx.beginPath();ctx.moveTo(x-step*z,y);ctx.lineTo(x,y-step/2*z);ctx.lineTo(x+step*z,y);ctx.lineTo(x,y+step/2*z);ctx.closePath();
     ctx.strokeStyle='#152f37';ctx.lineWidth=4;ctx.stroke();
     ctx.strokeStyle='#ffdc7d';ctx.lineWidth=2;ctx.stroke();
   }
   positionRuins(id=>{
     const [px,py]=project(id,r);
     return [dx+px*z,dy+(py-grid[id].h)*z];
   },z,w,h);
   const pin=$('summit');
   pin.hidden=true;
   if(summit>=0&&selected<0&&!coastal){
     const [px,py]=project(summit,r);
     const x=dx+px*z,y=dy+(py-grid[summit].h)*z;
     if(x>58&&x<w-58&&y>44&&y<h-30&&!Array.from($('sites').children).some(b=>Math.abs(parseFloat(b.style.left)-x)<78&&Math.abs(parseFloat(b.style.top)-y)<52)){
       pin.hidden=false;pin.style.left=x+'px';pin.style.top=y+'px';
       pin.textContent='最高格 '+grid[summit].meters.toLocaleString()+' m';
     }
   }
   $('scale').textContent=(tiles?'北'+['↗','↘','↙','↖'][r]+' · ':r*90+'° · ')+Math.round(z/fit()*100)+'%';
 });
}
function zoom(f,x=w/2,y=h/2){
 const next=clamp(z*f,fit()*.8,Math.max(5,fit()*6));
 cx+=(x-w/2)*(1/z-1/next);cy+=(y-h/2)*(1/z-1/next);
 z=next;paint();
}
function vertical(value){
 factor=value;
 grid.forEach(c=>{c.h=8+c.rise*factor*(tiles.size>1?8:12)/12});
 $('exaggerate').textContent='高度 ×'+factor;
 $('exaggerate').onclick=()=>{
   vertical(factor===5?1:5);
   cache=render(grid,r,seed);reset();
 };
}
function turn(dir){
 const full=Math.abs(z-fit())<.001 && Math.abs(cx-W/2)<1 && Math.abs(cy-(cache.top+cache.bottom)/2-14/z)<1;
 const mid=selected>=0?selected:cache.ids[Math.floor(cy)*W+Math.floor(cx)]-1;
 const before=mid>=0?project(mid,r):null;
 r=(r+dir+4)%4;cache=render(grid,r,seed);
 if(full){reset();return}
 if(before){
   const after=project(mid,r);cx+=after[0]-before[0];cy+=after[1]-before[1];
 }
 paint();
}
function pick(x,y){
 clearSite();
 const i=Math.floor(cx+(x-w/2)/z),j=Math.floor(cy+(y-h/2)/z);
 selected=(i>=0&&i<W&&j>=0&&j<H)?cache.ids[j*W+i]-1:-1;
 const c=grid[selected];
 $('readout').textContent=c?[tiles?'区 '+(tileAt(selected)+1):null,((selected%64)+1)+', '+(Math.floor(selected/size)%64+1),names[c.material],c.object&&names[c.object],c.meters!=null?c.meters.toLocaleString()+' m':null].filter(Boolean).join(' · '):'点选地形查看小格';
 paint();
}
function resize(){
 if(!cache||!canvas.clientWidth)return;
 const f=w?z/fit():1;
 w=canvas.width=canvas.clientWidth;h=canvas.height=canvas.clientHeight;
 if(Math.abs(f-1)<.001){reset();return}
 z=fit()*f;paint();
}
new ResizeObserver(resize).observe(canvas);
function local(e){
 const b=canvas.getBoundingClientRect();
 return [(e.clientX-b.left)*w/b.width,(e.clientY-b.top)*h/b.height];
}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),...local(e))};
let tap;
function gesture(){
 const [a,b]=pointers.values();
 return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))]:[...a,1];
}
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId);
 pointers.set(e.pointerId,local(e));tap=pointers.size===1?local(e):null;
};
canvas.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return;
 const [x,y,d]=gesture();
 pointers.set(e.pointerId,local(e));
 const [a,b,s]=gesture();
 if(tap&&Math.hypot(tap[0]-a,tap[1]-b)>4)tap=null;
 cx-=(a-x)/z;cy-=(b-y)/z;zoom(s/d,a,b);
};
canvas.onpointerup=e=>{
 if(tap&&pointers.has(e.pointerId))pick(...local(e));
 pointers.delete(e.pointerId);tap=null;
};
canvas.onlostpointercapture=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);tap=null};
$('plus').onclick=()=>zoom(1.4);
$('minus').onclick=()=>zoom(1/1.4);
$('left').onclick=()=>turn(-1);
$('right').onclick=()=>turn(1);
$('fit').onclick=reset;
$('scene').onkeydown=e=>{
 const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 if(delta){e.preventDefault();cx+=delta[0]*50/z;cy+=delta[1]*50/z;paint()}
 if(e.key==='+'||e.key==='=')zoom(1.4);
 if(e.key==='-')zoom(1/1.4);
 if(e.key==='q'||e.key==='e')turn(e.key==='q'?-1:1);
};
$('scene').addEventListener('close',()=>{stopEra();cache=null;grid=null;tiles=null;pointers.clear()});
export function openLand(cell){
 coastal=cell.coast;initEra(cell,updateMonth);
 seed=cell.seed;r=0;selected=-1;factor=5;lines=false;
 tiles=cell.dem?new Map([[cell.tile,cell.dem]]):null;
 size=tiles?192:64;
 $('range').hidden=!tiles;$('tiles').hidden=coastal;
 $('range').classList.toggle('coast',coastal);$('exaggerate').hidden=!tiles;
 if(tiles){
   depth=null;detail.value='64';
   $('lines').setAttribute('aria-pressed','false');$('lines').textContent='显示边界';
   if(!coastal)setupTiles();rebuild();
   $('scene').showModal();resize();reset();return;
 }
 grid=buildLand(cell);summit=-1;
 computeDepth();
 cache=render(grid,r,seed);
 $('readout').textContent='点选地形查看小格';
 $('scene').showModal();resize();reset();
}

function computeDepth(){
 // Distance from the nearest dry cell stays fixed when the camera turns.
 depth=grid.map(c=>c.material==='water'?64:0);
 const queue=depth.flatMap((d,i)=>d?[]:[i]);
 for(const i of queue){
   const x=i%size,y=Math.floor(i/size);
   for(const j of [x?i-1:-1,x<size-1?i+1:-1,i-size,i+size]){
     if(j>=0&&grid[j]&&depth[j]>depth[i]+1){depth[j]=depth[i]+1;queue.push(j)}
   }
 }
}
function applyFrame(){
 evolve(grid);
 if(coastal)computeDepth();
 vertical(factor);
 summit=grid.reduce((best,c,i)=>c.meters>grid[best].meters?i:best,grid.findIndex(Boolean));
 cache=render(grid,r,seed);
}
function updateMonth(){
 if(!tiles||!cache)return;
 const x=cx-ox,y=cy-oy;
 if(selected>=0){selected=-1;$('readout').textContent='点选地形或遗迹'}
 applyFrame();
 cx=ox+x;cy=oy+y;
 paint();
}
function rebuild(){
 grid=mosaic(tiles,Number(detail.value));
 selected=-1;
 $('readout').textContent='点选地形或遗迹';
 $('metrics').textContent=coastal?'海岸 · 64 × 64':'已拼接 '+tiles.size+' / 9 区 · '+(tiles.size*8)+' KiB 高程';
 applyFrame();
 if(canvas.clientWidth)reset();
}
detail.onchange=()=>{
 if(!tiles)return;
 const ratio=z/fit(),x=cx-ox,y=cy-oy;
 rebuild();
 if(ratio>1.02){z=fit()*ratio;cx=ox+x;cy=oy+y;paint()}
};
$('lines').onclick=()=>{
 lines=!lines;$('lines').setAttribute('aria-pressed',String(lines));
 $('lines').textContent=lines?'隐藏边界':'显示边界';
 cache=render(grid,r,seed);paint();
};
function setupTiles(){
 const buttons=$('tiles'),session=tiles;
 buttons.replaceChildren();
 for(const i of [6,7,8,3,4,5,0,1,2]){
   const b=document.createElement('button');
   b.textContent=String(i+1);b.title='地块 '+(59+i%3)+', '+(97+Math.floor(i/3));
   b.classList.toggle('loaded',tiles.has(i));b.disabled=tiles.has(i);
   b.onclick=async()=>{
     b.disabled=true;b.textContent='…';
     try{
       const data=await loadTile(i);
       if(tiles!==session||!$('scene').open)return;
       tiles.set(i,data);b.classList.add('loaded');
       rebuild();
     }catch(error){
       b.disabled=false;$('readout').textContent='加载失败，点编号重试';console.error(error);
     }finally{b.textContent=String(i+1)}
   };
   buttons.append(b);
 }
}
