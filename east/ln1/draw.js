window.drawPlace=(()=>{
'use strict'
const shade=(c,f)=>0xff000000|((c&255)*f<<16)|(((c>>8&255)*f|0)<<8)|((c>>16&255)*f|0)
const rgb=c=>((c&63488)<<8)|((c&2016)<<5)|((c&31)<<3)
function side(m,c,x,y,d,face,h,tag){
 if(m===11)return facade(tag,c,x,y,d,face,h)
 if(revised&&(m===4||m===8||m===9))return localStyle?localSide(m,c,x,y,d,face,h,tag):plaster(m,c,x,y,d,face,h,tag)
 let s=face?.74:.9
 if(m===2||m===3){
  const r=x*.81+y*.53,z=h-d
  c=z<15?(z%4<.8?0xd4d6cb:0x3b6875):m===3?(z%3<.55?0x98baca:0x345a70):((r+.08*d)%4<.55?0xb1c5cd:0xe6edf0)
  s=face?.87:.97
 }else if(m===4)c=d<1.3||(h-d)%4.6<1.05?0xf9e7c9:(face?y:x)%5<.8?0xc8bba7:0x416c75
 else if(m===5)c=d<1.5?0xe5dbbd:((x+y)%29<3?0x889799:0x255a65)
 else if(m===7)c=0x587744
 else if(m===8||m===9){
  const school=m===9,a=face?y:x,row=d%(school?3.55:3.2),local=a%(school?3.3:3.05)
  c=d<.55?(school?0xad6042:0xdacfb8):row<.45?0xffedcd:row<.79?(school?0xb96844:0x998b7a):local<.37?0xf8e5c4:row<2.58?(Math.abs(row-1.57)<.1||Math.abs(local-1.65)<.1?0xb7c3bb:0x42606b):school?0xe6bd86:0xb59f8e
 }
 return shade(c,s)
}
// 按原始校场米制公式在屏幕上逐点画线，低分辨率的格心可能落在线外。
function field(m,x,y){
 const u=x-318.5-(y-458)*.019,v=y-458
 if(m===12){const r=Math.hypot(u,Math.max(0,Math.abs(v)-45));return Math.abs(r-Math.round(r/1.22)*1.22)<.12}
 if(m===14){const r=Math.abs(x-318),h=Math.abs(y-529);return r<14&&h<7.5&&(r>13.5||h>7||r<.2||Math.abs(Math.hypot(r,h)-1.8)<.2)}
 const l=Math.abs(u),h=Math.abs(v)
 return l<31.1&&h<50.1&&(Math.abs(l-31)<.28||Math.abs(h-50)<.28||h<.28||Math.abs(Math.hypot(u,v)-9)<.28||h>33&&Math.abs(l-19)<.28||l<19&&Math.abs(h-33)<.28||h>44&&Math.abs(l-9)<.28||l<9&&Math.abs(h-44)<.28)
}
function draw(frame,cam,map,lookup,bounds){
 const {width:w,height:h}=frame,out=new Uint32Array(frame.data.buffer)
 out.fill(0)
 const {x:cx,y:cy,span,yaw,flat,base}=cam,{W,step}=map
 const co=Math.cos(yaw),si=Math.sin(yaw),scale=w/span,pitch=scale*(flat?1:.61),rise=flat?0:scale*.79/step,offset=h*.54+base*rise
 const {high,low}=bounds
 const start=(h-offset+high*rise)/pitch+2,stop=(-offset+low*rise)/pitch-2
 const layers=map.key==='EA121'&&!flat&&!bounds.fast
 for(let u=0;u<w;u++){
  const a=(u+.5-w*.5)/scale,ox=cx+co*a,oy=cy-si*a
  let ceil=h,t=start,inside=false
  while(t>stop&&ceil>0){
   const x=ox+si*t,y=oy+co*t
   const tile=x>=0&&y>=0&&x<W&&y<W?lookup[(x>>5)+(y>>5)*48]:null
   const k=tile?tile.k:1/32
   const fx=x*k,fy=y*k,X=Math.floor(fx),Y=Math.floor(fy)
   const tx=Math.abs(si)<1e-10?1e9:(fx-X-(si<0?1:0))/si,ty=Math.abs(co)<1e-10?1e9:(fy-Y-(co<0?1:0))/co
   const near=offset+t*pitch
   t-=(Math.min(tx,ty)+1e-6)/k
   if(!tile){inside=false;continue}
   const i=(X&tile.mask)+(Y&tile.mask)*tile.n,tag=tile.M[i]>>4,m=tile.M[i]&15
   if(!m){inside=false;continue}
   const far=offset+t*pitch,terrace=localStyle&&m===4&&tag,cap=terrace?capZ(tile.H[i]*.25,tag):tile.H[i]*.25,front=near-cap*rise
   if(!inside){ceil=Math.min(ceil,Math.round(front));inside=true}
   const lo=Math.max(0,Math.round(far-cap*rise))
   if(lo>=ceil)continue
   const tone=bounds.tone(x,y)
   const face=Math.abs(fx-Math.round(fx))<.0001
   const c=rgb(tile.C[i]),roof=shade(terrace?mallRoof(tag):localStyle&&m===4?mix(c,0xf1f2ed,.67):revised?roofTone(m,c,x,y,step):c,1)
   if(m===10&&!flat){
    const first=tile.idx?.[i],last=tile.idx?.[i+1]-1
    if(first<=last){
     for(let r=last;r>=first;r--){
      const v=tile.seg[r],unit=tag===2?.1:tag===3?.4:3,z0=(v&255)*unit,z1=r===last?cap:(v>>>8&255)*unit
      const col=rgb(v>>>16),end=Math.min(ceil,Math.round(near-z0*rise))
      const lid=r===last?roof:shade(col,.87)
      for(let j=Math.max(0,Math.round(far-z1*rise));j<end;j++){
       const p=j*w+u
       if(!out[p])bounds.put(p,j+.5<near-z1*rise?lid:shade(col,face?.78:.98),tone)
      }
     }
     while(ceil&&out[(ceil-1)*w+u])ceil--
    }else{
     for(let j=lo;j<ceil;j++){
      const p=j*w+u
      if(!out[p])bounds.put(p,j+.5<front?roof:operaSide(tag,c,x*step,y*step,(near-j-.5)/rise,face,cap),tone)
     }
     ceil=lo
    }
   }else if(layers&&tile.idx){
    const first=tile.idx[i],last=tile.idx[i+1]-1
    for(let r=last;r>=first;r--){
     const z=tile.seg[r],baseZ=(z&255)*.8,topZ=r===last?cap:(z>>>8&255)*.8
     const zspan=topZ-baseZ,end=Math.min(ceil,Math.round(near-baseZ*rise)),col=rgb(z>>>16)
     const wall=shade(col,face?.68:.86),top=r===last?roof:shade(col,1)
     const body=revised&&topZ>9&&(col&255)>=(col>>8&255)-12&&Math.abs((col>>8&255)-(col>>16))<48&&(col&255)>(col>>16)-43
     const lid=body&&r===last?shade(mix(c,col,.54),.99):top
     for(let j=Math.max(0,Math.round(far-topZ*rise));j<end;j++){
      const p=j*w+u
      if(!out[p])bounds.put(p,j+.5<near-topZ*rise?lid:localStyle&&tag>=8&&topZ>10&&zspan>1.15?residence(tag,x*step,y*step,(j+.5-front)/rise,face):localStyle&&tag===5&&body?campus(col,face,(j+.5-near)/rise+topZ,zspan,face?y:x):body?oldWall(col,face,(j+.5-near)/rise+topZ,topZ-baseZ):wall,tone)
     }
    }
    while(ceil&&out[(ceil-1)*w+u])ceil--
   }else{
    const end=Math.min(ceil,Math.round(front))
    if(m>=12){
     for(let j=lo;j<end;j++){
      const f=(j+.5-front)/pitch
      bounds.put(j*w+u,field(m,x+si*f,y+co*f)?0xffdceff4:roof,tone)
     }
    }else for(let j=lo;j<end;j++)if(!out[j*w+u])bounds.put(j*w+u,roof,tone)
    if(!flat)for(let j=Math.max(lo,end);j<ceil;j++)if(!out[j*w+u])bounds.put(j*w+u,side(m,c,x*step,y*step,(j+.5-front)/rise,face,cap,tag),tone)
    ceil=lo
   }
  }
 }
 for(let p=0;p<out.length;p++)if(!out[p])out[p]=bounds.bg
}

// 只替换局部着色。所有尺寸、轮廓、分层和深度测试沿用 zh-window。
let revised=true
function mix(a,b,t){
 return (((a>>16)*(1-t)+(b>>16)*t)|0)<<16|(((a>>8&255)*(1-t)+(b>>8&255)*t)|0)<<8|((a&255)*(1-t)+(b&255)*t)|0
}
function plaster(m,c,x,y,d,face,cap,tag){
 const a=face?y:x
 const T=face?.78:.99
 let v
 if(m===4){
  // 商业体层间带、深檐、暖色基座与竖向分隔
  const row=(d+1.1)%4.65,p=a%9.2
  if(d<.72)v=0xede4cf
  else if(row<.44)v=0xf7eedb
  else if(row<1.35)v=0xd1bf9e
  else if(row<1.86)v=0x504a43
  else if(p<1.32)v=0xe2d6be
  else if(d>11&&p<2.45)v=0x98714f
  else v=p%3.07<.22?0x344e55:row<2.55?0x415860:p<4.6?0x789597:0x668386
 }else{
  const school=m===9,long=tag===2||tag===3
  const hall=tag===1
  const end=long&&(tag===3?!face:face)
  const row=d%(school?3.65:3.22),p=a%(school?7.6:6.2)
  const wall=school?0xe7d7bb:mix(0xe1d6c5,c,.19)
  const glass=Math.floor(a/3.8+Math.floor(d/3.65)*.46)%3
  if(d<.36)v=0xf4ecd9
  else if(d<.86)v=school?0xb66c48:0xb8aa9b
  else if(d<1.23)v=0x807264
  else if(hall){
   const bay=a%6.4
   if(bay<1.05)v=0xf1dfbd
   else if(d<2.25)v=0xb67c58
   else if(d<6.9)v=bay%1.6<.23?0xadbbb3:d<2.8?0x405869:d<5?0x668691:0x89a4a8
   else if(d<7.4)v=0xf2ddba
   else v=bay<1.55?0x995843:0xbe957a
  }else if(end){
   v=p<1.25?0xb88463:p<1.62?0xefe3cc:p<3.4&&row>1&&row<2.9?0x60777a:wall
  }else if(school){
   if(p<.8)v=wall
   else if(p<1.07)v=0x9e846b
   else if(row<.32)v=0x96593d
   else if(row<.73)v=0xf9e6bf
   else if(row<1.08)v=0x665848
   else if(row<2.68)v=p>3.8&&p<4.12?0xc9b89e:row<1.46?0x485a60:[0x415963,0x4d6c76,0x607c80][glass]
   else if(row<2.88)v=0xffefce
   else v=0xd9be98
  }else{
   const bay=p%3.1
   if(p<.65||row<.92||row>2.72||bay<.56)v=wall
   else if(row<1.23)v=0x595857
   else if(row>2.52)v=0xf6e6cf
   else v=[0x63757b,0x7e9292,0x52656e][glass]
  }
 }
 return shade(v,T)
}
// 旧校已有独立的墙、栏板、门窗段。只对玻璃和墙段做窗楣遮阴，保留空洞。
function oldWall(col,face,depth,zspan){
 const r=col>>16,g=col>>8&255,b=col&255
 let tint=col
 if(b>r+14&&r<130&&g>r+6){
  tint=mix(col,r<78?0x48616c:0x96a1a3,.55)
  if(depth<.36)tint=mix(tint,0x172d39,.41)
  else if(depth>zspan-.23)tint=mix(tint,0xe5d8b9,.42)
  else if(zspan>4)tint=mix(tint,0x74848c,.3)
 }else if(r>115&&Math.abs(g-r)<32&&Math.abs(b-g)<30){
  tint=mix(col,r>178?0xf9edd8:0xd5c6b4,.5)
  if(depth<.25&&zspan>2)tint=mix(tint,0x786852,.27)
 }
 return shade(tint,face?.73:.94)
}
function roofTone(m,c,x,y,step){
 if(m===4){
  if((c>>16)>170)return mix(c,0xdecdb0,.38)
  return c
 }
 if(m===8||m===9){
  if((c>>16)>(c&255)+58)return mix(c,0xb26d54,.36)
  return mix(c,m===9?0xc5bca9:0xb6ada0,.26)
 }
 return c
}

let localStyle=true
// 楼身在原有柱内分色，物理层不读取这些分段。
function residence(tag,x,y,d,face){
 const end=face===(tag<10),long=tag%2===1
 const u=face?y:x,a=u%(long?8.4:6.6),h=d%3.16
 const plaster=long?0xd8d4c7:0xf0c9a2,sill=long?0xa9aba2:0xd07f6c
 let c=plaster
 if(d<.42)c=long?0x89877e:0x985e47
 else if(d<.75)c=0x77685b
 else if(end){
  if(a<1.7&&h>.75&&h<2.65)c=h<.98?sill:h<1.34?0x53534e:0x748387
  if(a>2.1&&a<2.3)c=0xb7a48a
 }else if(a<3.95){
  // 封阳台、有开口的栏板和晾台下缘
  if(h<.4)c=sill
  else if(h<.87)c=0x484e4e
  else if(h<2.29)c=a%1.24<.15?0xcbd0c9:long?0x5c7077:0x6b7b79
  else c=h<2.51?0xe6daca:sill
 }else if(a>4.35&&a<6.35){
  if(h>.64&&h<.94)c=sill
  else if(h>=.94&&h<2.45)c=h<1.18?0x44484b:a>5.28&&a<5.46?0xb6b6a9:0x58696e
  else if(h>2.53&&h<3&&a>5.25)c=0xb5b5a7
 }
 return shade(c,face?.77:.98)
}
function localSide(m,c,x,y,d,face,cap,tag){
 if(m===8&&tag>=8)return residence(tag,x,y,d,face)
 if(m===4){
  const a=face?y:x,z=cap-d,level=(z+1.1)%4.15
  let v
  if(z<5.05)v=a%1.4<.19?0x694639:0x94674f
  else if(d<.6||level<1.86)v=0xf5f5ef
  else if(level<2.24)v=0xa9b4b5
  else if(level<2.65)v=0x34444c
  else v=a%3.5<.22?0x95aaa9:0x4a676f
  return shade(v,face?.8:1)
 }
 if(tag===3||tag===6){
  // 弧楼的白框、端部玻璃和蓝色竖带。底层只做阴影，不开物理洞。
  const arc=Math.atan2(y-443,x-443)*(tag===3?42:32)+250
  const row=d%3.85,bay=arc%3.15,edge=tag===3?y<423||y>460:y<439||x>428
  let v=0xf4f3ea
  if(d<.83)v=0xe3e3dc
  else if(d>16)v=bay<.62?0xdadbcf:0x384343
  else if(tag===3&&y<419&&x>461&&x<466)v=row<.65?0xdac25b:0x36558b
  else if(edge)v=bay<.24||row<.28?0x364751:arc%11<3?0xb7c4c6:0x76888b
  else if(row>.65&&bay>.72)v=row<.91?0x36444c:bay%1.07<.12?0xbec7c4:row>3.39?0x5d6a70:0x708288
  return shade(v,face?.84:1)
 }
 if(m===9&&tag!==1){
  const row=d%3.65,a=(face?y:x)%7.6,end=tag===2&&face
  let v=0xe8e6db
  if(d<.45)v=0x969da0
  else if(end){if(a<1.65&&row>1.31&&row<2.5)v=0x62737b}
  else if(a>.66&&row>.63&&row<2.65)v=row<1.25?0x424e51:a%3.8<.35?0xb9bdaf:0x62777a
  else if(row>3.34)v=0xb1b6ae
  return shade(v,face?.78:1)
 }
 return plaster(m,c,x,y,d,face,cap,tag)
}
function capZ(h,t){
 return t<=2?4.75:t<=5?8.9:t<=9?12.8:t<=12?14.9:16.4
}
function mallRoof(t){
 return t<2?0xa4b078:t===2?0xc3b6a4:t<=5?0xf7f7f2:t<=9?0xe5eeee:t<=12?0xfcfbf5:t===13?0xe1e5df:0x91a1a6
}
function campus(col,face,d,span,a){
 if(span>1.5&&d>.25&&d<span-.28&&a%3.8<.16)return shade(0xe3dfce,face?.76:.94)
 const r=col>>16,g=col>>8&255,b=col&255
 const glass=b>r+17&&r<136
 if(glass)return shade(mix(col,d<.32?0x253b47:0x4a6c73,.57),face?.71:.92)
 if(r>145&&Math.abs(g-r)<27&&Math.abs(b-g)<33)return shade(mix(col,0xf9f7ec,.66),face?.79:1)
 return oldWall(col,face,d,span)
}

// 沿用 96–100 的珠白、冷银、白肋、深槽及青玻璃。明暗朝向与投影共同生成。
function operaSide(k,c,x,y,z,face,top){
 const s=face?.82:.96,a=face?y:x
 if(k===1){
  if(z<5)return shade(z%2<.28?0x9badac:0x29485b,s)
  const large=x>523*5.8
  const u=large?(y-379.6*5.8)-.015*(x-530*5.8):((x-516.8*5.8)+(y-389.45*5.8))*.7071
  const fan=Math.atan2(u,z+9.6)*8+13
  if(c<0x505050)return shade(c,s)
  if(fan%1<.105)c=mix(c,0x7591a6,.37)
  else if((Math.floor(fan)+Math.floor(z/9))%2)c=mix(c,0xf4eee1,.14)
  else c=mix(c,0xd3e3e8,.31)
  return shade(c,face?.84:.97)
 }
 if(k===3&&z>5&&top>29)return shade(z%4.9<.28||a%4.2<.2?0x89abb9:0x25465e,s)
 if(k===4){
  const d=top-z
  return shade(d<.75?0xf4eee1:d<1.15?0x595d54:a%5<.48?0xdacfbf:d%3.8<.45?0x294650:0x57808a,s)
 }
 if(k===5){
  if(z<5.6)return shade(z<3.8&&a%19<9?(a%2.35<.21?0x142d37:0x39616b):a%1.4<.2?0x604639:0x97684f,s)
  if((c>>16)<85)return shade(a%3.7<.21?0x9caca8:c,s)
 }
 return shade(c,k===7?.78:s)
}

function facade(k,c,x,y,d,face,h){
 const u=face?y:x,z=h-d,s=face?.74:.96
 let p=u%3.9,r=d%4.25,w=Math.abs(p-1.95),arch=(r-1.9)**2+w*w
 const trim=0xf8efd7,glass=0x385361,lintel=0xb19c80
 if(k===0)return shade(d<1.3?trim:u%2<.27?0xdbc897:d%4.2<.3?0x444f59:u%8<4?0x87795b:0x6a6454,s)
 if(k<=3){
  const wall=k===3?(x<1100||y>1180?0xd5c8ab:0xb7694f):0xe4b573
  if(d<.55||r<.3||w>1.69)c=trim
  else if(r<.55)c=lintel
  else if((r>1.9&&r<3.57&&w<1.07)||(r<1.9&&arch<1.15))c=w<.075||Math.abs(r-2)<.08?0xb6b6a6:glass
  else c=(r>1.9&&r<3.8&&w<1.27||r<1.9&&arch<1.65)?trim:wall
  if(k===2){
   const center=face?442:398.5,w=Math.abs(u-center*2.6)
   c=z>34?0xe0d6bd:z>33.3||z<29&&z>28.3||z<22&&z>21.4?trim:w>2.5?trim:z>29?Math.hypot(w,z-31.05)<1.03?glass:wall:w<1.12&&z>22.7&&z<27.2?glass:wall
  }
 }else if(k<=5){
  r=d%5.5;p=u%5.8
  const ivy=k===5&&d<2.5+Math.sin(x+y*.8)+Math.sin(2*u)
  c=ivy?0x526837:d<.48?0xdac6a4:p<.53?0xd5b292:r<1||r>4.6||p>5.32?Math.floor(d*5)%2===0?0x995943:0xaa644d:p%.85<.119||r%.94<.12?0xa4b3ae:0x304954
 }else if(k<=9){
  r=d%(k<8?3.95:4.1);w=Math.abs(u%(k===8?4.5:3.65)-1.82)
  c=d<.5?0x475051:r<.42?0xe3d6b6:k<8?(w<.41&&r<2.6&&r>1.05?0x37484b:w<.65&&r<2.8&&r>.85?0x978977:k===6?0xb9b6a6:0xe1d6b9):k===8&&w>1.28?0xe4d9c4:w<.71&&r>.94&&r<3.45?0x493a34:r%.25<.035?0x8c8b7e:0x656b68
 }else if(k===10)c=d<1?c:d<1.6?0x476475:0x859aa1
 else if(k===11){
  let a=x-381,b=d-6,R=Math.hypot(a,b)
  c=!face&&R<3.4?R>3?0x614737:Math.abs(a)<.13&&b<0||Math.abs(b-.42*a)<.12&&a>0?0x342e2a:trim:d<.85?0xb56649:p<.75?trim:p<1.1?0x9d5338:d%5<.22?0x9cacae:glass
 }else if(k===12)c=d<.85||r<.5?trim:p<.8?0xb86345:p<1.17?0xe5b480:r>3.2?0xe8d3ae:glass
 else if(k===13)c=d<1.5?0xe8e6d9:p<.52?0xc6cace:d%3.8<.51?0x496173:d%3.8<1?0x9db5ba:0x527384
 else if(k===14)c=d<.23?0x754127:0x644637
 else c=0xe6decb
 return shade(c,s)
}
return draw
})()
