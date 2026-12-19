'use strict'

// Building meshes and the selection previews use the same local geometry.
// X points east, Y north, and Z is measured from the terrace on the cell.
function structure(kind,accent,face,foundation=.12){
 const stone='#d5cdb1',roof='#ad4933',dark='#544f47',wood='#986c46',glass='#59849b'
 const panel=(a,b,c,d,color,m=1)=>{face(a,b,c,color,m);face(a,c,d,color,m)}
 function prism(x,y,r,z,h,n,color,top=color,angle=0,taper=1){
  const p=(j,k)=>V(x+r*k*Math.cos(angle+2*pi*j/n),y+r*k*Math.sin(angle+2*pi*j/n),k===1?z:z+h)
  const cap=V(x,y,z+h)
  for(let j=0;j<n;j++){
   const a=p(j,1),b=p(j+1,1),u=p(j,taper).setZ(z+h),v=p(j+1,taper).setZ(z+h)
   const shade=.79-.16*Math.cos(angle+(j+.5)*2*pi/n)
   if(taper>0){panel(a,b,v,u,color,shade);face(cap,u,v,top,1.06)}
   else face(a,b,cap,color,shade+.1)
  }
 }
 function box(x,y,w,d,z,h,color,top=color){
  const a=V(x-w/2,y-d/2,z),b=V(x+w/2,y-d/2,z),c=V(x+w/2,y+d/2,z),e=V(x-w/2,y+d/2,z)
  const lift=v=>v.clone().setZ(z+h)
  const [s,t,u,v]=[a,b,c,e].map(lift)
  panel(a,b,t,s,color,.92);panel(b,c,u,t,color,.65)
  panel(c,e,v,u,color,.75);panel(e,a,s,v,color,1.03);panel(s,t,u,v,top,1.04)
 }
 function house(x,y,w,h,color=roof,z=.022){
  const d=w*.80
  box(x,y,w,d,z,h,'#f9dfad')
  box(x,y-d*.51,w*.23,.014,z,h*.68,dark)
  const a=V(x-w*.59,y-d*.6,z+h),b=V(x+w*.59,y-d*.6,z+h)
  const c=V(b.x,y+d*.6,z+h),e=V(a.x,c.y,z+h)
  const l=V(x-w*.35,y,z+h+w*.42),r=V(x+w*.35,y,l.z)
  panel(a,b,r,l,color,1.13);panel(c,e,l,r,color,.82)
  face(a,l,e,color,1.03);face(b,c,r,color,.68)
 }
 function tree(x,y,r){
  prism(x,y,r,.02,r*2.9,6,'#215b42',null,0,0)
  prism(x,y,r*.74,r*1.56,r*2,6,'#39824e',null,0,0)
 }
 function tower(x,y,r,h,cap=accent,z=.03){
  prism(x,y,r,z,h,8,stone)
  prism(x,y,r*1.16,h+z-.04,.065,8,dark)
  prism(x,y,r*1.26,h+z+.025,r*1.7,8,cap,null,0,0)
 }
 function flag(x,y,z){
  box(x,y,.027,.027,z,.32,dark)
  panel(V(x,y,z+.32),V(x+.23,y+.04,z+.27),V(x+.23,y+.04,z+.15),V(x,y,z+.19),accent,1.12)
 }
 const soil=kind==='none'?'#b0bc7c':['village','camp','farm','lumber'].includes(kind)?'#87ad57':kind==='harbor'?'#3289a7':'#b4a485'
 prism(0,0,.775,-foundation,foundation,6,kind==='harbor'?'#315975':'#99856a',soil,pi/2)
 if(kind==='none')return
 if(kind==='camp'){
  for(const [x,y] of [[-.3,.18],[.21,.31],[.32,-.24]]){
   prism(x,y,.25,.015,.41,5,'#e2bc82',null,0,0)
   face(V(x-.074,y-.21,.02),V(x+.074,y-.21,.02),V(x,y-.075,.32),dark)
  }
  prism(-.12,-.21,.105,.02,.27,6,'#ec6b2d',null,0,0);tree(-.5,-.23,.115)
 }else if(kind==='farm'){
  for(const side of [-1,1]){
   box(side*.255,-.2,.47,.53,.003,.031,side===1?'#ad7636':'#b89545')
   for(let j=-2;j<=2;j++)box(side*.255+j*.085,-.2,.049,.51,.034,.037,side===1?'#f3cd63':'#a9c751')
  }
  house(-.24,.23,.37,.21)
  prism(.21,.22,.145,.01,.49,7,'#f5deb3',stone,0,.70)
  prism(.21,.22,.145,.50,.145,7,roof,null,0,0)
  for(let j=0;j<4;j++){
   const a=(j+.5)*pi/2
   const blade=(r,d)=>V(.21+r*Math.cos(a)+d*Math.sin(a),.053,.443+r*Math.sin(a)-d*Math.cos(a))
   panel(blade(.015,0),blade(.32,0),blade(.32,.067),blade(.083,.04),'#fff6da')
  }
 }else if(kind==='lumber'){
  for(const [x,y,r] of [[-.46,.09,.175],[-.22,.37,.205],[.02,.43,.16],[.46,.07,.175],[.30,.32,.13]])tree(x,y,r)
  house(-.08,.013,.38,.22,'#723c2d')
  for(let j=0;j<3;j++)box(-.17,-.29-j*.084,.52,.073,.02,.079,j===1?'#8f582f':'#cb904f')
  box(-.37,-.37,.04,.29,.107,.02,dark)
  box(.03,-.37,.04,.29,.107,.02,dark)
 }else if(kind==='mine'){
  for(const [x,y,r] of [[-.37,.12,.27],[.01,.26,.37],[.37,.11,.25]])prism(x,y,r,.01,r*1.53,6,'#736e66','#99938b',0,.50)
  box(0,-.114,.33,.11,0,.29,'#292626')
  for(const x of [-.18,.18])box(x,-.18,.067,.06,0,.323,wood)
  box(0,-.18,.465,.091,.31,.075,wood)
  for(let j=0;j<5;j++)box(0,-.23-j*.092,.32,.045,.014,.022,wood)
  for(const x of [-.105,.105])box(x,-.408,.023,.47,.037,.025,stone)
  prism(.38,-.244,.125,.02,.16,6,'#625950','#d1a152',.25,.7)
 }else if(kind==='market'){
  for(const y of [-.27,.25])for(const x of [-.38,0,.38]){
   const tint=x===0?accent:y<0?roof:'#cb913e'
   box(x,y,.29,.21,.014,.115,wood)
   for(const d of [-.13,.13])box(x+d,y,.022,.03,.12,.161,dark)
   for(let j=-2;j<=2;j++)box(x+j*.063,y,.064,.29,.248,.053,j%2===0?tint:'#fff2c6')
  }
 }else if(kind==='village'){
  box(-.28,-.27,.47,.31,.01,.03,'#cd9946')
  for(let j=0;j<4;j++)box(-.45+j*.11,-.27,.058,.31,.041,.015,'#f5d270')
  house(-.22,.18,.38,.24);house(.23,.29,.29,.21,'#885039');house(.31,-.16,.32,.18)
  tree(-.5,.07,.13);tree(.03,-.48,.14);tree(.51,.02,.1)
 }else if(kind==='town'){
  box(0,0,.16,1.29,.005,.017,stone);box(0,0,1.28,.14,.005,.02,stone)
  for(const x of [-.38,0,.38])for(const y of [-.29,.26]){
   if(x===0&&y>0)continue
   house(x,y,.268,x===0?.29:.21,x===0?accent:roof)
  }
  tower(0,.24,.155,.63,dark)
  tree(-.52,.01,.09);tree(.5,.04,.11)
 }else if(kind==='city'){
  for(const [x,y,w,h] of [[-.39,.22,.25,.78],[-.02,.28,.29,1.13],[.32,.25,.26,.66],[-.4,-.16,.22,.4],[.04,-.14,.26,.8],[.39,-.16,.24,.46],[-.16,-.48,.23,.3]]){
   box(x,y,w,w,.02,h,glass,'#d8f0f2')
   for(let z=.18;z<h;z+=.19)box(x,y,w+.014,w+.014,z,.035,'#a4d3db')
   box(x,y,w*.48,w*.55,h+.02,.074,dark)
  }
  box(-.02,.28,.02,.02,1.17,.32,accent)
 }else if(kind==='capital'||kind==='fort'){
  const royal=kind==='capital',cap=royal?'#c58b2e':accent
  for(const a of [-.41,.41]){
   box(a,0,.08,.82,.02,.21,'#afa891',stone)
   box(0,a,.82,.08,.02,.21,'#afa891',stone)
   for(const y of [-.41,.41])tower(a,y,.116,royal?.32:.42,cap)
  }
  box(0,-.46,.18,.028,.02,.18,dark)
  box(0,.05,.56,.48,.02,.28,stone)
  if(royal){
   house(0,.01,.52,.19,accent,.31)
   tower(0,.14,.2,.82,cap);flag(0,.14,1.18)
   for(const a of [-.23,.23])tower(a,-.16,.09,.54,cap)
  }else{
   box(0,.09,.37,.37,.26,.35,'#d5c8a6',dark)
   for(let j=0;j<3;j++)for(const k of [-.15,.15])box((j-1)*.15,.09+k,.072,.09,.61,.084,stone)
   flag(0,.1,.6)
  }
 }else if(kind==='harbor'){
  box(0,.2,1.02,.43,0,.086,wood);box(-.21,-.21,.22,.68,.004,.086,wood)
  house(-.22,.25,.31,.22,roof,.091)
  for(let k=0;k<4;k++)prism(.26,.2,.135-k*.012,.09+.145*k,.145,8,k%2?roof:'#fff8db')
  prism(.26,.2,.135,.67,.11,8,glass,'#ffe093');prism(.26,.2,.16,.78,.12,8,roof,null,0,0)
  box(.23,-.27,.42,.16,.012,.085,wood,'#efe2bd')
  face(V(.24,-.28,.09),V(.24,-.28,.48),V(.43,-.28,.12),'#fff6d7')
 }
}
function structureIcon(kind){
 const canvas=document.createElement('canvas')
 canvas.width=176;canvas.height=128;canvas.className='structure'
 const context=canvas.getContext('2d'),faces=[]
 structure(kind,'#357ea1',(a,b,c,color,m=1)=>{
  const depth=v=>v.x*.33-v.y*.78+v.z*.55
  faces.push({points:[a,b,c],depth:depth(a)+depth(b)+depth(c),color,m})
 })
 faces.sort((a,b)=>a.depth-b.depth)
 for(const {points,color,m} of faces){
  context.beginPath()
  for(const v of points)context.lineTo(88+70*(v.x*.92+v.y*.39),88+70*(v.x*.22-v.y*.51-v.z*.83))
  context.closePath()
  context.fillStyle=color;context.strokeStyle=color;context.lineWidth=.7;context.fill();context.stroke()
  if(m<1){context.fillStyle='rgba(0,0,0,'+(1-m)+')';context.fill()}
 }
 return canvas
}
