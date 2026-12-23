import {render,hide} from './render.js?v=cool11'
import {installMap,region} from './map.js?v=atlas2'
const $=id=>document.getElementById(id)
const actions={scan:'勘探',mine:'开采',rare:'采稀矿',salvage:'回收遗迹',quake:'地震',slide:'滑坡',eruption:'岩浆喷发',sink:'沉降',storm:'强降雨',typhoon:'台风',fire:'山火'}
const effects={...actions,ash:'火山灰',aftershock:'余震',tectonic:'地壳位移',debris:'下游堆积',shore:'海陆转换',heavy_rain:'持续暴雨',wave:'海浪'}
const sample={quake:{quake:1},eruption:{eruption:1,lava:.95,ash:.84},sink:{tectonic:-120},slide:{slide:.85},storm:{storm:1},typhoon:{typhoon:1},fire:{fire:1}}
const api='https://149.118.130.74:25566'
let secret,tick,tile,row,prior,key,busy=false,pending=null,around=[],locked=false
const cache=new Map(), local=new Set(['scan','rare','salvage','mine','slide','eruption'])
let selected,selectedKey,player=false,siteIndex=0,oreIndex=0
const tasks=['scan','mine','rare','salvage']
const names={village:'废弃村落',port:'旧港口',factory:'废弃工厂',station:'观测站'}
const visible=(k,r)=>region(k).filter(p=>!player||r.visible.includes(p.id))
const startKey='cube1:3:7:79:65'
$('explore').onclick=()=>{
 if(busy||pending||!secret){info('请先连接并取消待提交操作');return}
 player=true;cache.clear();selectedKey=null;open(startKey)
}
$('unlock').onclick=()=>{
 if(busy||pending||locked||!player||!$('direction').value)return
 pending={key,tick,kind:'unlock',unlock:$('direction').value}
 display();block(false)
}
$('ruins').onclick=()=>{
 if(!row?.sites.length)return
 if(busy||pending||locked)return
 pick(row.sites[siteIndex++%row.sites.length].point,true)
 $('land').dispatchEvent(new Event('sitezoom'))
}
function rich(){
 return row.stock.matter.map((v,i)=>[i,(v||0)+(row.stock.rare[i]||0)*3]).filter(([i,n])=>n&&row.levels[i]).sort((a,b)=>b[1]-a[1])
}
$('rich').onclick=()=>{const list=rich();if(list.length)pick(list[oreIndex++%list.length][0],true)}

function point(){
 if(pending?.key===key&&pending.point!=null)return pending.point
 return selectedKey===key?selected:row.source
}
const label=i=>String.fromCharCode(65+i%16)+(1+(i>>4))
function slopes(){
 const h=row.levels
 return [...row.routes].sort(([a,b],[c,d])=>h[c]-h[d]-h[a]+h[b])
}
function pick(i,focus=false){
 if(busy||locked||!row)return
 if(pending){info('请先取消预演或提交，再选点');return}
 selected=i;selectedKey=key
 display();block(false)
 if(focus)$('source').click()
 info(!row.levels[i]?'该流动单元为水域，请选择陆地':'已选 '+label(i)+' · 勘探和开采作用于本格')
}
$('land').addEventListener('pick',e=>pick(e.detail))
$('down').onclick=()=>{
 const pairs=slopes()
 const pair=pairs.find(([a,b])=>row.stock.matter[b]>0&&row.levels[a]-row.levels[b]>=25)||pairs[0]
 if(pair)pick(pair[1],true)
}
$('up').onclick=()=>{
 const pair=slopes().find(([a,b])=>b===point())
 if(pair){
  pick(pair[0],true)
  const drop=row.levels[pair[0]]-row.levels[pair[1]]
  info('上游 '+label(pair[0])+' → '+label(pair[1])+' · 落差 '+drop+' m'+(drop<25?' · 不足以触发下坡滑移':' · 实际流向以结算为准'))
 }
}
const pct=v=>(v*100).toFixed(1)+'%'
const info=m=>$('notice').textContent=m
function clock(n){
 tick=n
 $('tick').textContent='T'+n+' · 第 '+(Math.floor(n/12)+1)+' 天 '+String((n%12)*2).padStart(2,'0')+':00'
}
async function call(path,body){
 if(player)path+=(path.includes('?')?'&':'?')+'view=player'
 const headers={Authorization:'Bearer '+secret}
 if(body)headers['Content-Type']='application/json'
 const cancel=new AbortController(),timer=setTimeout(()=>cancel.abort(),45000)
 try{
  const r=await fetch(api+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
   credentials:'omit',cache:'no-store',redirect:'error',signal:cancel.signal})
  if(!r.ok)throw Error(({401:'口令无效',409:'当前刻已变更，请重新同步',400:'指令或地块无效'})[r.status]||'Paser 返回 '+r.status)
  return await r.arrayBuffer()
 }catch(err){
  if(err.name==='AbortError'||err instanceof TypeError)throw Error('无法连接 Paser，请检查网络后重试')
  throw err
 }finally{clearTimeout(timer)}
}
const parse=b=>JSON.parse(new TextDecoder().decode(b))
function block(yes){
 busy=yes
 $('explore').disabled=yes
 $('unlock').disabled=yes||locked||!!pending||!$('direction').value
 $('up').disabled=$('down').disabled=true
 for(const b of document.querySelectorAll('#tools button,#step,#cancel,#back,#refresh,#logout,#link button'))b.disabled=yes
 if(!yes&&row){
  $('step').disabled=locked
  $('cancel').disabled=locked||!pending
  for(const el of $('tools').children)el.disabled=locked||!row.allowed.includes(el.dataset.kind)||(local.has(el.dataset.kind)&&!row.levels[point()])
  for(const el of $('tools').children)el.hidden=player&&!tasks.includes(el.dataset.kind)
  $('down').disabled=locked||!!pending||!row.routes.length
  $('up').disabled=locked||!!pending||!row.routes.some(([,b])=>b===point())
 }
}
async function connect(code){
 if(busy)return
 block(true)
 try{
  secret=code.trim()
  if(!/^[A-Za-z0-9_-]{43}$/.test(secret))throw Error('请输入 43 位调试口令')
  info('连接 Paser…')
  const s=parse(await call('/status'))
  if(s.world!=='manual-debug')throw Error('调试世界不匹配')
  clock(s.tick)
  sessionStorage.setItem('op.debug.v1',code.trim())
  $('link').hidden=true;$('pass').value='';$('logout').hidden=false
  info('已连接 · 点选地形或金色样区')
 }catch(e){info(e.message);secret=null;sessionStorage.removeItem('op.debug.v1')}
 finally{block(false)}
}
$('link').onsubmit=e=>{e.preventDefault();connect($('pass').value)}
$('logout').onclick=()=>{sessionStorage.removeItem('op.debug.v1');location.reload()}
function preview(kind){
 const f={...row,preview:true,events:{...row.events,...sample[kind]}}
 if(kind==='sink')f.delta-=120
 if(kind==='fire')f.cover*=.76
 return f
}
function display(fit=false){
 if(fit){siteIndex=0;oreIndex=0}
 $('frontier').hidden=!player
 if(player){
  const dir=$('direction')
  dir.replaceChildren()
  for(const p of region(key)){
   if(Math.abs(p.i)+Math.abs(p.j)!==1||row.visible.includes(p.id))continue
   dir.add(new Option(p.i>0?'右下':p.i<0?'左上':p.j>0?'左下':'右上',p.id))
  }
  $('known').textContent='探索模式 · 周围已知 '+row.visible.length+' 块'
  dir.hidden=$('unlock').hidden=!dir.length
  if(pending?.unlock)dir.value=pending.unlock
  dir.disabled=!!pending
 }
 const choice=pending?.key===key?pending.kind:null
 const f=choice?preview(choice):row
 render(tile,{...f,source:point()},choice?row:prior,fit,around)
 $('location').textContent=key+'　'+tile.site.lat.toFixed(2)+'°, '+tile.site.lon.toFixed(2)+'°'
 $('land').setAttribute('aria-label',key)
 document.querySelector('aside strong').textContent='植被 '+pct(row.cover)+'　积雪 '+pct(row.snow)
 $('soil').textContent='地表水 '+pct(row.water)+'　湿度 '+pct(row.moisture)
 $('air').textContent=row.temp.toFixed(1)+' °C　降水 '+pct(row.precip)
 $('health').textContent='损伤 '+pct(row.damage)+'　位移 '+row.delta.toFixed(1)+' m'
 const sums=[0,0,0,0,0]
 for(const [, ...values] of row.deposits)values.forEach((v,i)=>sums[i]+=v)
 $('flow').innerHTML='<span style="color:#6fe2ff">积水 '+sums[0]+'</span>　<span style="color:#ff965c">熔岩 '+sums[1]+'</span>　凝岩 '+sums[2]+'<br>碎屑 '+sums[3]+'　坑深 '+sums[4]+'　已采 '+row.mined
 const ends=Object.values(row.coolUntil||{})
 if(ends.length){
  const lo=2*(Math.min(...ends)-row.tick),hi=2*(Math.max(...ends)-row.tick)
  $('flow').append(document.createElement('br'),'预计凝固还需 '+lo+(hi>lo?'–'+hi:'')+' 小时')
 }
 const i=point(),d=row.deposits.find(r=>r[0]===i)||[i,0,0,0,0,0]
 const next=row.routes.find(([a])=>a===i)?.[1]
 $('point').textContent=i==null?'无陆地':label(i)+' · '+(row.levels[i]?'谷底 '+row.levels[i]+' m':'水域')+(next==null?'':' → '+label(next))
 $('cell').textContent='本格  水 '+d[1]+' · 熔岩 '+d[2]+' · 岩 '+d[3]+' · 碎屑 '+d[4]+' · 坑深 '+d[5]
 $('flow').prepend('全区  ')
 $('source').disabled=i==null
 const site=row.sites.find(v=>v.point===i)
 $('ruins').hidden=!row.sites.length
 $('rich').disabled=!rich().length
 $('ore').textContent=i==null?'':'本格 · 普通 '+(row.stock.matter[i]??'未知')+'　稀有 '+(row.stock.rare[i]??'未知')
 $('site').textContent=site?names[site.kind]+' · '+site.span_m+' m · '+(site.remaining?'可回收 '+site.remaining:'已回收'):''
 $('bag').textContent=(player?'探索背包':'本区所得')+' · 普 '+row.bag.matter+'　稀 '+row.bag.rare+'　回收 '+row.bag.salvage
 const e=row.events
 $('yield').textContent=e._status==null?'':['取得 '+e._count+' · 成本 '+e._cost.toFixed(1),'未探明，可重试','无可采库存','预算不足','岩浆未冷却','地表已淹没','此处无遗迹','该遗迹已回收','积水、碎屑或熔岩阻挡','已探明矿脉'][e._status]
 if(e._point!=null)$('yield').prepend('本刻 '+label(e._point)+' · ')
 const ongoing=Object.entries(row.active).map(([k,left])=>tasks.includes(k)?actions[k]+'已结算':actions[k]+'进行中（含本刻还剩 '+left+' 刻）')
 const events=Object.keys(row.events).filter(k=>effects[k]&&!row.active[k]).map(k=>effects[k])
 $('phase').textContent=[choice?(actions[choice]||'探索邻区')+'预演中 · 待提交 T'+(tick+1):'',...ongoing,...events].filter(Boolean).join(' · ')||'当前区块无灾害'
 for(const b of $('tools').children)b.setAttribute('aria-pressed',String(choice===b.dataset.kind))
 $('step').textContent=pending?'提交'+(actions[pending.kind]||'探索邻区')+(pending.point==null?'':' '+label(pending.point))+'并推进 →':'下一刻　+2h →'
 if(pending)info('待提交 · '+pending.key+' · '+(actions[pending.kind]||'探索邻区')+'（数值仍为当前刻）')
}
for(const [kind,title] of Object.entries(actions)){
 const b=document.createElement('button')
 b.dataset.kind=kind;b.textContent=title
 b.onclick=()=>{
  if(pending&&pending.key!==key){info('另一区块有预演，请先取消或返回原区块提交');return}
  pending={key,kind,tick,point:local.has(kind)?point():null};display();block(false)
 }
 $('tools').append(b)
}
$('cancel').onclick=()=>{pending=null;display();block(false);info('预演已取消，世界未改变')}
$('back').onclick=()=>{
 if(player&&pending){info('请先取消预演');return}
 if(player){player=false;cache.clear();selectedKey=null}
 $('scene').hidden=true;$('worldnav').hidden=false;$('atlas').hidden=false;hide()
 info(pending?'待提交 · '+pending.key+' · '+(actions[pending.kind]||'探索邻区'):'点选地图打开区块')
}
let nextRead=0
async function read(k){
  // Allow for preflight plus GET within the public TLS connection budget.
  const now=performance.now()
  nextRead=Math.max(now-1080,nextRead)+270
  const slot=Math.max(now,nextRead)
  await new Promise(r=>setTimeout(r,slot-performance.now()))
  const time=performance.now()
  let entry=cache.get(k)
  const bytes=await call((entry?'/state':'/tile')+'?key='+encodeURIComponent(k))
  const end=performance.now()
  let f
  if(!entry){
   const raw=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
   const N=129*129,doc=parse(raw.subarray(3*N))
   if(doc.format!==1||doc.site.key!==k)throw Error('地块编号不匹配')
   const rawH=new Int16Array(N)
   for(let i=0;i<N;i++)rawH[i]=raw[i]|raw[i+N]<<8
   entry={site:doc.site,rawH,rawM:raw.slice(2*N,3*N),min:Math.min(...rawH),max:Math.max(...rawH)}
   f=doc.frames[0]
  }else f=parse(bytes)
  cache.delete(k);cache.set(k,entry)
  if(cache.size>9)cache.delete(cache.keys().next().value)

  const prior=entry.last?.tick===f.tick-1?entry.last:null
  entry.last=f
  return {tile:entry,state:f,prior,bytes:bytes.byteLength,decode:performance.now()-end}
}
async function neighbors(k,center,reuse=new Map()){
 const plan=visible(k,center).slice(1)
 const parts=await Promise.allSettled(plan.map(async p=>({...p,...(reuse.get(p.id)??await read(p.id))})))
 around=parts.filter(r=>r.status==='fulfilled'&&r.value.state.tick===center.tick).map(r=>r.value)
 while(cache.size>9)cache.delete(cache.keys().next().value)
 if(around.length!==plan.length)info('部分邻块未同步，已隐藏 · 可重新同步')
 else info(player?'探索模式 · 仅加载已知地块':around.length===8?'九块已同步 · 金线内可预演':'立方体角点 · 八块已同步')
}
function measure(time,bytes,decode){
 tile.kib=((bytes+around.reduce((a,b)=>a+b.bytes,0))/1024).toFixed(1)
 tile.net=Math.round(performance.now()-time)
 tile.decode=decode+around.reduce((a,b)=>a+b.decode,0)
}
async function open(k){
 if(busy)return
 if(!secret){info('请先连接 Paser');$('pass').focus();return}
 block(true);info('正在读取 '+k+'…')
 const time=performance.now()
 try{
  const center=await read(k),f=center.state
  if(pending&&pending.tick!==f.tick)pending=null
  const changed=tile!==center.tile||$('scene').hidden
  prior=center.prior;tile=center.tile;row=f;key=k;clock(f.tick);locked=false
  around=[];measure(time,center.bytes,center.decode)
  $('atlas').hidden=true;$('worldnav').hidden=true;$('scene').hidden=false
  info('中心已就绪 · 正在读取邻块…')
  if(changed)display(true)
  await neighbors(k,f)
  measure(time,center.bytes,center.decode)
  display()
 }catch(e){if($('scene').hidden){player=false;cache.clear()}info(e.message)}
 finally{block(false)}
}
$('refresh').onclick=()=>open(key)
$('step').onclick=async()=>{
 if(busy||locked||!row)return
 if(pending&&pending.key!==key){info('请返回预演区块提交，或取消预演');return}
 const req={key,tick,kind:pending?.kind||null}
 if(pending?.unlock){req.kind=null;req.unlock=pending.unlock}
 if(pending?.point!=null)req.point=pending.point
 block(true);info('Paser 正在结算全球 T'+(tick+1)+'，请稍候…')
 const start=performance.now()
 try{
  const bytes=await call('/step',req)
  const r=parse(bytes)
  if(r.tick!==req.tick+1)throw Error('时刻不一致')
  prior=row;row=r;tile.last=row;pending=null;clock(r.tick)
  await neighbors(key,r)
  measure(start,bytes.byteLength,0)
  display();info('已保存 T'+tick+' · '+(around.length+1)+' 块 · '+tile.net+' ms')
 }catch(e){locked=true;info(e.message+'。请点「重新同步」确认结果，未自动重试。')}
 finally{block(false)}
}
$('land').addEventListener('recenter',async({detail:id})=>{
 if(busy||!row)return
 if(locked){info('请先重新同步');return}
 if(pending){info('请先取消预演或提交，再切换中心');return}
 const current=[{tile,state:row,prior},...around]
 const reuse=new Map()
 for(const p of current){
  if(p.state.tick===tick)reuse.set(p.tile.site.key,{tile:p.tile,state:p.state,prior:p.prior,bytes:0,decode:0})
 }
 const target=reuse.get(id)
 if(!target)return
 block(true)
 const start=performance.now()
 try{
  const plan=visible(id,target.state)
  const unseen=plan.filter(p=>!reuse.has(p.id))
  info('正在补齐 '+unseen.length+' 个邻块…')
  // Pin the intersection before incoming tiles displace the previous outer edge.
  cache.clear()
  for(const p of plan)if(reuse.has(p.id))cache.set(p.id,reuse.get(p.id).tile)
  await neighbors(id,target.state,reuse)
  key=id;tile=target.tile;row=target.state;prior=target.prior
  measure(start,0,0)
  display(true)
  if(around.length===plan.length-1)info('复用 '+(plan.length-unseen.length)+' 块 · 新载 '+unseen.length+' 块')
 }catch(e){info(e.message)}
 finally{block(false)}
})
installMap(open)
const saved=sessionStorage.getItem('op.debug.v1')
if(saved)connect(saved)
