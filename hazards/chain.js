import {particles} from './nature.js';
const limit=x=>Math.max(0,Math.min(1,x));
export function area(seed){
 const a=(seed%128)/64-1,b=((seed>>7)%128)/64-1,d=1/64;
 const omega=(u,v)=>Math.atan2(u*v,Math.sqrt(1+u*u+v*v));
 return (omega(a+d,b+d)-omega(a+d,b)-omega(a,b+d)+omega(a,b))*6371**2;
}
// Monthly forcing determines strength. The presentation clock never affects simulation.
export function layers(d,t){
 return {t,rain:d.rain*limit(t*5)*limit((.91-t)*4),
  shake:d.power*limit((t-.32)*20)*limit((.57-t)*7),
  water:d.wetness*limit(t*2)*(.42+.58*limit((1-t)*3)),
  slide:limit((t-.46)/.35)};
}
export function settle(m,d){
 m.active=d.slide>0&&m.track.length>0;
 if(m.focus<0)return;
 const start=m.tiles[m.focus],angle=d.seed*2.4;
 for(const p of m.tiles){
  if(p.wet)continue;
  const dx=p.x-start.x,dy=p.y-start.y;
  p.radius=Math.hypot(dx,dy);
  p.crack=Math.abs(dx*Math.cos(angle)+dy*Math.sin(angle)+Math.sin(p.radius)*1.4)<1+p.r;
 }
 if(!m.active)return;
 // Grow a connected debris footprint without jumping over channels or climbing ridges.
 m.track.forEach((id,j)=>{
  const phase=j/(m.track.length-1),head=m.tiles[id];
  const queue=[head],seen=new Set(queue);
  for(let n=0;n<queue.length;n++){
   const p=queue[n],dist=Math.hypot(p.x-head.x,p.y-head.y);
   if(dist>1.6+phase*(2+6*d.slide)+p.r)continue;
   if(dist<(p.distance??Infinity)){
    p.distance=dist;p.buried=.02+.85*phase+.08*p.r;
   }
   for(const q of m.near(p))if(!seen.has(q)&&!q.wet&&q.h<=p.h){
    seen.add(q);queue.push(q);
   }
  }
 });
}
export function surface(p,l){
 if(p.buried<=l.slide)return p.r<.28?'#6f402e':p.r<.68?'#bc6538':'#e79e5d';
 if(p.crack&&p.radius<Math.min(18,(l.t-.32)*130))return '#261f28';
 if(p.z<.48&&p.r*.45+p.z*.42+.12*Math.sin(p.x*.53+p.y*.74)<l.water*.28)return '#3a939f';
}
export function animate(ctx,m,d,t,clock,project,hash,box,puff){
 const l=layers(d,t);
 const xy=p=>{const [x,y]=project(p.x,p.y);return [x,y-p.h]};
 if(l.rain)particles(ctx,m,'rain',{rain:l.rain*.72,wind:.62,water:0},clock,project,hash,box,puff);
 if(m.focus<0)return;
 ctx.save();
 if(t>.32&&t<.62){
  const center=m.tiles[m.focus];
  for(let j=0;j<3;j++){
   const radius=(t-.32-j*.05)*128;
   if(radius<0||radius>26)continue;
   ctx.globalAlpha=1-radius/28;
   for(let i=0;i<120;i++){
    const x=Math.round(center.x+radius*Math.cos(i*.05236)),y=Math.round(center.y+radius*Math.sin(i*.05236));
    if(x>=0&&x<64&&y>=0&&y<64)box(ctx,...xy(m.tiles[x+64*y]),3,2,'#ffe584');
   }
  }
 }
 if(m.active&&l.slide>0&&l.slide<1){
  for(let i=0;i<110*d.slide;i++){
   const u=l.slide*1.32-.32*hash(i);
   if(u<0||u>=1)continue;
   const [x,y]=xy(m.tiles[m.track[Math.floor(u*m.track.length)]]);
   const X=x+(hash(i+501)-.5)*(10+u*24),Y=y-8*Math.abs(Math.sin(clock*5+i));
   ctx.globalAlpha=.18;puff(X,Y-3,6,'#ffe4b8');
   ctx.globalAlpha=.95;box(ctx,X,Y,3,3,'#603221');box(ctx,X,Y,2,1,'#ffd495');
  }
 }
 ctx.restore();
}
