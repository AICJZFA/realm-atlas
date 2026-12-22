'use strict'
// All plots, doors and walking lanes are measured in the same local frame.
function borough(ctx){
 const {props,roads,roofs,site,block,joints,along,ports,streetZ,unit,random:r}=ctx
 const rank=rankOf(site),N=joints.length,z=block?(block.level-streetZ)/unit*buildingScale:0
 const plots=[],locals=[],city=rank>=3
 const district=biomeFor(site.tileId),routes=[]
 const profile=district.type===SNOW?'nordic':district.type===SAND?'adobe':site.belt==='海岸'?'harbor':district.cold>.62?'nordic':district.wet<-.22?'adobe':district.water?'harbor':'timber'
 const owner=world.tiles[site.tileId][1]
 const roll=n=>hash32(world.terrainSeed^Math.imul(site.tileId+1,15485863)^Math.imul(n+1,19609))/4294967296
 const place=(a,d)=>V(Math.cos(a)*d,Math.sin(a)*d,z)
 const quad=(a,b,c,d,col,field)=>{
  props.quad(a,b,c,d,col)
  if(field){field.put(a,b,c,col);field.put(a,c,d,col)}
 }
 const lane=(a,b,c,d,col='#c6a16e')=>quad(a,b,c,d,col,roads)
 const tau=pi*2
 // Frontage follows the same street centreline used by walkers.
 const sectors=joints.map((id,j)=>{
  const [t,,height]=world.tiles[id],slope=Math.abs(height-world.tiles[site.tileId][2])
  const coast=isWater(t),gate=!!ports?.get(id)
  const zone=coast?'滨水区':slope>1?'坡地花园':gate?'商贸区':t===FOREST?'林苑':roll(j+573)<.5?'工匠区':'居住区'
  const internal=!!block&&!block.outside[j]&&gate
  // Palace courtyards need continuous access. Elsewhere leave green
  // sectors open and connect their squares by radial footpaths.
  const green=city&&rank<5&&!gate&&(coast||slope>1||t===FOREST||zone==='居住区')
  return {internal,green,id,gate,coast,slope,zone,depth:coast?-.024:slope>1?-.016:gate?.012:.02*(roll(71+j)-.5)}
 })
 const wide=!!ctx.outskirts
 const layout=site.layout==='ribbon'?'ribbon':site.layout==='grid'?'quarters':site.layout==='ring'&&!wide?null:wide?(rank<=2?'village':rank===3||block?.layout==='ribbon'?'ribbon':'quarters'):block?.layout
 const radii=layout?[]:city?[.205,.425,.65]:[.425]
 const origin=Math.atan2(along(0,.5,1).y,along(0,.5,1).x)
 function radius(a,d){
  const k=(((a-origin)/tau%1+1)%1)*N,j=Math.floor(k)%N,t=k-Math.floor(k)
  const depth=sectors[j].depth*(1-t)+sectors[(j+1)%N].depth*t
  return d+Math.sin(pi*t)**2*(d===.205?.26:d===.425?.48:1)*(depth+.009*Math.sin(a*3+roll(80)*tau))
 }
 const paved=(a,d)=>{
  const k=((a-origin)/tau%1+1)%1
  return d!==.205||!sectors[Math.floor(k*N)%N].green
 }
 const street=(a,d)=>place(a,radius(a,d))
 const plazas=[],links=[]
 for(const d of radii){
  const steps=N*12
  for(let j=0;j<steps;j++){
   if(!paved(origin+tau*(j+.5)/steps,d))continue
   const p=(k,x)=>place(origin+tau*k/steps,radius(origin+tau*k/steps,d)+x).setZ(z+.002)
   const width=d===.425?(city?.024:.016):.014
   lane(p(j,-width),p(j+1,-width),p(j+1,width),p(j,width),city?'#c4ad8c':'#ccb072')
   for(const s of [-1,1])lane(p(j,width*s),p(j+1,width*s),p(j+1,(width+.003)*s),p(j,(width+.003)*s),'#907655')
  }
 }
 const axes=[]
 const preferred=block?.primary??joints.find(id=>ports?.has(id))
 const bearing=origin+joints.indexOf(preferred)*tau/N
 const grid=wide?quarterStreets({...ctx,post},layout,bearing,z,lane,plazas,roll):
  layout&&blockStreets(layout,bearing,z,lane,plazas,roll)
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
  links.push(a)
  const sector=sectors[j],angle=a+pi/N
  if(city&&!grid){
   // Secondary streets join blocks between gates. Leave steep slopes as gardens.
   if(sector.slope<=1||sector.gate){
    links.push(angle)
    const side=(r,s)=>place(angle,r).add(V(-Math.sin(angle)*s,Math.cos(angle)*s,.002))
    const w=sector.gate?.014:.008
    lane(side(.205,-w),side(.205,w),side(radius(angle,.65),w),side(radius(angle,.65),-w),'#cbb28a')
   }
   const plaza=street(angle,.425).setZ(z+.003)
   plazas.push(plaza)
   const extent=sector.gate?.059:.038
   const corner=k=>plaza.clone().add(V(Math.cos(k*pi/4)*extent,Math.sin(k*pi/4)*extent,0))
   for(let k=0;k<8;k++)quad(plaza,corner(k),corner(k+.5),corner(k+1),sector.coast?'#afb5a7':k%2?'#ddc7a0':'#cbb694',roads)
   if(sector.coast||sector.gate)for(const sign of [-1,1]){
    const stand=place(angle+sign*.062,.474)
    for(const x of [-.012,.012])for(const y of [-.009,.009])post(stand.clone().add(V(x,y,0)),.001,0,.022,'#784830')
    post(stand,.021,.022,.009,sector.coast?'#326574':'#b55833',.006,4)
    post(stand,.014,0,.009,'#936643',.014,4)
   }
   // Allocate the strip beyond the outer road by local frontage and relief.
   const point=(x,y,h=0)=>place(angle,y).add(V(-Math.sin(angle)*x,Math.cos(angle)*x,h))
   const strip=(x,X,y,Y,h,c)=>quad(point(x,y,h),point(X,y,h),point(X,Y,h),point(x,Y,h),c)
   if(sector.coast){
    for(let k=0;k<24;k++)strip(k*.012-.144,k*.012-.1325,.685,.75,.003,k%2?'#b38a5d':'#ab8156')
    for(let k=-3;k<=3;k++)post(point(k*.045,.749),.004,0,.017,'#6f4933')
    strip(-.012,.012,radius(angle,.65),.692,.004,'#b38a5d')
   }else if(sector.slope>1||sector.zone==='林苑'){
    for(let k=0;k<3;k++){
     const y=.689+k*.03
     strip(-.144,.144,y,y+.028,.002,['#749552','#87964a','#62844e'][k])
     for(const sign of [-1,1])for(let t=0;t<7;t++)post(point(sign*(.02+t*.018),y+.013),.006,0,.008,roll(k*7+t)<.5?'#d6aa55':'#98576b',.009)
    }
   }else if(sector.gate){
    strip(-.117,.117,.69,.756,.002,'#b9a383')
    for(let k=0;k<8;k++)post(point((k-3.5)*.024,.729),.015,0,.019,'#916243',.014,4)
   }else{
    for(let k=0;k<8;k++)strip(k*.03-.12,k*.03-.094,.692,.747,.002,k%2?'#b18a42':'#d9b354')
   }
  }
  for(const s of [-1,1]){
   if(!grid){
    const light=place(a+s*.13,.47)
    post(light,.003,-.006,.039,'#51382a')
    post(light,.006,.033,.009,'#ffd488')
    post(light,.008,.042,.009,'#37505a',0)
   }
   if(wide||grid&&(sector.internal||sectors[(j+s+N)%N].internal))continue
   for(let k=0;k<5;k++){
    const tree=grid?place(a+s*(.25+r()*.23),.69+r()*.068):place(a+s*(.23+.065*k),.735+r()*.035)
    const size=.026+r()*.036
    post(tree,.003,-.02,.048,'#674534')
    post(tree,size*.32,.016,size,k%2?'#42623a':'#355b43',.002)
    post(tree,size*.25,.016+size*.4,size*.74,'#557a47',0)
   }
  }
  const pt=(d,w)=>place(a,d).add(V(-Math.sin(a)*w,Math.cos(a)*w,.003))
  const end=(w)=>along(j,.5+w*port.width,1).setZ((port.surface-streetZ)/unit*buildingScale)
  const width=port?end(1).distanceTo(end(-1))/2:.012
  const route={internal:sector.internal,neighbor:joints[j],a,width,port,sections:[]}
  routes.push(route)
  if(grid&&port)route.entry=grid.connect(a,width)
  // Sample the same smooth cross-section for both curbs and the carriageway.
  const section=(t,w)=>pt(.67,w*width).lerp(end(w),t)
  if(port)for(let k=0;k<=12;k++)route.sections.push([section(k/12,-1),section(k/12,1)])
  for(const [l,h,col] of [[-1,-.83,'#806348'],[-.83,.83,city?'#dec492':'#d7b781'],[.83,1,'#806348']]){
   if(!grid)lane(pt(.07,l*width),pt(.07,h*width),pt(.67,h*width),pt(.67,l*width),col)
   if(port)for(let k=0;k<12;k++){
    const u=k/12,v=(k+1)/12
    lane(section(u,l),section(u,h),section(v,h),section(v,l),col)
   }
  }
  if(block?.outside[j]&&!block.quay[j]&&!block.group.village){
   const level=(t)=>wide?z:((block.corners[j].level*(1-t)+block.corners[(j+1)%N].level*t)-streetZ)/unit*buildingScale
   const wall=(x,y,h)=>{
    const q=(t,v,r=1)=>along(j,t,r).setZ(level(t)+v)
    for(const d of [1,.972])quad(q(x,-.13,d),q(y,-.13,d),q(y,h,d),q(x,h,d),'#93867a')
    quad(q(x,h),q(y,h),q(y,h,.972),q(x,h,.972),'#bcb09c',roofs)
    for(const t of [x,y])quad(q(t,-.13),q(t,h),q(t,h,.972),q(t,-.13,.972),'#827568')
   }
   for(let k=0;k<36;k++)if(!port||Math.abs((k+.5)/36-.5)>(port.width+.018))wall(k/36,(k+1)/36,k%2?.056:.069)
  }
 }
 // Plan all secondary streets before testing individual footprints.
 const frontages=grid&&!wide?sharedStreets(routes,grid,z,lane,block,unit,rank):[]
 if(grid)grid.finish()
 const capacity=grid?.capacity
 const names=['银鹿旅店','熔星铁匠铺','月桂药房','烛塔书院','橡木商行','晨曦礼拜堂','风车面包坊','渡鸦公会','白桦裁缝铺','远行者驿站']
 const roofColors=['#8a4434','#a95137','#3b5969','#615070','#577471']
 function house(a,d,side,name,slot,role="home",keep=false,parcel=null){
  if(wide&&!keep&&!parcel&&!grid.remaining)return
  const band=slot.split('/')[0],j=Number(slot.split('/')[1])||0
  const adjacent=world.tiles[joints[j]]
  const hazard=isWater(adjacent[0])||Math.abs(adjacent[2]-world.tiles[site.tileId][2])>1
  let laneRadius=keep?(city?.205:.425):band==='court'?.205:side<0||d<.5?.425:.65
  const salt=plots.length*8
  const lot=parcel||(grid&&grid.lot(keep))
  if(lot){
   a=lot.angle;side=1;d=0;laneRadius=lot.setback
  }else if(!keep){
   a+=(roll(salt)-.5)*(band==='street'?.052:.025)
   if(band==='street')d=role==='shop'?.352:.306+roll(salt+1)*.032
   if(band==='estate')d=hazard?.51:.524+roll(salt+1)*.023
   if(band==='work')d=sectors[j].gate?.518:.544
   if(band==='street'){
    // The two sides of a wedge face different avenues.
    const frontage=sectors[(j+(slot.endsWith('/1')?1:0))%N]
    if(role==='home'&&frontage.gate)d=.342
    if(role==='home'&&frontage.green)d=.304+roll(salt+1)*.012
    // Keep the doorway and its approach outside the secondary lane.
    const axis=axes[j]+pi/N
    const sign=slot.endsWith('/1')?1:-1
    const clearance=(sectors[j].gate?.014:.008)+.044
    a=axis+sign*Math.max(Math.abs(a-axis),Math.atan2(clearance,d-.031))
   }
  }
  const center=lot?lot.center:place(a,d),u=V(-Math.sin(a)*side,Math.cos(a)*side),v=V(Math.cos(a)*side,Math.sin(a)*side)
  const w=keep?.068:wide?.031+roll(salt+2)*.004:band==='court'?.029:.032+roll(salt+2)*.007
  const b=keep?.054:wide?.029:band==='court'?.025:.031
  const floors=lot?.industry==='academy'?4:lot?.industry==='fort'?3:band==='outpost'?(role==='shop'&&rank>=4?2:1):band==='ward'?(role==='shop'||roll(salt+7)>.6?2:1):keep?(site.storeys??(world.generator>=1?Math.max(2,rank+1):3)):
   city&&(role==='academy'||band==='estate'||roll(salt+3)>.38)?(world.generator>=1?2+Math.floor(roll(salt+7)*(rank-1)):2):1
  const h=Math.max(keep&&floors===3?.09:.031,.03+.022*(floors-1))
  const p=(x,y,t)=>center.clone().addScaledVector(u,x).addScaledVector(v,y).add(V(0,0,t))
  const coords=(x,y)=>({x:(x-center.x)*u.x+(y-center.y)*u.y,y:(x-center.x)*v.x+(y-center.y)*v.y})
  const plot=Realm.dwelling({tile:site.tileId,index:plots.length,slot,role,name,profile,laneRadius,band,owner,center,a,side,d,keep,coords,w,b,p,h,floors})
  if(lot?.industry){
   plot.industry=lot.industry
   plot.host.job=estates[lot.industry][1]
   plot.rooms[0].name=estates[lot.industry][0]+'大厅'
   if(lot.industry==='academy')plot.role='academy'
  }
  plot.front=p(0,laneRadius,0)
  const frontage=lot?Math.round((Math.atan2(center.y,center.x)-origin)*N/tau+N)%N:j
  plot.zone=keep?'行政区':sectors[frontage].zone
  if(band==='work'){
   const craft=({'滨水区':'船具铺','商贸区':'商队货栈','坡地花园':'草药坊','林苑':'木作坊','工匠区':'金工坊','居住区':'纺织坊'})[plot.zone]
   plot.name=craft+' · '+(j+1)+(Number(slot.split('/')[2])>0?'东':'西')
   plot.host.name=craft+'掌柜'
  }
  const roof=({academy:'#495984',fort:'#414e57',mine:'#713c2c',port:'#417578',farm:'#ab5033'})[lot?.estate]
  const color=roof|| (keep?'#294968':profile==='nordic'?'#445562':profile==='adobe'?'#c8804b':roofColors[Math.floor(roll(salt+4)*roofColors.length)])
  // Architectural choices follow the address, never the drawing order.
  let token=world.terrainSeed^site.tileId
  for(const ch of slot)token=hash32(token^ch.charCodeAt(0))
  const farm=!city||lot?.zone?.endsWith('庄园')
  const culture=owner>=0?owner%5:-1
  const form=keep?'hall':role==='academy'?'spire':plot.shop?'market':
   !farm&&culture===1?'gable':!farm&&culture===3?'hip':
   farm?(token%2?'cottage':'gable'):band==='estate'||token%3===1?'hip':token%3?'gable':'townhouse'
  const banner=world.countries[owner]?.color
  const view={props,roads,quad,post,color,form,token,farm,estateRoof:roof,estate:lot?.estate,banner,culture}
  plot.banner=banner
  plot.form=form
  const first=props.pos.length
  plot.applyPose=realmViews.house(plot,view)
  if(typeof plot.applyPose!=='function')plot.applyPose=timberHouse(plot,view)
  plot.ranges=[first,...(plot.applyPose.doorRange||[first,first]),props.pos.length]
  plots.push(plot)
  const length=lot?lot.setback:Math.abs(radius(a,laneRadius)-d),path=role==='shop'||keep?.012:.0065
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
  if(!city&&!grid){
   for(let k=0;k<12;k++){
    const q=(x,y)=>place(a+x,y).setZ(z+.002)
    const x=-.24+k*.04
    lane(q(x,.53),q(x+.038,.53),q(x+.038,.65),q(x,.65),k%2?'#b18a42':'#d9b354')
   }
  }
 }
 // More connections support infill. Keep all legacy slots and their order.
 const satellite=grid&&block&&block.group.center!==site.tileId
 house(axes[0],0,1,satellite?'街区会馆':['','猎人营房','领主庄园','镇议事厅','城堡大厅','王宫正殿'][rank],"keep","keep",true)
 if(grid){
  const connections=sectors.filter(s=>s.internal).length
  const hazards=sectors.filter(s=>s.coast||s.slope>1).length
  const target=Math.min(capacity,wide?[0,11,22,38,60,82][rank]+connections*2-hazards:
   rank*7+connections*4+(satellite?0:5)-hazards*2)
  for(let k=0;plots.length<target;k++)house(0,.33,1,'街坊住宅 · '+(k+1),'infill/0/'+k)
 }
 for(const lot of frontages){
  if(!vacantFrontage(lot,plots,roads))continue
  const label=lot.shop?'街角商铺':'沿街住宅'
  house(0,.33,1,label+' · '+(plots.length+1),lot.slot,lot.shop?'shop':'home',false,lot)
 }
 // The settlement keeps its own scale when the countryside grows.
 // Remote frontages use the same doors, rooms and save keys as town houses.
 for(const lot of ctx.outskirts||[]){
  house(0,0,1,lot.name,lot.slot,lot.shop?'shop':'home',false,lot)
  plots.at(-1).zone=lot.zone
 }
 const grove=wide?grid.gardens(plots):[]
 for(const route of routes)if(route.port?.extension)route.sections.push(...route.port.extension)
 const jobs=['巡城卫士','炼金师','商旅','吟游诗人','信使','林地法师','铁匠','牧羊人']
 for(let k=0;k<rank*3+3;k++){
  const id=site.tileId*31+k
  locals.push({kind:'npc',key:site.tileId+'/citizen/'+k,id,banner:world.countries[owner]?.color,name:['艾琳','洛恩','芙蕾','塞拉','罗兰','诺尔','伊莎','莱奥','希尔','米拉','奥瑞','卡尔','塔莎','芬恩','雅拉','尤恩','薇拉','戴恩'][k],job:jobs[k%8],a:axes[0]+tau*k/(rank*3+3),d:city&&k%3===2?.65:.425})
 }
 // Stable local households. Each foreman lives on the same estate as
 // their workbench, even when a different district loads first.
 const given=['安娜','维克','黎娅','汤姆','梅芙','加恩','艾德','希娜','赛恩','露卡','莉塔','兰斯']
 for(const work of plots.filter(h=>h.industry)){
  const address=work.slot.split('/').slice(0,3).join('/')+'/'
  const crew=plots.filter(h=>h!==work&&h.slot.startsWith(address))
  if(!crew.length)continue
  const id=hash32(site.tileId*977+work.index)
  const home=crew.find(h=>/宿舍|农舍|旅舍|民居|卫兵营/.test(h.name))||crew.at(-1)
  const station=crew.find(h=>h.name.endsWith('酒馆'))||crew.find(h=>h!==home)||home
  const [,job,product]=estates[work.industry]
  locals.push({kind:'npc',key:site.tileId+'/guild/'+address+work.industry,id,
   name:given[id%given.length],job,product,duty:{home,work,station},a:work.a,d:0})
 }
 function walls(x,y,margin=.002){
  for(const house of plots){
   if(Math.abs(x-house.center.x)>.10+margin||Math.abs(y-house.center.y)>.10+margin)continue
   if(Realm.blocked(house,house.coords(x,y),margin))return true
  }
  for(const p of grove)if((x-p.x)**2+(y-p.y)**2<(.004+margin)**2)return true
  return false
 }
 const blocked=wide?(x,y)=>walls(x,y)||grid.onWater(V(x,y))&&!roads.sample(x,y):walls
 const network=streetNetwork(street,links,radii,blocked,paved,routes,grid)
 return {blocks:!!grid,canal:grid?.canal,bridges:grid?.bridges,onWater:grid?.onWater,layout:layout||"radial",plots,locals,z,axes,walls,routes,profile,city,network,street,sectors,plazas}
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

// Build a sparse road graph once per loaded district. Destination spurs are
// visibility checked so shortcuts cannot pass through a neighbouring house.
function streetNetwork(street,links,radii,walls,paved,routes,grid){
 const nodes=[],edges=[]
 const join=(i,j)=>{
  const d=nodes[i].distanceTo(nodes[j])
  edges[i].push([j,d]);edges[j].push([i,d])
 }
 if(grid){
  for(const p of grid.nodes){nodes.push(p.clone().setZ(0));edges.push([])}
  for(const [a,b] of grid.edges)join(a,b)
 }
 const headings=[...links].sort((a,b)=>a-b)
 const at=[]
 for(const r of radii){
  const stops=headings.map(a=>{
   edges.push([])
   return nodes.push(street(a,r).setZ(0))-1
  })
  headings.forEach((a,i)=>{
   const delta=(headings[i+1]??headings[0]+2*pi)-a
   if(!paved(a+delta/2,r))return
   const steps=Math.ceil(delta*r/.046)
   let prev=stops[i]
   for(let k=1;k<steps;k++){
    const next=nodes.push(street(a+k*delta/steps,r).setZ(0))-1
    edges.push([])
    join(prev,next)
    prev=next
   }
   join(prev,stops[(i+1)%stops.length])
  })
  if(at.length)stops.forEach((n,i)=>join(n,at.at(-1)[i]))
  at.push(stops)
 }
 // Use the actual paved centreline, including the shared boundary point.
 const exits=new Map()
 for(const route of routes){
  if(!route.sections.length)continue
  let prev=route.entry??at.at(-1)[headings.indexOf(route.a)]
  for(const section of route.sections){
   const [left,right]=section
   const next=nodes.push(left.clone().lerp(right,.5).setZ(0))-1
   edges.push([])
   join(prev,next)
   for(const spur of section.spurs||[]){
    const attach=(i,p)=>{
     const n=nodes.push(p.clone().setZ(0))-1
     edges.push([])
     join(i,n)
     return n
    }
    const hub=attach(spur.approach.reduce(attach,next),spur.hub)
    for(const front of spur.branches)attach(hub,front)
   }
   prev=next
  }
  exits.set(route.neighbor,nodes[prev])
 }
 function clear(a,b){
  const steps=Math.ceil(a.distanceTo(b)/.005)
  for(let k=1;k<steps;k++)if(walls(a.x+(b.x-a.x)*k/steps,a.y+(b.y-a.y)*k/steps))return false
  return true
 }
 function nearest(q){
  return nodes.map((p,i)=>[i,p.distanceToSquared(q)]).sort((a,b)=>a[1]-b[1]).find(([i])=>clear(q,nodes[i]))?.[0]
 }
 function path(start,end){
  const a=start.clone().setZ(0),b=end.clone().setZ(0)
  if(a.distanceTo(b)<.13&&clear(a,b))return [a,b]
  const source=nearest(a),goal=nearest(b)
  if(source==null||goal==null)return []
  const costs=new Map([[source,0]]),prev=[],open=new Set([source])
  while(open.size){
   let i
   for(const k of open)if(i==null||costs.get(k)<costs.get(i))i=k
   if(i===goal)break
   open.delete(i)
   for(const [n,w] of edges[i]){
    const cost=costs.get(i)+w
    if(cost>=(costs.get(n)??Infinity))continue
    costs.set(n,cost);prev[n]=i;open.add(n)
   }
  }
  if(!costs.has(goal))return []
  const result=[b]
  for(let i=goal;i!=null;i=prev[i])result.push(nodes[i])
  result.push(a)
  return result.reverse()
 }
 return {path,nodes,edges,exits}
}

// The x axis follows a real shared gate. Draw the graph and split frontage
// in this frame so a change of projection never changes a building key.
function blockStreets(layout,angle,z,lane,plazas,roll){
 const ribbon=layout==='ribbon',cols=ribbon?5:4
 const X=ribbon?.56:.48,Y=ribbon?.30:.48
 const rows=ribbon?[-Y,0,Y]:[-Y,-.24,0,.24,Y]
 const point=(x,y)=>V(x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),z)
 const nodes=[],edges=[],ids=new Map()
 function node(x,y){
  const key=[Math.round(x*1e5),Math.round(y*1e5)].join('/')
  if(!ids.has(key)){ids.set(key,nodes.length);nodes.push(point(x,y))}
  return ids.get(key)
 }
 function link(i,j,width){
  if(i===j)return
  const a=nodes[i],b=nodes[j],v=V(a.y-b.y,b.x-a.x,0).normalize().multiplyScalar(width)
  const side=(p,k)=>p.clone().addScaledVector(v,k).setZ(z+(width>.02?.003:.002))
  lane(side(a,-1),side(b,-1),side(b,1),side(a,1),width>.02?'#dec492':'#c4ad8c')
  edges.push([i,j])
 }
 // Cross streets split each terrace into two independently addressed rows.
 const lots=[]
 for(const y of rows){
  for(const sign of [-1,1]){
   if(Math.abs(y+sign*.1)>Y)continue
   for(const half of [-1,1])for(let k=0;k<cols;k++){
    const x=half*(.09+k*.098)
    if(y===0&&sign===1&&half===1&&(k===1||k===2))continue
    const setback=.064+.003*roll(lots.length+1700)
    lots.push({center:point(x,y+sign*setback),angle:angle-sign*pi/2,setback,
     order:Math.abs(y)*.7+roll(1900+lots.length)*.62})
   }
  }
 }
 lots.sort((a,b)=>a.order-b.order)
 const hall={center:point(.237,.082),angle:angle-pi/2,setback:.082}
 const xs=[-X,0,X]
 const horizontal=new Map(rows.map(y=>[y,new Set(xs)]))
 const vertical=new Map(xs.map(x=>[x,new Set(rows)]))
 for(const y of rows)plazas.push(point(0,y))
 function finish(){
  function line(values,at,width){
   const sorted=[...values].sort((a,b)=>a-b)
   for(let j=1;j<sorted.length;j++){
    const a=sorted[j-1],b=sorted[j],steps=Math.ceil((b-a)/.045)
    let prev=at(a)
    for(let k=1;k<=steps;k++){
     const next=at(a+(b-a)*k/steps)
     link(prev,next,width);prev=next
    }
   }
  }
  for(const [y,stops] of horizontal)line(stops,x=>node(x,y),y===0?.028:.012)
  for(const [x,stops] of vertical)line(stops,y=>node(x,y),x===0?.019:.012)
 }
 const square=(x,y)=>point(x,y).setZ(z+.0035)
 lane(square(-.046,-.046),square(.046,-.046),square(.046,.046),square(-.046,.046),'#dcc59c')
 function connect(a,width){
  const x=.67*Math.cos(a-angle),y=.67*Math.sin(a-angle)
  const end=node(x,y)
  const u=clamp(x,-X,X),v=clamp(y,-Y,Y)
  const start=node(u,v)
  if(Math.abs(y)>=Y)horizontal.get(v).add(u)
  else vertical.get(u).add(v)
  link(start,end,width)
  return end
 }
 return {nodes,edges,connect,finish,capacity:lots.length+1,lot:keep=>keep?hall:lots.shift()}
}

// Streets run parallel to shared edges. At a three-way corner two streets
// meet at the same inset vertex. Each building belongs to exactly one tile.
function sharedStreets(routes,grid,z,lane,block,unit,rank){
 const lots=[],N=routes.length,D=.67,half=.012
 const limit=D*Math.tan(pi/N)
 const corners=new Map()
 for(const r of routes){
  r.frontage=r.internal&&Math.abs(r.port.level-block.level)*buildingScale/unit<=.018
 }
 for(const [j,r] of routes.entries()){
  if(!r.frontage)continue
  const base=grid.nodes[r.entry],normal=V(Math.cos(r.a),Math.sin(r.a))
  const tangent=V(-normal.y,normal.x)
  const point=(x,y)=>base.clone().addScaledVector(tangent,x).addScaledVector(normal,y)
  for(const sign of [-1,1]){
   const k=(j+sign+N)%N,corner=(j+(sign>0?1:0))%N
   const joined=routes[k].frontage&&Math.abs(block.corners[corner].level-block.level)*buildingScale/unit<.018
   const length=joined?limit:Math.min(limit-.06,rank<3?.21:.31)
   const curb=(x,y)=>point(sign*x,y).setZ(z+.002)
   lane(curb(0,-half),curb(length,-half),curb(length,half),curb(0,half),'#cbb28a')
   let prev=r.entry
   const steps=Math.ceil(length/.04)
   for(let i=1;i<=steps;i++){
    let next=joined&&i===steps?corners.get(corner):undefined
    if(next===undefined){
     next=grid.nodes.push(point(sign*length*i/steps,0))-1
     if(joined&&i===steps)corners.set(corner,next)
    }
    grid.edges.push([prev,next]);prev=next
   }
   // Preserve a clear strip at bends and around the entrance to the main road.
   for(let i=0;i<5;i++){
    const x=.111+i*.099
    if(x>length-.014)break
    for(const side of [1,-1]){
     if(side<0&&(rank<3||x>limit-.145))continue
     const setback=side>0?.077:.069
     const center=point(sign*x,side*setback)
     if(routes.some(q=>center.x*Math.cos(q.a)+center.y*Math.sin(q.a)>Math.cos(pi/N)-.059))continue
     lots.push({center,setback,angle:r.a+(side>0?pi:0),shop:i===0&&side>0&&rank>=3,
      slot:'frontage/'+j+'/'+r.neighbor+'/'+sign+'/'+side+'/'+i})
    }
   }
  }
 }
 // A corner faces the intersection, with the plot entirely inside the
 // owning polygon even when a pentagon meets two hexagons.
 for(const [corner,node] of corners){
  const a=routes[corner].a-pi/N,setback=.09
  const center=grid.nodes[node].clone().addScaledVector(V(Math.cos(a),Math.sin(a)),setback)
  lots.push({center,setback,angle:a+pi,shop:rank>=4,slot:'corner/'+corner})
 }
 return lots
}

// A conservative clearance circle includes the roof overhang. Also keep
// the door path clear when a rectangular block runs close to a diagonal gate.
function vacantFrontage(lot,plots,roads){
 const {center,angle}=lot
 for(const h of plots){
  for(const d of [0,lot.setback]){
   const q=h.coords(center.x+d*Math.cos(angle),center.y+d*Math.sin(angle))
   if(Math.hypot(Math.max(0,Math.abs(q.x)-h.w),Math.max(0,Math.abs(q.y)-h.b))<(d?.02:.057))return false
  }
 }
 for(const x of [-.045,0,.045])for(const y of [-.038,0,.038]){
  if(roads.sample(center.x-x*Math.sin(angle)+y*Math.cos(angle),
                  center.y+x*Math.cos(angle)+y*Math.sin(angle)))return false
 }
 return true
}

// Full-size settlements. Lay down the street graph first, then split its
// frontages into addressable lots. All lengths are in walking model units.
function quarterStreets(ctx,layout,angle,z,lane,plazas,roll){
 const {props,site}=ctx
 const rank=rankOf(site),rural=rank<3,ribbon=layout==='ribbon'
 const water=ctx.joints.some(i=>isWater(world.tiles[i][0]))
 const X=V(Math.cos(angle),Math.sin(angle)),Y=V(-X.y,X.x)
 const point=(x,y,h=0)=>V(0,0,z+h).addScaledVector(X,x).addScaledVector(Y,y)
 const nodes=[],edges=[],streets=[],lots=[],canal=[],bridges=[],fields=[]
 const node=p=>nodes.push(p)-1
 function road(a,b,width,order=1){
  streets.push({a:nodes[a],b:nodes[b],start:a,end:b,width,order})
 }
 // A meandering millrace, with a wider turning basin beside the wharf.
 // Its banks and each crossing are sampled from this same line.
 const riverX=y=>(rural?-.145:-.326)+Math.sin(y*7+roll(660)*6)*.034+y*(rural?.14:.048)
 const port=site.model==='harbor'
 const riverEnd=1.22
 function bankWidth(y){
  const pool=Math.exp(-(((Math.abs(y)-1.015)/.162)**2))
  const inlet=clamp((y-.28)*3.8,0,1)
  const width=.039+.008*Math.cos(y*9)+.095*pool+(port?.057:.017)*inlet
  const bay=port&&y>.58?.245*Math.sin(pi*(y-.58)/(riverEnd-.58)):0
  return (width+bay)*Math.sqrt(clamp((riverEnd-Math.abs(y))/.116,0,1))
 }
 const onWater=(p,pad=0)=>{
  const y=p.dot(Y)
  return water&&Math.abs(y)<riverEnd+pad&&Math.abs(p.dot(X)-riverX(y))<bankWidth(y)+pad
 }
 function strip(a,b,width,height,color,field){
  const v=V(a.y-b.y,b.x-a.x).normalize().multiplyScalar(width)
  const at=(p,s)=>p.clone().addScaledVector(v,s).setZ(z+height)
  const l=at(a,-1),r=at(a,1),u=at(b,1),v2=at(b,-1)
  if(field)lane(l,r,u,v2,color)
  else props.quad(l,r,u,v2,color)
 }
 if(water){
  let prev
  for(let k=0;k<=104;k++){
   const y=(k/52-1)*riverEnd,x=riverX(y),w=bankWidth(y)
   const row=[-w-.014,-w,-w*.73,w*.73,w,w+.014].map(d=>point(x+d,y,.0003))
   if(prev)for(let j=0;j<5;j++){
    const color=['#d2be8c','#60bdb3','#318fa6','#60bdb3','#d2be8c'][j]
    props.quad(prev[j],prev[j+1],row[j+1],row[j],color,1+.028*Math.sin(k))
   }
   if(k%3===1&&w>.035){
    const x0=x+(roll(3210+k)-.5)*w,length=.009+roll(3510+k)*.028
    strip(point(x0-length,y),point(x0+length,y+.002),.001,.00055,'#86ced1',false)
   }
   prev=row;canal.push(point(x,y))
  }
  if(!rural){
   for(const y of (port?[.41,.52,.63,.73]:[.385,.55])){
    const x=riverX(y),w=bankWidth(y)
    const end=x+Math.min(w*.36,.08)
    strip(point(x-w-.018,y),point(end,y),.012,.0011,'#93613c',true)
    for(let d=x-w;d<end;d+=.011)strip(point(d,y-.012),point(d,y+.012),.0048,.0014,'#bc8651',false)
    for(const sign of [-1,1])for(const d of [x-w,end])ctx.post(point(d,y+sign*.011),.003,-.001,.016,'#724935',.003,5)
   }
  }
 }
 // Ribbons follow a single through street. In town the cross streets
 // alternate between through routes and short lanes around courtyards.
 const rows=rural?[0]:ribbon?[-.29,0,.29]:[-.45,-.226,0,.228,.45]
 const cols=rural?[-.57,-.32,-.02,.26,.56]:ribbon?[-.55,-.18,.18,.55]:[-.49,-.173,.165,.49]
 const main=rows.indexOf(0),phase=roll(703)*2*pi
 const junction=rows.map((y,j)=>cols.map((x,i)=>{
  const bend=Math.sin(5*x+phase)*(rural?.09:ribbon?.057:.052)
  const a=x+(roll(800+j*11+i)-.5)*.076+.097*y
  const b=y+bend+(roll(900+j*11+i)-.5)*(rural?.06:.043)
  const id=node(point(a,b))
  if(i===1||j===main&&i===2)plazas.push(nodes[id])
  return id
 }))
 for(const [j,row] of junction.entries())for(let i=0;i<row.length;i++){
  if(i)road(row[i-1],row[i],j===main?(rural?.017:.023):.012,j===main?0:1)
  if(j&&(!i||i===row.length-1||i===1||j%3!==1))road(junction[j-1][i],row[i],.011,2)
 }
 if(rural){
  for(const [i,sign] of [[1,1],[2,-1],[3,1],[1,-1]]){
   const a=junction[0][i],p=nodes[a]
   const b=node(p.clone().addScaledVector(X,(roll(330+i+sign*3)-.5)*.085).addScaledVector(Y,sign*(.335+.092*roll(100+i))))
   road(a,b,.009,1)
  }
 }
 const entrances=nodes.map((p,i)=>i)
 function connect(a,width){
  const dest=V(.67*Math.cos(a),.67*Math.sin(a),z),end=node(dest)
  const nearest=entrances.reduce((i,k)=>nodes[i].distanceToSquared(dest)<nodes[k].distanceToSquared(dest)?i:k)
  road(nearest,end,width,3)
  return end
 }
 const lineDistance=(p,a,b)=>{
  const v=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(v)/v.lengthSq(),0,1)
  return v.multiplyScalar(t).add(a).distanceTo(p)
 }
 function finish(){
  // Split the walking graph at regular stops so a front door can reach
  // a street without routing a path through the corner of a nearby house.
  const cross=new Map()
  for(const s of streets){
   const {a,b,width,order}=s,length=a.distanceTo(b),steps=Math.ceil(length/.026)
   let last=s.start
   for(let k=1;k<=steps;k++){
    const next=k===steps?s.end:node(a.clone().lerp(b,k/steps))
    const middle=nodes[last].clone().lerp(nodes[next],.5)
    const bridge=onWater(middle,.016)
    if(bridge){
     bridges.push(middle)
     const side=V(a.y-b.y,b.x-a.x).normalize()
     for(const sign of [-1,1]){
      const edge=p=>p.clone().addScaledVector(side,sign*(width-.001))
      strip(edge(nodes[last]),edge(nodes[next]),.0018,.004,'#855238',false)
      if(k%2===0)ctx.post(edge(nodes[next]),.0025,.001,.014,'#6c412d',.0025,5)
     }
    }
    if(!bridge&&!rural&&order<2){
     const tangent=b.clone().sub(a).normalize(),normal=V(-tangent.y,tangent.x)
     const stone=(u,d)=>nodes[last].clone().lerp(nodes[next],u).addScaledVector(normal,d).setZ(z+(order===0?.00285:.00224))
     for(const sign of [-1,1]){
      const curb=width*sign,inside=(width-.004)*sign
      strip(stone(0,curb),stone(1,curb),.0027,order===0?.0029:.0023,'#987e65',false)
      for(let i=0;i<3;i++){
       const l=i/3+.016,r=(i+1)/3-.016
       props.quad(stone(l,inside),stone(r,inside),stone(r,curb),stone(l,curb),i===1?'#ccb699':'#ead1ab')
      }
     }
     if(order===0&&k%5===1&&length>.18){
      const hook=(s,h)=>stone(.5,s*(width+.006)).add(V(0,0,h))
      for(const s of [-1,1]){
       ctx.post(hook(s,0),.0012,-.003,.055,'#674330',.0009,5)
       ctx.post(hook(s,0),.002,.055,.005,'#efb743',0,5)
      }
      const cord=(v,h)=>hook(v,.048+.007*v*v+h)
      for(let i=-4;i<=4;i++){
       const v=i/4.5
       props.quad(cord(v-.112,0),cord(v+.112,0),cord(v+.112,.0008),cord(v-.112,.0008),'#6b4a39')
       props.emit(cord(v-.093,0),cord(v+.093,0),cord(v,-.011),['#b34032','#f6bc53','#237877'][(i+k+6)%3])
      }
     }
    }
    const color=bridge?k%2?'#b9804e':'#c99157':order===0||order===3?'#efcf92':rural?'#d7b779':'#dfbf92'
    strip(nodes[last],nodes[next],width,order===3?.003:order===0?.0026:.002,color,true)
    edges.push([last,next]);last=next
   }
   for(const p of [a,b])cross.set(p,Math.max(cross.get(p)||0,width))
  }
  // Cap only the actual carriageway. A small cobbled square surrounds
  // the hall, with the same walkable surface as its approaches.
  for(const [p,width] of cross){
   const r=p===plazas[main]?Math.max(width,rural?.025:.037):width
   const rim=k=>p.clone().add(V(Math.cos(k*pi/6)*r,Math.sin(k*pi/6)*r,.0031))
   for(let k=0;k<12;k+=2)lane(p.clone().setZ(z+.0031),rim(k),rim(k+1),rim(k+2),onWater(p)?'#bf8751':width>.016?'#efcf92':rural?'#d7b779':'#dfbf92')
  }
  // Assign the hall first and reserve the space taken by its two towers.
  // The projected half extents include eaves and room to open the door.
  const sorted=streets.slice().sort((a,b)=>a.order-b.order||a.a.lengthSq()-b.a.lengthSq())
  function candidate(s,at,sign,hall){
   const tangent=s.b.clone().sub(s.a).normalize(),front=s.a.clone().addScaledVector(tangent,at)
   const side=V(-tangent.y,tangent.x).multiplyScalar(sign)
   const setback=hall?.087:rural?.07+roll(1001+lots.length)*.028:.064+roll(1140+lots.length)*.006
   const center=front.clone().addScaledVector(side,setback)
   const w=hall?.095:.041,b=hall?.061:.037
   if(ctx.roads.sample(center.x,center.y)||Math.hypot(center.x,center.y)>.738||onWater(center,w+.018)||onWater(front,.015))return
   for(const other of streets){
    if(other===s)continue
    const clearance=other.width+(hall?.09:.05)
    if(lineDistance(center,other.a,other.b)<clearance)return
   }
   for(const lot of lots){
    const delta=center.clone().sub(lot.center)
    const separated=[tangent,side,lot.tangent,lot.side].some(axis=>
     Math.abs(delta.dot(axis))>=w*Math.abs(axis.dot(tangent))+b*Math.abs(axis.dot(side))+
       lot.w*Math.abs(axis.dot(lot.tangent))+lot.b*Math.abs(axis.dot(lot.side)))
    if(!separated)return
   }
   const angle=Math.atan2(-side.y,-side.x)
   lots.push({center,angle,setback,tangent,side,w,b,priority:s.order*.19+roll(1600+lots.length)*.42+Math.hypot(center.x,center.y)*.28})
   return true
  }
  for(const s of sorted){
   const half=s.a.distanceTo(s.b)/2
   if(candidate(s,half,1,true)||candidate(s,half,-1,true))break
  }
  for(const s of sorted){
   const length=s.a.distanceTo(s.b)
   const count=Math.floor((length-(rural?.047:.079))/(rural?.097:.085))
   for(const sign of [-1,1]){
    const offset=(roll(2400+s.start*11+sign)-.5)*.034
    for(let i=0;i<count;i++){
     candidate(s,length/2+offset+(i-(count-1)/2)*(rural?.097:.083),sign,false)
    }
   }
  }
  hall=lots.shift()
  lots.sort((a,b)=>a.priority-b.priority)
  // On the village outskirts, fit strips of crops between side lanes
  // and leave space at the banks for the towpath.
  if(rural||ribbon&&!port){
   for(const sign of [-1,1])for(let i=0;i<5;i++){
    const x=(i-2)*.217,y=sign*(rural?.45:.52)+.043*Math.sin(i+phase)
    const center=point(x,y)
    if(onWater(center,.137)||streets.some(s=>lineDistance(center,s.a,s.b)<.144)||
     [...lots,hall].some(l=>l&&center.distanceTo(l.center)<.17))continue
    fields.push(center)
    const p=(a,b)=>point(x+a+.14*b,y+b+.078*a,.0004)
    const crop=['#e0b55a','#b7b952','#9eba52','#d39746'][Math.floor(roll(299+i*2+sign)*4)]
    const edge=(u,sign)=>sign*(.074+.016*Math.sin(16*u+i))
    for(let m=0;m<11;m++){
     const u=-.089+m*.016,v=u+.015
     props.quad(p(u,edge(u,-1)),p(v,edge(v,-1)),p(v,edge(v,1)),p(u,edge(u,1)),crop,m%2?1:.9)
    }
   }
  }
 }
 // Reserve vegetation only on unused ground, after the final gate
 // approaches, door paths, and field boundaries are known.
 function gardens(plots){
  const homes=plots.filter(h=>Math.hypot(h.center.x,h.center.y)<1)
  const trees=[]
  const clear=(x,y)=>!ctx.roads.sample(x,y)&&!ctx.roofs.sample(x,y)
  for(let k=0;k<(rural?660:410);k++){
   const a=roll(8110+k)*pi*2,r=Math.sqrt(roll(9450+k))*.963
   const p=point(r*Math.cos(a),r*Math.sin(a))
   const x=p.x,y=p.y
   if(!clear(x,y)||onWater(p,.036)||fields.some(f=>f.distanceTo(p)<.14))continue
   if(!rural&&r<.59&&roll(7600+k)>.25)continue
   if(streets.some(s=>lineDistance(p,s.a,s.b)<s.width+.048))continue
   if(homes.some(h=>p.distanceTo(h.center)<(h.keep?.145:.093))||trees.some(q=>q.distanceTo(p)<.074))continue
   if(!clear(x+.045,y)||!clear(x-.045,y)||!clear(x,y+.045)||!clear(x,y-.045))continue
   const size=.021+roll(6100+k)*.028
   if(Math.abs(r-.87)<.04&&!rural)continue
   const floor=ctx.floor.sample(x,y)
   if(!floor||Math.abs(floor.z-z)>.003)continue
   trees.push(p)
   ctx.post(p,.004,-.003,size*1.4,'#744b30',.004,5)
   const color=ctx.t===SNOW?'#4e7170':ctx.t===SAND?'#719348':['#386645','#587e42','#81a54c','#457848'][k%4]
   ctx.post(p,size*.73,size*.77,size*.47,color,size,7)
   ctx.post(p,size,size*1.24,size*.75,color,size*.38,7)
  }
  return trees
 }
 let hall
 return {nodes,edges,connect,finish,canal,bridges,onWater,gardens,
  get remaining(){return lots.length},get capacity(){return lots.length+1},lot:keep=>keep?hall:lots.shift()}
}
