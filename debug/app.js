import {render,hide} from './render.js?v=debug1'
import {installMap} from './map.js?v=debug1'
const $=id=>document.getElementById(id)
const actions={quake:'地震',slide:'滑坡',eruption:'火山喷发',sink:'沉降',storm:'强降水',typhoon:'台风',fire:'山火'}
const effects={...actions,ash:'火山灰',aftershock:'余震',tectonic:'地壳位移',debris:'下游堆积',shore:'海陆转换',heavy_rain:'持续暴雨',wave:'海浪'}
const sample={quake:{quake:1},eruption:{eruption:1,lava:.95,ash:.84},sink:{tectonic:-120},slide:{slide:.85},storm:{storm:1},typhoon:{typhoon:1},fire:{fire:1}}
const ADDRESS='http://127.0.0.1:25566'
let api,secret,tick,tile,row,prior,key,busy=false,pending=null,selected=null,locked=false
const cache=new Map()
const pct=v=>(v*100).toFixed(1)+'%'
const info=m=>$('notice').textContent=m
function clock(n){
 tick=n
 $('tick').textContent='T'+n+' · 第 '+(Math.floor(n/12)+1)+' 天 '+String((n%12)*2).padStart(2,'0')+':00'
}
async function call(path,body){
 const headers={Authorization:'Bearer '+secret}
 if(body)headers['Content-Type']='application/json'
 const cancel=new AbortController(),timer=setTimeout(()=>cancel.abort(),45000)
 try{
  const r=await fetch(api+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
   credentials:'omit',cache:'no-store',redirect:'error',signal:cancel.signal})
  if(!r.ok)throw Error(({401:'口令无效',409:'当前刻已变更，请重新同步',400:'指令或地块无效'})[r.status]||'Paser 返回 '+r.status)
  return await r.arrayBuffer()
 }catch(err){
  if(err.name==='AbortError'||err instanceof TypeError)throw Error('连接失败，请检查本地转发或 HTTPS 证书')
  throw err
 }finally{clearTimeout(timer)}
}
const parse=b=>JSON.parse(new TextDecoder().decode(b))
function block(yes){
 busy=yes
 for(const b of document.querySelectorAll('#tools button,#step,#cancel,#back,#refresh,#logout,#link button'))b.disabled=yes
 if(!yes&&row){
  $('step').disabled=locked
  $('cancel').disabled=locked||!pending
  for(const el of $('tools').children)el.disabled=locked||!row.allowed.includes(el.dataset.kind)
 }
}
async function connect(code){
 if(busy)return
 block(true)
 try{
  const parts=code.trim().split(/\s+/)
  secret=parts.pop()
  api=parts[0]||ADDRESS
  if(!/^[A-Za-z0-9_-]{43}$/.test(secret)||!(api===ADDRESS||/^https:\/\/[a-z0-9.-]+:25566$/i.test(api)))throw Error('格式为连接地址、空格、口令')
  info('连接 Paser…')
  const s=parse(await call('/status'))
  if(s.world!=='manual-debug')throw Error('调试世界不匹配')
  clock(s.tick)
  sessionStorage.setItem('op.debug.v1',code.trim())
  $('link').hidden=true;$('pass').value='';$('logout').hidden=false
  info('已连接 · 请选择一个灰色地块')
 }catch(e){info(e.message);secret=null;sessionStorage.removeItem('op.debug.v1')}
 finally{block(false)}
}
$('link').onsubmit=e=>{e.preventDefault();connect($('pass').value)}
$('logout').onclick=()=>{sessionStorage.removeItem('op.debug.v1');location.reload()}
function preview(kind){
 const f={...row,events:{...row.events,...sample[kind]}}
 if(kind==='sink')f.delta-=120
 if(kind==='eruption')f.delta+=38
 if(kind==='fire')f.cover*=.76
 return f
}
function display(fit=false){
 const choice=pending?.key===key?pending.kind:null
 const f=choice?preview(choice):row
 render(tile,f,choice?row:prior,fit)
 $('location').textContent=key+'　'+tile.site.lat.toFixed(2)+'°, '+tile.site.lon.toFixed(2)+'°'
 $('land').setAttribute('aria-label',key)
 document.querySelector('aside strong').textContent='植被 '+pct(row.cover)+'　积雪 '+pct(row.snow)
 $('soil').textContent='地表水 '+pct(row.water)+'　湿度 '+pct(row.moisture)
 $('air').textContent=row.temp.toFixed(1)+' °C　降水 '+pct(row.precip)
 $('health').textContent='损伤 '+pct(row.damage)+'　位移 '+row.delta.toFixed(1)+' m'
 const ongoing=Object.entries(row.active).map(([k,left])=>actions[k]+'进行中（含本刻还剩 '+left+' 刻）')
 const events=Object.keys(row.events).filter(k=>effects[k]&&!row.active[k]).map(k=>effects[k])
 $('phase').textContent=[choice?actions[choice]+'预演中 · 待提交 T'+(tick+1):'',...ongoing,...events].filter(Boolean).join(' · ')||'当前区块无灾害'
 for(const b of $('tools').children)b.setAttribute('aria-pressed',String(choice===b.dataset.kind))
 $('step').textContent=pending?'提交'+actions[pending.kind]+'并推进 →':'下一刻　+2h →'
 if(pending)info('待提交 · '+pending.key+' · '+actions[pending.kind]+'（数值仍为当前刻）')
}
for(const [kind,title] of Object.entries(actions)){
 const b=document.createElement('button')
 b.dataset.kind=kind;b.textContent=title
 b.onclick=()=>{
  if(pending&&pending.key!==key){info('另一区块有预演，请先取消或返回原区块提交');return}
  pending={key,kind,tick};display();block(false)
 }
 $('tools').append(b)
}
$('cancel').onclick=()=>{pending=null;display();block(false);info('预演已取消，世界未改变')}
$('back').onclick=()=>{
 $('scene').hidden=true;$('worldnav').hidden=false;$('atlas').hidden=false;hide()
 info(pending?'待提交 · '+pending.key+' · '+actions[pending.kind]:'点选灰格打开区块')
}
async function open(k){
 if(busy)return
 if(!secret){info('请先连接 Paser');$('pass').focus();return}
 block(true);info('正在读取 '+k+'…')
 const time=performance.now()
 try{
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
  if(pending&&pending.tick!==f.tick)pending=null
  prior=entry.last?.tick===f.tick-1?entry.last:null
  entry.last=f
  tile=entry;row=f;key=k;clock(f.tick);locked=false
  Object.assign(tile,{kib:(bytes.byteLength/1024).toFixed(2),net:Math.round(end-time),decode:performance.now()-end})
  $('atlas').hidden=true;$('worldnav').hidden=true;$('scene').hidden=false
  info('同步完成 · 只在手动提交时推进')
  display(true)
 }catch(e){info(e.message)}
 finally{block(false)}
}
$('refresh').onclick=()=>open(key)
$('step').onclick=async()=>{
 if(busy||locked||!row)return
 if(pending&&pending.key!==key){info('请返回预演区块提交，或取消预演');return}
 const req={key,tick,kind:pending?.kind||null}
 block(true);info('Paser 正在结算全球 T'+(tick+1)+'，请稍候…')
 const start=performance.now()
 try{
  const bytes=await call('/step',req)
  const r=parse(bytes)
  if(r.tick!==req.tick+1)throw Error('时刻不一致')
  prior=row;row=r;tile.last=row;pending=null;clock(r.tick)
  tile.net=Math.round(performance.now()-start);tile.kib=(bytes.byteLength/1024).toFixed(2);tile.decode=0
  display();info('已保存 T'+tick+' · 收到 '+bytes.byteLength+' B · '+tile.net+' ms')
 }catch(e){locked=true;info(e.message+'。请点「重新同步」确认结果，未自动重试。')}
 finally{block(false)}
}
installMap(open)
const saved=sessionStorage.getItem('op.debug.v1')
if(saved)connect(saved)
