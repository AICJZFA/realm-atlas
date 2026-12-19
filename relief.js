'use strict'

// Relief is derived from the visible shared edges. It is never baked into
// a save: a summit, river junction or bank can always be edited individually.
function buildRelief(layout,radius,unit){
 const flat=!!layout.hex
 const result=[],mountains=[],water=[]
 const type=i=>world.tiles[i]?.[0]
 for(const t of layout){
  const i=t.i
  if(flat&&!t.shown)continue
  if(type(i)===MOUNTAIN)mountains.push(i)
  else if(isWater(type(i))&&type(i)!==SEA)water.push(i)
  else continue
  result[i]={edges:terrainEdges(i,layout),base:radius(i)}
 }
 function components(ids,material){
  const unseen=new Set(ids.filter(i=>type(i)===material)),groups=[]
  for(const first of unseen){
   const group=[first];unseen.delete(first)
   for(const i of group)for(const j of result[i].edges)if(unseen.delete(j))group.push(j)
   groups.push(group)
  }
  return groups
 }
 for(const group of components(mountains,MOUNTAIN)){
  // Distance from the foot favors a single massive summit on a broad
  // massif. Long narrow chains get spaced summits and intervening saddles.
  const front=[]
  for(const i of group){
   const p=result[i]
   p.near=p.edges.filter(j=>type(j)===MOUNTAIN)
   p.depth=p.edges.length===p.near.length?Infinity:0
   if(!p.depth)front.push(i)
   p.peakDistance=Infinity
  }
  for(const i of front)for(const j of result[i].near){
   if(result[j].depth===Infinity){result[j].depth=result[i].depth+1;front.push(j)}
  }
  const score=i=>result[i].base/unit+Math.min(2.5,result[i].depth)*1.1+rand(i+718)
  const gap=group.length<9?4:3
  group.sort((a,b)=>score(b)-score(a)||a-b)
  for(const i of group){
   if(result[i].peakDistance<=gap)continue
   const queue=[i];result[i].peakDistance=0
   for(const j of queue){
    const d=result[j].peakDistance+1
    if(d<=gap)for(const n of result[j].near)if(result[n].peakDistance>d){
     result[n].peakDistance=d;queue.push(n)
    }
   }
  }
  for(const i of group){
   const p=result[i],d=p.peakDistance
   p.style=biomeFor(i)
   const mass=Math.min(2,p.depth)
   const height=d===0?1.57+.94*mass+.42*rand(i+36):.08+.84/(d+.28)+.48*mass+.25*rand(i+81)
   const {key,cold,random}=p.style
   const rise=key==='redrock'?.84:key==='alpine'?1.10:1
   p.top=p.base+unit*height*rise*(.93+random(18)*.14+.12*p.style.exposure)
   const snowline=key==='alpine'?.71:key==='redrock'?2.1:1.38-.28*cold
   p.snow=p.base+unit*(snowline+.33*mass-(p.edges.some(j=>type(j)===SNOW)?.32:0))
  }
  // Smooth the shoulder, retaining pronounced peaks and manual high points.
  for(const i of group){
   const p=result[i]
   const around=p.near.reduce((sum,n)=>sum+result[n].top,0)/Math.max(1,p.near.length)
   p.height=p.peakDistance?Math.max(p.base+.05*unit,p.top*.69+around*.31):p.top
   if(!p.depth&&p.near.some(n=>result[n].depth>0)){
    p.height-=unit*(p.peakDistance ? .48 : .33)
   }
  }
 }
 // Lakes have a common surface. River junctions blend their own height
 // with all inflows/outflows, using the sea and lakes as fixed endpoints.
 const ocean=flat?0:1
 for(const i of water){
  const p=result[i]
  p.wet=p.edges.filter(n=>isWater(type(n)))
  p.level=Math.max(ocean,p.base-.06*unit)
  // At the end of a watercourse, choose one uphill face as the spring.
  if(type(i)===RIVER&&p.wet.length<2){
   const sources=p.edges.filter(n=>type(n)===MOUNTAIN&&result[n].height>p.base)
   sources.sort((a,b)=>result[b].height-result[a].height||a-b)
   p.spring=sources[0]
  }
 }
 const lakes=components(water,LAKE)
 for(const group of lakes){
  const coast=group.some(i=>result[i].wet.some(n=>type(n)===SEA))
  const level=coast?ocean:group.reduce((m,i)=>Math.min(m,result[i].level),Infinity)
  for(const i of group)result[i].level=level
 }
 for(let pass=0;pass<6;pass++){
  for(const i of water){
   const p=result[i]
   if(type(i)===LAKE||!p.wet.length)continue
   const sum=p.wet.reduce((s,j)=>s+(type(j)===SEA?ocean:result[j].level),0)
   const target=p.base-.06*unit
   p.next=Math.max(ocean,Math.min(target,(target*.75+sum)/(.75+p.wet.length)))
  }
  for(const i of water)if(result[i].next!==undefined)result[i].level=result[i].next
 }
 // Route each branch towards the coast. Treat a lake as one node, so
 // cutting a high sill downstream never tips the surface of a lake.
 // For an inland basin drain to its lowest lake, or its lowest channel.
 const basins=new Map()
 for(const group of lakes){
  const node={group,level:result[group[0]].level,lake:true}
  for(const i of group)basins.set(i,node)
 }
 for(const i of water)if(!basins.has(i))basins.set(i,{group:[i],level:result[i].level})
 const unseen=new Set(basins.values()),queue=[]
 for(const node of unseen){
  node.next=new Set()
  for(const i of node.group)for(const n of result[i].wet){
   if(type(n)===SEA)node.coast=true
   else if(basins.get(n)!==node)node.next.add(basins.get(n))
  }
 }
 for(const start of unseen){
  const region=[start];unseen.delete(start)
  for(const node of region)for(const other of node.next)if(unseen.delete(other))region.push(other)
  let outlets=region.filter(n=>n.coast)
  if(!outlets.length){
   const waterBodies=region.filter(n=>n.lake)
   outlets=[(waterBodies.length?waterBodies:region).reduce((a,b)=>a.level<b.level?a:b)]
  }
  for(const sink of outlets)sink.reached=true
  for(const node of outlets){
   queue.push(node)
   for(const other of node.next)if(!other.reached){
    other.reached=true;other.downstream=node;outlets.push(other)
   }
  }
 }
 for(let j=queue.length-1;j>=0;j--){
  const {downstream,level}=queue[j]
  if(downstream)downstream.level=Math.min(downstream.level,level)
 }
 for(const node of queue)for(const i of node.group){
  result[i].level=node.level
  result[i].outlet=node.downstream?.group[0]
 }
 for(const i of [...mountains,...water]){
  const p=result[i]
  p.key=[p.height,p.level,p.snow,p.spring,...p.edges.map(n=>{
   const other=result[n]
   return other?[n,other.base,other.height,other.snow,other.level,other.spring].join(','):n
  })].join('/')
 }
 return result
}

// A single continuous triangulation. Both tiles evaluate the same edge from
// the same pair/triple of IDs, even when the two editable heights differ.
function mountainMesh(i,field,point,radius,unit,tri,boundary,planar=flat){
 const p=field[i],N=p.edges.length
 const isMountain=n=>world.tiles[n]?.[0]===MOUNTAIN
 const vertex=(v,z,snow)=>({v,z,d:z-snow})
 const top=point(0,0,p.height)
 const summit=vertex(top.clone().lerp(point(i%N,1,p.height),.05+.22*p.style.random(17)),p.height,p.snow)
 const east=planar?V(1,0,0):cells[i].east,north=planar?V(0,1,0):cells[i].north
 const up=planar?V(0,0,1):cells[i].axis
 const sun=east.clone().multiplyScalar(-.52).addScaledVector(north,.49).addScaledVector(up,.69)
 const corners=p.edges.map((n,j)=>{
  const prev=p.edges[(j+N-1)%N],others=[n,prev].filter(k=>k>=0&&!isMountain(k))
  let z,snow=p.snow
  if(others.length)z=Math.min(...others.map(radius))
  else if(isMountain(n)&&isMountain(prev)){
   z=(p.height+field[n].height+field[prev].height)/3-unit*(.16+.19*rand(n+prev+i))
   snow=(p.snow+field[n].snow+field[prev].snow)/3
  }else z=isMountain(n)?(p.base+field[n].base)/2:isMountain(prev)?(p.base+field[prev].base)/2:p.base
  return vertex(point(j,1,z),z,snow)
 })
 // Split triangles at a shared snow line instead of drawing a cone per cell.
 function face(a,b,c){
  const normal=b.v.clone().sub(a.v).cross(c.v.clone().sub(a.v)).normalize()
  const intensity=normal.dot(sun)*(normal.dot(up)<0?-1:1)
  const shade=.79+.37*intensity+.11*(p.style.scale-1)
  const z=((a.z+b.z+c.z)/3-p.base)/unit
  const palette=mountainColors[p.style.key]
  const rock=palette[z<-.15?0:z<.35?1:intensity<.14?2:3]
  const snow=intensity<.22?'#c2d4e0':'#fcfcf5'
  if(a.d<0&&b.d<0&&c.d<0)return tri(a.v,b.v,c.v,rock,shade)
  if(a.d>=0&&b.d>=0&&c.d>=0)return tri(a.v,b.v,c.v,snow,shade)
  const lower=[],upper=[]
  for(const [l,r] of [[a,b],[b,c],[c,a]]){
   (l.d>=0?upper:lower).push(l.v)
   if((l.d>=0)!==(r.d>=0)){
    const split=l.v.clone().lerp(r.v,l.d/(l.d-r.d))
    lower.push(split);upper.push(split)
   }
  }
  for(const list of [lower,upper])for(let k=2;k<list.length;k++)tri(list[0],list[k-1],list[k],list===lower?rock:snow,shade)
 }
 function shoulder(v,seed){
  const k=.43+.19*rand(seed+82)
  const offset=unit*(rand(seed+15)-.55)*.26
  const vec=summit.v.clone().lerp(v.v,k).addScaledVector(up,offset)
  return {v:vec,z:p.height+(v.z-p.height)*k+offset,d:summit.d+(v.d-summit.d)*k+offset}
 }
 const ring=corners.map((c,j)=>shoulder(c,i*41+j))
 for(let j=0;j<N;j++){
  const b=(j+1)%N,n=p.edges[j],joined=isMountain(n)
  const edge=(u,z)=>point(j,1,z).lerp(point(b,1,z),u)
  let z=n<0?p.base:radius(n),line=p.snow,mid=.5
  if(joined){
   const neighbor=field[n],salt=i+n
   mid+=(i<n?1:-1)*(.24*rand(salt)-.12)
   z=(p.height+neighbor.height)*.5+unit*(rand(salt+702)*.23-.17)
   line=(p.snow+neighbor.snow)*.5
  }
  const spring=field[n]?.spring===i
  const ridge=vertex(edge(mid,z),z,line)
  const m=shoulder(ridge,i*93+j+18)
  const chain=[corners[j],ridge,corners[b]],inner=[ring[j],m,ring[b]]
  for(let k=0;k<2;k++){
   const a=chain[k],d=chain[k+1],e=inner[k],f=inner[k+1]
   face(summit,e,f);face(e,a,d);face(e,d,f)
   // Follow the exact two triangles underneath the stream so the water
   // stays on the rock at any slope. The lower width matches its river.
   if(spring){
    const tip=m.v.clone().addScaledVector(up,.016*unit)
    const outlet=ridge.v.clone().addScaledVector(up,.016*unit)
    const lip=edge(k===0?.275:.725,z).addScaledVector(up,.016*unit)
    if(k===0){
     const cross=e.v.clone().lerp(d.v,.73).addScaledVector(up,.016*unit)
     tri(tip,outlet,cross,'#7bdbe2')
     tri(cross,outlet,lip,'#4bbedd')
    }else tri(tip,outlet,lip,'#4bbedd')
   }
   if(boundary(n)){
    const x=a.v.clone().lerp(e.v,.07),y=d.v.clone().lerp(f.v,.07)
    for(const v of [x,y])v.addScaledVector(up,unit*.014)
    tri(a.v,d.v,y,'#fff2b9');tri(a.v,y,x,'#fff2b9')
   }
  }
  if(!joined){
   const base=n<0?-Math.min(.08,unit*.78):radius(n)-unit*.065
   const start=edge(0,base),end=edge(1,base)
   tri(corners[j].v,start,ridge.v,'#7e705d');tri(start,end,ridge.v,'#7e705d')
   tri(ridge.v,end,corners[b].v,'#7e705d')
  }
 }
}
