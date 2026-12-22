'use strict'

// Travel always uses the undivided planet. Neither a projection's cut nor
// the location of the longitude seam changes the walkable neighbor graph.
const metresPerUnit=1.75/.083
// Models, avatar, plots and elevation keep their original metre scale.
const parcelArea=parcelM2/metresPerUnit**2
const walkScale=Math.sqrt(parcelArea/(1.5*Math.sqrt(3))),groundScale=.42,buildingScale=.29
// A saved elevation step is 100 metres at every grid frequency.
const parcelRadiusM=walkScale*metresPerUnit
// Compact maps put an entire city into a few hundred metres. Grade each
// contiguous settlement as one plateau, retaining the original atlas data.
function districtGrades(sites,scale){
 const grades=world.tiles.map(t=>t[2])
 if(scale>1)return grades
 const pending=new Set([...sites].filter(([i,s])=>rankOf(s)&&habitable(world.tiles[i][0])).map(([i])=>i))
 for(const i of pending){
  const group=[i]
  pending.delete(i)
  for(const id of group)for(const n of cells[id].near)if(pending.delete(n.i))group.push(n.i)
  const mean=group.reduce((v,n)=>v+grades[n],0)/group.length
  for(const n of group)grades[n]=mean
 }
 return grades
}
// Resolve centres in globe coordinates before selecting bridges. Each street
// planner later reconstructs the same point in its own local coordinate frame.
function settlementCentres(sites){
 const centres=new Map()
 for(const [i,site] of sites){
  if(!rankOf(site)||!habitable(world.tiles[i][0]))continue
  const c=cells[i],N=c.near.length
  const roll=k=>hash32(world.terrainSeed^Math.imul(i+1,15485863)^Math.imul(k+1,19609))/4294967296
  const scores=c.near.map(({i:n},j)=>{
   const wet=isWater(world.tiles[n][0]),other=rankOf(sites.get(n))
   return 2*roll(351+j)+(wet?(site.model==='harbor'?7:3.6):other?2+other*.25:0)
    -(wet?0:Math.min(3,.52*Math.abs(world.tiles[i][2]-world.tiles[n][2])))
  })
  const j=scores.indexOf(Math.max(...scores)),u=.26+.48*roll(361),r=.22+.15*roll(362)
  const axis=c.axis.clone().lerp(c.corners[j].clone().lerp(c.corners[(j+1)%N],u),r).normalize()
  const mass=rankOf(site)+Math.min(4,Math.log1p(site.population||0)/3)
  centres.set(i,{j,u,r,axis,mass})
 }
 return centres
}
function crossingAt(port,id){
 return port?.stop==null ? .5 : port.owner===id ? port.stop : 1-port.stop
}
function placeCrossings(plan){
 const point=i=>plan.centres.get(i)?.axis||cells[i].axis
 const mass=i=>plan.centres.get(i)?.mass||1
 function assign(a,b,gate,from=a,to=b){
  if(gate.stop!=null)return
  const c=cells[a],j=c.near.findIndex(n=>n.i===b)
  const start=c.corners[j],end=c.corners[(j+1)%c.corners.length]
  const d=end.clone().sub(start),size=d.length()
  // Larger towns draw the crossing toward their access axis. The shared
  // portal is chosen once, with opposite orientation on the other side.
  let best=Infinity
  for(let k=8;k<=24;k++){
   const u=k/32,q=start.clone().lerp(end,u).normalize()
   const cost=(q.distanceTo(point(from))*Math.sqrt(mass(from))+q.distanceTo(point(to))*Math.sqrt(mass(to)))/size
    +.08*(u-.5)**2
   if(cost<best){gate.owner=a;gate.stop=u;best=cost}
  }
  const flow=plan.flow?.get(Math.min(a,b)+'/'+Math.max(a,b))||0
  gate.width=clamp(.012+.002*(mass(from)+mass(to))+.005*Math.log1p(flow),.016,.044)
 }
 for(const [id,s] of plan.spans){
  assign(s.from,id,s.first,s.a,s.z);assign(id,s.to,s.last,s.a,s.z)
 }
 for(const [a,links] of plan.roads)for(const [b,g] of links)assign(a,b,g)
}
function travelWorld(civil){
 const scale=Math.sqrt(tileAreaM2(cells.length,world.expanded)/parcelM2)
 const unit=Math.sqrt(4*pi/(cells.length*1.5*Math.sqrt(3)))
 const step=unit*100/(groundScale*parcelRadiusM)
 const sites=society().byId
 const grades=civil?districtGrades(sites,scale):null
 const radius=i=>1+step*(grades?grades[i]:world.tiles[i][2])
 const raised=(v,z)=>v.clone().multiplyScalar(z)
 const heights=buildRelief(cells,radius,unit),land=buildLandscapes(cells,radius,unit)
 const street=i=>1+(radius(i)-1)*groundScale/buildingScale
 const levels=heights.map(p=>p?.level?{level:1+(p.level-1)*groundScale/buildingScale}:null)
 const centres=scale>1&&civil?settlementCentres(sites):null
 const plan=planCities(cells,sites,street,unit,levels,centres)
 plan.centres=centres
 // Build shared gate cross-sections for every overland trade connection.
 if(civil&&typeof freightRoutes==='function'){
  plan.freight=freightRoutes(sites,cells,world.tiles,plan)
  for(const town of plan.freight.values())for(const {path} of town.routes)for(let k=1;k<path.length;k++){
   const a=path[k-1],b=path[k]
   if(plan.spans.has(a)||plan.spans.has(b))continue
   const level=((plan.blocks.get(a)?.level??street(a))+(plan.blocks.get(b)?.level??street(b)))/2
   const gate=plan.roads.get(a)?.get(b)||{level,surface:level+unit*.022,width:.078}
   gate.freight=true
   for(const [i,n] of [[a,b],[b,a]]){
    if(!plan.roads.has(i))plan.roads.set(i,new Map())
    plan.roads.get(i).set(n,gate)
   }
  }
 }
 // A walled, isolated settlement still needs a way out on foot. Prefer a
 // gentle land approach and taper it into a short path on the next tile.
 for(const block of plan.blocks.values()){
  const group=block.group
  if(group.village||group.gates||group.exit||group.ids.some(id=>[...(plan.roads.get(id)||[])].some(([n,p])=>p.freight&&!group.ids.includes(n))))continue
  const options=[]
  for(const id of group.ids){
   const b=plan.blocks.get(id)
   b.edges.forEach((n,j)=>{
    if(!b.outside[j]||b.quay[j]||plan.blocks.has(n)||plan.spans.has(n)||plan.landings.has(n))return
    const score=Math.abs(street(n)-b.level)/unit+(habitable(world.tiles[n][0])?0:8)
    options.push({id,n,score})
   })
  }
  const exit=options.sort((a,b)=>a.score-b.score)[0]
  if(!exit)continue
  const {id,n}=exit,level=plan.blocks.get(id).level
  const join={level,surface:level+.022*unit,width:.11,trail:n}
  for(const [a,b] of [[id,n],[n,id]]){
   if(!plan.roads.has(a))plan.roads.set(a,new Map())
   plan.roads.get(a).set(b,join)
  }
  group.exit=exit
 }
 // Overview icons exaggerate widths. Each walking port is shared by both banks.
 for(const [id,links] of plan.roads)for(const [n,gate] of links){
  const rank=Math.max(rankOf(sites.get(id)),rankOf(sites.get(n)))
  const internal=plan.blocks.has(id)&&plan.blocks.get(id).group===plan.blocks.get(n)?.group
  gate.width=gate.trail!==undefined?.027:internal?.033:rank>=4?.031:.027
 }
 for(const span of plan.spans.values())span.first.width=span.last.width=.035
 if(centres)placeCrossings(plan)
 const altitude=i=>(radius(i)-1)/unit*groundScale
 const type=i=>world.tiles[i][0]
 const water=i=>(heights[i]?.level-1)/unit*groundScale||0
 const top=i=>(heights[i].height-1)/unit*groundScale
 const built=i=>civil&&plan.blocks.get(i)
 const toStreet=z=>(z-1)/unit*buildingScale
 const corners=new Map(),sections=new Map()
 // A global height datum, one value at each three-way corner, and one
 // reversible profile along each edge. No tile owns a separate sea level.
 function corner(a,b,c){
  const ids=[a,b,c].sort((x,y)=>x-y),key=ids.join('/')
  if(corners.has(key))return corners.get(key)
  const wet=ids.filter(i=>isWater(type(i))),town=ids.filter(built)
  const land=ids.filter(i=>type(i)!==MOUNTAIN)
  const average=(a,f)=>a.reduce((s,k)=>s+f(k),0)/a.length
  let z
  if(town.length){
   const joined=town.length>1&&town.every(i=>built(i).group===built(town[0]).group)
   z=average(town,i=>toStreet(built(i).level))-(joined?.001:.02)
  }
  else if(wet.some(i=>type(i)===SEA))z=0
  else if(wet.length>=2)z=average(wet,water)
  else if(!land.length)z=average(ids,top)-.064
  else if(ids.every(i=>type(i)===PIT))z=average(ids,altitude)-.24
  else if(wet.length)z=water(wet[0])+.014
  else z=average(land,altitude)
  corners.set(key,z)
  return z
 }
 function edge(i,n){
  const a=Math.min(i,n),b=Math.max(i,n),key=a*cells.length+b
  if(!sections.has(key)){
   const near=cells[a].near,N=near.length,j=near.findIndex(c=>c.i===b)
   const left=near[(j+N-1)%N].i,right=near[(j+1)%N].i
   const start=corner(a,b,left),end=corner(a,b,right)
   const ta=type(a),tb=type(b),ma=ta===MOUNTAIN,mb=tb===MOUNTAIN
   const wet=isWater(ta)&&isWater(tb),hot=isHot(ta)&&isHot(tb)
   const bridge=plan.spans.get(a),reverse=plan.spans.get(b)
   const port=civil&&(plan.roads.get(a)?.get(b)||plan.roads.get(b)?.get(a)||
    (bridge?.from===b?bridge.first:bridge?.to===b?bridge.last:null)||(reverse?.from===a?reverse.first:reverse?.to===a?reverse.last:null))
   const lane=port?toStreet(port.surface)-(scale>1?.00065:.002):0
   const bank=ma?b:a
   const rise=civil&&(built(a)||built(b))
   let center=ma&&mb?(top(a)+top(b))*.5+(rand(a+b+702)*.23-.17)*groundScale:
    ma||mb?altitude(bank)*.64+altitude(ma?a:b)*.36:(altitude(a)+altitude(b))*.5
   if(wet){
    center=ta===SEA||tb===SEA?0:ta===LAKE?water(a):tb===LAKE?water(b):(water(a)+water(b))*.5
   }else if(ta===PIT&&tb===PIT)center-=.29
   else if(ta===SEA||tb===SEA)center=0
   else if(isWater(ta)||isWater(tb))center=water(isWater(ta)?a:b)+.025
   else if(rise)center=(start+end)/2
   const peak=ma&&mb?.5+.24*rand(a+b)-.12:.5
   const fill=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
   sections.set(key,u=>{
    const t=u<peak?u/peak:(1-u)/(1-peak),v=u<peak?start:end
    let f=wet?fill(t/.55):ma&&mb?.55*t+.45*fill(t):fill(t)
    if(ta===PIT&&tb===PIT)f=fill(t/.54)
    let z=v+(center-v)*f
    if(port&&!(plan.spans.has(a)&&plan.spans.has(b))){
     const shoulder=fill((port.width+.14-Math.abs(u-crossingAt(port,a)))/.14)
     z+=(lane-z)*shoulder
    }
    // Preserve small continuous ripples on the surface of dunes and magma.
    if(hot||ta===SAND&&tb===SAND)z+=Math.sin(u*pi)*.017*Math.cos(u*13+key)
    return z
   })
  }
  const sample=sections.get(key)
  return i===a?sample:u=>sample(1-u)
 }
 // At a shared corner all three cells average the same set of samples.
 // Between corners interpolate the same values in opposite directions.
 const climateCache=new Map()
 function habitat(i){
  if(!climateCache.has(i)){
   const b=biomeFor(i),t=b.type
   const cover=t===FOREST?.55+.42*b.density:t===MARSH?.45:t===RIVER||t===LAKE?.28:t===PLAIN?.07:t===MOUNTAIN?.18:0
   climateCache.set(i,[b.latitude,b.wet,b.growth,b.exposure,cover])
  }
  return climateCache.get(i)
 }
 function environment(i,edges){
  const a=habitat(i),N=edges.length
  const corners=edges.map((n,j)=>{
   const b=habitat(n),c=habitat(edges[(j+N-1)%N])
   return a.map((v,k)=>(v+b[k]+c[k])/3)
  })
  return (j,u,d)=>{
   const v=corners[j],w=corners[(j+1)%N]
   const f=d*d*(3-2*d)
   const mix=k=>a[k]+(v[k]+(w[k]-v[k])*u-a[k])*f
   return {latitude:mix(0),wet:mix(1),growth:mix(2),exposure:mix(3),cover:mix(4)}
  }
 }
 function tile(i){
  const c=cells[i],edges=c.near.map(n=>n.i)
  return {i,c,civil,edges,heights,land,scale,site:sites.get(i),unit,layout:cells,h:radius(i),s:c.size,
   radius,raised,plan,environment:environment(i,edges),baseZ:altitude(i),streetZ:street(i),seams:edges.map(n=>edge(i,n))}
 }
 return {tile,unit,plan,civil,scale}
}

// Lambert tangent chart near the traveler. Project each common vertex only
// once per chart and map its triangle fan in both directions. This also
// supports the twelve five-sided cells without a phantom sixth neighbor.
function travelChart(worldData,center,previous){
 const axis=cells[center].axis
 const east=previous?previous.east.clone().applyQuaternion(new T.Quaternion().setFromUnitVectors(previous.axis,axis)):cells[center].east.clone()
 const north=V().crossVectors(axis,east).normalize()
 const areaTarget=parcelArea*worldData.scale**2
 const factor=walkScale*worldData.scale/worldData.unit
 function project(v){
  const k=factor*Math.sqrt(2/Math.max(.001,1+v.dot(axis)))
  return V(v.dot(east)*k,v.dot(north)*k)
 }
 // A Lambert projection preserves curved surface area. Straight-edged
 // polygons need a small correction, particularly the 12 pentagons.
 // Constrain shared vertices together so no two neighbors can pull apart.
 const nodes=new Map()
 const fans=areaOf(center,7).filter(i=>cells[i].axis.dot(axis)>-.56).map(i=>
  cells[i].corners.map(v=>{
   if(!nodes.has(v))nodes.set(v,project(v))
   return nodes.get(v)
  }))
 const gx=[],gy=[]
 for(let pass=0;pass<140;pass++){
  let error=0
  for(let k=fans.length-1;k>=0;k--){
   const fan=fans[k],n=fan.length
   let area=0,norm=0
   for(let j=0;j<n;j++){
    const a=fan[(j+n-1)%n],p=fan[j],b=fan[(j+1)%n]
    area+=(p.x*b.y-p.y*b.x)*.5
    gx[j]=(b.y-a.y)*.5;gy[j]=(a.x-b.x)*.5
    norm+=gx[j]**2+gy[j]**2
   }
   const delta=areaTarget-area
   error=Math.max(error,Math.abs(delta))
   for(let j=0;j<n;j++){
    fan[j].x+=gx[j]*delta/norm;fan[j].y+=gy[j]*delta/norm
   }
  }
  if(error<areaTarget*1e-7)break
 }
 function frame(id,ring){
  const cell=cells[id],origin=project(cell.axis),N=ring.length
  const offset=cell.corners.map(v=>(nodes.get(v)?.clone()||project(v)).sub(origin))
  const cross=(a,b)=>a.x*b.y-a.y*b.x
  const anchor=ring.anchor||V()
  const boundary=ring.map(q=>q.clone().add(anchor))
  const maps=boundary.map((a,j)=>{
   const k=(j+1)%N,b=boundary[k],a1=offset[j],b1=offset[k]
   const det=cross(a,b),inv=cross(a1,b1)
   return {a,b,a1,b1,det,inv}
  })
  function toLocal(x,y,margin=1e-6){
   x-=origin.x;y-=origin.y
   for(const {a,b,a1,b1,inv} of maps){
    const u=(x*b1.y-y*b1.x)/inv,v=(y*a1.x-x*a1.y)/inv
    if(u>=-1e-7&&v>=-1e-7&&u+v<=1+margin)return V(u*a.x+v*b.x-anchor.x,u*a.y+v*b.y-anchor.y)
   }
  }
  function toWorld(x,y,z=0,out=V()){
   x+=anchor.x;y+=anchor.y
   const j=Math.floor(((Math.atan2(-x,y)/(2*pi)+1)%1)*N)%N
   const {a,b,a1,b1,det}=maps[j]
   const u=(x*b.y-y*b.x)/det,v=(y*a.x-x*a.y)/det
   return out.set(origin.x+u*a1.x+v*b1.x,origin.y+u*a1.y+v*b1.y,z*walkScale)
  }
  return {origin:toWorld(0,0),centroid:origin,anchor,toLocal,toWorld,offset}
 }
 return {axis,east,north,project,frame,center}
}

// Only triangles near the walker are resident. Keep a wider eviction radius
// than the load radius so a walk back and forth across a gate never thrashes.
function travelStream(id,civil,view){
 const data=travelWorld(civil),patches=new Map(),last=V(Infinity,Infinity)
 let chart=travelChart(data,id),current,queue=[]
 function project(patch){
  patch.frame=chart.frame(patch.id,patch.terrain.ring)
  view.project(patch)
 }
 function load(i){
  if(patches.has(i))return patches.get(i)
  const source=data.tile(i),terrain=surveyLand(source,civil)
  const patch={id:i,source,terrain}
  project(patch)
  patches.set(i,patch)
  return patch
 }
 function request(p){
  last.copy(p)
  const close=new Map()
  for(const i of areaOf(current.id,4)){
   if(cells[i].axis.dot(chart.axis)<-.53)continue
   const q=chart.project(cells[i].axis)
   const d=Math.hypot(p.x-q.x,p.y-q.y)/(walkScale*data.scale)
   if(d<(data.scale>1?3.1:4.18))close.set(i,d)
  }
  for(const [i,patch] of patches){
   if(close.has(i)||patch===current)continue
   view.drop(patch);patches.delete(i)
  }
  queue=[...close.keys()].filter(i=>!patches.has(i)&&close.get(i)<(data.scale>1?2.58:3.57))
   .sort((a,b)=>close.get(a)-close.get(b))
 }
 function pump(){
  if(queue.length)load(queue.shift())
 }
 function find(x,y){
  let local=current.frame.toLocal(x,y)
  if(local)return {patch:current,local}
  for(const patch of patches.values()){
   if(patch===current)continue
   local=patch.frame.toLocal(x,y)
   if(local)return {patch,local}
  }
 }
 // A gate's lintel is above the traveler. The middle of the street is
 // walkable even though a ray from above would first hit the gatehouse.
 function arch(t,x,y){
  if(!t.block||!t.ports||t.extent(x,y)<.84)return false
  for(const [id,port] of t.ports){
   const a=t.along(t.joints.indexOf(id),.5,1)
   if(x*a.x+y*a.y>0&&Math.abs(x*a.y-y*a.x)<(port.width-.018)*a.length())return true
  }
  return false
 }
 function at(x,y){
  const hit=find(x,y)
  if(!hit)return
  const {patch,local:q}=hit,t=patch.terrain,g=t.footing(q.x,q.y)
  if(t.town)for(const h of t.town.plots){
   if(!h.loft)continue
   const l=h.coords(q.x,q.y)
   if(Math.abs(l.x)<=h.w&&Math.abs(l.y)<=h.b){
    g.z=h.center.z+.001+Realm.elevation(h,l);break
   }
  }
  const roof=g.road&&arch(t,q.x,q.y)?null:t.roofs.sample(q.x,q.y)
  const alt=z=>(z+patch.source.baseZ)*walkScale
  return {...g,z:alt(g.z),roof:roof?alt(roof.z):-Infinity,id:patch.id,local:q}
 }
 function blocked(x,y){
  const f=at(x,y)
  if(!f||f.roof>f.z+.019*walkScale)return true
  const terrain=patches.get(f.id).terrain
  const radius=typeof modelLibrary!=='undefined'&&modelLibrary.rules('hero')?.radius
  const margin=radius?radius/parcelRadiusM:.002
  if(terrain.town?.walls(f.local.x,f.local.y,margin))return true
  for(const tunnel of terrain.tunnels||[]){
   const a=Math.abs(f.local.x-tunnel.x),b=f.local.y-tunnel.y
   if(b>tunnel.from&&b<tunnel.to+.015&&a<.217&&(a>.043-margin||b>tunnel.to-.004))return true
  }
  return terrain.obstacles.some(t=>
   (f.local.x-t.x)**2+(f.local.y-t.y)**2<(t.r+margin-.002)**2)
 }
 function advance(p,goal){
  const hit=find(p.x,p.y)
  const changed=hit&&hit.patch!==current
  if(changed){
   current=hit.patch
   // Transport the horizontal axes as we go. Reanchor both the avatar and
   // the click destination by their barycentric locations, never by tile ID alone.
   if(cells[current.id].axis.dot(chart.axis)<(data.scale>1?.999:.975)){
    const end=goal&&find(goal.x,goal.y)
    chart=travelChart(data,current.id,chart)
    for(const patch of patches.values())project(patch)
    current.frame.toWorld(hit.local.x,hit.local.y,0,p)
    if(end)end.patch.frame.toWorld(end.local.x,end.local.y,0,goal)
   }
  }
  if(changed||p.distanceToSquared(last)>(.1*walkScale*data.scale)**2)request(p)
  return !!changed
 }
 current=load(id)
 request(current.frame.origin)
 return {get current(){return current},get pending(){return queue.length},get center(){return chart.center},
  patches,find,advance,pump,blocked,at}
}
