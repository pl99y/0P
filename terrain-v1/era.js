import {atmosphere} from './atmosphere.js';
const $=id=>document.getElementById(id),scrub=$('scrub'),sky=$('weather'),ctx=sky.getContext('2d');
let frames,coast,focus,refresh,month=0,timer,playing=0,animation,ruins=[],chosen;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function hash(i){
 let x=Math.imul(i+5,2654435761);
 x=Math.imul(x^(x>>>16),2246822507);
 return ((x^(x>>>13))>>>0)/4294967296;
}
export function clearSite(){chosen=null}
function play(dir){
 clearTimeout(timer);playing=dir;
 $('play').textContent=dir===1?'Ⅱ 暂停':'▶ 正放';
 $('reverse').textContent=dir===-1?'Ⅱ 暂停':'◀ 倒放';
 if(dir)timer=setTimeout(()=>{
   const next=month+dir;
   goto(next>36?0:next<0?36:next);
   play(month===(dir===1?36:0)?0:dir);
 },900/Number($('rate').value));
}
function goto(m){
 month=m;scrub.value=m;refresh();
}
$('play').onclick=()=>play(playing===1?0:1);
$('reverse').onclick=()=>play(playing===-1?0:-1);
$('rate').onchange=()=>play(playing);
scrub.oninput=()=>{play(0);goto(+scrub.value)};
for(const b of document.querySelectorAll('[data-month]'))b.onclick=()=>{play(0);goto(+b.dataset.month)};
function weather(kind,power){
 cancelAnimationFrame(animation);
 ctx.clearRect(0,0,sky.width,sky.height);
 if(!power||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 let last=-100;
 function frame(t){
   if(t-last>42){
     last=t;ctx.clearRect(0,0,sky.width,sky.height);
     atmosphere(ctx,sky.width,sky.height,kind,t/1000,power);
   }
   animation=requestAnimationFrame(frame);
 }
 animation=requestAnimationFrame(frame);
}
export function stopEra(){
 play(0);weather('',0);$('sites').replaceChildren();ruins=[];frames=null;chosen=null;
}
export function initEra(cell,render){
 stopEra();
 $('era').hidden=!cell.history;
 if(!cell.history)return;
 coast=cell.coast;frames=cell.history.frames;focus=coast?0:cell.tile;
 refresh=render;month=0;scrub.value=0;$('rate').value='1';
}
// Interpolate macro forcing over tile centers, including neighbors not on screen.
function sample(data,x,y,k){
 if(coast)return data[0][k];
 const u=clamp((x-31.5)/64,0,2),v=clamp((y-31.5)/64,0,2);
 const a=Math.min(1,Math.floor(u)),b=Math.min(1,Math.floor(v)),i=b*3+a;
 const row=j=>data[j][k]*(1-u+a)+data[j+1][k]*(u-a);
 return row(i)*(1-v+b)+row(i+3)*(v-b);
}
export function evolve(grid){
 const data=frames[month], [delta,cover,damage,temp,wet,storm,quake,fire]=data[focus];
 let flooded=0,land=0,snow=0;
 // Cut away deep bedrock. This datum is constant over the full sequence.
 const datum=coast?0:Math.max(0,grid.reduce((a,c)=>Math.min(a,c.base),Infinity)-1550);
 grid.forEach((c,i)=>{
   const x=i%192,y=Math.floor(i/192),drop=sample(data,x,y,0);
   const t=sample(data,x,y,3),canopy=sample(data,x,y,1)/1000;
   // Illustrative fault scarp and collapse, fixed in world coordinates.
   const dist=y-96-.24*(x-96)-4*Math.sin(x*.12);
   const fault=coast?1+.19*Math.sin(x*.09)*Math.cos(y*.13):
     1+.61*Math.tanh(dist/2)+.8*Math.exp(-((x-104)**2+(y-87)**2)/60);
   c.meters=c.base+Math.round(drop*fault);
   const h=c.meters;
   c.rise=Math.max(0,h-datum)*Math.sqrt(216)/(coast?1193:1282);
   c.object=null;
   if(h<=0){c.material='water';if(c.base>0)flooded++;return}
   land++;
   const snowline=(coast?720:5960)+t*(coast?52:46)+hash(i)*220;
   if(h>snowline){c.material='snow';snow++}
   else if((coast&&h<32)){c.material='sand'}
   else if(!coast&&Math.abs(dist)<2&&drop<0)c.material='scar';
   else if(!coast&&h>4850)c.material='rock';
   else{
     const growth=clamp((coast?canopy*3.3:canopy*1.8+.12),0,1);
     c.material=hash(i+198)<growth+.25?'grass':'earth';
     if(hash(i*31+9)<growth&&h<(coast?540:3900))c.object='pine';
   }
 });
 const evt=!month?'初始':quake?'地震':storm?'风暴':fire?'山火':temp<0?'寒季':'间歇期';
 $('month').textContent='第 '+month+' / 36 月';
 $('phase').textContent=evt+(month?' · '+temp+' °C':'')+' · '+(coast?'淹没陆格 '+flooded+' 格':'积雪 '+Math.round(100*snow/Math.max(1,land))+'%')+
   ' · 地块高程变化 '+(delta>0?'+':'')+delta+' m · 植被 '+(cover/10).toFixed(1)+'%';
 $('source').textContent='离线模拟 · 合成灾害 · 局部形变及遗迹为示意';
 weather(quake?'dust':temp<=0?'snow':'rain',quake?.9:storm?1:wet>45?wet/160:0);
 updateRuins(grid,Math.max(...frames.slice(0,month+1).map(row=>row[focus][2])));
}
function sprite(canvas,type,state){
 const g=canvas.getContext('2d'),wet=state==='淹没',bad=state==='坍塌';
 g.clearRect(0,0,32,32);
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
 const dark='#172a35',wall='#b19d79',rust='#b45634',lit='#ffde91';
 rect(3,26,26,3,'#12242b88');rect(7,29,17,1,'#15253766');
 if(type===1){
   for(let k=0;k<(bad?9:21);k++){
     const d=Math.floor(k/5);
     for(const sign of [-1,1])rect(15+sign*d,(bad?17:5)+k,2,1,k%5===0?rust:dark);
     if(k%5===0)rect(15-d,(bad?17:5)+k,2*d+2,1,wall);
   }
   if(!bad){rect(11,8,10,2,dark);rect(15,2,2,5,dark);rect(15,2,2,2,lit)}
   rect(6,22,10,6,dark);rect(7,21,8,3,rust);rect(9,24,3,4,wall);
 }else if(type===0){
   for(const x of [8,21]){
     rect(x,bad?16:6,4,bad?11:21,dark);
     rect(x+1,bad?16:6,2,bad?10:20,rust);
     if(!bad){rect(x,8,4,2,wall);rect(x,13,4,2,wall)}
   }
   rect(4,18,23,10,dark);rect(5,18,14,8,wall);rect(19,18,7,8,'#67564b');
   for(let x=4;x<20;x+=5){rect(x,16,5,3,rust);rect(x+2,14,3,2,dark);rect(x+1,20,2,3,dark)}
 }else{
   rect(3,22,26,6,dark);rect(6,18,20,7,wall);rect(10,15,12,4,rust);
   rect(13,20,6,8,dark);rect(14,20,4,1,lit);
   rect(24,12,2,11,dark);rect(23,11,4,2,rust);
 }
 if(wet){g.clearRect(0,19,32,13);rect(4,18,23,2,'#7ecbca');rect(9,21,15,1,'#c8ebdc')}
 if(state==='受损'){rect(10,19,4,4,dark);rect(7,23,5,4,'#705042')}
 if(state==='积雪覆盖')rect(9,16,11,2,'#f9f7eb');
 if(bad){rect(9,24,6,4,'#514941');rect(17,22,4,5,'#82735e')}
 rect(13,29,6,3,dark);rect(14,29,4,2,'#ffce64');
}
function updateRuins(grid,damage){
 const specs=coast?[[18,18,'旧港冶炼厂'],[41,18,'岬角信号塔'],[28,48,'潮汐库入口']]:
 [[19,38,'高原选矿厂'],[44,32,'雪岭信号塔'],[25,17,'冰川站入口']];
 if(!ruins.length)specs.forEach(([x,y,name],type)=>{
   const tile=coast?4:focus;
   const id=(64*Math.floor(tile/3)+y)*192+64*(tile%3)+x;
   const b=document.createElement('button'),a=document.createElement('canvas');
   a.width=a.height=32;b.append(a);$('sites').append(b);
   const ruin={id,name,type,b,a};ruins.push(ruin);
   b.onclick=()=>{chosen=chosen===ruin?null:ruin;$('readout').textContent=chosen?ruin.b.title:'点选地形或遗迹'};
 });
 for(const site of ruins){
   const c=grid[site.id];
   const status=c.meters<=0?'淹没':damage>=[480,580,700][site.type]?'坍塌':damage>300?'受损':c.material==='snow'?'积雪覆盖':'废弃';
   site.b.title=site.name+' · '+status+' · '+c.meters+' m';
   site.b.setAttribute('aria-label',site.b.title);
   sprite(site.a,site.type,status);
   if(chosen===site)$('readout').textContent=site.b.title;
 }
}
export function positionRuins(point,z,w,h){
 if(sky.width!==w||sky.height!==h){sky.width=w;sky.height=h}
 for(const site of ruins){
   const [x,y]=point(site.id),s=clamp(z*70,39,94);
   Object.assign(site.b.style,{left:x+'px',top:y+'px',width:s+'px',height:s+'px'});
 }
}
