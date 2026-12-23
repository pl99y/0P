import {route} from './route.js';
import {buildLand} from '../terrain-v1/relief.js';

// Inputs are the compact cell record and an optional row-major 64 × 64 terrain.
const clamp=x=>Math.max(0,Math.min(1,x));
const dirs=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
function adjacent(tiles,p){
 const out=[];
 for(const [dx,dy] of dirs){
  const x=p.x+dx,y=p.y+dy;
  if(x<0||y<0||x>=64||y>=64)continue;
  if(dx&&dy&&(tiles[x+p.y*64].wet||tiles[p.x+y*64].wet))continue;
  out.push(tiles[x+y*64]);
 }
 return out;
}
export function plan(d,land){
 const measured=!!land;
 const seed=d.seed,angle=(seed*2.399963+d.month)*1.3;
 const [dx,dy]=d.direction||[Math.cos(angle),Math.sin(angle)];
 const snow=Math.abs(d.lat)>=65||d.alt>3200;
 const dry=!snow&&d.before<.23;
 const kind=snow?'雪山':dry?'荒漠':d.fraction<1000?'海岸':'森林';
 land=land||buildLand({...d,kind});
 const tiles=land.map((a,i)=>{
  const x=i%64,y=i>>6,wet=a.material==='water';
  const r=random(i+seed*4096),h=Math.min(86,Math.round(a.h));
  const tree=!wet&&!snow&&a.material!=='snow'&&a.material!=='sand'&&(a.object==='pine'||r>1-.44*d.before)&&r>1-d.before;
  return {i,x,y,h,wet,tree,r,d:Infinity,flow:Infinity,depth:wet?5:-6,
          rock:a.material==='rock',snow:a.material==='snow'||(snow&&a.material!=='sand'),sand:a.material==='sand',hills:h/12-1.5};
 });
 const landTiles=tiles.filter(p=>!p.wet);
 const shore=[];
 for(const p of tiles){
  if(adjacent(tiles,p).some(q=>q.wet!==p.wet)){
   p.depth=p.wet?1:-1;
   if(!p.wet)shore.push(p);
  }
 }
 const choose=(list,score)=>{let best=null;for(const p of list)if(!best||score(p)>score(best))best=p;return best};
 const center=p=>Math.hypot(p.x-31.5,p.y-31.5);
 const result={tiles,dx,dy,snow,dry,kind};
 if(d.kind==='chain')Object.assign(result,route(land,d.relief));
 if(d.kind==='typhoon'){
  const target=choose(shore,p=>-center(p))||tiles[32*64+32];
  result.cx=target.x;result.cy=target.y;
  for(const p of landTiles){
   const offset=Math.abs((p.x-target.x)*dy-(p.y-target.y)*dx);
   p.scour=offset<18*d.power&&p.r<.6+d.power*.37;
  }
  return result;
 }
 if(!landTiles.length)return {...result,submerged:true};
 if(!['eruption','fire'].includes(d.kind))return {...result,near:p=>adjacent(tiles,p)};
 if(d.kind==='eruption'){
  const vent=choose(landTiles,p=>p.h*.9-center(p)*.7+p.r*4+(p.depth< -2?5:0));
  result.vent=vent.i;
  // A schematic summit in the local mesh. Never route lava across open water.
  const coastDist=new Float32Array(4096).fill(64),queue=shore.slice();
  for(const p of shore)coastDist[p.i]=0;
  for(const p of queue){
   if(coastDist[p.i]>=10)continue;
   for(const q of adjacent(tiles,p))if(!q.wet&&coastDist[q.i]>coastDist[p.i]+1){
    coastDist[q.i]=coastDist[p.i]+1;queue.push(q);
   }
  }
  for(const p of landTiles){
   const a=p.x-vent.x,b=p.y-vent.y;
   p.d=Math.hypot(a,b);
   const ridge=Math.sin(7*Math.atan2(b,a)+p.d*.21+angle);
   p.h=Math.round(p.h+Math.max(0,1-p.d/21)*(measured?8:65+7*ridge)*clamp(coastDist[p.i]/10));

  }
  const peak=Math.max(...landTiles.filter(p=>p.d<5).map(p=>p.h));
  for(const p of landTiles)if(p.d<4)p.h=peak+4-Math.floor(p.d);
  const branches=Math.min(3,1+Math.round(d.power*2));
  for(let j=0;j<branches;j++){
   const a=Math.atan2(dy,dx)+j*2*Math.PI/branches;
   let p=vent;
   for(let i=0;i<15+16*d.power;i++){
    for(const q of [p,...adjacent(tiles,p)]){
     if(!q.wet&&q.h<=p.h+3)q.flow=Math.min(q.flow,i/31);
    }
    const next=choose(adjacent(tiles,p).filter(q=>!q.wet&&q.h<p.h&&q.d>=p.d),
     q=>p.h-q.h+10*((q.x-p.x)*Math.cos(a)+(q.y-p.y)*Math.sin(a))+q.r*2);
    if(!next)break;
    p=next;
   }
  }
  const ore=landTiles.filter(p=>p.flow<1&&p.d>=3).sort((a,b)=>b.r-a.r);
  for(const p of ore.slice(0,Math.ceil(d.ore/3)))p.ore=true;
 }else{
  // Minimum travel cost to the advancing fire front. Water and snow interrupt it.
  const fuel=landTiles.filter(p=>!p.snow&&!p.sand);
  const start=choose(fuel,p=>+p.tree*20-center(p)+p.r*18);
  if(!start)return {...result,barren:true};
  const max=Math.max(16,Math.round(landTiles.length*clamp(d.before-d.after)));
  let perimeter=new Set([start]),burned=[];
  start.cost=0;
  while(perimeter.size&&burned.length<max){
   let p=choose(perimeter,q=>-q.cost);
   perimeter.delete(p);burned.push(p);p.seen=true;
   for(const q of adjacent(tiles,p)){
    if(q.wet||q.snow||q.sand||q.seen)continue;
    const wind=(q.x-p.x)*dx+(q.y-p.y)*dy;
    const cost=p.cost+Math.max(.25,1.1+q.r+(q.tree?0:.6)-.35*wind-.08*(q.h-p.h));
    q.cost=Math.min(q.cost??Infinity,cost);perimeter.add(q);
   }
  }
  const end=burned[burned.length-1].cost||1;
  for(const p of burned)p.flow=p.cost/end*.99;
 }
 return result;
}

function random(i){
 let x=Math.imul(i+739,0x45d9f3b);
 x=Math.imul(x^(x>>>16),0x45d9f3b);
 return ((x^(x>>>16))>>>0)/4294967296;
}
