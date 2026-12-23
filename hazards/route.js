// Same displayed heights for path planning and drawing. No corner cutting.
export function route(land,relief){
 const h=new Int16Array(4096),length=new Uint8Array(4096),next=new Int16Array(4096);
 const buckets=Array.from({length:87},()=>[]);
 let focus=-1,best=-Infinity;
 for(let i=0;i<4096;i++){
  if(land[i].material==='water')continue;
  h[i]=Math.max(1,Math.min(86,Math.round(land[i].h)));
  buckets[h[i]].push(i);
 }
 const end=new Int16Array(4096);
 for(const bucket of buckets)for(const i of bucket){
  const x=i%64,y=i>>6;
  next[i]=-1;length[i]=1;end[i]=i;
  let cost=0;
  for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
   const j=i+a+b*64;
   if(x+a<0||x+a>63||!h[j]||h[j]>=h[i]||!h[i+a]||!h[i+b*64])continue;
   const score=length[j]*2+h[i]-h[end[j]];
   if(score>cost){cost=score;next[i]=j;length[i]=length[j]+1;end[i]=end[j]}
  }
  const score=cost-.009*((x-32)**2+(y-32)**2);
  if(score>best){best=score;focus=i}
 }
 const track=[];
 if(focus>=0&&relief>=100&&length[focus]>=4&&h[focus]-h[end[focus]]>=4)
  for(let i=focus;i>=0;i=next[i])track.push(i);
 return {focus,track};
}
export function detailed(values){
 const base=Math.max(0,Math.min(...values)),span=Math.max(1,Math.max(...values)-base);
 return values.map((z,i)=>{
  const meters=values[(63-(i>>6))*64+(i%64)];
  return {material:meters<=0?'water':meters>4700?'snow':'grass',h:meters<=0?0:1+(meters-base)/span*(base===0?45:82)};
 });
}
