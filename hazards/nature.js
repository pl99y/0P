// 每个天气片段含连续 13 个时点。月事件只插值画面，不推算新的物理状态。
export const events={
 rain:['降雨','雨水落到林间，低处出现水洼。雨停后留意地表水的变化。'],
 snow:['降雪','雪花随风移动，落雪逐渐盖住地面和树梢。'],
 melt:['融雪','低处先露出地表，融水聚在洼地，高处保留零散残雪。'],
 dry:['地表变干','观察蓝色水洼缩小，水分减少后逐渐露出浅色地表。'],
 day:['昼夜','同一地块从夜色进入日照，再回到夜间。云影随风移动。'],
 dust:['风沙','黄沙沿风向扫过地块，背后留下一层薄沙。'],
 storm:['强风暴','合成风暴过境。斜雨和云影表现风力，低处出现积水。'],
 quake:['地震','震动从局部向外扩散。裂纹示意扰动范围，不代表实测断层或永久高差。'],
 debris:['滑坡','上月邻格发生滑坡，本月碎石进入这里。棕色带示意沿坡下滑并堆积的碎石。'],
 tectonic:['地壳抬升','沿斜向断面抬升，露出岩壁。格内高差经过夸张。'],
 shore:['陆地沉降','地块代表高程降至海平面以下。蓝色从低处铺开，示意陆海转换。'],
 wave:['海啸','合成海底地震引发波浪。白色浪头沿海岸推进，退水后留下湿地。'],
 ash:['火山降灰','灰粒飘落，地表逐渐蒙灰。这里只展示喷发中的降灰。']
};
const clamp=x=>Math.max(0,Math.min(1,x));
export function state(d,t){
 const i=t*12,l=Math.floor(i),a=d.ticks;
 const vals=a?a[l].map((v,j)=>v+(a[Math.min(12,l+1)][j]-v)*(i-l)):[];
 const [temp,rain,light,wind,water,snow,cloud]=vals;
 const pulse=clamp((t-.1)*4)*clamp((.93-t)*4)*clamp(Math.abs(d.power));
 return {t,pulse,front:clamp((t-.15)/.62),temp:temp/10,rain:rain/255,light:light/255,
  wind:wind/255,water:water/255,snow:snow/255,cloud:cloud/255};
}
export function facts(d){
 if(d.ticks){
  const span=j=>[0,12].map(i=>Math.round(d.ticks[i][j]/2.55)+'%').join(' → ');
  return [['地表水指数',span(4)],['积雪指数',span(5)]];
 }
 const rows=[['地块初始海拔',d.alt+' m']];
 if(d.kind==='shore'||d.kind==='tectonic')rows.push(['当月高差',d.shift.toFixed(1)+' m']);
 else rows.push([['dust'].includes(d.kind)?'风力指数':'影响强度',d.power.toFixed(2)]);
 if(d.source)rows.push(['滑坡来源',d.source]);
 return rows;
}
// 准备局部坡道和近岸距离。落石只经过相接的陆面，允许水平移动。
export function prepare(m,d){
 const land=m.tiles.filter(p=>!p.wet);
 if(!land.length)return;
 const max=Math.max(...land.map(p=>p.h)),min=Math.min(...land.map(p=>p.h));
 for(const p of land){
  p.z=(p.h-min)/Math.max(1,max-min);
  p.fault=p.x-30+.42*(p.y-32)+2*Math.sin(p.y*.48)+p.r*2;
 }
 if(d.kind==='wave'){
  let edge=land.filter(p=>p.depth===-1);
  m.noCoast=!edge.length;
  for(let j=1;j<18;j++){
   const next=[];
   for(const p of edge)for(const q of m.near(p)){
    if(!q.wet&&q.depth===-6&&!q.beach){q.beach=j;next.push(q)}
   }
   edge=next;
  }
 }
 if(d.kind!=='debris')return;
 const lengths=new Map();
 function path(p){
  if(lengths.has(p))return lengths.get(p);
  let best=[p],score=0;
  for(const q of m.near(p)){
   if(q.wet||q.h>p.h||(q.h===p.h&&q.r>=p.r))continue;
   const tail=path(q),s=tail.length+2*(p.h-tail[tail.length-1].h);
   if(s>score){score=s;best=[p,...tail]}
  }
  lengths.set(p,best);return best;
 }
 const score=a=>a.length+2*(a[0].h-a[a.length-1].h)-.3*Math.hypot(a[0].x-32,a[0].y-32);
 const track=m.track=land.map(path).reduce((a,b)=>score(a)>score(b)?a:b);
 track.forEach((p,j)=>{
  const phase=j/Math.max(1,track.length-1);
  for(const q of land){
   const dist=Math.hypot(q.x-p.x,q.y-p.y);
   if(dist<2+phase*(3+4*d.power)+q.r&&dist<(q.dist??Infinity)){
    q.dist=dist;q.arrival=.02+.82*phase+.1*q.r;
   }
  }
 });
}
export function ground(p,k,s){
 const {r,z,fault}=p,{front:a,pulse:b}=s;
 if(p.wet)return;
 switch(k){
 case 'rain':case 'melt':case 'snow':case 'dry':case 'storm':{
  const snow=k==='melt'?s.snow*2.6:k==='snow'?s.snow:0;
  if(snow>0&&r*.63+(1-z)*.37< snow)return r>.58?'#fafcf7':r>.24?'#d7edf4':'#afcddc';
  const water=k==='storm'?b*.39+a*.15:s.water;
  if(r*.56+z*.44<water*.65 || (k==='rain'&&z<.51&&Math.sin(p.x*.44)+Math.cos(p.y*.58)>2-water*3))return r<.12?'#489ba5':'#337889';
  if(k==='dry'&&r<a*.7)return '#bf9e5e';
  if(k==='rain'&&r<s.rain)return '#325746';
  break;
 }
 case 'dust':if(r<a*.36)return '#dfad68';break;
 case 'ash':if(r<a*.85)return r<.44?'#777479':'#a5a3a1';break;
 case 'quake':if(Math.abs(fault)<1.2+r&&Math.abs(p.y-32)<a*34)return '#251d24';break;
 case 'debris':if(p.arrival<=a)return r<.28?'#745040':r<.64?'#a46c46':'#c9976a';break;
 case 'wave':{
  const depth=p.depth===-1?0:p.beach??99;
  const reach=clamp((s.t-.15)*2.7)*clamp((.88-s.t)*3)*15;
  if(depth<reach)return reach-depth<2?'#edfff3':'#57bec4';
  if(depth<12&&a>.6)return '#436761';
 }
 }
}

export function particles(ctx,m,k,s,clock,project,hash,box,puff){
 const {pulse:b,front:a}=s;
 const spot=p=>{const [x,y]=project(p.x,p.y);return [x,y-p.h]};
 const dot=(...args)=>box(ctx,...args);
 ctx.save();
 if(k==='day'){
  ctx.globalAlpha=.64*(1-s.light);
  dot(-3000,-3000,6000,6000,'#06102e');
  ctx.globalAlpha=.15*s.cloud;
  for(let i=0;i<16;i++)puff((hash(i)*600+clock*12)%600,100+hash(i+51)*196,35,'#d6e7ee');
 }else if(k==='quake'){
  for(let j=0;j<3;j++){
   const radius=(s.t-.17-j*.125)*84;
   if(radius<0||radius>32)continue;
   ctx.globalAlpha=(1-radius/36)*.9;
   for(let i=0;i<120;i++){
    const p=m.tiles[Math.round(31+radius*Math.cos(i*.052))+64*Math.round(31+radius*Math.sin(i*.052))];
    if(p&&!p.wet)dot(...spot(p),3,2,'#ffce80');
   }
  }
 }else if(k==='debris'&&m.track&&b){
  for(let i=0;i<90;i++){
   const j=a*1.5-hash(i)*.46;
   if(j<0||j>=1)continue;
   const [x,y]=spot(m.track[Math.floor(j*m.track.length)]);
   const dx=(hash(i+180)-.5)*(16+j*42),dy=(hash(i+120)-.5)*12;
   ctx.globalAlpha=.24*b;puff(x+dx,y+dy-7,7,'#f3c899');
   ctx.globalAlpha=.94;dot(x+dx,y+dy-6*Math.abs(Math.sin(clock*6+i)),4,4,'#503b33');
  }
 }else if(k==='dust'||k==='ash'){
  const dust=k==='dust';
  ctx.globalAlpha=.12*b;
  for(let i=0;i<46;i++){
   const x=(hash(i)*670+clock*(dust?68:17))%670-35;
   puff(x,221+hash(i+112)*125-Math.abs(x-300)*.19,14+hash(i+78)*38,dust?'#ffbd59':'#afa6aa');
  }
  ctx.globalAlpha=.91*b;
  for(let i=0;i<330;i++){
   const x=(hash(i)*540+clock*(dust?164:21))%540+30;
   const y=68+(hash(i+330)*260+clock*(dust?2:27))%260;
   if(Math.abs(x-300)+Math.abs(y-206)*1.5<320)dot(x,y,dust?4+i%16:2,1+i%2,dust?'#ffdc87':'#e7dcdc');
  }
 }else if(['rain','snow','storm','melt'].includes(k)){
  const snow=k==='snow',storm=k==='storm',amount=storm?b:s.rain;
  for(let i=0;i<amount*840;i++){
   const [x,y]=spot(m.tiles[Math.floor(hash(i+400)*4096)]);
   const h=(hash(i)+clock*(snow?.32:1.7))%1;
   const X=x-(1-h)*(storm?93:s.wind*44)+(snow?Math.sin(i+clock*2)*5:0),Y=y-128*(1-h);
   ctx.globalAlpha=.4+.6*h;
   if(snow)dot(X,Y,2+i%2,2,'#fff');
   else if(h>.965)dot(X-3,y,6,1,'#c9ffff');
   else for(let j=0;j<5;j++)dot(X+j*(storm?1.4:s.wind*.7),Y+j*2,2,2,'#a0def7');
  }
  for(let i=0;i<260;i++){
   const p=m.tiles[Math.floor(hash(i+170)*4096)];
   if(Math.sin(clock*3+i)>.48&&ground(p,k,s)==='#489ba5')dot(...spot(p),4,1,'#b5fafd');
  }
 }
 ctx.restore();
}
