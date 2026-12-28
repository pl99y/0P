// BEGIN SEED
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function random(i,j,k=0){
  let n=Math.imul(i,60493)^Math.imul(j,19990303)^Math.imul(k,1376312589);
  n=Math.imul(n^(n>>>15),2246822519);
  return ((n^(n>>>13))>>>0)/4294967296;
}
// END SEED
function siteEvents(cells, cfg, random){
  // 游戏参数。火为每燃烧小时扣除的完整度，其余为对应暴露的损伤倍率。
  // 同一静态表供全部结构格查询，存档只需原有完整度、火及焦土状态。
  const materials={
    timber:  {name:'木构',         years:[15,60], fire:20,  heat:1.3, quake:.85, slide:1.3, flood:2,   wave:2,   wind:1.6},
    mixed:   {name:'砖木混合',     years:[30,90], fire:11,  heat:1.1, quake:1.2, slide:1.1, flood:1.5, wave:1.3, wind:1.2},
    masonry: {name:'砖石',         years:[100,400], fire:.35, heat:.65, quake:1.5, slide:1.2, flood:.85, wave:.9,  wind:.5},
    concrete:{name:'钢筋混凝土',   years:[70,200], fire:1.2, heat:.85, quake:1,   slide:1,   flood:.7,  wave:.8,  wind:.85},
    steel:   {name:'钢构',         years:[50,150], fire:2.4, heat:1.1, quake:.7,  slide:.85, flood:.75, wave:.85, wind:1},
    glass:   {name:'幕墙框架',     years:[40,120], fire:2,   heat:1.2, quake:1.1, slide:1,   flood:.9,  wave:1.2, wind:1.6},
    light:   {name:'轻型板房',     years:[15,45], fire:8,   heat:1.4, quake:.9,  slide:1.4, flood:1.6, wave:1.8, wind:2.1},
    mirror:  {name:'镜面支架',     years:[20,60], fire:2,   heat:1.5, quake:1.3, slide:1.6, flood:1,   wave:1.6, wind:2.4}
  };
  // 地区标识参与抽样，避免不同地点同一格坐标的寿命同步。
  let salt=947;
  for(const ch of cfg.areaId??'')salt=Math.imul(salt,31)+ch.charCodeAt(0)|0;
  for(const c of cells)if(c.structure){
    c.fabric??=cfg.materialFor?.(c)??'concrete';
    if(!Object.hasOwn(materials,c.fabric))throw Error('未知建筑材质 '+c.fabric);
    const [lo,hi]=materials[c.fabric].years;
    const u=random(c.i,c.j,salt);
    c.lifeMonths=12*lo+Math.min((hi-lo)*12,Math.floor(u*((hi-lo)*12+1)));
  }
  const distance=(c,[x,y])=>Math.hypot(c.x-x,(c.y-y)*cfg.aspect);
  const wet=c=>c.bed || c.depth>.12;
  // 静态水体拓扑由地形给出。只让与外海入口相连的常水格驱动潮位。
  const water=cells.filter(c=>c.bed);
  const sea=new Set();
  if((cfg.ocean || cfg.river) && cfg.inlet && water.length){
    sea.add(water.reduce((a,b)=>distance(a,cfg.inlet)<distance(b,cfg.inlet)?a:b));
    for(const c of sea)for(const n of c.adjacent)if(n.bed)sea.add(n);
  }
  // 河道也有水口，但不能充当海啸源。新地区必须主动声明外海相通。
  const marine=!!(cfg.ocean && !cfg.river && sea.size);
  // 每条四邻边长为一个环境格。波、火和熔岩共用按到达时间排序的前沿。
  const meters=cfg.cellMeters??20;
  const radial=(c,x,y)=>meters*Math.hypot((c.x-x)/20,(c.y-y)/10)/Math.SQRT2;
  // 手动取景的旧中心可能落在海上。只修正不在合适地表的投放点，保留原有陆上位置。
  if(cfg.cellMeters)for(const key of ['vent','ignition','slide']){
    const source=cfg[key];
    if(!source)continue;
    const [x,y,radius]=source;
    let nearest=null,best=Infinity;
    for(const c of cells){
      if(c.bed||key==='ignition'&&c.fuel===0)continue;
      if(key==='slide'&&!c.adjacent.some(n=>!n.bed&&n.initial<c.initial))continue;
      const d=(c.x-x)**2+4*(c.y-y)**2;
      if(d<best){best=d;nearest=c}
    }
    if(nearest&&best>400)cfg[key]=[nearest.x,nearest.y,radius];
  }
  function frontier(){
    const heap=[];
    function push(c,t){
      let i=heap.length;
      while(i){
        const p=(i-1)>>1;
        if(heap[p].t<=t)break;
        heap[i]=heap[p];i=p;
      }
      heap[i]={c,t};
    }
    function visit(fn){
      while(heap.length){
        const head=heap[0],last=heap.pop();
        if(heap.length){
          let i=0;
          while(2*i+1<heap.length){
            let j=2*i+1;
            if(j+1<heap.length&&heap[j+1].t<heap[j].t)j++;
            if(heap[j].t>=last.t)break;
            heap[i]=heap[j];i=j;
          }
          heap[i]=last;
        }
        fn(head.c,head.t);
      }
    }
    return {push,visit};
  }
  const arrival=new Map();
  function route(){
    arrival.clear();
    if(!sea.size)return;
    // 从局部入水口起算，海路 10 m/s，越岸 3 m/s，坡坎延迟。禁止穿堤或借内湖抄近道。
    const inlet=sea.values().next().value,q=frontier();
    arrival.set(inlet,0);q.push(inlet,0);
    q.visit((c,t)=>{
      if(t!==arrival.get(c))return;
      for(const n of c.adjacent){
        if(n.bed?(!c.bed||!sea.has(n)):n.elevation>=5.6)continue;
        const uphill=Math.max(0,n.elevation-Math.max(0,c.elevation));
        const seconds=t+(n.bed?meters/10:meters/3+uphill*12);
        if(seconds>=3000||seconds>=(arrival.get(n)??Infinity))continue;
        arrival.set(n,seconds);q.push(n,seconds);
      }
    });
  }
  function wave(c,minute){
    const seconds=arrival.get(c);
    if(seconds===undefined)return 0;
    const phase=minute-seconds/60;
    const pulse=(at,width)=>Math.max(0,1-Math.abs(phase-at)/width);
    const head=pulse(15,10)+.74*pulse(55,12);
    const drawdown=pulse(5,5)+.62*pulse(43,8);
    const attenuation=Math.exp(-seconds/1650);
    c.wave=(pulse(13,6)+.78*pulse(53,7))*attenuation;
    return (head*6.1-drawdown*1.65)*attenuation;
  }
  function quake(power,time,fault=cfg.fault,fracture=true,driver){
    const [x,y,slope,width]=fault;
    const band=driver?.fractureM??Math.max(12,Math.min(60,width*.26));
    const sourceKm=driver?.sourceKm??0;
    // 区域日历已按震中距离削弱一次。格内只计算相对变化，避免二次折减。
    const depth=driver?.depthKm??6,base=Math.hypot(depth,sourceKm);
    for(const c of cells){
      c.shaking=0;
      const m=radial(c,x,y);
      const km=driver?.sourceXY?m/1000:sourceKm?Math.hypot(sourceKm+(c.x-x)*kmX,(c.y-y)*kmY):m/1000;
      const path=Math.hypot(depth,km);
      c.arrivalS=path/3.5;
      if(c.bed)continue;
      const dx=(c.x-x)*kmX*1000,dy=(c.y-y)*kmY*1000;
      const line=Math.abs((dy+2*slope*dx)/Math.hypot(1,2*slope)+.45*band*Math.sin(dx/150));
      if(fracture&&sourceKm<3&&line<band*(.65+.35*c.seed)&&m<2400&&!c.crack){
        c.crack=true;c.elevation-=.9*power;
      }
      c.shaking=power*Math.min(1.2,(base/path)**1.6);
      if(random(c.i,c.j,time)<c.shaking*.55)c.damaged=true;
    }
  }
  // x、y 为菱形投影坐标。沿 i 或 j 走一步都恰好是 cellMeters，不使用相机倍率。
  const kmX=(cfg.cellMeters||1)/(20000*Math.SQRT2),kmY=2*kmX;
  const demoStorm={speed:20,peak:40,eye:20,wall:32,gale:200,angle:Math.PI+.38,offset:0};
  function stormAt(t,driver){
    if(driver?.frame)return driver.frame;
    const p=driver?.storm??demoStorm;
    const u=Math.cos(p.angle),v=Math.sin(p.angle),along=(t-12)*p.speed;
    // 自然轨迹以气候区为原点。手动试演为可重复的中心穿越。
    const x=u*along-v*p.offset-(driver?cfg.zoneX||0:0);
    const y=v*along+u*p.offset-(driver?cfg.zoneY||0:0);
    const [ox,oy]=cfg.observer??[560,380];
    const dx=x-(ox-560)*kmX,dy=y-(oy-380)*kmY;
    const distance=Math.hypot(dx,dy);
    const phase=t>24?'风势消退':p.eye&&distance<p.eye?'风眼过境':
      dx*u+dy*v<0?'风暴接近':'风暴远离';
    return {...p,x,y,distance,phase};
  }
  // 峰值风速与强风范围分开定义。外侧风速在强风半径处降至 15 m/s。
  function windMS(p,d){
    if(d<p.eye)return 4*d/p.eye;
    if(d<p.wall){
      const inner=p.eye?4:0;
      return inner+(p.peak-inner)*(d-p.eye)/(p.wall-p.eye);
    }
    if(p.gale===0)return p.peak*Math.exp(-(d-p.wall)/60);
    if(d<=p.gale)return p.peak*(15/p.peak)**((d-p.wall)/(p.gale-p.wall));
    return 15*Math.max(0,1-(d-p.gale)/(2*p.speed));
  }
  // 跨区轨迹直接给出相对本地中心的风场，不再次叠加气候区偏移。
  // 用逐段暴露时间累计风损。多场同时影响时取该格较强的风场。
  function linkedWind(samples){
    for(const c of cells){
      const x=(c.x-560)*kmX,y=(c.y-380)*kmY;
      let energy=0,wx=0,wy=0,load=0;
      for(const p of samples){
        const dx=x-p.x,dy=y-p.y,d=Math.sqrt(dx*dx+dy*dy);
        if(d>p.gale)continue;
        const v=Math.min(p.peak,windMS(p,d))*p.exposure/40;
        const r=v*p.weight/((d||1)*Math.sqrt(1.09));
        energy+=p.weight*v*v;
        load+=p.weight*Math.max(0,v-.36)**2;
        wx+=(dy-.3*dx)*r;wy+=(-dx-.3*dy)*r;
      }
      if(energy>c.wind*c.wind){
        c.wind=Math.sqrt(energy);c.wx=wx;c.wy=wy;
      }
      c.windLoad=Math.max(c.windLoad??0,load);
    }
  }
  function stormPhase(t,driver){
    if(cfg.cellMeters)return stormAt(t,driver).phase;
    // 无物理格距的旧合成测试使用其自定义单位。
    if(t>10)return '风势消退';
    if(!cfg.track || !cfg.observer)return '风雨影响';
    const [x,y,vx,vy,r]=cfg.track,[ox,oy]=cfg.observer;
    const dx=x+t*vx-ox,dy=(y+t*vy-oy)*cfg.aspect;
    if(Math.hypot(dx,dy)<=r*.52)return '风眼过境';
    return dx*vx+dy*vy*cfg.aspect<0?'风暴接近':'风暴远离';
  }
  function force(kind,t,time,driver){
    const intensity=driver?.strength??1, ignition=driver?.ignition??cfg.ignition;
    const track=driver?.track??cfg.track;
    let shock=0,surge=0;
    if(kind==='wave' && marine && (t===1 || !arrival.size))route();
    if(kind==='quake'||kind==='chain'){
      const lag=t-(kind==='chain'?3:1);
      const echoes=driver?.echoes??[[2,.55],[4,.29]];
      shock=lag===0?1:(echoes.find(pair=>pair[0]===lag)?.[1]??0);
      shock*=intensity;
      if(shock)quake(shock,time,driver?.fault,lag===0&&(!driver||shock>=.65),driver);
    }
    const [x,y,vx,vy,r]=track??[];
    const storm=kind==='typhoon'&&cfg.cellMeters&&t<=24?stormAt(t,driver):null;
    if(marine&&storm)surge=3.2*Math.max(0,1-storm.distance/(storm.gale||110))**1.2;
    else if(marine && kind==='typhoon' && t<=10)surge=3.2*Math.sin(Math.PI*t/11);
    for(const c of cells){
      if(!driver)c.wind=c.wave=c.wx=c.wy=c.runup=0;
      if(kind==='wave' && marine){c.runup=wave(c,t*5)*intensity;c.wave*=intensity}
      if(storm){
        const dx=(c.x-560)*kmX-storm.x,dy=(c.y-380)*kmY-storm.y,d=Math.hypot(dx,dy);
        const unit=1/((d||1)*Math.sqrt(1.09));
        c.wind=windMS(storm,d)*(storm.exposure??1)/40;
        c.wx=(dy-.3*dx)*unit*c.wind;c.wy=(-dx-.3*dy)*unit*c.wind;
      }else if(kind==='typhoon' && t<=10){
        const dx=c.x-x-t*vx,dy=(c.y-y-t*vy)*cfg.aspect,d=Math.hypot(dx,dy)||1;
        c.wind=intensity*Math.min(1,(12-t)/6)*Math.min(1,d/r)*Math.exp(-Math.max(0,d-r)/(2*r));
        c.wx=(dy-.3*dx)/d*c.wind;c.wy=(-dx-.3*dy)/d*c.wind;
      }
      if(c.bed)continue;
      if(kind==='fire'&&t===1&&c.fuel!==0&&!c.burnt&&!c.rock&&!(c.snow>.2)&&!wet(c)){
        const lit=cfg.cellMeters?radial(c,ignition[0],ignition[1])<=(driver?.ignitionM??Math.max(meters*.72,70)):distance(c,ignition)<ignition[2];
        if(lit)c.fire=4;
      }
      if(kind==='eruption'){
        const [u,v,radius]=cfg.vent,d=distance(c,cfg.vent)/radius;
        if(t===1 && d<2.1 && !c.rock){
          c.elevation+=Math.max(0,1-Math.abs(d-.48)/1.62)*8;
          if(d<.86)c.hot=24;
        }
        if(t<8 && c.x>u-radius && Math.abs(c.y-v+.16*(c.x-u))<t*radius*.42)c.ash=Math.min(.9,c.ash+.17);
      }
    }
    return {shock,surge};
  }
  // 以小时为单位推进火线与熔岩。格内剩余燃烧、冷却时间同时记录非整点抵达。
  function propagate(lava,age,wind){
    const field=lava?'hot':'fire',life=lava?24:4;
    const times=new Map(),exposure=new Map(),q=frontier();
    const [wx,wy]=wind??[1,0],speed=Math.hypot(wx,wy)||1;
    const blocked=c=>wet(c)||c.rock||(!lava&&(c.burnt||c.snow>.2||c.fuel===0));
    for(const c of cells)if(c[field]>0){
      if(blocked(c)){
        c[field]=0;
        if(lava)c.rock=true;
        continue;
      }
      const t=c[field]-life;
      q.push(c,t);times.set(c,t);
    }
    q.visit((c,t)=>{
      if(times.get(c)!==t||age>(lava?8:10))return;
      const downhill=lava?c.adjacent.filter(n=>!blocked(n)&&n.elevation<c.elevation)
        .sort((a,b)=>a.elevation-b.elevation).slice(0,age<4?2:1):c.adjacent;
      for(const n of downhill){
        if(blocked(n)||n[field]>0)continue;
        const slope=(n.elevation-c.elevation)/meters;
        // 风向、坡度、可燃物与路面阻力作用于米/小时，而非每格投一次骰子。
        const bias=((n.x-c.x)*wx+2*(n.y-c.y)*wy)/(20*Math.SQRT2*speed);
        const rate=lava?Math.min(180,28-270*slope):
          (62+42*bias)*(1+.45*(n.dry||0))*Math.exp(Math.max(-.6,Math.min(.6,2*slope)))*
          Math.max(.05,Math.min(1.25,n.fuel??1))*(n.road?.23:1)*(.82+.36*n.seed);
        if(!(rate>0))continue;
        const delay=meters/rate;
        if(delay>(lava?7:life))continue;
        const at=Math.max(0,t+delay);
        if(at>1||(times.get(n)??Infinity)<=at)continue;
        times.set(n,at);q.push(n,at);
      }
    });
    for(const [c,t] of times){
      c.damaged=true;
      exposure.set(c,Math.max(0,Math.min(1,t+life)-Math.max(0,t)));
      c[field]=Math.max(0,life+t-1);
      if(c[field]<1e-8){
        c[field]=0;
        if(lava){c.rock=true;c.elevation+=.38}
        else c.burnt=true;
      }
    }
    return exposure;
  }
  function spread(age,hour,wind=cfg.wind,hotAge=age){
    const heat=cells.some(c=>c.hot)?propagate(true,hotAge,wind):null;
    const flame=cells.some(c=>c.fire)?propagate(false,age,wind):null;
    return {heat,flame};
  }
  // 地形与锚点常驻，只有 reset 会恢复结构完整度。
  function reset(scenario=''){
    arrival.clear();
    for(const c of cells){
      const pool=scenario==='dry' && !c.bed?.035+c.seed*.03:0;
      Object.assign(c,{depth:c.bed?Math.max(0,-c.initial):pool,pool,silt:0,damaged:false,integrity:c.structure?100:0,
        elevation:c.initial,connected:c.bed,crack:false,shaking:0,arrivalS:0,ash:0,sand:0,dry:0,
        snow:scenario==='melt' && !c.bed?1:0,wind:0,wave:0,wx:0,wy:0,runup:0,lifted:false,
        fire:0,burnt:false,hot:0,rock:false,debris:0,moving:0,deposit:0});
    }
  }
  // 累计自然损耗以万分之一为单位，按差值结算，避免月月舍入把长寿结构压成几档。
  function wearUnits(c,months){
    return Math.min(10000,Math.floor(months*10000/c.lifeMonths));
  }
  function monthlyWear(c,month){
    return (wearUnits(c,month)-wearUnits(c,month-1))/100;
  }
  // 每小时的自然演变复用 12 个手动海啸步。最后一步才结算降水、燃烧与老化。
  function step(input,log=()=>{}){
    if(!marine||!input.natural?.events.some(e=>e.kind==='wave'))return advance(input,log);
    let peak=0,collapsed=0,result;
    for(let slice=1;slice<=12;slice++){
      result=advance({...input,tide:result?.tide??input.tide,slice},log);
      peak=Math.max(peak,result.wavePeak);collapsed+=result.collapsed;
    }
    return {...result,collapsed,wavePeak:peak};
  }
  function advance({scenario='',age=0,hour,weather=0,tide=0,natural,slice=0,tideHour},log){
    const substep=!!slice||scenario==='wave'&&marine;
    const hourly=!substep||(slice?slice===12:(age+1)%12===0);
    const dt=substep?1/12:1;
    let wavePeak=0;
    if((!marine && (scenario==='wave'||scenario==='shore')) ||
       (scenario==='surge' && !marine && !(cfg.river && sea.size))){
      scenario='';weather=age=0;
    }
    let shock=0,wetCount=0,linkedWindActive=false;
    if(hourly)for(const c of cells)if(c.slideHit)c.slideHit=false;
    function beginSlide(origin=cfg.slide){
      for(const c of cells){
        if(!c.bed && (cfg.cellMeters?radial(c,origin[0],origin[1])<=Math.max(meters*.72,55):distance(c,origin)<origin[2])){
          c.slideHit=true;c.moving=1.2+c.seed;
          c.elevation-=.55;
          c.damaged=true;
        }
      }
      log('坡体脱落，碎屑开始下移。');
    }
    function transport(){
      for(const c of cells)c.incoming=0;
      for(const c of cells){
        if(c.moving<=0)continue;
        c.slideHit=true;
        const low=c.adjacent.filter(n=>n.elevation<c.elevation);
        const out=low.length && c.moving>.09?c.moving*Math.exp(-meters/100):0;
        for(const n of low)n.incoming+=out/low.length;
        const deposit=c.moving-out;
        c.debris+=deposit;
        c.deposit=deposit;
        c.damaged=true;
      }
      for(const c of cells){
        c.moving=c.incoming;
        c.elevation+=c.deposit*.48;
        c.deposit=0;
      }
    }
    function forcing(){
      let surge=weather===2?(cfg.river?5.2:marine?2.65:0):0;
      shock=0;
      if(!scenario){
        for(const c of cells)c.wind=c.wave=c.wx=c.wy=c.runup=0;
        return surge;
      }
      age++;
      weather=0;surge=0;
      const t=age;
      const event=force(scenario,t,hour);
      shock=event.shock;surge=event.surge;
      if(shock)log(shock===1?'主震沿断层扩展，地表开裂。':'余震再次扰动破损遗迹。');
      if(scenario==='typhoon' && t<=(cfg.cellMeters?24:10)){
        weather=2;
        if(stormPhase(t)==='风眼过境' && (t===1 || stormPhase(t-1)!=='风眼过境'))log('风眼经过观察点。');
      }
      if(scenario==='surge' && t<=5){weather=2;surge=cfg.river?5.2:2.65}

      if(scenario==='storm' && t<=6){weather=2;surge=0}
      if(scenario==='rain' && t<=4 || scenario==='chain' && t<=5){weather=1;surge=0}
      if(scenario==='quake' || scenario==='chain'){
        const lag=t-(scenario==='chain'?3:1);

        if(lag===2)beginSlide();
      }
      if(scenario==='slide' && t===1)beginSlide();

      for(const c of cells){
        if(c.bed)continue;
        if(scenario==='snow' && t<=7)c.snow=Math.min(1,c.snow+.14+c.seed*.04);
        if(scenario==='melt'){
          const thaw=Math.min(c.snow,.12+.15/(1+Math.max(0,c.elevation)));
          c.snow-=thaw;c.pool+=thaw*.065;
        }
        if(scenario==='dry')c.dry=Math.min(1,t/8);
        if(scenario==='dust'&&t<=7&&(c.x-560)*kmX<=12*(t-.5)+cfg.dust[0]*kmX)c.sand=Math.min(.95,c.sand+.28);
        if(scenario==='tectonic' && t<=6 && c.x+cfg.uplift[0]*c.y>cfg.uplift[1]){
          c.elevation+=.88;c.lifted=true;
        }
        if(scenario==='shore' && t<=8 && cfg.coastal(c)){
          c.elevation-=.58*Math.max(0,1-Math.abs(c.x-cfg.shore[0])/cfg.shore[1]);
        }
        if(scenario==='ash'&&t<=7&&(c.x-560)*kmX<=18*(t-.5)+cfg.ash[0]*kmX)c.ash=Math.min(1,c.ash+.26);
      }
      return surge;
    }
    // 自然驱动可并发。各项分别计时，事件最终共用同一次水文、结构和传播结算。
    function driven(){
      for(const c of cells)c.wind=c.wave=c.wx=c.wy=c.runup=0;
      for(const e of natural.events){
        if(!hourly&&e.kind!=='wave')continue;
        if(e.samples){
          if(!linkedWindActive)for(const c of cells)c.windLoad=0;
          linkedWindActive=true;
          linkedWind(e.samples);
          continue;
        }
        const t=e.kind==='wave'?(hour-e.start)*12+slice-(e.delaySlices??0):hour-e.start+1;
        if(t<1||e.kind==='wave'&&t>24)continue;
        if(e.kind==='slide'){
          if(t===1)beginSlide(e.origin);
        }else if(e.kind==='ash'||e.kind==='dust'){
          if(t===1)for(const c of cells)if(!c.bed){
            if(e.kind==='ash')c.ash=Math.min(1,c.ash+e.strength*(.4+.6*c.seed));
            else c.sand=Math.min(1,c.sand+e.strength*(.4+.6*c.seed));
          }
        }else{
          const result=force(e.kind==='cyclone'?'typhoon':e.kind,t,hour,e);
          shock=Math.max(shock,result.shock);
        }
      }
      return marine||cfg.river&&sea.size?natural.surge:0;
    }
    const level=natural?driven():forcing();
    // hour 为当前小时的结束时刻。潮位按本次五分钟切片的实际时刻采样。
    tideHour??=substep?hour-1+(slice||((age-1)%12+1))/12:hour;
    const target=level+(marine?.18*Math.sin(tideHour*Math.PI/6):0);
    if(hourly&&cells.some(c=>c.moving>0)){
      // 一小时内完成短程下滑，沉积衰减长度约 100 米。
      for(let i=0;i<Math.ceil(380/meters)&&cells.some(c=>c.moving>0);i++)transport();
    }
    tide=sea.size?tide+(target-tide)*(1-.55**dt):0;
    const queue=[];
    let runoff=false;
    for(const c of cells){
      c.connected=c.bed;
      if(c.bed && sea.has(c)) queue.push(c);
      if(c.wave>wavePeak)wavePeak=c.wave;
      if(c.bed||!hourly)continue;
      // 演示强度使用毫米/小时，格内水深和高程使用米。台风雨带随当地风场变化。
      const rainMm=natural?natural.rainMm:!weather?0:weather===1?4:scenario==='storm'?36:
        scenario==='typhoon'?1+22*c.wind**2:18;
      const soak=c.infiltration??(cfg.infiltrationMm??(c.road||c.structure?1:6))/1000;
      const drain=(cfg.drainMm??(c.road||c.structure?4:0))/1000;
      const drying=scenario==='dry'?.007:weather?0:.002;
      // 有效雨量中一部分先在地表流动；积水可以继续下渗，不按雨强直接归零。
      const rain=rainMm/1000;
      // 开放地区未指定入渗模型时，按透水地表和硬化地面分别估算深层渗漏。
      const seep=cfg.percolation??(cfg.openBoundary && c.infiltration==null?((c.road||c.structure) ? .05 : .15):0);
      const loss=Math.min(c.pool+rain*.85,soak+drain+drying+c.pool*seep);
      c.pool=Math.max(0,c.pool+rain-loss);
      if(c.pool>0)runoff=true;
    }
    for(const c of queue){
      for(const next of c.adjacent){
        if(!next.connected && next.elevation<tide+next.runup){
          next.connected=true;
          queue.push(next);
        }
      }
    }
    for(const c of cells){
      if(c.connected){
        c.pool=0;
        if(!c.bed && c.wave>.42 && c.runup>c.elevation+1){
          if(c.seed<c.wave*.8)c.damaged=true;
          c.debris=Math.max(c.debris,c.seed>.84?.22:0);
        }
      }
    }
    // 每轮同步结算，按地表水面高差分配，坡面可跨多格，降水与入渗只计一次。
    if(runoff)for(let pass=0;pass<(cfg.flowSteps??1);pass++){
      for(const c of cells)c.delta=0;
      for(const c of cells){
        // 以自由水面计算通量。低洼格蓄满后允许越过低脊，河道作开边界。
        if(c.pool<=0)continue;
        const level=c.elevation+c.pool;
        const rate=1/Math.max(4,c.adjacent.length);
        // 裁切边缘为自由出流口。缺邻方向各占一份通量，平坦出口也能排空。
        if(cfg.openBoundary && c.adjacent.length<4)
          c.delta-=rate*(4-c.adjacent.length)*c.pool;
        for(const n of c.adjacent){
          const other=n.connected?(n.bed&&!sea.has(n)?0:tide+n.runup):n.elevation+n.pool;
          if(other>=level)continue;
          const out=rate*Math.min(c.pool,level-other);
          c.delta-=out;
          if(!n.connected)n.delta+=out;
        }
      }
      for(const c of cells)c.pool=Math.max(0,c.pool+c.delta);
    }
    wetCount=0;
    for(const c of cells){
      const before=c.depth;
      const surface=c.bed&&!sea.has(c)?0:tide+c.runup;
      c.depth=c.connected?Math.max(0,surface-c.elevation):c.pool;
      if(c.bed) continue;
      if(c.depth>.12) wetCount++;
      if(c.name && (before>.35)!==(c.depth>.35))
        log(c.name+(c.depth>.35?'被淹，回收难度上升。':'积水回落。'));
      if(c.depth>.5) c.silt=1;
      else c.silt=Math.max(0,c.silt-.02*dt);
      const exposure=(natural||scenario==='typhoon')?c.wind*.21:weather===2?.028:0;
      if(hourly&&random(c.i,c.j,hour)<exposure)c.damaged=true;
    }

    const {flame,heat}=hourly?spread(natural?natural.spreadAge:age,hour,natural?.wind,
      natural?natural.lavaAge:age):{};
    let collapsed=0;
    for(const c of cells){
      if(!c.structure || !c.integrity)continue;
      // 每月结算风化，灾害按实际暴露逐时叠加。使用万分比避免小损伤被抹去。
      const m=materials[c.fabric];
      // 架空结构从桥面计算受淹深度，水路仍按原海床连通。
      const floodDepth=c.deckElevation==null?c.depth:Math.max(0,c.elevation+c.depth-c.deckElevation);
      const impact=(shock && c.shaking?(c.crack?12*shock:4*c.shaking):0)*m.quake
        + (heat?.get(c)??0)*7*m.heat+(flame?.get(c)??0)*m.fire+(hourly&&c.slideHit?3*m.slide:0)
        + Math.max(0,floodDepth-1.1)*(.004*dt*m.flood+(substep?.68:1.8)*c.wave*m.wave)
        + (linkedWindActive?c.windLoad:Math.max(0,c.wind-.36)**2)*.24*m.wind;
      const wear=hourly&&!natural && hour>0 && hour%720===0?monthlyWear(c,hour/720):0;
      const loss=Math.round((impact*(c.fragility??1)+wear)*100);
      if(!loss)continue;
      c.integrity=Math.max(0,Math.round(c.integrity*100)-loss)/100;
      if(c.integrity<75)c.damaged=true;
      if(!c.integrity){
        collapsed++;
        if(c.name)log(c.name+'坍塌，仅余瓦砾。');
      }
    }

    return {scenario,hour,weather,age,tide,shock,wetCount,collapsed,wavePeak};
  }
  // 海啸途中读档需要同一张抵达时间表，地形可能在入浪后继续变化。
  function waveState(saved){
    if(saved){
      arrival.clear();
      for(const [i,d] of saved)arrival.set(cells[i],d);
    }
    return cells.flatMap((c,i)=>arrival.has(c)?[[i,arrival.get(c)]]:[]);
  }
  // 平静期只访问低岸。按当前水位从常水格重新连通，退潮时不能把旧水深冻结到下次下雨。
  const shore=marine?cells.filter(c=>!c.bed&&c.adjacent.some(n=>sea.has(n))):[];
  let intertidal=[];
  function refreshShore(){
    intertidal=marine?cells.filter(c=>!c.bed&&c.elevation<.21):[];
  }
  function quietTide(tide,display=false){
    if(display)for(const c of sea)c.depth=Math.max(0,tide-c.elevation);
    if(!intertidal.length)return 0;
    for(const c of intertidal){c.connected=false;c.depth=c.pool}
    const queue=[];
    function enter(c){
      if(!c.connected&&!c.bed&&c.elevation<tide){
        c.connected=true;c.depth=tide-c.elevation;c.pool=0;
        queue.push(c);
      }
    }
    for(const c of shore)enter(c);
    for(const c of queue)for(const n of c.adjacent)enter(n);
    let count=0;
    for(const c of queue)if(c.depth>.12)count++;
    return count;
  }
  return {force,spread,reset,step,monthlyWear,wearUnits,stormPhase,stormAt,windMS,travelSeconds:c=>arrival.get(c),materials,marine,waveState,quietTide,refreshShore};
}
