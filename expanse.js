'use strict'

// One continuous walkable polygon. XY and Z stay in the same model units
// as the older villages. Only the distance to the outer ring increases.
function expanseLand(ctx){
 const {src,civil,b,t,site,built,block,span,along:radial,extent,base,smooth,noise,wet,fire,
  floor,roads,roofs,ground,props,random}=ctx
 const {scale:R,edges,streetZ,unit,seams,baseZ}=src,N=edges.length

 const ports=civil?ctx.ports:null,rank=rankOf(site)
 const settlement=built&&!isWater(t)&&!isHot(t)&&t!==PIT
 // Keep moving pieces separate from the fixed collision and door buffers.
 // A single small batch per tile carries all the articulated parts.
 ctx.motion=(kind,origin,axis,build)=>{
  const data=ctx.moving??=ctx.batch()
  const start=data.pos.length
  build(data)
  ;(data.rigs??=[]).push({kind,origin,axis,start,end:data.pos.length})
 }
 const gates=new Map(),outskirts=[],places=[],reserved=[],routes=[]
 const steps=36,rad=k=>1+(k-1)*(R-1)/(steps-1)
 const rng=k=>hash32(world.terrainSeed^Math.imul(src.i+1,15485863)^Math.imul(k+1,19609))/4294967296
 // Town coordinates remain in metres around the square. Select a site
 // toward a connected neighbour or sheltered coast, away from steep grades.
 const anchor=V()
 const coast=edges.map(id=>isWater(world.tiles[id][0]))
 const uses=settlement?site.uses||{}:{}
 const shore=coast.findIndex((wet,j)=>uses[j]==='port')
 const centre=src.plan.centres?.get(src.i)
 if(settlement&&centre)anchor.copy(radial(centre.j,centre.u,R*centre.r))
 const ring=ctx.ring.map(v=>v.clone().multiplyScalar(R).sub(anchor))
 ring.anchor=anchor
 // Hold the inner street grid and both border rows rigid. Distribute
 // the displacement over open land between the square and the gates.
 const along=(j,u,r)=>radial(j,u,r).addScaledVector(anchor,-clamp((r-2)/(R-4),0,1))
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
  const d=r/R,p=along(j,u,r),x=p.x+anchor.x,y=p.y+anchor.y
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
   if(r<=1&&settlement)color=t===SNOW?'#d6e4e8':t===SAND?'#e2bf78':rank<=2?'#9ebc6b':rank===3?'#a8b371':'#b1b37a'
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
 for(const j of Object.keys(uses))localRoutes.add(+j)
 // Site plans use road-local coordinates. Leave the through lane open and
 // connect each entrance to the same court used by the walking graph.
 function hamlet(j,k,center,forward,side,zone,kind,section){
  const at=(x,y,h=0)=>center.clone().addScaledVector(side,x).addScaledVector(forward,y).setZ(center.z+h)
  const view=forward.clone().addScaledVector(side,.48)
  places.push({name:zone,kind,point:at(0,-.19),heading:Math.atan2(-view.x,view.y)})
  section.spurs=[]
  function lane(a,b,w,surface){
   const n=V(a.y-b.y,b.x-a.x).normalize().multiplyScalar(w)
   const edge=(p,s)=>p.clone().addScaledVector(n,s).setZ(center.z+.0002)
   pave(edge(a,-1),edge(a,1),edge(b,1),edge(b,-1),surface||({academy:'#e2d4bc',port:'#bb986a',fort:'#bfb19a',mine:'#aa835c'})[kind]||'#d2af79')
  }
  if(kind==='port'){
   // A continuous quay above the sloped last row of tidal triangles.
   // Leave the centre clear for the existing carriageway.
   for(const sign of [-1,1]){
    const edge=(x,y,h=-.00039)=>at(sign*x,y,h)
    pave(edge(0,-.36),edge(.39,-.36),edge(.39,.399),edge(0,.399),'#aa977a')
    for(let i=0;i<13;i++){
     const x=.03*i
     props.quad(edge(x,.399,-.094),edge(x+.03,.399,-.094),edge(x+.03,.399),edge(x,.399),i%2?'#675346':'#78634e')
     if(i%3===1)props.quad(edge(x,.4,-.086),edge(x+.007,.4,-.086),edge(x+.007,.4,.014),edge(x,.4,.014),'#49362b')
    }
    props.quad(edge(.39,-.36),edge(.39,.399),edge(.39,.399,-.1),edge(.39,-.36,-.1),'#716553')
   }
  }
  const counts={'1':0,'-1':0}
  function court(x,y,plan){
   const sign=Math.sign(x),hub=at(x,y),w=kind==='academy'?.079:kind==='market'?.055:.035
   const bend=center.clone().lerp(hub,.47).addScaledVector(forward,(rng(411+k*7+j+counts[sign])-.5)*.038)
   const width=kind==='farm'||kind==='pasture'?.009:kind==='port'?.019:.014
   lane(center,bend,width)
   lane(bend,hub,width)
   if(kind==='port')lane(section[0].clone().lerp(section[1],.5),center,.024,'#bc9461')
   lane(at(x-w,y),at(x+w,y),w)
   const spoke={hub,approach:kind==='port'?[center,bend]:[bend],branches:[]}
   section.spurs.push(spoke)
   for(const [u,v,label] of plan){
    const l=counts[sign]++,principal=l===0&&sign===1
    const location=at(sign*u,v,-.00045)
    const front=location.clone().lerp(hub,.066/location.distanceTo(hub)).setZ(center.z)
    lane(hub,front,.01)
    spoke.branches.push(front)
    outskirts.push({industry:principal?kind:null,estate:kind,center:location,
     angle:Math.atan2(hub.y-location.y,hub.x-location.x),setback:.066,
     zone,shop:principal||kind==='market'||label.includes('铺'),name:zone+' · '+label,slot:'outpost/'+j+'/'+(kind==='port'?k-2:k)+'/'+sign+'/'+l})
   }
  }
  if(kind==='academy'){
   court(.182,0,[[.348,0,'观星塔'],[.298,.151,'星图书库'],[.156,.18,'讲堂'],[.18,-.186,'炼金实验室'],[.32,-.132,'大图书馆']])
   court(-.136,.035,[[.14,.21,'北宿舍'],[.278,.122,'导师院'],[.29,-.027,'南宿舍'],[.122,-.143,'药草温室']])
  }else if(kind==='fort'){
   court(.163,0,[[.287,0,'内堡'],[.157,.158,'军械库'],[.142,-.151,'卫兵营']])
   court(-.16,0,[[.285,.04,'军需处'],[.142,.164,'骑兵营'],[.165,-.156,'马厩']])
  }else if(kind==='mine'||kind==='works'){
   court(.128,-.082,[[.263,-.133,kind==='mine'?'矿务所':'铸造厅'],[.103,-.25,'工人宿舍'],[.297,0,'铁器铺']])
   court(.147,.165,[[.266,.247,'矿工食堂'],[.143,.307,'工匠宿舍'],[.061,.211,'工头小屋']])
  }else if(kind==='port'){
   court(.15,.13,[[.32,.159,'港务厅'],[.206,.286,'船具铺'],[.08,.26,'鱼市']])
   court(.163,-.129,[[.327,-.086,'东货仓'],[.261,-.246,'盐仓'],[.104,-.287,'水手旅舍']])
  }else if(kind==='farm'||kind==='pasture'){
   court(.166,0,[[.329,.032,'庄园主宅'],[.223,.188,'谷仓'],[.14,-.167,'牲畜棚'],[.295,-.149,'农舍']])
   if(kind==='farm')for(let l=0;l<8;l++){
    const y=-.308+l*.077,patch=(x,v)=>at(-x,v,-.0003)
    props.quad(patch(.19,y),patch(.41,y),patch(.41,y+.073),patch(.19,y+.073),
     ['#cba451','#b9bb59','#84a04d','#d4b868'][Math.floor(rng(320+j*59+k+l)*4)])
   }
  }else{
   const shift=(rng(821+j*31+k)-.5)*.092
   court(.169,shift,[[.322,shift,estates[kind][1]+'会馆'],[.24,.216,'面包铺'],[.114,.186,'旅舍'],[.213,-.193,'木工坊'],[.094,-.17,'民居']])
   if(kind==='market'||kind==='inn')court(-.145,-shift,[[.285,.102,'织布铺'],[.126,.201,'马厩'],[.299,-.068,'货栈'],[.172,-.226,'酒馆']])
  }
  wayside(ctx,center,forward,side,kind,-1)
  if(kind==='port')wayside(ctx,center,forward,side,'market',-1)
  if(kind==='fort'||kind==='academy')wayside(ctx,center,forward,side,kind,1)
  reserved.push({x:center.x,y:center.y,r:.58})
 }
 // Both halves of a fan share the same roadbed vertices. Approach height,
 // width and end coordinates come from the common edge, even on a pentagon.
 for(let j=0;j<N;j++){
  const id=edges[j],port=ports?.get(id)
  const road=!span&&(port||localRoutes.has(j))
  const coastal=settlement&&j===shore&&!port
  const end=port?steps:coastal?steps-2:16
  // The shared edge is kilometres beyond the gate. Grade a final strip
  // on each bank of a joined settlement, using the common street level.
  const joined=settlement&&port&&block&&!block.outside[j]
  const width=port?.width??.018
  const inner={width,surface:streetZ+(deck+.003)*unit/buildingScale,level:streetZ+deck*unit/buildingScale,extension:[]}
  if(road&&settlement)gates.set(id,inner)
  const forward=radial(j,.5,1).normalize(),side=ctx.ring[(j+1)%N].clone().sub(ctx.ring[j]).normalize()
  const crossing=span?.from===id?span.first:span?.to===id?span.last:port
  const bias=crossingAt(crossing,src.i)-.5
  const chord=ctx.ring[j].distanceTo(ctx.ring[(j+1)%N])
  const mid=4+Math.floor(rng(51+j)*3),far=10+Math.floor(rng(68+j)*4)
  const stops=road&&settlement?[mid,...(rank>=2?[far]:[]),...(rank>=4&&port?[21+Math.floor(rng(92+j)*8)]:[])]:[]
  if(coastal)stops.push(end)
  // A populous gateway grows a low outer ward before the first fields.
  const ward=road&&settlement&&rank>=3&&(port||rank>=4)
  const heights=[],bends=[]
  if(road){
   for(let k=1;k<=end;k++){
    const f=(k-1)/(end-1),atEdge=port?level(port):coastal?seams[j](.5)-baseZ+.023:0
    heights[k]=deck+.003+(atEdge-deck-.003)*smooth(f)+.048*Math.sin(2*pi*f)*Math.sin(pi*f)
    bends[k]=(rng(111+j)-.5)*2*Math.sin(pi*f)**2*Math.sin(3*pi*f)
   }
   // Ease away from the gate, align both curbs with the shared border.
   for(let k=1;k<=end;k++)bends[k]+=bias*chord*R*smooth((k-2)/(end-5))
   if(millpond||ward)heights[2]=heights[1]
   if(joined){
    bends[end-1]=bends[end];heights[end-1]=heights[end]
   }
   for(const k of stops)for(const n of [k-1,k+1]){
    if(n>end)continue
    heights[n]=heights[k];bends[n]=bends[k]+(n-k)*bias*chord*R*(smooth((k-1)/(end-5))-smooth((k-3)/(end-5)))/2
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
    const offset=k===steps?bias*chord*r*(1-Math.abs(s)):(shift+Math.sign(n)*half)*(1-Math.abs(s))
    const u=(1+s)/2+offset/(r*chord)
    const p=land(j,u,r)
    if(road&&settlement&&k>=3&&k<far+3&&Math.abs(n)<k-1&&
     (t===PLAIN||t===FOREST)&&Math.abs(n)<(k<far?5:3)&&!wet(p.color)){
     const field=rng(1901+67*j+Math.floor(k/3)*9+n)
     if(field>.18)p.color=['#b4b659','#a7b454','#d6b561','#b2b973','#c9a454'][Math.floor(field*5)]
    }
    if(active&&k<steps&&Math.abs(n)<=1){
     p.z=heights[k]-(k===1||millpond&&k===2?.004:.00065)
     if((t===PLAIN||t===FOREST)&&stops.some(m=>Math.abs(m-k)<=1))p.color='#a5ad60'
     if(joined&&k===end-1)p.color='#b6ae79'
    }
    // Keep the inner terrace level. Lift the next contour behind the
    // mine or the outer curtain, leaving the shared edge untouched.
    const use=uses[j]
    if(!coastal&&road&&Math.abs(k-mid)<=1&&Math.abs(n)===2&&
      (use==='fort'||use==='mine'&&n*side.dot(V(-forward.y,forward.x))<0)){
     const relief=Math.abs(world.tiles[id][2]-world.tiles[src.i][2])
     const lift=(use==='mine'?.38:.17)+Math.min(.26,relief*.055)
     p.z=Math.max(p.z,heights[mid]+lift*(k===mid?1:.54))
     p.color=use==='mine'?'#877c71':t===SNOW?'#d3e3e4':'#86935f'
    }
    low=Math.min(low,p.z);high=Math.max(high,p.z)
    line.push(p)
   }
   if(coastal&&k>=end){
    for(let n=0;n<line.length;n++){
     const p=line[n],dist=Math.abs(n-k)
     if(dist<=k-end+1){
      p.color='#56c5cb'
      if(k<steps)p.z=heights[end]-.014
     }else if(dist<=k-end+2)p.color='#efd198'
    }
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
   if(coastal&&k===end){
    const q=lineOfRoad.at(-1)
    const pier=(x,y,z=0)=>q.clone().addScaledVector(side,x).addScaledVector(forward,y).setZ(q.z+z)
    for(let i=0;i<32;i++){
     const y=i*.015
     pave(pier(-.043,y),pier(.043,y),pier(.043,y+.015),pier(-.043,y+.015),i%2?'#ac7646':'#c58d56')
     if(i%5===0)for(const x of [-.043,.043])
      props.quad(pier(x-.004,y,-.13),pier(x+.004,y,-.13),pier(x+.004,y,.021),pier(x-.004,y,.021),'#603b25')
    }
    ctx.motion('boat',pier(.11,.275),forward,props=>{
    props.quad(pier(.079,.21,.006),pier(.141,.21,.006),pier(.141,.34,.006),pier(.079,.34,.006),'#b77d4e')
    props.emit(pier(.106,.24,.006),pier(.114,.24,.006),pier(.11,.24,.197),'#47322b')
    for(const s of [-1,1]){
     props.emit(pier(.079,.275+s*.065,.006),pier(.141,.275+s*.065,.006),pier(.11,.275+s*.16,.006),'#ae6942')
     props.quad(pier(.11,.13,-.025),pier(.11+s*.031,.21,.006),pier(.11+s*.031,.34,.006),pier(.11,.41,-.025),'#7c4529')
     props.emit(pier(.11,.24,.03),pier(.11,.24,.183),pier(.11+s*.067,.273,.04),s>0?'#e6ae64':'#fff3cf')
    }
    })
    // Two slips and an angled rubble arm shelter the working harbour.
    for(let i=0;i<18;i++){
     const x=-.043-i*.016
     pave(pier(x,.061),pier(x-.016,.061),pier(x-.016,.112),pier(x,.112),i%2?'#a9764c':'#c39461')
     for(const u of [-.162,-.309]){
      const y=.112+i*.016
      pave(pier(u-.015,y),pier(u+.015,y),pier(u+.015,y+.016),pier(u-.015,y+.016),i%2?'#af7850':'#d5a474')
     }
    }
    for(let i=0;i<22;i++){
     const x=-.453+.037*Math.max(0,i-13),y=.037*Math.min(i,13)+.011*Math.max(0,i-13)
     const foot=n=>pier(x+.048*Math.cos(n*pi/3),y+.048*Math.sin(n*pi/3),-.054)
     for(let n=0;n<6;n++)props.emit(foot(n),foot(n+1),pier(x,y,.032+.014*Math.sin(i*2)),'#817974',.73+n*.07)
    }
    places.push({name:'潮汐栈桥',kind:'pier',point:pier(0,.075),heading:Math.atan2(-forward.x,forward.y)})
   }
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
   if(ward&&k===2){
    const row=section[0].clone().lerp(section[1],.5).sub(lineOfRoad[0]).setZ(0)
    const length=row.length(),dir=row.normalize(),normal=V(-dir.y,dir.x)
    const count=Math.min(Math.floor((length-.14)/.109),rank+(site.population>5000?1:0))
    for(const sign of [-1,1])for(let n=0;n<count;n++){
     if(n>1&&rng(932+j*27+sign*8+n)<.28)continue
     const setback=.081+.025*rng(614+n+19*j+sign)
     const center=lineOfRoad[0].clone().addScaledVector(dir,.09+.109*n).addScaledVector(normal,sign*setback)
     center.z-=.0005
     const shop=n===0||n===2&&sign===1
     const zone=coast[j]?'渔市外街':port?'城门商街':'城外民居'
     outskirts.push({center,setback,zone,shop,angle:Math.atan2(-sign*normal.y,-sign*normal.x),
      name:zone+' · '+(shop?(sign>0?'车马行':'面包坊'):'住宅')+' '+(j+1)+'-'+(n*2+(sign>0?1:2)),
      slot:'ward/'+j+'/'+sign+'/'+n})
     reserved.push({...center,r:.093})
    }
   }
   if(stops.includes(k)){
    const center=section[0].clone().lerp(section[1],.5)
    const names=k===mid?(t===FOREST?['松木','榉林','杉溪','林泉','绿荫','桦谷']:['金穗','麦田','丰谷','南瓜','荞麦','风车']):
     k===far?['白鹿','银蹄','橡木','远帆','晚星','青鸟']:['灰塔','双桥','长风','星灯','云顶','晨露']
    const kind=coastal&&k===end?'port':k===mid&&uses[j]&&!coastal?uses[j]:
     k===mid?(t===SAND?'oasis':t===FOREST?'lumber':t===SNOW?'pasture':'farm'):k===far?'inn':'market'
    const zone=({academy:'星穹',fort:'石隼',port:'潮汐',mine:'赤脉',works:'黑砧'})[kind]||names[(j+src.i)%N]
    const title=zone+estates[kind][0]
    const dir=k===end?center.clone().sub(lineOfRoad.at(-2)).setZ(0).normalize():along(j,.5,rad(k+1)).sub(along(j,.5,rad(k-1))).addScaledVector(side,bends[k+1]-bends[k-1]).normalize()
    if(kind==='port')center.addScaledVector(dir,-.398)
    hamlet(j,k,center,dir,V(-dir.y,dir.x),title,kind,section)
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
  const edge=(id,port,s)=>along(edges.indexOf(id),crossingAt(port,src.i)+s*port.width/R,R).setZ(level(port))
  const at=(u,s)=>edge(span.from,span.first,s).lerp(edge(span.to,span.last,-s),u).add(V(0,0,.19*Math.sin(pi*u)))
  // Match the tessellation of the landing even when the crossing is off-centre.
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
  obstacles:[],extent:(x,y)=>extent(x+anchor.x,y+anchor.y)/R,along:(j,u,d)=>along(j,u,d*R)}
 terrain.climateAt=(x,y,z)=>ctx.climateAt(x,y,z,anchor)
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
 terrain.wild=[]
 terrain.resources=[]
 terrain.tunnels=[]
 const turn=rng(541)*pi*2,settlements=places.length
 for(let k=0;k<(water||hot||t===PIT||terrain.span?3:6);k++){
  for(let tryN=0;tryN<30;tryN++){
   const a=turn+k*2*pi/3+(k>2?pi/3:0)+tryN*.19,r=src.scale*(.33+.4*rng(670+k*31+tryN))
   const x=Math.cos(a)*r,y=Math.sin(a)*r
   if(extent(x,y)>.84||reserved.some(p=>Math.hypot(p.x-x,p.y-y)<1))continue
   if(terrain.routes.some(line=>line.some((a,n)=>{
    if(!n)return false
    const v=line[n-1],dx=a.x-v.x,dy=a.y-v.y
    const k=clamp(((x-v.x)*dx+(y-v.y)*dy)/(dx*dx+dy*dy),0,1)
    return Math.hypot(x-v.x-k*dx,y-v.y-k*dy)<.48
   })))continue
   const z=footing(x,y).z
   if(k>=3){
    const dry=[-.4,0,.4].every(dx=>[-.35,0,.35].every(dy=>{
     const g=footing(x+dx,y+dy)
     return !g.road&&!g.wet&&!g.hot&&Math.abs(g.z-z)<.085
    }))
    if(!dry)continue
    wildSite(terrain,k,x,y,stone,rng)
    break
   }
   if(k===0&&(t===FOREST||t===PLAIN)){
    column(x,y,z,.024,.145,'#67432f')
    for(let j=0;j<8;j++){
     const v=j*pi/4
     column(x+.046*Math.cos(v),y+.046*Math.sin(v),z+.14,.053,.04+rng(j+605)*.07,j%2?'#507b43':'#79a84e')
    }
   }else if(k===1){
    if(!hot&&!water){
     // Broken lintel above the processional path.
     const foot=(a,h)=>V(x+a,y+.04,z+h)
     for(const sign of [-1,1]){
      column(x+.058*sign,y+.04,z,.017,.117,stone)
      column(x+.058*sign,y+.04,z,.021,.019,stone)
     }
     for(const s of [-1,1]){
      const edge=(a,h)=>foot(a,h).add(V(0,s*.015,0))
      props.quad(edge(-.083,.114),edge(.083,.114),edge(.083,.137),edge(-.083,.137),stone)
      props.emit(edge(-.015,.137),edge(.015,.137),edge(0,.151),'#e0b659')
     }
     props.quad(V(x-.083,y+.025,z+.137),V(x+.083,y+.025,z+.137),V(x+.083,y+.055,z+.137),V(x-.083,y+.055,z+.137),stone)
    }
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
   if(!water&&!hot&&!footing(x+.032,y-.21).wet){
    const id=k===0&&(t===PLAIN||t===FOREST)?'wood':k===1?'herbs':'ore'
    terrain.resources.push({key:src.i+'/wild/'+k,id,x:x+.032,y:y-.21})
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
   const fringe=reserved.some(p=>p.r>.5&&Math.hypot(x-p.x,y-p.y)<p.r+.22)
   const chance=fringe&&wooded?.34+grove*.38:t===FOREST?.53+grove:t===PLAIN?.067+grove*.56:.095+grove*.39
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
  trailWoods(terrain,data,trees,cx,cy,rng)
  groundCover(terrain,data,cx,cy,rng)
  return {data,trees}
 }
}
// A few silhouette-defining details at the entrances to the outlying streets.
// Keep the carriageway clear and reuse the same roof field for collisions.
function wayside(terrain,center,forward,side,kind,sign){
 const {props,roofs}=terrain
 const point=(x,y,z)=>center.clone().addScaledVector(side,sign*x).addScaledVector(forward,y).setZ(center.z+z)
 function box(x,y,w,d,z,h,color,batch=props){
  const p=(a,b,H)=>point(x+a*w,y+b*d,H)
  const loops=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const base=loops.map(([a,b])=>p(a,b,z)),top=loops.map(([a,b])=>p(a,b,h))
  for(let k=0;k<4;k++){
   const n=(k+1)%4
   batch.quad(base[k],base[n],top[n],top[k],color,k%2?.8:1)
  }
  batch.quad(...top,color)
  if(batch===props&&h>.019){
   roofs.put(top[0],top[1],top[2],color)
   roofs.put(top[0],top[2],top[3],color)
  }
 }
 const wood='#70442f'
 function turret(x,y,r,h,color){
  box(x,y,r,r,-.006,h,'#92887e')
  box(x,y,r*1.13,r*1.13,h-.015,h,'#d9c7a6')
  const rim=i=>point(x+Math.cos(pi*.5*(i+.5))*r*1.8,y+Math.sin(pi*.5*(i+.5))*r*1.8,h)
  for(let i=0;i<4;i++)props.emit(rim(i),rim(i+1),point(x,y,h+2*r),color,.72+.12*i)
  box(x,y,.001,.001,h+2*r,h+2*r+.022,wood)
  props.emit(point(x,y,h+2*r+.022),point(x,y,h+2*r+.006),point(x+.032,y,h+2*r+.012),'#f1bc57')
 }
 if(kind==='fort'){
  for(const d of [-1,1]){
   box(.207,.29*d,.165,.009,-.012,.047,'#928779')
   for(let i=0;i<15;i++)box(.056+i*.022,d*.29,.006,.01,.046,.059,'#c4b497')
   turret(.062,.29*d,.026,.092,'#33475b')
   turret(.367,.29*d,.033,.122,'#37455c')
   box(.28,.219*d,.065,.007,-.008,.073,'#b9ad96')
   turret(.331,.219*d,.019,.112,'#485770')
  }
  box(.367,0,.009,.28,-.012,.055,'#978878')
  box(.341,0,.006,.222,-.009,.082,'#b9ad96')
 }else if(kind==='academy'){
  for(const d of [-1,1]){
   turret(.357,d*.274,.023,.145,'#505585')
   for(let i=0;i<=9;i++)box(.078+.031*i,.274*d,.004,.004,-.003,.043,'#eed6b6')
   box(.2175,.274*d,.146,.013,.043,.051,'#55658d')
   box(.2,d*.31,.12,.014,-.003,.014,'#497349')
  }
  if(sign>0){
   for(const d of [-1,1])for(const s of [-1,1])
    box(.182+.051*d,s*.051,.016,.014,.0004,.006,'#59905e')
  }
 }else if(kind==='pasture'){
  for(let k=0;k<=12;k++){
   const y=-.3+.05*k
   for(const x of [.18,.38])box(x,y,.002,.002,-.004,.018,wood)
  }
  for(const z of [.006,.013]){
   for(const x of [.18,.38])box(x,0,.001,.3,z,z+.002,wood)
   for(const y of [-.3,.3])box(.28,y,.10,.001,z,z+.002,wood)
  }
  for(let i=0;i<9;i++){
   const x=.27+.066*Math.cos(i*7),y=-.236+.058*i
   terrain.motion('sheep',point(x,y,0),forward,data=>{
   box(x,y,.009,.014,.006,.019,i%4?'#fff6db':'#887267',data)
   box(x,y+.015,.006,.006,.009,.017,'#54453c',data)
   for(const a of [-1,1])for(const b of [-1,1])box(x+a*.006,y+b*.009,.001,.001,-.003,.007,wood,data)
   })
  }
 }else if(kind==='mine'||kind==='works'){
  for(const x of [.20,.29])for(const y of [-.05,.05])box(x,y,.006,.006,-.01,.136,wood)
  for(const z of [.053,.126])box(.245,0,.058,.062,z,z+.009,'#594333')
  if(kind==='mine'){
   // A cut rock face around a recessed timber portal at the end of the tramway.
   for(let i=-6;i<=6;i++){
    const y=.038*i,h=.219-.021*Math.abs(i)+.032*Math.sin(i*4)
    const base=i===0?.061:-.009
    box(.381,y,.046,.019,base,h,'#736b67')
    const corner=n=>point(.381+.065*Math.cos(pi*(n+.5)/2),y+.027*Math.sin(pi*(n+.5)/2),h)
    for(let n=0;n<4;n++)props.emit(corner(n),corner(n+1),point(.403,y,h+.046),'#887d74',.85+n*.07)
   }
   box(.357,0,.005,.021,0,.062,'#261f20')
   for(const d of [-1,1]){
    box(.329,d*.023,.005,.004,0,.063,wood)
    box(.289,d*.014,.049,.002,0,.003,'#494748')
   }
   box(.329,0,.006,.032,.059,.069,wood)
   for(let i=0;i<15;i++)box(.084+i*.018,0,.003,.02,0,.0016,'#9a724a')
   box(.231,-.184,.057,.053,-.006,.054,'#965443')
   box(.231,-.184,.023,.022,.054,.138,'#713b2e')
   box(.172,-.184,.003,.024,0,.034,'#ffaf3c')
   box(.245,0,.024,.008,.112,.155,'#403d39')
   for(const y of [-.014,.014])box(.16,y,.083,.002,0,.003,'#494748')
   terrain.motion('cart',point(.207,0,0),side.clone().multiplyScalar(sign),data=>{
    box(.207,0,.022,.017,.007,.025,'#93633d',data)
    box(.207,0,.019,.014,.025,.031,'#514b49',data)
    for(const a of [-1,1])for(const d of [-1,1])
     box(.207+a*.014,d*.014,.005,.003,.002,.01,'#302e2e',data)
   })
   for(let i=0;i<9;i++)box(.26+i%3*.029,.13+Math.floor(i/3)*.03,.016,.016,-.01,.02+.037*Math.sin(i)**2,'#6d6563')
  }else{
   box(.245,0,.045,.046,0,.078,'#9e5442')
   box(.198,0,.003,.026,.002,.038,'#ffad39')
   for(const y of [-.031,.031])box(.245,y,.014,.014,.07,.20,'#703e32')
  }
 }else if(kind==='lumber'){
  for(let k=0;k<5;k++)for(let l=0;l<4;l++)box(.17+l*.019,k*.095-.2,.009,.04,-.003,.018+.009*(l%2),'#a57844')
 }else if(kind==='port'){
  for(let i=0;i<5;i++){
   const x=.27+.03*(i%3),y=-.22+.034*Math.floor(i/3)
   box(x,y,.014,.015,0,.031,'#97623c')
   box(x,y,.015,.016,.021,.024,'#59463c')
  }
  for(let k=0;k<6;k++)box(.156+k%3*.033,.16+Math.floor(k/3)*.034,.016,.016,-.003,.03,'#a16e40')
  box(.18,0,.008,.008,-.003,.139,wood)
  box(.14,0,.058,.006,.128,.138,wood)
  box(.09,0,.001,.001,.102,.128,'#382e25')
  terrain.motion('hoist',point(.09,0,0),forward,data=>{
   box(.09,0,.001,.001,.045,.102,'#382e25',data)
   box(.09,0,.016,.016,.017,.045,'#bd8649',data)
   box(.09,0,.017,.017,.026,.029,wood,data)
  })
 }else if(kind==='oasis'){
  // Spring, feeder channels and herb beds on the dry side of the road.
  const rim=(k,r,z)=>point(.26+.092*r*Math.cos(k*pi/9),.13*r*Math.sin(k*pi/9),z)
  for(let i=0;i<18;i++){
   props.emit(point(.26,0,.001),rim(i,1,.001),rim(i+1,1,.001),i%3?'#2ca6aa':'#43c2b2')
   props.quad(rim(i,1,.001),rim(i+1,1,.001),rim(i+1,1.18,.005),rim(i,1.18,.005),'#89b14a')
  }
  for(const s of [-1,1]){
   box(.26,s*.226,.007,.105,0,.002,'#309b9b')
   for(let i=0;i<5;i++)for(const d of [-1,1]){
    const y=s*(.17+.036*i),x=.26+d*.062
    box(x,y,.047,.015,0,.002,'#966742')
    for(let j=-2;j<=2;j++)box(x+.018*j,y,.006,.01,.002,.009+(i%3)*.003,i%2?'#709541':'#9ab855')
   }
  }
  for(const y of [-.23,0,.23]){
   box(.139,y,.006,.006,-.01,.099,wood)
   for(let k=0;k<7;k++){
    const tip=(r,h,l=0)=>point(.139+r*Math.cos(k*.897)+l*Math.sin(k*.897),y+r*Math.sin(k*.897)-l*Math.cos(k*.897),h)
    props.quad(tip(0,.096),tip(.027,.11,.011),tip(.068,.078),tip(.027,.11,-.011),'#44825c')
   }
  }
 }else if(kind==='farm'){
  // Split-rail orchard and an open gate facing the well.
  for(let i=0;i<9;i++){
   const y=i*.058-.269
   box(.175,y,.002,.002,-.004,.018,wood)
   if(i<8&&i!==3)for(const z of [.006,.013])box(.175,y+.029,.001,.029,z,z+.002,wood)
  }
  for(let i=0;i<6;i++){
   const x=.082+i%2*.046,y=.09+Math.floor(i/2)*.066
   box(x,y,.003,.003,0,.029,wood)
   box(x,y,.017,.017,.019,.041+i%3*.006,['#577534','#75893b','#416938'][i%3])
   box(x-.018,y,.003,.003,.025,.031,'#db6737')
  }
  box(.109,-.096,.019,.019,-.003,.01,'#94816e')
  box(.109,-.096,.013,.013,.01,.011,'#38869c')
  for(const d of [-1,1])box(.109+d*.016,-.096,.002,.002,.01,.037,wood)
  box(.109,-.096,.022,.002,.037,.04,wood)
  for(let i=0;i<5;i++)box(.28+i%3*.033,-.345+Math.floor(i/3)*.029,.015,.013,0,.024,'#e6b451')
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
  terrain.motion('mill',point(x-.047,y,.092),forward,props=>{
  for(let k=0;k<4;k++){
   const a=.6+k*pi/2
   const blade=(r,v)=>point(x-.047,y+r*Math.cos(a)-v*Math.sin(a),.092+r*Math.sin(a)+v*Math.cos(a))
   props.quad(blade(0,-.002),blade(.081,-.002),blade(.081,.002),blade(0,.002),wood)
   props.quad(blade(.021,.002),blade(.081,.002),blade(.081,.019),blade(.027,.011),'#fff2ce')
  }
  })
 }else if(kind==='market'){
  for(let k=0;k<5;k++){
   const y=.254+k*.033
   box(.081,y,.012,.014,-.001,.006,wood)
   for(const end of [-1,1])box(.09,y+.014*end,.001,.001,0,.018,wood)
   for(let n=0;n<6;n++){
    const u=y-.015+n*.005
    props.quad(point(.092,u,.018),point(.092,u+.005,.018),point(.06,u+.005,.014),point(.06,u,.014),
     n%2?'#ffedc5':['#b74438','#47787f','#c18027'][k%3])
    box(.08,u+.0025,.007,.002,.006,.009,n%2?'#c26d39':'#acbb45')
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

 
// Walkable landmarks use the actual triangulated floor, including inside
// the covered gallery. Neither a new scene nor a coordinate jump is needed.
function wildSite(t,k,x,y,stone,rng){
 const {props,footing,roofs}=t
 const kind=['camp','grove','gallery'][k-3]
 const dry=t.t===SAND,cold=t.t===SNOW
 const flag=world.countries[world.tiles[t.src.i][1]]?.color||'#a14730'
 // Compress only the tent assembly around the existing fire. The
 // arrival path, trader route and world-space interactions stay independent.
 const point=(a,b,h=0)=>{
  if(kind==='camp'){a*=.24;b=(b+.086)*.24-.086;h*=.24}
  return V(x+a,y+b,footing(x+a,y+b).z+h)
 }
 const site={x,y,kind,point:V(x,y-.235,footing(x,y-.235).z),heading:0,name:kind==='camp'?'游侠营地':kind==='grove'?(dry?'星砂绿洲':cold?'霜鹿林':'月萤林'):'旧银矿道'}
 t.wild.push(site)
 t.places.splice(1+(k-3)*2,0,site)
 t.reserved.push({x,y,r:.43})
 const resource=(id,a,b)=>t.resources.push({key:t.src.i+'/'+kind+'/'+id,id,x:x+a,y:y+b})
 function prism(a,b,w,d,z,h,color,solid=false){
  const ring=H=>[[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>point(a+u,b+v,H))
  const base=ring(z),top=ring(h)
  for(let i=0;i<4;i++)props.quad(base[i],base[(i+1)%4],top[(i+1)%4],top[i],color,.78+i*.08)
  props.quad(...top,color)
  if(solid)for(let i=1;i<=2;i++)roofs.put(top[0],top[i],top[i+1],color)
 }
 function spire(a,b,w,z,h,color,n=7){
  const q=i=>point(a+w*Math.cos(i*2*pi/n),b+w*Math.sin(i*2*pi/n),z)
  for(let i=0;i<n;i++)props.emit(q(i),q(i+1),point(a,b,h),color,.86+.16*Math.sin(i*2))
 }
 if(kind==='camp'){
  t.campTrail=Array.from({length:113},(_,i)=>{
   const v=-.41+i*.007
   return {x:x+trailCurve(v),y:y+v}
  })
  for(const [a,b,col] of [[-.103,.018,flag],[.106,.041,'#d89c50'],[-.04,.157,'#45736d']]){
   prism(a,b,.047,.049,-.009,.021,'#695037',true)
   for(const s of [-1,1]){
    props.quad(point(a,b-.061,.087),point(a,b+.061,.087),point(a+.058*s,b+.061),point(a+.058*s,b-.061),col,s<0?.79:1)
    props.emit(point(a,b-.06,.086),point(a+.058*s,b-.06),point(a+.017*s,b-.06),'#f3d8a1')
    props.emit(point(a,b+.059,.086),point(a+.058*s,b+.059),point(a,b+.059),col)
   }
   for(const sign of [-1,1]){
    for(const off of [-.052,.052]){
     const end=point(a+sign*.079,b+off*1.29)
     props.emit(point(a+sign*.038,b+off,.03),point(a+sign*.04,b+off,.03),end,'#dacf96')
     prism(a+sign*.079,b+off*1.29,.0017,.0017,0,.007,'#492d25')
    }
    for(let u=-2;u<=2;u++){
     const band=(v,h)=>point(a+sign*(.058-.66*h+.0004),b+u*.022+v,h)
     props.quad(band(-.007,.045),band(0,.063),band(.007,.045),band(0,.027),'#ffe5a4')
     props.quad(band(-.004,.045),band(0,.055),band(.004,.045),band(0,.035),col)
    }
   }
   prism(a,b-.062,.002,.002,-.005,.102,'#643826')
   props.emit(point(a,b-.062,.102),point(a,b-.062,.085),point(a+.041,b-.062,.093),col)
  }
  for(let i=0;i<20;i++){
   const rim=j=>point(.105*Math.cos(j*pi/10),-.086+.082*Math.sin(j*pi/10),.0008)
   props.emit(point(0,-.086,.0008),rim(i),rim(i+1),'#a38956')
  }
  for(let i=0;i<10;i++)prism(.024*Math.cos(i*.628),-.086+.024*Math.sin(i*.628),.007,.006,-.003,.008,stone)
  for(const s of [-1,1])prism(s*.061,-.084,.008,.036,0,.013,'#79462a')
  for(let i=0;i<4;i++)prism(.094+.022*(i%2),-.093+.022*Math.floor(i/2),.01,.01,0,.022+i*.004,'#ae7849')
  for(let j=0;j<4;j++){
   const a=.094+.022*(j%2),b=-.093+.022*Math.floor(j/2),h=.022+j*.004
   for(const s of [-1,1]){
    prism(a+s*.008,b,.001,.011,0,h+.0006,'#613b28')
    prism(a,b,.0102,.0102,h*.5+s*h*.38,h*.5+s*h*.38+.0016,'#563825')
   }
  }
  resource('wood',-.045,-.119)
 }else if(kind==='grove'){
  for(let i=0;i<6;i++){
   const angle=i*2.4,r=.194+.19*rng(844+i),a=r*Math.cos(angle),b=r*Math.sin(angle)
   if(b<0&&Math.abs(a)<.085)continue
   const h=.042+.043*rng(881+i)
   prism(a,b,.0016,.0016,-.004,h*.73,'#503238',true)
   for(let j=0;j<3;j++)spire(a,b,.018-j*.003,h*(.41+j*.21),h*(.93+j*.16),
    cold?['#386476','#638a97','#e3f6ff'][j]:dry?['#567639','#799541','#b3b653'][j]:['#274c59','#23756c','#56ad9a'][j])
  }
  for(let i=0;i<22;i++){
   const a=.28*Math.sin(i*7),b=.25*Math.cos(i*3)
   spire(a,b,.0023,0,.004+i%4*.001,i%3?'#b980f8':'#ffe792',4)
  }
  resource('herbs',.03,-.208)
  resource('wood',-.14,.054)
 }else{
  // An earth-covered adit with a clear southern entry and timber ribs.
  const start=-.135,step=.05
  t.tunnels.push({x,y,from:start,to:start+8*step})
  for(let i=0;i<8;i++){
   const a=start+i*step,b=a+step
   for(const s of [-1,1]){
    prism(s*.067,a+.025,.014,.025,-.012,.096,i%2?'#62544e':'#52474a',true)
    prism(s*.048,a,.004,.005,-.006,.083,'#815034',true)
    props.quad(point(s*.063,a,.114),point(s*.063,b,.114),point(s*.22,b,-.009),point(s*.22,a,-.009),stone,.7+.15*(i%3))
    prism(s*.015,a+.025,.0017,.025,.001,.003,'#63514a')
   }
   prism(0,a,.054,.005,.079,.089,'#7d492c')
   prism(0,a+.025,.064,.025,.092,.115,'#60534c')
   for(let j=-4;j<4;j++){
    const u=j*.012,v=u+.012
    props.quad(point(u,a,.00055),point(v,a,.00055),point(v,b,.00055),point(u,b,.00055),['#776253','#907560','#826a57'][(j+4+i)%3])
   }
   prism(0,a+.013,.026,.004,0,.0015,'#956f50')
   if(i%2===0)prism(.04,a,.004,.004,.041,.058,'#ffca56')
  }
  prism(0,.268,.077,.008,-.007,.114,stone,true)
  for(let i=0;i<12;i++)spire((i%6-2.5)*.015,.236+.014*(i%2),.013,0,.036+.05*rng(901+i),'#63b7c1')
  resource('ore',.024,.197)
 }
}

// Ground cover is rebuilt with the nearby tree mesh. Each sample belongs
// to a fixed lattice site, independent of camera position and visit order.
function groundCover(land,data,cx,cy,rng){
 const {t,extent,footing,roofs,noise,wild,reserved,town}=land
 const dry=t===SAND,ice=t===SNOW,rocky=ice||isHot(t)||t===MOUNTAIN||t===PIT
 const pitch=.0085,ix=Math.round(cx/pitch),iy=Math.round(cy/pitch)
 const grove=wild.find(p=>p.kind==='grove')
 const camp=wild.find(p=>p.kind==='camp')
 const near=(p,x,y,r)=>p&&Math.abs(p.x-x)<r&&Math.abs(p.y-y)<r
 data.clumps=[]
 const under=ice?'#94adb4':dry?'#bd894c':rocky?'#65585a':'#465c31'
 const grass=dry?['#ac7936','#d09d49','#e2be6a']:['#577438','#86a342','#bbbd50','#6d9136']
 const bloom=['#ffcf4d','#fff4cc','#c79fea','#fa855f']
 const n=40
 for(let i=ix-n;i<=ix+n;i++)for(let j=iy-n;j<=iy+n;j++){
  const key=Math.imul(i,104729)^Math.imul(j,49999)^0x2d079
  const roll=k=>rng(key+Math.imul(k,3989))
  const x=(i+.9*roll(0))*pitch,y=(j+.9*roll(1))*pitch
  if(extent(x,y)>.999||town&&Math.abs(x)<1.05&&Math.abs(y)<1.05)continue
  const glade=near(grove,x,y,.42)||near(camp,x,y,.42)
  if(!glade&&reserved.some(p=>Math.abs(x-p.x)<p.r&&Math.abs(y-p.y)<p.r&&Math.hypot(x-p.x,y-p.y)<p.r&&!(camp&&p.x===camp.x&&p.y===camp.y)))continue
  if(near(camp,x,y,.42)&&((Math.abs(x-camp.x)<.045&&y-camp.y>-.115&&y-camp.y<-.02)||Math.abs(x-camp.x-trailCurve(y-camp.y))<.012+roll(61)*.004))continue
  const lush=noise(x,y,.054)*.65+noise(x,y,.17)*.45
  if(roll(2)>(rocky?.14:dry?.24:glade?.91:.58)+Math.max(-.38,lush))continue
  const g=footing(x,y)
  if(g.road||g.wet||g.hot||roofs.sample(x,y))continue
  const z=g.z,scale=.65+roll(3)*.8,angle=roll(4)*pi*2
  const at=(a,r,h)=>V(x+Math.cos(a)*r*scale,y+Math.sin(a)*r*scale,z+h*scale)
  // Irregular outcrops, with a basal contact shadow and a broken ridge.
  if(rocky||roll(5)<.04){
   const w=.001+.003*roll(6),h=w*(.33+roll(7)*.44)
   const top=at(angle,w*.17,h)
   for(let m=0;m<6;m++){
    const a=angle+m*pi/3,b=a+pi/3
    data.emit(at(a,w,-.0004),at(b,w,-.0004),top,ice?'#c4dbe2':dry?'#bc854f':'#87857a',.75+.25*Math.sin(a))
   }
   continue
  }
  const bush=roll(6)<.043&&!dry
  if(!dry){
   const w=(bush?.041:.021+.024*roll(63))*scale
   const c=['#7c9d40','#95ac4f','#699137','#a8b653'][Math.floor(roll(64)*4)]
   data.clumps.push({x,y,z:z-.00053,w,a:angle,c})
  }
  const count=bush?9:4+Math.floor(roll(7)*4)
  for(let m=0;m<count;m++){
   const a=angle+m*2.4,r=.0003+roll(m+12)*.003
   const width=bush?.0007:.00025,h=(.00045+.001*roll(m+25))*(bush?2:1)
   const left=at(a-.17,r,-.00014),right=at(a+.17,r,-.00014)
   const tip=at(a,r+width*3,h)
   if(bush){
    const base=at(a,0,-.0004),mid=at(a,r+.001,h*.86)
    data.emit(base,at(a-.41,r+.001,h*.58),mid,'#375e39')
    data.emit(base,mid,at(a+.41,r+.001,h*.62),'#719336')
    data.emit(at(a-.41,r+.001,h*.58),tip,mid,'#99ac45')
   }else data.emit(left,right,tip,grass[Math.floor(roll(50+m)*grass.length)],.86+.18*Math.sin(a))
  }
  if(!dry&&roll(9)<.085){
   const top=at(angle,.0005,.0023)
   data.emit(at(angle,0,0),at(angle,.00038,0),top,under)
   const col=bloom[Math.floor(roll(11)*4)]
   for(let m=0;m<5;m++)data.emit(top,at(m*1.257,.00055,.00245),at(m*1.257+1,.00053,.0024),col)
  }
 }
}

function trailCurve(v){
 return .005*Math.sin((v+.235)*29)+.067*(1+Math.sin(clamp((v+.06)*29,-pi/2,pi/2)))
}
function trailWoods(land,data,trees,cx,cy,rng){
 const {footing,wild,t}=land
 for(const site of wild){
  const {x,y,kind}=site,camp=kind==='camp'
  if((!camp&&kind!=='grove')||Math.hypot(cx-x,cy-y)>.98)continue
  const pos=(u,v,h=0)=>V(x+u,y+v,footing(x+u,y+v).z+h)
  if(camp){
   let last
   for(let i=0;i<=112;i++){
    const v=-.41+i*.007,mid=trailCurve(v),w=.012+.003*rng(12877+i)+.006*Math.exp(-((v+.167)**2)*2100)
    const line=[-1,-.73,-.15,.46,.82,1].map(u=>pos(mid+u*w,v,.00019))
    if(last)for(let j=0;j<5;j++){
     data.quad(last[j],last[j+1],line[j+1],line[j],j===0||j===4?'#a59963':'#b49a70',.94+rng(i*6+j)*.09)
    }
    last=line
    for(let j=0;j<12;j++){
     const u=mid+(rng(7731+i*12+j)*2-1)*w,d=v+.007*rng(6198+i*12+j)
     const size=.00013+rng(13707+i*12+j)**3*.00047
     data.emit(pos(u-size,d,.00024),pos(u+size,d-size,.00027),pos(u,d+size,.00042),j%3?'#d4bc8e':'#71593e')
    }
   }
  }
  if(t===SAND||isHot(t))continue
  for(let i=0;i<230;i++){
   const roll=j=>rng(13071+359*i+j)
   const u=(roll(0)-.5)*.83,v=(roll(1)-.5)*.83
   if(Math.hypot(u,v)>.407||Math.hypot(x+u-cx,y+v-cy)>.69)continue
   if(camp?Math.abs(u-trailCurve(v))<.03||Math.abs(u)<.059&&v>-.19&&v<.01:Math.hypot(u,v)<.145)continue
   if(trees.some(a=>Math.hypot(a.x-x-u,a.y-y-v)<.034))continue
   const base=pos(u,v),h=.036+.043*roll(2),pine=t===SNOW||roll(3)<.23
   const tree={x:base.x,y:base.y,z:base.z,height:h,r:h*.025,crown:h*.31,kind:pine?'pine':'oak',start:data.pos.length}
   tree.sprays=[]
   const bark=['#594234','#70523a','#493931','#836342']
   function limb(a,b,r,w){
    const axis=b.clone().sub(a).normalize()
    const side=axis.clone().cross(V(0,1,0)).normalize(),up=side.clone().cross(axis)
    const pt=(k,o,R)=>o.clone().addScaledVector(side,R*Math.cos(k)).addScaledVector(up,R*Math.sin(k))
    for(let m=0;m<6;m++){
     const q=m*pi/3,l=q+pi/3
     data.quad(pt(q,a,r),pt(l,a,r),pt(l,b,w),pt(q,b,w),bark[m%4])
    }
   }
   const fork=base.clone().add(V((roll(8)-.5)*h*.074,0,h*.36))
   limb(base.clone().add(V(0,0,-.003)),fork,h*.024,h*.014)
   const hue=roll(9)
   const leaf=pine?'#245c46':hue<.3?'#719333':hue<.6?'#597f32':'#829837'
   const sun=pine?'#48865b':hue<.3?'#afd153':'#95b749'
   for(let j=0;j<6;j++){
    const a=j*2.4+roll(5)*6,r=pine||j===5?0:h*(.109+roll(12+j)*.14)
    const head=base.clone().add(V(Math.cos(a)*r,Math.sin(a)*r,h*(.52+j*.069)))
    if(!pine||j===5)limb(fork,head,h*.011,h*.004)
    const R=h*(pine?.198-j*.023:.158+.063*roll(23+j))
    const top=head.clone().add(V(0,0,R*(pine?1.6:.71))),low=head.clone().add(V(0,0,-R*.57))
    const ring=k=>{
     const theta=k*pi/5+a
     const width=R*(.75+.48*roll(44+j*10+k%10))
     return head.clone().add(V(width*Math.cos(theta),width*Math.sin(theta),R*(roll(130+j*10+k%10)-.5)*.52))
    }
    for(let k=0;k<10;k++){
     const A=ring(k),B=ring(k+1),C=A.clone().lerp(B,.48)
     if(k%2===0)tree.sprays.push({point:A,r:R*walkScale*(.68+roll(712+j*10+k)*.59),a:a+k,color:k%4?leaf:sun})
     C.z+=R*(.2+.32*roll(201+k+j*10))
     data.emit(A,B,low,leaf,.58)
     data.emit(A,B,C,leaf,.84)
     data.emit(A,C,top,k%3?leaf:sun);data.emit(C,B,top,sun,.88)
     if(!pine){
      const tufts=A.clone().lerp(B,.55)
      for(let m=0;m<3;m++){
       const t=tufts.clone().lerp(head,-.25*roll(301+j*37+3*k+m))
       t.z+=R*(roll(611+j*35+3*k+m)-.55)*.69
       data.emit(A.clone().lerp(B,m*.21),t,C.clone().lerp(B,m*.23),m===1?sun:leaf,.77+.12*m)
      }
      const tip=A.clone().lerp(head,-.24)
      data.emit(A,tip,C,leaf,.8)
     }
    }
   }
   tree.end=data.pos.length;trees.push(tree)
  }
 }
}
