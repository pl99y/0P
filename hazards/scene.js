(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const scenes=[
 {key:'lava',title:'山脊上的新矿脉',area:'巴西东部',coord:'17.80° S　43.86° W',month:1,color:'#ffb470',
  notes:[['喷发前','留意山顶的凹口和山脚的林地。高地热区的地下压力已接近喷发阈值。'],['熔岩沿陡坡流下','亮橙色是熔岩，灰色是落灰。熔岩流出喷口地块，继续向两个更低的地块推进。'],['冷却后的岩带','黑色岩带留在坡面。青色闪点标出新增材料，喷口地块增加 17 件，整条熔岩路径共增加 31 件。']],
  data:[['喷口地块抬升','+28.7 m'],['熔岩 / 灰降范围','3 格 / 5 格'],['本格新增结构材料','+17 件'],['植被覆盖','95.14 → 81.52%']]},
 {key:'wind',title:'台风穿过海岸',area:'马达加斯加东岸',coord:'20.69° S　48.06° E',month:1,color:'#8edfdc',
  notes:[['暖海蓄势','海面生成台风，中心沿海洋移动。看右侧海面上的白浪和逐渐靠岸的云带。'],['中心登陆','螺旋云带和暴雨扫过海岸。中心在路径第 16 格登陆，强度从 1.00 降至 0.60。'],['风雨消退','台风进入陆地后迅速减弱。靠岸林带出现缺口，当月植被覆盖率下降 6.56 个百分点。']],
  data:[['中心经过','19 格'],['总影响范围','51 格'],['其中陆地','10 格'],['植被覆盖','94.02 → 87.46%']]},
 {key:'fire',title:'林地燃烧之后',area:'印度南部',coord:'14.11° N　77.23° E',month:4,color:'#ffd276',
  notes:[['干燥的林地','地表偏干，覆盖较高的林地有机会起火。留意溪流旁边的黄绿色山坡。'],['火线推进','橘色火线掠过树冠，后方留下焦黑的地表。火线是格内示意，只记录到了本格起火。'],['焦痕留在林间','烟散后，林间留下一片焦土。这个月地块植被覆盖率净减少 14.57 个百分点。']],
  data:[['当月干旱指数','0.413'],['地块海拔','605 m'],['植被覆盖','72.88 → 58.31%'],['覆盖净变化','−14.57 个百分点']]}
];
const cv=$('canvas'),ctx=cv.getContext('2d'),cache=document.createElement('canvas'),g=cache.getContext('2d');
cache.width=600;cache.height=460;
const sin=Math.sin,cos=Math.cos,f=Math.floor,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function hash(i){let x=Math.imul(i+739,0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296}
let mode=0,turn=0,zoom=1,pan=[0,0],scale,t=.42,playing=true,last=0,clock=0,layer='',drag=null;
let embers=[],water=[],burns=[],ore=[],top,tiles=[],stage=-1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const box=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(f(x),f(y),w,h)};
function terrain(){
 tiles=[];
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  let i=x+y*64,r=hash(i),a=x-30,b=y-28,d=Math.hypot(a,b),theta=Math.atan2(b,a);
  let hills=sin(x*.23)+sin(y*.19)+cos(x*.31-y*.15)+.38*sin(x*.72+y*.37);
  let h,wet=false,depth=0,flow=99;
  if(mode===0){
   let ridge=cos(theta*8+d*.24)+sin(theta*5-d*.21);
   h=5+Math.max(0,5+hills*3)+Math.max(0,25-d+ridge*1.7)*3.8;
   if(d<5)h=87-Math.max(0,3.6-d)*4;
   let main=Math.abs(a-.28*b-2*sin(b*.43)),side=Math.abs(b-.29*a-1.6*sin(a*.5)),west=Math.abs(a+.68*b+sin(b*.7));
   if(d<3.8 || (b>=0&&main<1.65&&b<31)||(a>=0&&side<1.3&&a<25)||(b>=0&&west<1.25&&b<18))flow=d/32;
   if(flow<2)h-=2;
  }else if(mode===1){
   let shore=39+4*sin(y*.17)+2*sin(y*.41)+.8*hills-x;
   depth=-shore;wet=shore<0;
   h=wet?0:2+Math.max(0,shore*.75+hills*3.6)*clamp(shore/7);
  }else{
   depth=1.9-Math.abs(x-14-4*sin(y*.154)-1.6*cos(y*.36));wet=depth>0;
   h=wet?0:3+Math.max(0,11+hills*4+.19*(63-y))*clamp(-depth/8);
   flow=Math.hypot((x-40)*.9,y-32)+1.5*hills+2*r;
  }
  tiles.push({x,y,i,r,h:Math.round(h),wet,depth,d,flow,hills});
 }
}
function project(x,y){
 for(let n=0;n<turn;n++) [x,y]=[63-y,x];
 return [300+4*(x-y),112+2*(x+y)];
}
function tree(x,y,i,dry,dead){
 const r=hash(i+78),h=6+f(10*r);
 box(g,x-3,y,6,1,'#273635');box(g,x-1,y-h,2,h,'#4e3527');
 if(dead){box(g,x-1,y-h,2,h,'#302b29');box(g,x-3,y-h+3,4,2,'#43332c');return}
 const colors=dry?['#425235','#737537','#a59c49','#d7bb62']:['#163b33','#25563c','#417a4c','#7ba557'];
 for(let j=0;j<3;j++){
  let w=4-j,p=y-h+4-3*j;
  box(g,x-w,p,2*w+1,4,colors[0]);box(g,x-w,p,w+2,3,colors[1]);
  box(g,x-w+1,p-1,w+1,2,colors[2]);box(g,x-w+1,p-1,2,1,colors[3]);
 }
}
function build(frame){
 g.clearRect(0,0,600,460);embers=[];water=[];burns=[];ore=[];
 let q=frame/36,front=clamp((q-.15)/.55),cool=clamp((q-.62)/.25);
 for(let v=0;v<64;v++)for(let u=0;u<64;u++){
  let x=u,y=v;
  for(let n=0;n<turn;n++)[x,y]=[y,63-x];
  let {i,r,h,wet,depth,d,flow,hills}=tiles[x+64*y];
  let X=300+4*(u-v),base=112+2*(u+v);
  if(!mode)h+=Math.round(6*front*clamp(1-d/20));
  let Y=base-h;
  if(x===30&&y===28)top=[X,Y];
  const coast=mode===1,fire=mode===2;
  let black=fire&&flow<front*18,rock=!mode&&d<18+2*hills,lava=!mode&&flow<front&&front>0;
  let strip=coast&&depth>-3&&!wet;
  let pal=wet?['#6dc5b9','#389da2','#247e92','#206883','#1a5473']:black?['#423433','#473d38','#504840','#645046']:strip?['#d2b979','#d6c78b','#efdb9a','#bda26d']:rock?['#48434a','#5e5152','#756561','#8a7667']:fire?['#767233','#94813e','#ada24a','#b8a655']:['#395b37','#557542','#68904d','#82a658'];
  let shade=wet?clamp(f(depth*.21+r+.2),0,4):clamp(f(1.6+sin(x*.35)*.75+hills*.55+r*1.5),0,3);
  let color=pal[shade];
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
   if(r>.94&&d>5)ore.push([X,Y,i]);
  }else if(black){
   if(r>.55)tree(X,Y,i,true,true);
   if(r<.55)burns.push([X,Y,i,flow]);
  }else if(!rock&&!strip&&r>(fire?.65:.57)&&!(coast&&depth>-11&&q>.58&&r<.84)){
   tree(X,Y,i,fire&&x>19,false);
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
 const power=clamp((t-.12)*5)*clamp((.87-t)*4),front=clamp((t-.15)/.55);
 for(const [x,y,i,d] of water){
  let k=sin(i+s*2);
  if(k>.36||d<1.4)box(ctx,x-3+k,y,4+f(k*2),1,d<1.4?'#dcf9ce':'#80cdca');
 }
 if(!mode){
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
  let [cx,cy]=project(63-56*front,22+15*front);
  ctx.globalAlpha=power*.20;box(ctx,0,0,600,460,'#10243a');
  for(let i=0;i<730;i++){
   let p=hash(i+13),rad=10+p*102,angle=i%3*2.094+p*4.8-s*1.35+hash(840+i)*.65;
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
   let v=18*front-d;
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
function choose(n){
 mode=n;const d=scenes[n];reset();terrain();stage=-1;
 t=reduced ? .5 : .42;clock=t*17;play(!reduced);
 document.body.style.setProperty('--t',d.color);
 $('h1').textContent=d.title;
 $('header small').textContent='FIELD NOTES　/　0'+(n+1);
 $('#tag').textContent='0'+(n+1)+'　/　第 '+d.month+' 月';
 $('#meta').textContent=d.area+' · '+d.coord;
 $('#site').innerHTML='0P　/　'+['ERUPTION','TYPHOON','WILDFIRE'][n]+'<br>64 × 64　·　'+['0 / 106 / 99','2 / 06 / 31','2 / 49 / 80'][n];
 $('dl').innerHTML=d.data.map(([name,val])=>'<div><dt>'+name+'</dt><dd>'+val+'</dd></div>').join('');
 all('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',i===n));
}
let drawn='';
function paint(now){
 requestAnimationFrame(paint);
 if(now-last<40||document.hidden)return;
 let dt=Math.min(.09,(now-last)/1000);last=now;
 if(playing){
  clock+=dt*Number($('select').value);
  t+=dt*Number($('select').value)/17;
  if(t>=1){t=1;play(false)}
 }
 let signature=[mode,t,clock,turn,zoom,...pan,cv.width,cv.height].join(',');
 if(!playing&&signature===drawn&&layer)return;
 drawn=signature;
 let current=t<.19?0:t<.81?1:2;
 if(current!==stage){
  stage=current;
  let [name,story]=scenes[mode].notes[stage];
  $('h2').textContent=name;$('#story').textContent=story;
  all('.rail button').forEach((b,i)=>b.classList.toggle('active',stage===i));
 }
 scrub.value=Math.round(t*1000);
 let frame=Math.round(t*36),id=[mode,turn,frame].join('/');
 if(layer!==id){build(frame);layer=id}
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);
 ctx.translate(cv.width/2+pan[0],cv.height/2+pan[1]);ctx.scale(zoom,zoom);
 ctx.translate(-300,mode===0?-215:-232);ctx.imageSmoothingEnabled=false;
 ctx.drawImage(cache,0,0);fx(clock);
}
function jump(v){t=clamp(v);clock=t*17;play(false)}
function flip(){if(t>=1)t=0;play(!playing)}
function magnify(k){zoom=clamp(zoom*k,.7,3.5)}
function rotate(k){turn=(turn+k+4)%4}
toggle.onclick=flip;
scrub.oninput=()=>jump(+scrub.value/1000);
all('.rail button').forEach((b,i)=>b.onclick=()=>jump([0,.51,1][i]));
all('nav button').forEach((b,i)=>b.onclick=()=>{choose(i);history.replaceState(null,'','#'+scenes[i].key)});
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
choose(Math.max(0,scenes.findIndex(d=>'#'+d.key===location.hash)));resize();paint(50);
})();
