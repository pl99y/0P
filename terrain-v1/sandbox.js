import {buildLand} from './relief.js';

const $=id=>document.getElementById(id);
const size=64, W=1560,H=904;
const names={water:'水面',grass:'草地',earth:'裸地',sand:'沙地',rock:'岩石',snow:'积雪',pine:'松树',bush:'灌木'};
const shades={
 grass:['#9abb60','#adca6a','#9ec16a','#92b861','#a6c965'],
 earth:['#be9865','#c29e70','#ccaa78'],rock:['#89958b','#a0a795','#9ba095'],
 sand:['#ebcd8c','#f0d799','#f4dda6'],snow:['#eef4df','#dae9df','#f8f8e9']
};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function index(u,v,r){
 if(u<0||v<0||u>=size||v>=size)return -1;
 for(let i=0;i<r;i++)[u,v]=[v,63-u];
 return u+64*v;
}
function project(id,r){
 let u=id%64,v=id>>6;
 for(let i=0;i<r;i++)[u,v]=[63-v,u];
 return [780+12*(u-v),98+6*(u+v)];
}

// Rasterize the visible faces and props in depth order, recording the owner of each pixel.
function render(grid,r,seed){
 const layer=document.createElement('canvas');
 layer.width=W;layer.height=H;
 const g=layer.getContext('2d'), ids=new Uint16Array(W*H);
 let id,rand;
 function rect(x,y,w,h,color){
   x=Math.floor(x);y=Math.floor(y);w=Math.ceil(w);h=Math.ceil(h);
   g.fillStyle=color;g.fillRect(x,y,w,h);
   for(let j=0;j<h;j++)ids.fill(id+1,(y+j)*W+x,(y+j)*W+x+w);
 }
 function diamond(x,y,c){
   for(let j=0;j<6;j++){
     const a=2*j+2;
     rect(x-a,y+j-6,a*2,1,c);rect(x-a,y+5-j,a*2,1,c);
   }
 }
 function tree(x,y,ice){
   const h=19+Math.floor(rand()*17);
   const palette=ice?['#224457','#427174','#a7ced0','#fffcea']:
     rand()<.5?['#153f3d','#236050','#3b8457','#85b858']:['#17383d','#1c544d','#287464','#61a16a'];
   rect(x-2,y-9,4,10,'#543e34');rect(x-2,y-8,1,8,'#bb8451');
   for(let t=0;t<3;t++){
     const base=y-4-Math.floor(t*h*.23),len=Math.floor(h*(.53-.045*t));
     for(let i=0;i<len;i++){
       const w=Math.floor((len-i)*.52+rand()*1.7);
       rect(x-w,base-i,2*w+1,1,palette[0]);
       if(i>1)rect(x-w,base-i,w*1.45,1,palette[1]);
       if(i>2)rect(x-w,base-i,w*.82,1,palette[2]);
       if(i>3&&rand()<.55)rect(x-w,base-i,2,1,palette[3]);
     }
   }
 }
 function lump(x,y,green){
   const c=green?['#396440','#649443','#b8d75c']:['#515e61','#89948b','#d3d1b5'];
   rect(x-5,y-2,10,4,c[0]);rect(x-4,y-5,7,5,c[1]);rect(x-3,y-6,5,2,c[2]);
   rect(x-5,y-4,2,3,c[2]);rect(x+3,y-3,2,3,c[0]);
 }
 const at=(u,v)=>grid[index(u,v,r)];
 for(let d=0;d<127;d++)for(let u=Math.max(0,d-63);u<=Math.min(63,d);u++){
   const v=d-u;
   id=index(u,v,r);
   let s=Math.imul(id+1,2654435761)^seed;
   rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
   const {h,material:m,object}=grid[id],water=m==='water';
   const [x,b]=project(id,r),y=b-h*5;
   const back=at(u-1,v),left=at(u,v-1),front=at(u+1,v),right=at(u,v+1);
   for(const sign of [-1,1]){
     const neighbor=sign<0?right:front;
     const drop=(h-(neighbor?.h??-4))*5;
     if(drop<=0)continue;
     const dark=sign>0;
     for(let j=0;j<6;j++){
       const px=x+(dark?10-j*2:j*2-12),py=y+j;
       rect(px,py,2,drop,water?(dark?'#174363':'#226081'):(dark?'#675346':'#96734e'));
       rect(px,py,2,Math.min(drop,2+rand()*2),water?'#287993':m==='grass'?(dark?'#507244':'#779444'):dark?'#89765b':'#b29468');
       if(drop>6)rect(px,py+drop-3,2,3,'#13273944');
     }
   }
   s=(seed^Math.imul(id+1,2654435761))>>>0;
   if(water){
     const distance=depth[id];
     const shore=distance===1;
     const t=Math.min(1,Math.sqrt(distance/19));
     diamond(x,y,shore?'#69c9b7':`rgb(${Math.round(65-36*t)},${Math.round(198-92*t)},${Math.round(173-35*t)})`);
     if(shore||rand()<.38)rect(x-5+rand()*6,y-2+rand()*4,2+rand()*5,1,shore?'#ddf6cf':'#81d5d5aa');
   }else{
     const colors=shades[m]||shades.grass;
     diamond(x,y,colors[Math.floor(rand()*colors.length)]);
     if(back?.h>h||left?.h>h||back?.object==='pine')diamond(x,y,'#12353030');
     for(let j=0;j<3;j++)rect(x-5+rand()*9,y-2+rand()*4,2,1,rand()<.5?'#fff6ac73':'#37483040');
     if(object){
       rect(x-5,y-1,13,3,'#16332a57');rect(x+2,y-2,7,2,'#16332a38');
       if(object==='pine')tree(x,y,m==='snow');
       else lump(x,y,object==='bush');
     }else if(m==='grass'&&rand()<.12){
       rect(x,y-3,1,4,'#517738');rect(x-1,y-3,3,2,'#fff3ad');
     }
   }
 }
 return {layer,ids};
}

const canvas=$('pixel'),ctx=canvas.getContext('2d');
let depth,grid,seed,cache,r,z,cx,cy,w,h,selected,frame;
const pointers=new Map();
function fit(){return Math.min(w/W,h/H)*.91}
function reset(){
 cx=W/2;cy=H/2;z=fit();paint();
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
     const x=dx+px*z,y=dy+(py-grid[selected].h*5)*z;
     ctx.beginPath();ctx.moveTo(x-12*z,y);ctx.lineTo(x,y-6*z);ctx.lineTo(x+12*z,y);ctx.lineTo(x,y+6*z);ctx.closePath();
     ctx.strokeStyle='#152f37';ctx.lineWidth=4;ctx.stroke();
     ctx.strokeStyle='#ffdc7d';ctx.lineWidth=2;ctx.stroke();
   }
   $('scale').textContent=r*90+'° · '+Math.round(z/fit()*100)+'%';
 });
}
function zoom(f,x=w/2,y=h/2){
 const next=clamp(z*f,fit()*.8,Math.max(5,fit()*6));
 cx+=(x-w/2)*(1/z-1/next);cy+=(y-h/2)*(1/z-1/next);
 z=next;paint();
}
function turn(dir){
 const mid=selected>=0?selected:cache.ids[Math.floor(cy)*W+Math.floor(cx)]-1;
 const before=mid>=0?project(mid,r):null;
 r=(r+dir+4)%4;cache=render(grid,r,seed);
 if(before){
   const after=project(mid,r);cx+=after[0]-before[0];cy+=after[1]-before[1];
 }
 paint();
}
function pick(x,y){
 const i=Math.floor(cx+(x-w/2)/z),j=Math.floor(cy+(y-h/2)/z);
 selected=(i>=0&&i<W&&j>=0&&j<H)?cache.ids[j*W+i]-1:-1;
 const c=grid[selected];
 $('readout').textContent=c?[((selected%64)+1)+', '+((selected>>6)+1),names[c.material],c.object&&names[c.object],'高度 '+c.h].filter(Boolean).join(' · '):'点选地表或物件';
 paint();
}
function resize(){
 if(!cache||!canvas.clientWidth)return;
 const f=w?z/fit():1;
 w=canvas.width=canvas.clientWidth;h=canvas.height=canvas.clientHeight;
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
$('scene').addEventListener('close',()=>{cache=null;grid=null;pointers.clear()});
export function openLand(cell){
 grid=buildLand(cell);seed=cell.seed;r=0;selected=-1;
 // Distance from the nearest dry cell stays fixed when the camera turns.
 depth=grid.map(c=>c.h?0:64);
 const queue=depth.flatMap((d,i)=>d?[]:[i]);
 for(const i of queue){
   const x=i%64,y=i>>6;
   for(const j of [index(x-1,y,0),index(x+1,y,0),index(x,y-1,0),index(x,y+1,0)]){
     if(j>=0&&depth[j]>depth[i]+1){depth[j]=depth[i]+1;queue.push(j)}
   }
 }
 cache=render(grid,r,seed);
 $('readout').textContent='点选地表或物件';
 $('scene').showModal();resize();reset();
}
