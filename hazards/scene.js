import {area,layers,settle,surface,animate} from './chain.js';
import {detailed} from './route.js';
import {events,prepare,state,ground,particles,facts as extra} from './nature.js';
import {plan} from './effects.js?v=4';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const kinds=['eruption','typhoon','fire',...Object.keys(events),'chain'],links=['lava','wind','fire',...Object.keys(events).map(k=>k==='debris'?'slide':k),'chain'];
let samples=[],record,model,notes;
const coord=(v,a,b)=>Math.abs(v).toFixed(2)+'° '+(v<0?a:b);
const pct=x=>(100*x).toFixed(2)+'%';
const address=location.hash.slice(1).split('/');
const raw=new URLSearchParams(location.search).get('tile')?.split(',').map(Number);
function preview(){
 if(!raw||raw.length!==6||!raw.every(Number.isFinite))return null;
 const [seed,lat,lon,alt,fraction,relief]=raw;
 if(!Number.isInteger(seed)||seed<0||seed>=98304||Math.abs(lat)>90||Math.abs(lon)>180||Math.abs(alt)>12000||fraction<0||fraction>1000||relief<0||relief>16000)return null;
 return {seed,lat,lon,alt,fraction,relief,place:'地图选区',id:['cube1',seed>>14,7,seed%128,(seed>>7)%128].join(':')};
}
const custom=preview();
let heights;
async function readTile(){
 const query=new URLSearchParams(location.search);
 if(!custom||!query.has('dem'))return;
 const id=Number(query.get('dem'));
 if(!Number.isInteger(id)||id< -1||id>8)return;
 const {loadTile}=await import('../terrain-v1/range.js?v=era1');
 const values=await loadTile(id,id===-1);
 heights=detailed(values);
}
const cv=$('canvas'),ctx=cv.getContext('2d'),cache=document.createElement('canvas'),g=cache.getContext('2d');
cache.width=600;cache.height=460;
const sin=Math.sin,cos=Math.cos,f=Math.floor,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function hash(i){let x=Math.imul(i+739,0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296}
let mode=0,turn=0,zoom=1,pan=[0,0],scale,t=.42,playing=true,last=0,clock=0,layer='',drag=null;
let embers=[],water=[],burns=[],ore=[],top,tiles=[],stage=-1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const box=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(f(x),f(y),w,h)};
function project(x,y){
 for(let n=0;n<turn;n++) [x,y]=[63-y,x];
 return [300+4*(x-y),112+2*(x+y)];
}
function tree(x,y,i,dry,dead,cover){
 // A crown patch denotes forest cover across a subcell, never a single trunk.
 const p=tiles[i],grain=hash(record.seed*4096+i+78);
 if(dead){
  box(g,x-3,y-1,5,1,'#342b2b');
  box(g,x-2+f(grain*3),y-2,2,1,'#67504a');return;
 }
 const density=(p.x>0&&tiles[i-1].tree?1:0)+(p.x<63&&tiles[i+1].tree?1:0)
              +(tiles[i-64]?.tree?1:0)+(tiles[i+64]?.tree?1:0);
 const band=sin(p.x*.34+record.seed)+cos(p.y*.42+p.h*.09);
 const w=density>=2?4:3,h=grain>.68?2:1;
 const shade=dry?'#61642f':band>0?'#23583c':'#204c37';
 const leaf=dry?'#929140':band>0?'#417e4c':'#336b41';
 box(g,x-w,y-h,2*w,2,shade);
 box(g,x-w+1,y-h-1,2*w-2,2,cover||leaf);
 box(g,x-2+f(grain*3),y-h-2,2,1,cover||(dry?'#b5ac50':grain>.5?'#75a056':leaf));
}
function build(frame){
 g.clearRect(0,0,600,460);embers=[];water=[];burns=[];ore=[];
 const k=record.kind,s=state(record,frame/36),l=k==="chain"&&layers(record,frame/36);
 let q=frame/36,front=clamp((q-.15)/.55),cool=clamp((q-.62)/.25);
 for(let v=0;v<64;v++)for(let u=0;u<64;u++){
  let x=u,y=v;
  for(let n=0;n<turn;n++)[x,y]=[y,63-x];
  let {i,r,h,wet,depth,d,flow,hills}=tiles[x+64*y];
  let X=300+4*(u-v),base=112+2*(u+v);
  if(!mode&&!wet)h+=Math.round(record.rise*.20*front*clamp(1-d/20));
  const p=tiles[i];
  if(!wet&&k==='tectonic')h+=Math.round(28*s.front*clamp(.5+p.fault/9));
  if(!wet&&k==='shore'){
   h=Math.max(0,h-Math.round(s.front*88));
   if(!h){wet=true;depth=s.front*16}
  }
  let Y=base-h;
  if(i===model.vent)top=[X,Y];
  const tile=tiles[i],fire=mode===2;
  let black=fire&&flow<front,rock=!mode&&d<15+1.1*hills,lava=!mode&&flow<front&&front>0;
  let strip=tile.sand||model.dry;
  let pal=wet?['#6dc5b9','#389da2','#247e92','#206883','#1a5473']:black?['#423433','#473d38','#504840','#645046']:strip?['#d2b979','#d6c78b','#efdb9a','#bda26d']:rock?['#48434a','#5e5152','#756561','#8a7667']:fire?['#767233','#94813e','#ada24a','#b8a655']:['#395b37','#557542','#68904d','#82a658'];
  if(!wet&&!black&&!rock){
   if(tile.snow)pal=['#8296a4','#acbec6','#d7e2e4','#f2f5eb'];
   else if(strip)pal=['#b5794f','#cf9563','#e6b379','#ffd393'];
   else if(tile.rock)pal=['#5a604e','#75775d','#908461','#96936c'];
  }
  let shade=wet?clamp(f(depth*.21+r+.2),0,4):clamp(f(1.6+sin(x*.35)*.75+hills*.55+r*1.5),0,3);
  const overlay=mode>=3&&!wet&&(l?surface(tile,l):ground(tile,k,s));
  let color=overlay||pal[shade];
  if(lava)color=r<cool?'#302c35':r<.4?'#ff5a19':r<.8?'#ffa324':'#ffe481';
  for(let side=0;side<2;side++){
   let xx=X-4+side*4,edge=side?u===63:v===63;
   box(g,xx,Y,4,h+5,wet?'#16526b':side?'#433938':'#655042');
   if(edge){
    box(g,xx,base+3,4,18,wet?'#16415a':side?'#3a3132':'#514039');
    box(g,xx,base+7+f(sin((u+v)*.3)*2),4,3,wet?'#1b4c62':side?'#514038':'#695141');
    box(g,xx,base+17,4,4,side?'#25242c':'#363138');
   }
   box(g,xx,Y,4,wet?4:lava?11:6,lava?(r<cool?'#302c35':side?'#d64119':'#ff6b14'):wet?'#145675':side?'#384135':'#53573e');
  }
  box(g,X-2,Y-2,4,1,color);box(g,X-4,Y-1,8,2,color);box(g,X-2,Y+1,4,1,color);
  if(wet){if(r<.21||depth<1.3)water.push([X,Y,i,depth]);continue}
  if(lava){
   if(r>.26)embers.push([X,Y,i,flow]);
   if(tile.ore)ore.push([X,Y,i]);
  }else if(black){
   if(r>.55)tree(X,Y,i,true,true);
   if(r<.55)burns.push([X,Y,i,flow]);
  }else if(overlay&&(['chain','quake','debris','wave'].includes(k)||overlay==='#337889'||overlay==='#489ba5')){
   if(k==='debris'&&r<.28)box(g,X-2,Y-4,4,4,'#655048');
  }else if(!rock&&tile.tree&&!(mode===1&&tile.scour&&q>.58)){
   const cover=overlay&&['snow','melt','ash'].includes(k)?overlay:null;
   tree(X,Y,i,(fire&&record.dry>.18)||(k==='dry'&&!!overlay),false,cover);
  }else if(r<.18)box(g,X-2,Y-2,3,2,rock?'#a1907b':'#a6ac62');
 }
}
function puff(x,y,w,col){
 box(ctx,x-w,y-w*.5,2*w,w,col);
 box(ctx,x-w*.7,y-w*.76,Math.round(w*1.4),Math.round(w*1.5),col);
}
function smoke(x,y,amount,s){
 for(let i=0;i<55;i++){
  let age=(s*.26+hash(i+99))%1,v=age*amount;
  ctx.globalAlpha=(1-age)*.85*amount;
  puff(x+v*(18+22*age)+sin(i*44+age*4)*v*23,y-70*v,Math.ceil(3+v*21),['#514952','#7c7370','#a09b89','#4c4447'][i%4]);
 }
 ctx.globalAlpha=1;
}
function flame(x,y,i,s,h){
 let size=Math.ceil((.7+.25*sin(16*s+i))*h);
 box(ctx,x-2,y-size,4,size,'#ff5316');box(ctx,x-1,y-size-2,2,size,'#ff981b');
 box(ctx,x-1,y-size*.5,2,Math.ceil(size*.5),'#fff3a3');
}
function fx(s){
 if(record.kind==='chain')return animate(ctx,model,record,t,s,project,hash,box,puff);
 if(mode>=3){
  if(model.submerged&&!['storm','rain','snow','day'].includes(record.kind))return;
  return particles(ctx,model,record.kind,state(record,t),s,project,hash,box,puff);
 }
 const power=clamp((t-.12)*5)*clamp((.87-t)*4)*(.55+.45*record.power),front=clamp((t-.15)/.55);
 for(const [x,y,i,d] of water){
  let k=sin(i+s*2);
  if(k>.36||d<1.4)box(ctx,x-3+k,y,4+f(k*2),1,d<1.4?'#dcf9ce':'#80cdca');
 }
 if(!mode){
  if(model.submerged)return;
  const [x,y]=top;
  if(power>0)smoke(x,y-3,power,s);
  for(const [a,b,i,d] of embers){
   if(hash(i*22)<power)box(ctx,a-2,b-1,4,2,sin(d*45-7*s)>.4?'#fff179':'#fa5818');
  }
  if(power>0){
   for(let i=0;i<100;i++){
    let p=(hash(i+76)+s*(.6+hash(i)*.7))%1;
    let dx=(hash(i+23)-.5)*90*p,dy=-(22+hash(i+6)*60)*4*p*(1-p);
    box(ctx,x+dx*power,y+dy*power+8*p,2,3,i%3?'#fc6125':'#ffdb57');
   }
   for(let i=0;i<18;i++)flame(x-9+i,y,i,s,power*(22-Math.abs(i-9)*1.5));
   ctx.globalAlpha=power*.65;
   for(let i=0;i<200;i++)box(ctx,x+hash(i)*150-40+sin(s+i)*9,y-42+(hash(i+300)*164+s*20)%164,2,1,'#e0d7bf');
   ctx.globalAlpha=1;
  }
  if(t>.82)for(const [a,b,i] of ore){
   box(ctx,a-2,b-5,4,6,'#1c7372');box(ctx,a-1,b-6,2,5,'#6df6d8');
   if(sin(i+s*4)>.5)box(ctx,a,b-8,1,3,'#e4fff7');
  }
 }else if(mode===1){
  if(power<=0)return;
  const dist=52*(front-.5);
  let [cx,cy]=project(model.cx+model.dx*dist,model.cy+model.dy*dist);
  ctx.globalAlpha=power*.20;box(ctx,0,0,600,460,'#10243a');
  for(let i=0;i<730;i++){
   let p=hash(i+13),rad=9+p*(60+65*record.power),angle=i%3*2.094+p*4.8-s*1.35*Math.sign(record.lat||1)+hash(840+i)*.65;
   let x=cx+rad*cos(angle),y=cy-39+rad*sin(angle)*.48;
   ctx.globalAlpha=power*(1-p*.84)*.72;
   puff(x,y,3+f(hash(i+22)*8),i%4?'#c5dbd9':'#86a6b2');
  }
  ctx.globalAlpha=power*.75;
  for(let i=0;i<550;i++){
   let y=(hash(i)*278+s*143)%278;
   let x=hash(i+500)*430+80-y*.45+65;
   if(Math.abs(x-300)*.49+Math.abs(y-140)>141)continue;
   for(let j=0;j<3;j++)box(ctx,x-j*2,y+j*3+68,1,3,'#a7dfe2');
  }
  ctx.globalAlpha=1;
 }else{
  if(t<=.15)return;
  for(let [x,y,i,d] of burns){
   let v=18*(front-d);
   if(v<3&&power>.1){
    if(i%14===0)smoke(x,y,power*.58,s+hash(i));
    flame(x,y,i,s,Math.max(2,17-3*v)*power);
   }else if(i%3===0)box(ctx,x,y,2,1,t<.77?'#ff7012':'#9e9082');
  }
 }
}
function resize(){
 let width=cv.clientWidth,height=cv.clientHeight;
 scale=Math.min(width/554,height/414);
 drawn='';cv.width=Math.round(width/scale);cv.height=Math.round(height/scale);last=0;
}
const scrub=$('input'),toggle=$('#toggle');
function play(v){playing=v;toggle.textContent=v?'Ⅱ 暂停':t>=1?'↻ 重播':'▶ 播放'}
function reset(){pan=[0,0];turn=0;zoom=1;layer=''}
function choose(n,index=0){
 mode=n;
 const list=samples.filter(v=>v.kind===kinds[n]);
 if(custom){
  const biome=new URLSearchParams(location.search).get('biome');
  const before=!custom.fraction?0:['雪山','荒漠'].includes(biome) ? .08 : .72;
  list.unshift({...list[0],...custom,before,after:before*.8,preview:true});
 }
 if(!list[index])index=0;
 const d=record=list[index];
 const target=$('#samples');target.replaceChildren();
 list.forEach((r,i)=>{
  const b=document.createElement('button');b.textContent=r.place;
  b.setAttribute('aria-pressed',i===index);
  b.onclick=()=>choose(n,i);target.append(b);
 });
 reset();model=plan(d,d.preview?heights:null);tiles=model.tiles;stage=-1;
 const chain=d.kind==='chain';
 if(n>=3)prepare(model,d);
 if(chain)settle(model,d);
 document.body.classList.toggle('chain',chain);
 all('.rail button').forEach((b,i)=>b.textContent=chain?['暴雨','地震',model.active?'滑坡':'坡面','雨后'][i]:(d.ticks?['起点','12 小时','24 小时']:['事前','高峰','事后'])[i]);
 t=reduced ? .5 : chain?0:.42;clock=t*17;play(!reduced);
 document.body.style.setProperty('--t',['#ffb470','#8edfdc','#ffd276'][n]||(['dust','dry','quake','debris','tectonic'].includes(d.kind)?'#f5c081':'#99e5e5'));
 $('header small').textContent=d.preview?'PREVIEW':'WORLD  /  0.1.5';
 $('#tag').textContent=chain?(d.preview?'自由试演 · 借用强度':'合成输入 · 月结算 / 时序示意'):d.preview?'自由试演 · 虚拟事件':'模拟记录 · 第 '+d.month+' 月';
 $('#meta').textContent=coord(d.lat,'S','N')+'　'+coord(d.lon,'W','E')+'  ·  陆地 '+d.fraction/10+'%';
 $('h1').textContent=d.place;
 $('#site').textContent='64 × 64  /  '+d.id+(d.preview&&heights?'  ·  DEM':'');
 const km=area(d.seed);
 $('#scale').textContent=Math.round(km).toLocaleString('zh-CN')+' km²  ·  单元约 '+(Math.sqrt(km)/64).toFixed(2)+' km  ·  林冠示意';
 const change=pct(d.before)+' → '+pct(d.after);
 const facts=[
  [['本格抬升','+'+d.rise+' m'],['熔岩 / 灰降',d.reach+' 格 / '+d.ash+' 格'],['新增结构材料','+'+d.ore+' 件']],
  [['中心位置','全程第 '+d.step+' / '+d.steps+' 格'],['本格强度',d.power.toFixed(2)],['总影响范围',d.reach+' 格']],
  [['当月干旱指数',d.dry?.toFixed(3)],['地块海拔',d.alt+' m'],['覆盖净变化',((d.after-d.before)*100).toFixed(2)+' 个百分点']]
 ][n]||extra(d);
 if(!d.ticks)facts.push(['植被覆盖',change]);
 const rows=d.preview?[['地块海拔',d.alt+' m'],['局部起伏',d.relief+' m'],['试演参数',list[1].place+'样本']]:chain?[['仅暴雨',d.rainOnly.toFixed(3)],['仅地震',d.quakeOnly.toFixed(3)],['同时发生',d.slide.toFixed(3)]]:facts;
 $('#label').textContent=chain&&!d.preview?'滑坡强度对照 · 0 到 1':d.ticks&&!d.preview?'24 小时 · 每两小时采样':d.preview?'试演 · 不代表此处发生过灾害':'当月记录　/　模拟值';
 $('dl').replaceChildren();
 for(const [name,val] of rows){
  const el=document.createElement('div');
  for(const [tag,text] of [['dt',name],['dd',val]]){
   const part=document.createElement(tag);part.textContent=text;el.append(part);
  }
  $('dl').append(el);
 }
 notes=[
  [['喷发前','观察高处的喷口。地表坡度决定熔岩从哪里流下。'],['熔岩下坡','橙色熔岩沿坡面向低处流动，灰烬随烟柱散落。'],['冷却后的岩带','黑色熔岩冷却后留下岩带，青色亮点示意新出现的矿物。']],
  [['风雨到来前','观察林地和海面。白色螺旋标出移动中的台风中心。'],['台风过境','云带沿路径方向扫过沙盘。风雨的范围和强弱取自这段路径上的台风强度。'],['风雨消退','云带离开，风雨减弱。林带缺口用来表现此次过境带来的扰动。']],
  [['起火前','留意林带、裸地和坡面，起火后再对比。'],['火线推进','火线沿林地扩展，遇水停止。扩展范围参考地块当月的植被损失。'],['余烬与焦土','橙色火线消退，焦黑的地表和树干仍留在原处。']]
 ][n]||[d.ticks?'开始':'事前',events[d.kind]?.[0],d.ticks?'一天后':'事后'].map(title=>[events[d.kind]?.[0]+' · '+title,events[d.kind]?.[1]]);
 if(chain){
  notes=[
   ['暴雨浸润坡面','蓝色区域表示地表积水。林地以成片树冠显示。'],
   ['雨中地震','黄色波纹从局部震源扩散。雨还在下，坡面出现裂纹。'],
   model.active?['碎石沿坡滑落','追踪橙褐色滑带。落石沿本地坡面下移，遇水停止。']:['坡面保持稳定',d.slide===0?'本次组合没有触发滑坡。':'当地没有足够长的连续下坡路径，省略落石。'],
   ['雨后',model.active?'雨停后，裂纹和坡脚堆积带仍然可见。':'雨停后积水逐渐退去，未绘制滑带。']
  ];
  if(model.submerged)notes=Array(4).fill(['海面降雨','这里没有陆地，省略地表裂纹和滑坡。']);
 }else if(n>=3){
  notes[1][0]=events[d.kind][0];
  if(d.preview&&d.source)notes.forEach(line=>line[1]='借用滑坡强度，沿当地坡面试演落石和堆积。');
  if(model.noCoast||model.submerged&&!['rain','snow','storm','day'].includes(d.kind))notes=Array(3).fill(['地形不适用','请选择含陆地的地块。海啸需要海岸。']);
 }
 if((!n&&model.submerged)||(n===2&&(model.barren||model.submerged)))notes=Array(3).fill(['地形不适用','本格没有适合这项地表效果的区域。可切换台风试演或选择其他地块。']);
 all('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',i===n));
 history.replaceState(null,'','#'+links[n]+'/'+index);
}
let drawn='';
function paint(now){
 requestAnimationFrame(paint);
 if(now-last<40||document.hidden)return;
 let dt=Math.min(.09,(now-last)/1000);last=now;
 if(playing){
  clock+=dt*Number($('#rate').value);
  t+=dt*Number($('#rate').value)/17;
  if(t>=1){t=1;play(false)}
 }
 let signature=[mode,t,clock,turn,zoom,...pan,cv.width,cv.height].join(',');
 if(!playing&&signature===drawn&&layer)return;
 drawn=signature;
 const chain=record.kind==='chain';
 let current=chain?(t<.32?0:t<.46?1:t<.91?2:3):t<.19?0:t<.81?1:2;
 if(current!==stage){
  stage=current;
  let [name,story]=notes[stage];
  $('h2').textContent=name;$('#story').textContent=story;
  all('.rail button').forEach((b,i)=>b.classList.toggle('active',stage===i));
 }
 scrub.value=Math.round(t*1000);
 if(record.ticks){
  const w=state(record,t);
  $('#site').textContent='+'+(t*24).toFixed(1)+' h  /  '+w.temp.toFixed(1)+' °C  /  降水 '+Math.round(100*w.rain)+'%'+(record.preview?' · 试演':'');
 }
 if(chain){
  const l=layers(record,t);
  $('#site').textContent=[l.rain>0?'暴雨':'',l.shake>0&&!model.submerged?'震动':'',model.active&&l.slide>0?(l.slide<1?'滑坡':'堆积'):'',t>=.91?'雨后':''].filter(Boolean).join('  +  ')||'降雨前';
 }
 let frame=Math.round(t*36),id=[mode,turn,frame].join('/');
 if(layer!==id){build(frame);layer=id}
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);
 ctx.translate(cv.width/2+pan[0],cv.height/2+pan[1]);ctx.scale(zoom,zoom);
 ctx.translate(-300,mode===0?-215:-232);ctx.imageSmoothingEnabled=false;
 if((record.kind==='quake'||chain&&!model.submerged)&&!reduced){
  const v=chain?layers(record,t).shake*2:state(record,t).pulse;
  ctx.translate(Math.round(v*4*sin(clock*43)),Math.round(v*3*cos(clock*33)));
 }
 ctx.drawImage(cache,0,0);fx(clock);
}
function jump(v){t=clamp(v);clock=t*17;play(false)}
function flip(){if(t>=1)t=0;play(!playing)}
function magnify(k){zoom=clamp(zoom*k,.7,3.5)}
function rotate(k){turn=(turn+k+4)%4}
toggle.onclick=flip;
scrub.oninput=()=>jump(+scrub.value/1000);
all('.rail button').forEach((b,i)=>b.onclick=()=>jump((record.kind==='chain'?[.22,.41,.65,1]:[0,.51,1])[i]));
for(const [key,[title]] of Object.entries(events)){
 const b=document.createElement('button');b.textContent=title;b.style.order=kinds.indexOf(key)-20;
 $('nav').append(b);
}
const chainTab=document.createElement('button');
chainTab.textContent='暴雨 → 地震 → 滑坡';chainTab.id='chain';
$('nav').append(chainTab);
all('nav button').forEach((b,i)=>b.onclick=()=>{if(samples.length)choose(i)});
all('.cam button').forEach((b,i)=>b.onclick=[()=>rotate(-1),()=>rotate(1),()=>magnify(.8),()=>magnify(1.25),reset][i]);
cv.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,...pan]};
cv.onpointermove=e=>{if(drag)pan=[0,1].map(i=>clamp(drag[i+2]+([e.clientX,e.clientY][i]-drag[i])/scale,-195*zoom,195*zoom))};
cv.onlostpointercapture=()=>drag=null;
window.onkeydown=e=>{
 if(e.target.matches('input,select,button,a'))return;
 if(e.code==='Space'){e.preventDefault();flip()}
 if(e.code==='KeyQ')rotate(-1);
 if(e.code==='KeyE')rotate(1);
};
window.onresize=resize;
Promise.all([Promise.all(['samples','nature','chain'].map(file=>fetch('./'+file+'.json?v=4').then(r=>{if(!r.ok)throw Error();return r.json()}))),readTile()]).then(([data])=>{
 samples=data.flat();choose(Math.max(0,links.indexOf(address[0]||"chain")),Number(address[1])||0);resize();paint(50);
}).catch(err=>{$('#site').textContent='载入失败，请刷新重试';console.error(err)});
