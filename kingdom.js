'use strict'
// All plots, doors and walking lanes are measured in the same local frame.
function borough(ctx){
 const {props,roads,roofs,site,block,joints,along,ports,streetZ,unit,random:r}=ctx
 const rank=rankOf(site),N=joints.length,z=block?(block.level-streetZ)/unit*buildingScale:0
 const plots=[],locals=[],city=rank>=3
 const district=biomeFor(site.tileId),routes=[]
 const profile=district.cold>.62?'nordic':district.wet<-.22?'adobe':district.water?'harbor':'timber'
 const owner=world.tiles[site.tileId][1]
 const roll=n=>hash32(world.terrainSeed^Math.imul(site.tileId+1,15485863)^Math.imul(n+1,19609))/4294967296
 const place=(a,d)=>V(Math.cos(a)*d,Math.sin(a)*d,z)
 const quad=(a,b,c,d,col,field)=>{
  props.quad(a,b,c,d,col)
  if(field){field.put(a,b,c,col);field.put(a,c,d,col)}
 }
 const lane=(a,b,c,d,col='#c6a16e')=>quad(a,b,c,d,col,roads)
 const tau=pi*2
 for(const d of city?[.205,.425,.65]:[.425]){
  for(let j=0;j<72;j++){
   const p=(k,x)=>place(tau*k/72,d+x).setZ(z+.002)
   const width=d===.425?(city?.024:.016):.014
   lane(p(j,-width),p(j+1,-width),p(j+1,width),p(j,width),city?'#c4ad8c':'#ccb072')
   for(const s of [-1,1])lane(p(j,width*s),p(j+1,width*s),p(j+1,(width+.003)*s),p(j,(width+.003)*s),'#907655')
  }
 }
 const axes=[]
 function post(base,w,h,height,col,top=w,n=6){
  const q=(j,d,z)=>base.clone().add(V(d*Math.cos(tau*j/n),d*Math.sin(tau*j/n),z))
  for(let k=0;k<n;k++){
   quad(q(k,w,h),q(k+1,w,h),q(k+1,top,h+height),q(k,top,h+height),col)
   if(top)props.emit(q(k,top,h+height),q(k+1,top,h+height),q(k,0,h+height),col)
  }
 }
 for(let j=0;j<N;j++){
  const port=ports?.get(joints[j]),mid=along(j,.5,1),a=Math.atan2(mid.y,mid.x)
  axes.push(a)
  for(const s of [-1,1]){
   const light=place(a+s*.13,.47)
   post(light,.003,-.006,.039,'#51382a')
   post(light,.006,.033,.009,'#ffd488')
   post(light,.008,.042,.009,'#37505a',0)
   for(let k=0;k<5;k++){
    const tree=place(a+s*(.23+.065*k),.735+r()*.035)
    const size=.026+r()*.036
    post(tree,.003,-.02,.048,'#674534')
    post(tree,size*.32,.016,size,k%2?'#42623a':'#355b43',.002)
    post(tree,size*.25,.016+size*.4,size*.74,'#557a47',0)
   }
  }
  const pt=(d,w)=>place(a,d).add(V(-Math.sin(a)*w,Math.cos(a)*w,.003))
  const end=(w)=>along(j,.5+w*port.width,1).setZ((port.surface-streetZ)/unit*buildingScale)
  const width=port?(city?.028:.019):.012
  const route={neighbor:joints[j],a,width,port,sections:[]}
  routes.push(route)
  // Sample the same smooth cross-section for both curbs and the carriageway.
  const section=(t,w)=>{
   const k=t*t*(3-2*t)
   const B=end(w)
   const p=pt(.67+(Math.hypot(mid.x,mid.y)-.67)*t,w*width)
   const finish=pt(Math.hypot(mid.x,mid.y),w*width)
   return p.addScaledVector(B.clone().sub(finish),k)
  }
  if(port)for(let k=0;k<=12;k++)route.sections.push([section(k/12,-1),section(k/12,1)])
  for(const [l,h,col] of [[-1,-.83,'#806348'],[-.83,.83,city?'#dec492':'#d7b781'],[.83,1,'#806348']]){
   lane(pt(.07,l*width),pt(.07,h*width),pt(.67,h*width),pt(.67,l*width),col)
   if(port)for(let k=0;k<12;k++){
    const u=k/12,v=(k+1)/12
    lane(section(u,l),section(u,h),section(v,h),section(v,l),col)
   }
  }
  if(block?.outside[j]&&!block.quay[j]){
   const level=(t)=>((block.corners[j].level*(1-t)+block.corners[(j+1)%N].level*t)-streetZ)/unit*buildingScale
   const wall=(x,y,h)=>{
    const q=(t,v,r=1)=>along(j,t,r).setZ(level(t)+v)
    for(const d of [1,.972])quad(q(x,-.13,d),q(y,-.13,d),q(y,h,d),q(x,h,d),'#93867a')
    quad(q(x,h),q(y,h),q(y,h,.972),q(x,h,.972),'#bcb09c',roofs)
    for(const t of [x,y])quad(q(t,-.13),q(t,h),q(t,h,.972),q(t,-.13,.972),'#827568')
   }
   for(let k=0;k<36;k++)if(!port||Math.abs((k+.5)/36-.5)>(port.width+.018))wall(k/36,(k+1)/36,k%2?.056:.069)
  }
 }
 const names=['银鹿旅店','熔星铁匠铺','月桂药房','烛塔书院','橡木商行','晨曦礼拜堂','风车面包坊','渡鸦公会','白桦裁缝铺','远行者驿站']
 const roofColors=['#8a4434','#a95137','#3b5969','#615070','#577471']
 function house(a,d,side,name,slot,role="home",keep=false){
  const band=slot.split('/')[0],j=Number(slot.split('/')[1])||0
  const adjacent=world.tiles[joints[j]]
  const hazard=isWater(adjacent[0])||Math.abs(adjacent[2]-world.tiles[site.tileId][2])>1
  const laneRadius=keep?(city?.205:.425):band==='court'?.205:side<0||d<.5?.425:.65
  const salt=plots.length*8
  if(!keep){
   a+=(roll(salt)-.5)*(band==='street'?.052:.025)
   if(band==='street')d=role==='shop'?.352:.306+roll(salt+1)*.032
   if(band==='estate')d=hazard?.51:.524+roll(salt+1)*.023
  }
  const center=place(a,d),u=V(-Math.sin(a)*side,Math.cos(a)*side),v=V(Math.cos(a)*side,Math.sin(a)*side)
  const w=keep?.068:band==='court'?.029:.032+roll(salt+2)*.007
  const b=keep?.054:band==='court'?.025:.031
  const h=keep?.09:city&&roll(salt+3)>.38?.052:.031
  const p=(x,y,t)=>center.clone().addScaledVector(u,x).addScaledVector(v,y).add(V(0,0,t))
  const coords=(x,y)=>({x:(x-center.x)*u.x+(y-center.y)*u.y,y:(x-center.x)*v.x+(y-center.y)*v.y})
  const plot=Realm.dwelling({tile:site.tileId,index:plots.length,slot,role,name,profile,laneRadius,band,owner,center,a,side,d,keep,coords,w,b,p,h})
  const color=keep?'#294968':profile==='nordic'?'#445562':profile==='adobe'?'#c8804b':roofColors[Math.floor(roll(salt+4)*roofColors.length)]
  const view={props,roads,quad,post,color}
  plot.applyPose=realmViews.house(plot,view)
  if(typeof plot.applyPose!=='function')plot.applyPose=timberHouse(plot,view)
  plots.push(plot)
  const length=Math.abs(laneRadius-d),path=role==='shop'||keep?.012:.0065
  lane(p(-path,b,.001),p(path,b,.001),p(path,length,.001),p(-path,length,.001))
  if(!keep&&band==='street'&&role==='home'){
   for(const sign of [-1,1])for(let k=0;k<6;k++)post(p(sign*(path+.006+k*.004),b+.018,0),.002,0,.006,'#48663c',.003)
  }
 }
 let index=0
 for(let j=0;j<N;j++){
  const a=axes[j]+pi/N
  for(const sign of [-1,1]){
   if(!city&&sign<0&&j%2)continue
   const name=names[index]||'民居 · '+(index+1)
   house(a+sign*.19,.335,1,name,'street/'+j+'/'+sign,[1,2,4,8].includes(index)?'shop':index===3?'academy':'home');index++
   if(city)house(a+sign*.158,.538,-1,'工坊 · '+(j*2+(sign>0?2:1)),'work/'+j+'/'+sign)
   if(rank>=4)house(a+sign*.353,.54,1,'宅邸 · '+(j*2+(sign>0?2:1)),'estate/'+j+'/'+sign)
  }
  if(rank===5)house(a,.143,1,'王室庭院 · '+(j+1),'court/'+j)
  if(!city){
   for(let k=0;k<12;k++){
    const q=(x,y)=>place(a+x,y).setZ(z+.002)
    const x=-.24+k*.04
    lane(q(x,.53),q(x+.038,.53),q(x+.038,.65),q(x,.65),k%2?'#b18a42':'#d9b354')
   }
  }
 }
 house(axes[0],0,1,['','猎人营房','领主庄园','镇议事厅','城堡大厅','王宫正殿'][rank],"keep","keep",true)
 const jobs=['巡城卫士','炼金师','商旅','吟游诗人','信使','林地法师','铁匠','牧羊人']
 for(let k=0;k<rank*3+3;k++){
  const id=site.tileId*31+k
  locals.push({kind:'npc',key:site.tileId+'/citizen/'+k,id,name:['艾琳','洛恩','芙蕾','塞拉','罗兰','诺尔','伊莎','莱奥','希尔','米拉','奥瑞','卡尔','塔莎','芬恩','雅拉','尤恩','薇拉','戴恩'][k],job:jobs[k%8],a:axes[0]+tau*k/(rank*3+3),d:city&&k%3===2?.65:.425})
 }
 function walls(x,y,margin=.002){
  for(const house of plots)if(Realm.blocked(house,house.coords(x,y),margin))return true
  return false
 }
 return {plots,locals,z,axes,walls,routes,profile,city}
}

// Approximate local climate, in metres and degrees Celsius. Slope is rise/run.
function localClimate(src,b,z,slope=0,aspect=0){
 const altitude=Math.max(0,(src.baseZ+z)*parcelRadiusM)
 const latitude=b.latitude??Math.abs(Math.asin(src.c.axis.y)/deg)
 const moisture=clamp((b.wet||0)+.16*(b.growth||0)-.17*Math.min(slope,2)-.09*aspect,-1,1)
 const temperature=29-43*Math.pow(latitude/90,1.53)-.0065*altitude+1.6*moisture+1.8*aspect
 const frost=(26-temperature)/30
 const pine=clamp((16-temperature)/10+.12*(b.exposure||0),0,1)
 const forest=clamp((temperature+3)/6,0,1)*clamp((1.25-slope)*1.4,0,1)
 const vigor=clamp(.84+.24*moisture+.14*(b.growth||0)-.18*slope,.36,1.25)
 const belt=temperature<-5?'冰雪带':temperature<=-3?'高寒带':temperature<3?'林线过渡带':
  moisture<-.5?'干旱带':pine>.8?'针叶林带':pine>.2?'混交林带':temperature>22?'暖林带':'阔叶林带'
 return {altitude,temperature,frost,moisture,pine,forest,vigor,belt,slope}
}
