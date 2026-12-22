'use strict'

// One continuous walkable polygon. XY and Z stay in the same model units
// as the older villages. Only the distance to the outer ring increases.
function expanseLand(ctx){
 const {src,civil,b,t,site,built,block,span,along,extent,base,smooth,noise,wet,fire,
  floor,roads,roofs,ground,props,random}=ctx
 const {scale:R,edges,streetZ,unit,seams,baseZ}=src,N=edges.length
 const ring=ctx.ring.map(v=>v.clone().multiplyScalar(R))
 const ports=civil?ctx.ports:null,rank=rankOf(site)
 const settlement=built&&!isWater(t)&&!isHot(t)&&t!==PIT
 const gates=new Map(),outskirts=[],places=[],reserved=[],routes=[]
 const steps=36,rad=k=>1+(k-1)*(R-1)/(steps-1)
 const rng=k=>hash32(world.terrainSeed^Math.imul(src.i+1,15485863)^Math.imul(k+1,19609))/4294967296
 const level=port=>(port.surface-streetZ)/unit*buildingScale
 const deck=block?(block.level-streetZ)/unit*buildingScale:0
 let low=Infinity,high=-Infinity
 function pave(a,b,c,d,color){
  props.quad(a,b,c,d,color)
  roads.put(a,b,c,color);roads.put(a,c,d,color)
 }
 function facet(a,b,c){
  // Do not let the last pair of civic vertices paint an entire
  // countryside triangle as town paving.
  let color=a.color===b.color||a.color===c.color?a.color:b.color
  if(settlement&&extent(a.x,a.y)<=1.001){
   if(extent(b.x,b.y)>1.001)color=b.color
   else if(extent(c.x,c.y)>1.001)color=c.color
  }
  floor.put(a,b,c,color)
  ground.emit(a,b,c,color,.97+.12*noise(a.x,a.y,.28)+.055*(random()-.5))
 }
 // Spill ordinary hills, meadow and glades across a tile rather than
 // flattening its entire countryside to the level of a city square.
 function land(j,u,r){
  const d=r/R,p=along(j,u,r),x=p.x,y=p.y
  let {z,color}=base(x/R,y/R)
  const rough=noise(x,y,.16)+noise(x,y,.47)*.46+noise(x,y,.96)*.18
  if(!wet(color)&&!fire(color)){
   if(t===MOUNTAIN||t===VOLCANO){
    z+=Math.max(0,z)*1.75+rough*.27
    if(t===MOUNTAIN&&!b.manual&&localClimate(src,src.environment(j,u,d),z).frost+rough*.09>.9)color='#eef5fa'
   }else if(t===PIT)z=z*2.4+rough*.08
   else if(t===PLAIN||t===FOREST||t===SAND||t===SNOW){
    z+=rough*(t===PLAIN?.085:t===FOREST?.18:.12)
    const cover=src.environment(j,u,d).cover
    if(t===FOREST&&rough<-.31)color='#91ad63'
    if(t===PLAIN&&rough>.66-cover)color='#679352'
    if(t===PLAIN&&rough<-.58)color='#c3b55e'
   }
  }
  if(hub){
   z=deck-.001+(z-deck+.001)*smooth((r-(millpond?2:1))/3)
   if(r<=1&&settlement)color=rank<=2?'#9ebc6b':rank===3?'#a8b371':'#b1b37a'
  }
  if(span)z=Math.min(z,Math.min(level(span.first),level(span.last))-.08)
  z+=(seams[j](u)-baseZ-z)*smooth((d-.52)/.48)
  p.z=z;p.color=color
  return p
 }
 const millpond=settlement&&edges.some(n=>isWater(world.tiles[n][0]))
 const hub=!span&&(settlement||ports?.size)
 const insideRoads=settlement?Math.max(1,rank-1):0
 const order=edges.map((id,j)=>({j,score:(ports?.has(id)?4:habitable(world.tiles[id][0])?2:0)+rng(j+41)})).sort((a,b)=>b.score-a.score)
 const localRoutes=new Set(order.slice(0,insideRoads).map(o=>o.j))
 // One graded terrace supports a group of actual houses with their own
 // interiors. The first lot faces the access road, others share its frontage.
 function hamlet(j,k,center,forward,side,zone,kind){
  const count=rank>=4?5:rank>=2?3:2
  const a=Math.atan2(side.y,side.x)
  const view=forward.clone().addScaledVector(side,.36)
  const point=center.clone().addScaledVector(forward,-.12)
  places.push({name:zone,point,heading:Math.atan2(-view.x,view.y)})
  for(const sign of [-1,1]){
   if(sign>0||kind!=='farm')wayside(ctx,center,forward,side,kind,sign)
   const at=(x,y)=>center.clone().addScaledVector(side,x*sign).addScaledVector(forward,y)
   for(let l=0;l<count;l++){
    const offset=(l-(count-1)/2)*.112
    const setback=.074+rng(821+31*j+l+17*k+sign*7)*.027
    const location=at(setback,offset)
    location.z-=.00045
    const shop=kind==='market'||l===0&&sign===1
    const goods=['香料铺','织布坊','皮货行','面包房','陶器铺','旅店','木工坊','酒馆','药草铺','杂货商']
    const title=shop?zone+' · '+(kind==='inn'?'旅舍':kind==='farm'?'粮仓':goods[l+(sign<0?count:0)]):zone+' · 民居 '+(l+1+(sign<0?count:0))
    outskirts.push({center:location,angle:a+(sign>0?pi:0),setback,
     zone,shop,name:title,slot:'outpost/'+j+'/'+k+'/'+sign+'/'+l})
   }
   for(let l=0;l<8;l++){
    const y=-.308+l*.077
    const patch=(x,v)=>at(x,v).setZ(center.z-.0003)
    props.quad(patch(.19,y),patch(.41,y),patch(.41,y+.073),patch(.19,y+.073),
     t===SAND?'#ac8649':['#cba451','#b9bb59','#84a04d','#d4b868'][Math.floor(rng(320+j*59+k+l)*4)])
   }
  }
  reserved.push({x:center.x,y:center.y,r:.58})
 }
 // Both halves of a fan share the same roadbed vertices. Approach height,
 // width and end coordinates come from the common edge, even on a pentagon.
 for(let j=0;j<N;j++){
  const id=edges[j],port=ports?.get(id)
  const road=!span&&(port||localRoutes.has(j))
  const end=port?steps:16
  // The shared edge is kilometres beyond the gate. Grade a final strip
  // on each bank of a joined settlement, using the common street level.
  const joined=settlement&&port&&block&&!block.outside[j]
  const width=port?.width??.018
  const inner={width,surface:streetZ+(deck+.003)*unit/buildingScale,level:streetZ+deck*unit/buildingScale,extension:[]}
  if(road&&settlement)gates.set(id,inner)
  const forward=along(j,.5,1).normalize(),side=ctx.ring[(j+1)%N].clone().sub(ctx.ring[j]).normalize()
  const chord=ctx.ring[j].distanceTo(ctx.ring[(j+1)%N])
  const mid=4+Math.floor(rng(51+j)*3),far=10+Math.floor(rng(68+j)*4)
  const stops=road&&settlement?[mid,...(rank>=2?[far]:[]),...(rank>=4&&port?[21+Math.floor(rng(92+j)*8)]:[])]:[]
  const heights=[],bends=[]
  if(road){
   for(let k=1;k<=end;k++){
    const f=(k-1)/(end-1),atEdge=port?level(port):0
    heights[k]=deck+.003+(atEdge-deck-.003)*smooth(f)+.048*Math.sin(2*pi*f)*Math.sin(pi*f)
    bends[k]=(rng(111+j)-.5)*2*Math.sin(pi*f)**2*Math.sin(3*pi*f)
   }
   if(millpond)heights[2]=heights[1]
   if(joined){
    bends[end-1]=0;heights[end-1]=heights[end]
   }
   for(const k of stops)for(const n of [k-1,k+1]){
    heights[n]=heights[k];bends[n]=bends[k]
   }
  }
  const lineOfRoad=[]
  if(road){lineOfRoad.neighbor=id;routes.push(lineOfRoad)}
  let prev,shoulder
  for(let k=1;k<=steps;k++){
   const r=rad(k),active=road&&k<=end
   const shift=active?bends[k]:0
   const half=active?Math.min(.46,.185+(r-1)*.23):0
   const line=[]
   for(let n=-k;n<=k;n++){
    const s=n/k
    // Avoid displacing either ray of the fan. On the final row both
    // neighbors use the ordinary equally spaced samples, in reverse.
    const offset=k===steps?0:(shift+Math.sign(n)*half)*(1-Math.abs(s))
    const u=(1+s)/2+offset/(r*chord)
    const p=land(j,u,r)
    if(active&&k<steps&&Math.abs(n)<=1){
     p.z=heights[k]-(k===1||millpond&&k===2?.004:.00065)
     if(stops.some(m=>Math.abs(m-k)<=1))p.color='#a5ad60'
     if(joined&&k===end-1)p.color='#b6ae79'
    }
    low=Math.min(low,p.z);high=Math.max(high,p.z)
    line.push(p)
   }
   if(k===2&&settlement){
    // Transition over the road shoulder with ordinary grass and scrub.
    for(const p of line)if(t===PLAIN||t===FOREST)p.color=t===FOREST?'#73965b':'#93b964'
   }
   if(!prev){
    const c=land(j,.5,0)
    for(let n=0;n<2;n++)facet(c,line[n],line[n+1])
   }else{
    // Each new row has one additional triangle per half at the outside.
    for(let n=0;n<2*k;n++){
     const m=clamp(n-1,0,prev.length-1)
     facet(prev[m],line[n],line[n+1])
     if(n>0&&n<2*k-1)facet(prev[m],line[n+1],prev[m+1])
    }
   }
   prev=line
   if(!active)continue
   const section=[-1,1].map(sign=>along(j,.5+(shift/chord+sign*width)/r,r).setZ(heights[k]))
   lineOfRoad.push(section[0].clone().lerp(section[1],.5))
   if(shoulder){
    pave(shoulder[0],section[0],section[1],shoulder[1],rank>=3?'#e0bf84':'#ceb17c')
    inner.extension.push(section)
   }
   shoulder=section
   if(joined&&k===end){
    const boundary=lineOfRoad.at(-1),key=[src.i,id].sort((a,b)=>a-b).join('-')
    const name='界街'+(id+1)
    const siteAt=d=>boundary.clone().addScaledVector(forward,-d)
    places.push({name,point:siteAt(.32),heading:Math.atan2(-forward.x,forward.y)})
    reserved.push({...siteAt(.31),r:.42})
    for(const sign of [-1,1])for(let l=0;l<(rank>=3?5:3);l++){
     const setback=.077+.016*rng(901+j*41+sign*6+l)
     const center=siteAt(.064+.116*l).addScaledVector(side,sign*setback)
     center.z-=.0005
     const shop=l===0&&rank>=3
     outskirts.push({center,angle:Math.atan2(-sign*side.y,-sign*side.x),setback,
      zone:'界街',name:shop?(sign===1?'商队货栈':'过路客栈'):'界街住宅 · '+(l*2+(sign===1?1:2)),shop,
      slot:'frontage/'+j+'/'+key+'/'+sign+'/'+l})
    }
   }
   if(stops.includes(k)){
    const center=section[0].clone().lerp(section[1],.5)
    const names=k===mid?(t===FOREST?['松木','榉林','杉溪','林泉','绿荫','桦谷']:['金穗','麦田','丰谷','南瓜','荞麦','风车']):
     k===far?['白鹿','银蹄','橡木','远帆','晚星','青鸟']:['灰塔','双桥','长风','星灯','云顶','晨露']
    const zone=names[(j+src.i)%N]+(k===mid?'庄园':k===far?'驿站':'集市')
    hamlet(j,k,center,forward,side,zone,k===mid?'farm':k===far?'inn':'market')
   }
  }
 }
 const district=block&&{...block,corners:block.corners.map(p=>({...p,level:block.level}))}
 const town=settlement?borough({props,roads,roofs,floor,site,block:district,joints:edges,along,ports:gates,streetZ,unit,random,outskirts}):null
 if(town){
  const avenue=town.routes.find(r=>r.port)
  const point=V(Math.cos(avenue.a)*.67,Math.sin(avenue.a)*.67,deck+.003)
  places.unshift({name:site.name||structures[site.model],point,heading:avenue.a+pi/2})
 }else if(hub){
  // A trail or bridge landing carries on to its meeting point.
  for(const [id,port] of ports){
   const j=edges.indexOf(id),pair=[-1,1].map(s=>along(j,.5+s*port.width,1).setZ(deck+.003))
   const left=pair[0].clone().sub(pair[1]).multiplyScalar(.5).setZ(deck+.003)
   pave(left,pair[0],pair[1],V(-left.x,-left.y,left.z),'#ceb17c')
  }
 }
 if(span){
  const edge=(id,port,s)=>along(edges.indexOf(id),.5+s*port.width/R,R).setZ(level(port))
  const at=(u,s)=>edge(span.from,span.first,s).lerp(edge(span.to,span.last,-s),u).add(V(0,0,.19*Math.sin(pi*u)))
  routes.push(Array.from({length:97},(_,k)=>at(k/96,0)))
  for(let k=0;k<96;k++){
   const u=k/96,v=(k+1)/96
   pave(at(u,-1),at(u,1),at(v,1),at(v,-1),k%2?'#b88152':'#d6a56e')
   for(const s of [-1,1]){
    const a=at(u,s),b=at(v,s)
    props.quad(a,b,b.clone().add(V(0,0,-.032)),a.clone().add(V(0,0,-.032)),'#836852')
    if(k%2===0){
     const foot=floor.sample(a.x,a.y)?.z??a.z-.3
     props.quad(a,b,b.clone().setZ(foot-.05),a.clone().setZ(foot-.05),'#9c8972')
    }
   }
  }
  places.push({name:'长桥',point:at(.5,0),heading:0})
 }
 function footing(x,y){
  const lane=roads.sample(x,y)
  if(lane)return {...lane,road:true}
  if(town?.onWater(V(x,y)))return {wet:true,z:deck+.0003,color:'#318fa6'}
  const p=floor.sample(x,y)||{z:0,color:b.color}
  return {...p,wet:wet(p.color),hot:fire(p.color)}
 }
 const terrain={...ctx,town,ports,joints:edges,ring,footing,low,high,bottom:low,places,reserved,routes,
  obstacles:[],extent:(x,y)=>extent(x,y)/R,along:(j,u,d)=>along(j,u,d*R)}
 expanseScenery(terrain,rng)
 return terrain
}

// Landmarks are individual features of the same polygon. Every anchor uses
// the walker's triangulated surface and has a clear approach on its south.
function expanseScenery(terrain,rng){
 const {t,b,places,src,reserved,props,footing,extent,roofs,noise,roads}=terrain
 const ice=t===SNOW||b.key==='polar'||b.key==='glacierLake'
 const hot=isHot(t),water=isWater(t)
 const names=ice?['霜晶林','冰封石门','碎冰滩']:hot?['熔火晶簇','焦岩石阵','黑曜石柱']:
  water?['星辉礁','风化石门','潮汐岩群']:t===FOREST?['千年古树','苔石环','月光晶洞']:
  t===SAND?['琥珀石柱','沙海遗迹','风蚀岩群']:t===PIT?['深谷晶簇','断崖遗迹','玄武岩林']:
  t===MOUNTAIN?['星岩峰','山口石门','云上石林']:['古橡树','旅人石阵','月辉晶簇']
 const stone=ice?'#8db5c8':hot?'#4e3b48':t===SAND?'#bc834e':'#817d75'
 function column(x,y,z,w,h,color,tip){
  const at=(k,r,h)=>V(x+Math.cos(k*pi/3)*r,y+Math.sin(k*pi/3)*r,z+h)
  for(let k=0;k<6;k++){
   const a=at(k,w,-.055),b=at(k+1,w,-.055),c=at(k+1,w*.76,h),d=at(k,w*.76,h)
   props.quad(a,b,c,d,color,.83+.18*Math.cos(k))
   const top=V(x+w*.32,y,z+h+(tip?w*1.9:.001))
   props.emit(d,c,top,tip||color,1.12)
   roofs.put(d,c,top,color)
  }
 }
 const turn=rng(541)*pi*2,settlements=places.length
 for(let k=0;k<3;k++){
  for(let tryN=0;tryN<18;tryN++){
   const a=turn+k*2*pi/3+tryN*.19,r=src.scale*(.33+.4*rng(670+k*31+tryN))
   const x=Math.cos(a)*r,y=Math.sin(a)*r
   if(extent(x,y)>.84||reserved.some(p=>Math.hypot(p.x-x,p.y-y)<1))continue
   if(terrain.routes.some(line=>line.some((a,n)=>{
    if(!n)return false
    const v=line[n-1],dx=a.x-v.x,dy=a.y-v.y
    const k=clamp(((x-v.x)*dx+(y-v.y)*dy)/(dx*dx+dy*dy),0,1)
    return Math.hypot(x-v.x-k*dx,y-v.y-k*dy)<.48
   })))continue
   const z=footing(x,y).z
   if(k===0&&(t===FOREST||t===PLAIN)){
    column(x,y,z,.024,.145,'#67432f')
    for(let j=0;j<8;j++){
     const v=j*pi/4
     column(x+.046*Math.cos(v),y+.046*Math.sin(v),z+.14,.053,.04+rng(j+605)*.07,j%2?'#507b43':'#79a84e')
    }
   }else if(k===1){
    for(let j=0;j<10;j++){
     const v=j*pi/6-pi/4,X=x+.14*Math.cos(v),Y=y+.14*Math.sin(v)
     column(X,Y,footing(X,Y).z,.017,.04+.058*rng(j+723),stone)
    }
   }else{
    const crystal=k===0||t===FOREST||t===PLAIN
    for(let j=0;j<18;j++){
     const v=j*2.4,X=x+.011*j*Math.cos(v),Y=y+.009*j*Math.sin(v)
     column(X,Y,footing(X,Y).z,.016+.018*rng(j+617),.042+.16*(1-j/18)*rng(j+712),
      crystal?(hot?'#b54935':ice?'#73b3d5':'#6d83bc'):stone,crystal?(hot?'#ffe453':'#abffff'):null)
    }
   }
   const approach=V(x,y-.23,footing(x,y-.23).z)
   reserved.push({x,y,r:.34})
   places.splice(Math.min(settlements+k,2+3*k),0,{name:names[k],point:approach,heading:0})
   break
  }
 }
 // Detail follows the visitor. Sampling is based only on world seed,
 // tile and metre coordinates; moving the window never re-rolls a tree.
 terrain.populate=(cx,cy)=>{
  const data=terrain.batch(false),trees=[]
  const pitch=.055,ix=Math.round(cx/pitch),iy=Math.round(cy/pitch)
  for(let i=ix-16;i<=ix+16;i++)for(let j=iy-16;j<=iy+16;j++){
   const key=Math.imul(i,73856093)^Math.imul(j,19349663)
   const roll=n=>rng(key+Math.imul(n,9059))
   const x=(i+roll(1)*.76)*pitch,y=(j+roll(2)*.76)*pitch
   if(extent(x,y)>.9999||terrain.town&&Math.hypot(x,y)<1.04||reserved.some(p=>Math.hypot(p.x-x,p.y-y)<p.r))continue
   const g=footing(x,y),z=g.z
   if(g.road||roads.sample(x+.026,y)||roads.sample(x-.026,y)||roads.sample(x,y+.026)||roads.sample(x,y-.026))continue
   if(g.wet||g.hot){
    if(roll(3)<.24)data.emit(V(x-.021,y,z+.002),V(x+.014,y,z+.002),V(x,y+.005,z+.004),g.hot?'#ffb52a':'#96e9ef')
    continue
   }
   const grove=noise(x,y,.95)*.3+noise(x,y,.22)*.35
   const wooded=t===FOREST||t===PLAIN||t===MOUNTAIN||water
   const chance=t===FOREST?.53+grove:t===PLAIN?.067+grove*.56:.095+grove*.39
   if(wooded&&roll(4)<chance){
    const env=terrain.climateAt(x,y,z)
    if(t===FOREST&&b.manual||roll(5)<env.forest){
     const kind=t===FOREST&&b.manual&&b.key!=='mixed'?b.key:roll(6)<env.pine?(env.temperature<6?'cedar':'pine'):roll(7)<.35?'birch':'oak'
     const s=(.034+.06*roll(8))*env.vigor
     const tree={kind,x,y,z,r:s*.092+.002,crown:s*.4,height:s*1.2,start:data.pos.length}
     const point=([a,b,h])=>V(x+a,y+b,z+h)
     details({...b,type:FOREST,random:roll},(a,d,e,col,m)=>data.emit(point(a),point(d),point(e),col,m),
      [{x:0,y:0,height:s,width:s*.86,kind}])
     tree.end=data.pos.length;trees.push(tree)
     continue
    }
   }
   if((t===PLAIN||t===FOREST||t===MARSH)&&roll(9)>.12){
    const color=roll(11)<.04?'#ffd960':grove>.05?'#759b41':'#a0b747'
    for(let n=0;n<4;n++){
     const v=n*pi/2
     data.emit(V(x-.002,y,z-.003),V(x+.002,y+.002,z-.003),V(x+.006*Math.cos(v),y+.006*Math.sin(v),z+.003+.007*roll(n+12)),color)
    }
   }else if(roll(13)<.15){
    const w=.004+roll(12)*.016,tip=V(x,y,z+w*(ice?2:.72))
    for(let n=0;n<5;n++){
     const rock=k=>V(x+w*Math.cos(k*2*pi/5),y+w*Math.sin(k*2*pi/5),z-w*.42)
     data.emit(rock(n),rock(n+1),tip,ice?'#d3eaf6':stone,.8+.25*roll(n+6))
    }
   }
  }
  return {data,trees}
 }
}
// A few silhouette-defining details at the entrances to the outlying streets.
// Keep the carriageway clear and reuse the same roof field for collisions.
function wayside(terrain,center,forward,side,kind,sign){
 const {props,roofs}=terrain
 const point=(x,y,z)=>center.clone().addScaledVector(side,sign*x).addScaledVector(forward,y).setZ(center.z+z)
 function box(x,y,w,d,z,h,color){
  const p=(a,b,H)=>point(x+a*w,y+b*d,H)
  const loops=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const base=loops.map(([a,b])=>p(a,b,z)),top=loops.map(([a,b])=>p(a,b,h))
  for(let k=0;k<4;k++){
   const n=(k+1)%4
   props.quad(base[k],base[n],top[n],top[k],color,k%2?.8:1)
  }
  props.quad(...top,color)
  if(h>.019){
   roofs.put(top[0],top[1],top[2],color)
   roofs.put(top[0],top[2],top[3],color)
  }
 }
 const wood='#70442f'
 if(kind==='farm'){
  // Four sails face the lane above the grain fields.
  const x=.145,y=.325
  box(x,y,.025,.025,-.003,.105,'#efdaae')
  box(x,y,.027,.027,.098,.106,wood)
  const peak=point(x,y,.139)
  for(let j=0;j<4;j++){
   const corner=k=>point(x+.044*Math.cos((k+.5)*pi/2),y+.044*Math.sin((k+.5)*pi/2),.106)
   props.emit(corner(j),corner(j+1),peak,'#a9553a',.8+.14*j)
  }
  box(x-.032,y,.014,.005,.087,.098,wood)
  for(let k=0;k<4;k++){
   const a=.6+k*pi/2
   const blade=(r,v)=>point(x-.047,y+r*Math.cos(a)-v*Math.sin(a),.092+r*Math.sin(a)+v*Math.cos(a))
   props.quad(blade(0,-.002),blade(.081,-.002),blade(.081,.002),blade(0,.002),wood)
   props.quad(blade(.021,.002),blade(.081,.002),blade(.081,.019),blade(.027,.011),'#fff2ce')
  }
 }else if(kind==='market'){
  for(let k=0;k<3;k++){
   const y=.294+k*.058
   box(.081,y,.012,.021,-.001,.006,wood)
   for(const end of [-1,1])box(.09,y+.021*end,.001,.001,0,.018,wood)
   for(let n=0;n<6;n++){
    const u=y-.024+n*.008
    props.quad(point(.092,u,.018),point(.092,u+.008,.018),point(.06,u+.008,.014),point(.06,u,.014),
     n%2?'#ffedc5':['#b74438','#47787f','#c18027'][k])
    box(.08,u+.004,.007,.003,.006,.009,n%2?'#c26d39':'#acbb45')
   }
  }
 }else{
  for(const s of [-1,1]){
   box(.049,s*.303,.002,.002,-.002,.048,wood)
   box(.049,s*.303,.006,.006,.039,.045,'#ffda78')
   box(.049,s*.303,.007,.007,.045,.048,'#38546a')
   props.quad(point(.049,s*.303,.038),point(.049,s*.303,.018),point(.049,s*.328,.012),point(.049,s*.328,.038),'#317178')
  }
  for(let k=0;k<6;k++)box(.146,.30+k*.019,.009,.009,-.001,.011+.009*(k%3),'#a97040')
 }
}
