const $ = id => document.getElementById(id);
const canvas = $('map');
const ctx = canvas.getContext('2d',{alpha:false});
const url = new URL('.',import.meta.url);
const normal = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const right = [[0,1,0],[0,-1,0],[-1,0,0],[1,0,0],[0,1,0],[0,1,0]];
const up = [[0,0,1],[0,0,1],[0,0,1],[0,0,1],[-1,0,0],[1,0,0]];
const places={tibet:[32,87,9],andes:[-17,-72,10],yangtze:[31,121.8,15],sahara:[24,14,8],dateline:[-16,180,10],polar:[86,30,7]};
const labels = [
  ['北冰洋',78,-31,1],['北太平洋',27,-153,1],['南太平洋',-30,-117,1],['北大西洋',25,-37,1],
  ['印度洋',-26,77,1],['南极洲',-77,29,0],['撒哈拉',25,11,0],['亚马孙',-5,-62,0],
  ['青藏高原',34,89,0],['落基山脉',49,-113,0],['安第斯',-25,-68,0],['格陵兰',73,-46,0],
  ['喜马拉雅',28,85,0,5],['长江口',31,122,0,6],['日本海',40,135,1,5],
  ['北海',56,3,1,6],['地中海',35,19,1,5],['西伯利亚',66,107,0],['澳大利亚',-25,134,0]
];
const ranges = [
  [48,-118],[45,-115],[41,-111],[36,-107],[64,-150],[60,-139],[28,83],[29,88],[31,79],[34,74],[38,72],
  [40,79],[46,91],[33,95],[26,99],[44,7],[46,12],[43,45],[39,43],[39,55],
  [-5,-78],[-9,-77],[-15,-72],[-19,-69],[-24,-67],[-30,-70],[-37,-71],[-44,-72],
  [5,38],[-3,37],[-28,29],[-22,148],[-44,169],[62,12],[54,158]
];
const camera={lat:0,lon:0,zoom:1};
const faces=new Map();
const polygons=new Map();
const stats={frames:0,workMs:[],bytes:0,requests:0};
let manifest,image,selected,drag,scheduled=false,width,height,dpr,cardVersion=0,settleTimer;
const rad=Math.PI/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=x=>((x+180)%360+360)%360-180;
const around=(lon,reference)=>reference+wrap(lon-reference);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const span=()=>Math.min(width/360,height/190)*camera.zoom;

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
function polygon(cell) {
  const id=key(cell);
  if(polygons.has(id))return polygons.get(id);
  const [face,x,y]=cell;
  const edges=[[x,y,x+1,y],[x+1,y,x+1,y+1],[x+1,y+1,x,y+1],[x,y+1,x,y]];
  const nodes=[];
  for(const [a,b,c,d] of edges) for(let i=0;i<=3;i++){
    const node=point(face,a+(c-a)*i/3,b+(d-b)*i/3);
    if(Math.abs(node[0])===90){
      const neighbor=i===0?point(face,c,d):point(face,a,b);
      node[1]=neighbor[1];
    }
    nodes.push(node);
  }
  if(polygons.size>10000)polygons.clear();
  polygons.set(id,nodes);
  return nodes;
}

function toScreen(lat,lon,reference=camera.lon){
  const scale=span();
  return [width/2+(around(lon,reference)-camera.lon)*scale,height/2+(camera.lat-lat)*scale];
}
function fromScreen(x,y){
  return [camera.lat+(height/2-y)/span(),wrap(camera.lon+(x-width/2)/span())];
}

function drawCell(cell,highlight=false){
  const poly=polygon(cell);
  const centre=point(cell[0],cell[1]+.5,cell[2]+.5);
  const reference=around(centre[1],camera.lon);
  if(highlight)ctx.beginPath();
  poly.forEach(([lat,lon],i)=>{
    const [x,y]=toScreen(lat,lon,reference);
    if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  });
  ctx.closePath();
  if(highlight){
    ctx.fillStyle='#ffe09755';ctx.fill();
    ctx.strokeStyle='#fff0af';ctx.lineWidth=2.2;ctx.stroke();
  }
}

function mountain(x,y,size){
  ctx.beginPath();
  ctx.moveTo(x-size,y+size*.4);ctx.lineTo(x-size*.2,y-size*.75);
  ctx.lineTo(x+size*.12,y-size*.25);ctx.lineTo(x+size*.42,y-size*.48);
  ctx.lineTo(x+size,y+size*.4);ctx.closePath();
  ctx.strokeStyle='#273d326e';ctx.lineWidth=.7;ctx.fillStyle='#c5b488';ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(x-size*.47,y-size*.38);ctx.lineTo(x-size*.2,y-size*.75);
  ctx.lineTo(x+size*.06,y-size*.33);ctx.lineTo(x-size*.16,y-size*.45);ctx.closePath();
  ctx.fillStyle='#f6ebcf';ctx.fill();
}

function draw(){
  scheduled=false;
  const start=performance.now(),scale=span();
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#0d2837';ctx.fillRect(0,0,width,height);
  if(image){
    const period=360*scale,left=width/2+(-180-camera.lon)*scale;
    const top=height/2+(camera.lat-90)*scale;
    for(let x=left+Math.floor(-left/period)*period;x<width;x+=period){
      const imageHeight=180*scale;
      const a=Math.max(x,0),b=Math.max(top,0);
      const dw=Math.min(width,x+period)-a,dh=Math.min(height,top+imageHeight)-b;
      if(dw>0&&dh>0)ctx.drawImage(image,(a-x)/period*image.width,(b-top)/imageHeight*image.height,
        dw/period*image.width,dh/imageHeight*image.height,a,b,dw+.25,dh);
    }
    ctx.strokeStyle='#b9ded228';ctx.lineWidth=.8;
    for(let i=-60;i<=60;i+=30){
      const [,y]=toScreen(i,0);
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();
    }
    for(let i=-180;i<180;i+=30){
      const [x]=toScreen(0,i);
      ctx.beginPath();ctx.moveTo(x,Math.max(0,top));ctx.lineTo(x,Math.min(height,top+180*scale));ctx.stroke();
    }
    if(camera.zoom>1.4){
      for(const [lat,lon] of ranges){
        const [x,y]=toScreen(lat,lon);
        if(x>-20&&x<width+20&&y>-20&&y<height+20)mountain(x,y,clamp(camera.zoom*1.35,5,16));
      }
    }
    if(camera.zoom>=5.2&&!settleTimer){
      const north=clamp(fromScreen(0,0)[0]+1,-90,90),south=clamp(fromScreen(0,height)[0]-1,-90,90);
      const west=camera.lon-width/2/scale-1,east=camera.lon+width/2/scale+1;
      const seen=new Set();
      ctx.strokeStyle=`rgba(239,238,210,${clamp((camera.zoom-5.2)/25,.04,.31)})`;
      ctx.lineWidth=.55;ctx.beginPath();
      for(let lat=south;lat<=north+.001;lat+=.55){
        const step=.55/Math.max(.16,Math.cos(lat*rad));
        for(let lon=west;lon<=east+step;lon+=step){
          const cell=cube(lat,lon),id=key(cell);
          if(!seen.has(id)){seen.add(id);drawCell(cell);}
        }
      }
      ctx.stroke();
    }
    for(const [name,lat,lon,sea,min=1] of labels){
      if(camera.zoom<min)continue;
      const [x,y]=toScreen(lat,lon);
      if(x<24||x>width-24||y<68||y>height-45)continue;
      ctx.font=`${sea?'500':'650'} ${camera.zoom>5?13:11}px system-ui`;
      ctx.textAlign='center';ctx.lineWidth=2.2;
      ctx.strokeStyle=sea?'#13384d90':'#203c2f80';ctx.strokeText(name,x,y);
      ctx.fillStyle=sea?'#c4e6df':'#fff2cf';ctx.fillText(name,x,y);
    }
    if(selected)drawCell(selected,true);
  }
  stats.frames++;
  stats.workMs.push(performance.now()-start);
  if(stats.workMs.length>300)stats.workMs.shift();
}
function invalidate(){
  if(!scheduled){scheduled=true;requestAnimationFrame(draw);}
}
function fit(){
  width=canvas.clientWidth;height=canvas.clientHeight;dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);invalidate();
}
function position(lat,lon,zoom){
  camera.lat=clamp(lat,-90,90);camera.lon=wrap(lon);camera.zoom=clamp(zoom,1,32);
  clearTimeout(settleTimer);
  settleTimer=setTimeout(()=>{settleTimer=null;invalidate();},105);
  invalidate();
}
function zoomBy(factor,x=width/2,y=height/2){
  const [lat,lon]=fromScreen(x,y);
  camera.zoom=clamp(camera.zoom*factor,1,32);
  position(lat-(height/2-y)/span(),lon-(x-width/2)/span(),camera.zoom);
}

async function fetchBytes(path){
  const res=await fetch(new URL(path,url));
  if(!res.ok)throw new Error(`${path} HTTP ${res.status}`);
  const body=await res.arrayBuffer();stats.bytes+=body.byteLength;stats.requests++;return body;
}
function faceData(face){
  if(!faces.has(face)){
    const promise=fetchBytes(manifest.faces[face]).then(compressed=>new Response(
      new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
      .then(bytes=>{if(bytes.byteLength!==262144)throw new Error('地块属性文件不完整');return new DataView(bytes);});
    faces.set(face,promise);
    promise.catch(()=>faces.delete(face));
  }
  return faces.get(face);
}

function cellArea(x,y){
  const a=x/64-1,b=y/64-1,d=1/64;
  const omega=(u,v)=>Math.atan2(u*v,Math.sqrt(1+u*u+v*v));
  return (omega(a+d,b+d)-omega(a+d,b)-omega(a,b+d)+omega(a,b))*6371**2;
}

const fmt=(number)=>number.toLocaleString('zh-CN');
function addMetric(name,value){
  const dt=document.createElement('dt'),dd=document.createElement('dd');
  dt.textContent=name;dd.textContent=value;$('details').append(dt,dd);
}
async function select(lat,lon){
  if(!manifest||lat<-90||lat>90)return null;
  lon=wrap(lon);
  const cell=cube(lat,lon),version=++cardVersion;
  const [face,x,y]=cell;
  selected=cell;invalidate();
  $('card').hidden=false;
  $('id').textContent=key(cell);
  $('coordinates').textContent=`${lat.toFixed(3)}° ${lon.toFixed(3)}°`;
  $('details').replaceChildren();$('kind').textContent='地块';
  $('notice').textContent='正在加载地貌属性…';
  try{
    const data=await faceData(face);
    const offset=(y*128+x)*16;
    const fraction=data.getUint16(offset,true),count=data.getUint16(offset+14,true);
    if(version!==cardVersion)return null;
    $('kind').textContent=fraction===0?'海洋地块':fraction===1000?'陆地地块':'海岸地块';
    addMetric('球面面积',`${fmt(Math.round(cellArea(x,y)))} km²`);
    addMetric('陆地 / 海洋',`${fraction/10}% / ${(1000-fraction)/10}%`);
    for(const [name,index] of [['陆地海拔',2],['海底水深',8]]){
      const mean=data.getInt16(offset+index,true);
      if(mean===-32768)continue;
      const low=data.getInt16(offset+index+2,true),high=data.getInt16(offset+index+4,true);
      addMetric(name,`${fmt(mean)} m`);addMetric('采样范围',`${fmt(low)} 至 ${fmt(high)} m`);
    }
    $('notice').textContent=`全球概览采样 ${count} 点 · ETOPO 2022`;
    return {id:key(cell),fraction,count,lat,lon};
  }catch(error){
    if(version===cardVersion)$('notice').textContent=`读取失败。再次点选可重试。 ${error.message}`;
    throw error;
  }
}

async function enter(lat,lon){
  const result=await select(lat,lon);
  if(!result)return;
  const version=cardVersion;
  try{
    const [f,tx,ty]=selected;
    const peak=f===2&&tx>=59&&tx<=61&&ty>=97&&ty<=99;
    const coast=result.id==='cube1:4:7:33:93';
    const tile=coast?4:peak?tx-59+3*(ty-97):null;
    const [{openLand},dem,history]=await Promise.all([import('./sandbox.js?v=era1'),
      tile!==null?import('./range.js?v=era1').then(m=>m.loadTile(tile,coast)):null,
      tile!==null?fetchBytes(coast?'coast.json':'alpine.json').then(b=>JSON.parse(new TextDecoder().decode(b))):null]);
    if(version!==cardVersion)return;
    const [face,x,y]=selected;
    const [a,b]=point(face,x+.5,y+.5);
    const fraction=result.fraction;
    const view=await faceData(face);
    if(version!==cardVersion)return;
    const value=view.getInt16((y*128+x)*16+(fraction?2:8),true);
    const alt=fraction?value:-Math.abs(value);
    const kind=!fraction?'海洋':fraction<1000?'海岸':alt>3200||Math.abs(a)>68?'雪山':
      (a>15&&a<32&&b>-17&&b<56)||(a<-19&&a>-31&&b>116&&b<142)?'荒漠':'森林';

    $('scene-name').textContent=coast?'阿拉斯加 · 海岸演化':peak?'喜马拉雅 · 九区演化':kind+' · 区域沙盘';
    $('location').textContent=result.id+' · '+a.toFixed(2)+'° / '+b.toFixed(2)+'°';
    $('metrics').textContent='陆地 '+fraction/10+'% · '+(fraction?'平均海拔 ':'平均水深 ')+fmt(Math.abs(value))+' m';
    $('source').textContent=peak?'ETOPO 2022 · 小格平均海拔':'局部地形为程序生成';

    const [sx,sy]=toScreen(lat,lon);
    $('scene').style.setProperty('--origin',sx+'px '+sy+'px');
    const relief=view.getInt16((y*128+x)*16+6,true)-view.getInt16((y*128+x)*16+4,true);
    const params=[face*16384+y*128+x,a.toFixed(3),b.toFixed(3),alt,fraction,relief];
    const fine=tile===null?'':'&dem='+(coast?-1:tile);
    $('try-event').href='./hazards/?tile='+params.join(',')+fine+'&biome='+encodeURIComponent(kind)+(fraction?'#chain':'#wind');
    openLand({seed:face*16384+y*128+x,alt,lat:a,kind,fraction,dem,tile,coast,history,relief});
  }catch(err){$('notice').textContent='景观加载失败，请重试';console.error(err)}
}
$('back').onclick=()=>$('scene').close();
$('coastal').onclick=()=>enter(56.455,-134.045);
$('sample').onclick=()=>enter(27.988,86.925);
$('home').onclick=()=>position(0,0,1);
$('more').onclick=()=>zoomBy(1.4);
$('less').onclick=()=>zoomBy(1/1.4);
$('places').onchange=e=>{if(places[e.target.value])position(...places[e.target.value]);};
$('close').onclick=()=>{cardVersion++;selected=null;$('card').hidden=true;invalidate();};
canvas.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0014),e.clientX,e.clientY);},{passive:false});
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,total:0};canvas.classList.add('dragging');};
canvas.onpointermove=e=>{
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  drag={x:e.clientX,y:e.clientY,total:drag.total+Math.abs(dx)+Math.abs(dy)};
  position(camera.lat+dy/span(),camera.lon-dx/span(),camera.zoom);
};
canvas.onpointerup=e=>{
  if(drag&&drag.total<5)enter(...fromScreen(e.clientX,e.clientY)).catch(()=>{});
  drag=null;canvas.classList.remove('dragging');
};
canvas.onpointercancel=()=>{drag=null;canvas.classList.remove('dragging');};
canvas.onkeydown=e=>{
  const move={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[1,0],ArrowDown:[-1,0]}[e.key];
  if(move){e.preventDefault();position(camera.lat+move[0]*40/span(),camera.lon+move[1]*40/span(),camera.zoom);}
  if(e.key==='+'||e.key==='=')zoomBy(1.4);
  if(e.key==='-')zoomBy(1/1.4);
  if(e.key==='Enter')enter(camera.lat,camera.lon).catch(()=>{});
};
window.addEventListener('resize',fit);
fit();

const waitFrame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
const boot=performance.now();
const ready=(async()=>{
  manifest=JSON.parse(new TextDecoder().decode(await fetchBytes('world.json')));
  const data=await fetchBytes(manifest.map);
  image=await createImageBitmap(new Blob([data],{type:'image/webp'}));
  $('status').hidden=true;
  $('sample').disabled=$('coastal').disabled=false;
  if(location.hash==='#coast')$('coastal').click();
  if(location.hash==='#everest')$('sample').click();
  if(['#pixel','#land'].includes(location.hash))enter(57,-135);
  invalidate();
  await waitFrame();
  return performance.now()-boot;
})();
ready.catch(error=>{$('status').textContent=`地图加载失败 · ${error.message}`;});

export {canvas,stats,position,select,zoomBy,waitFrame,ready};
