'use strict'

// Globe-space continental shelves and mountain belts, with seeded coast
// erosion. The same relief is sampled at all five grid resolutions.
// A seed describes the initial world only. No player data is embedded.
const seedVersion=f=>f===40?2:1
function seedCode(f,seed,version=seedVersion(f)){
 return 'RA'+version+'-'+f+'-'+seed.toString(36).toUpperCase().padStart(7,'0')
}
function parseSeed(raw,f){
 const text=raw.trim().normalize('NFC')
 if(!text||text.length>80)throw Error('请输入数字、文字或完整世界码')
 const m=/^RA([012])-(0|6|10|14|18|40)-([A-Z0-9]{7})$/i.exec(text)
 let seed,version=seedVersion(f)
 if(m){version=+m[1];f=+m[2];seed=parseInt(m[3],36)}
 else if(/^RA\d+-/i.test(text))throw Error('世界码的版本、规格或长度有误')
 else if(/^\d+$/.test(text))seed=Number(text)
 else{
  seed=2166136261
  for(const c of text)seed=Math.imul(seed^c.codePointAt(0),16777619)>>>0
 }
 if(version===2&&f!==40)throw Error('RA2 适用于 16,002 块标准冒险星球')
 if(seed>4294967295||!sizes.includes(f))throw Error('数字种子范围为 0 至 4294967295')
 return {seed,f,version,code:seedCode(f,seed,version)}
}
function naturalPlanet(f=40,seed=defaultTerrainSeed,version=seedVersion(f)){
 const planet=sample(true,f),grid=gridFor(f),n=grid.length
 planet.terrainSeed=seed;planet.name='岚海星'
 if(version)planet.generator=version
 const roll=n=>hash32(seed^Math.imul(n,2654435761))/4294967296
 const rotation=new T.Euler((roll(1)-.5)*1.45,roll(2)*2*pi,(roll(3)-.5)*.85)
 const point=([lat,lon])=>{
  const p=direction({lat,lon})
  return version?p.applyEuler(rotation):p
 }
 // RA2 joins the western and eastern shelves around an inland range.
 // Keep the original mask and drainage rules for explicit RA0 / RA1 codes.
 const mainland=version===2
 const masses=[
  [43,-60,33],[35,-20,30],[10,-49,26],[11,-79,12],[62,-94,13],
  [-21,-7,26],[-39,-28,23],[-56,-37,13],[-17,23,10],
  [15,63,30],[38,93,35],[51,133,21],[0,105,13],[18,33,12],
  [-25,82,15],[-41,103,21],[-44,125,13],[-18,130,7],
  [22,-159,23],[-7,-135,28],[-34,-116,19],[-45,-94,13],[52,176,11],
  [-83,156,19],[-75,-166,15],[-73,8,10],
  ...(mainland?[[22,-48,41],[32,-4,38],[-2,-18,34],[14,25,33],[20,56,35],
   [34,87,31],[-18,72,27],[-40,99,26],[-38,-43,17],[54,12,14]]:[])
 ].map(([lat,lon,r],i)=>[point([lat,lon]),2*Math.sin(r*.825*deg/2)*(version?.78+.44*roll(40+i):1)])
 const chains=[
  [[63,-74],[48,-59],[39,-50],[33,-28],[25,-17],[11,-21]],
  [[37,-75],[18,-63],[-3,-59]], [[-12,-13],[-30,-25],[-47,-34],[-59,-36]],
  [[14,43],[17,62],[30,79],[47,99],[51,132]],
  [[-20,79],[-36,94],[-47,106]],[[31,-158],[11,-154],[-6,-140],[-25,-118],[-42,-96]],
  [[-71,-163],[-77,155]],
  ...(mainland?[[[25,-17],[34,2],[28,19],[14,43]],[[28,19],[9,7],[-12,-13]]]:[])
 ].flatMap(path=>path.slice(1).map((pt,j)=>{
  const a=point(path[j]),v=point(pt).sub(a)
  return {a,v,len:v.lengthSq()}
 }))
 const raster=grid.map(cell=>{
  const p=cell.axis,region=regionAt(cell,seed)
  const field=(f,s)=>noise3(p,f,hash32(seed+s))
  const warp=V(field(3,63),field(3,64),field(3,65)).multiplyScalar(.131).add(p).normalize()
  const shelf=Math.max(...masses.map(([a,r])=>r-warp.distanceTo(a)))
  const shore=shelf+.114*field(6,73)+.091*field(11,75)+.052*field(24,76)
  let dist=Infinity
  for(const {a,v,len} of chains){
   const d=warp.clone().sub(a)
   const u=clamp(d.dot(v)/len,0,1)
   dist=Math.min(dist,d.addScaledVector(v,-u).length())
  }
  const ridge=dist+.043*field(7,77)
  return {i:cell.i,links:cell.near.map(c=>c.i),region,shore,ridge,
    hills:field(5,81)*.73+field(12,82)*.27,coast:Infinity,flow:0}
 })
 const sea=raster.filter(c=>c.shore<=0),land=raster.filter(c=>c.shore>0)
 // Flood from the ocean to find inland depth and remove isolated pixels
 // of ocean in the interior. Lake basins are generated below.
 let largest=[]
 for(const c of sea)if(c.coast!==0){
  const body=[c];c.coast=0
  for(const a of body)for(const j of a.links){
   const d=raster[j]
   if(d.shore<=0&&d.coast!==0){d.coast=0;body.push(d)}
  }
  if(body.length>largest.length)largest=body
 }
 const marine=new Set(largest),front=largest.slice()
 for(const c of sea)if(!marine.has(c)){
  c.coast=Infinity;c.shore=.01;c.basin=true;land.push(c)
 }
 for(const c of front)for(const j of c.links){
  const d=raster[j]
  if(d.coast===Infinity){d.coast=c.coast+1;front.push(d)}
 }
 for(const c of largest){c.type=SEA;c.h=0}
 for(const c of land){
  const {shore,ridge,hills,coast,region}=c
  const interior=clamp(shore*3,0,1)
  const crest=4.75*Math.exp(-((Math.max(0,ridge)/.173)**2))
  const altitude=(.62+interior*1.68+crest+1.14*hills)*clamp(.46+shore*4.6,.46,1)
  c.h=clamp(Math.round(altitude*10)/10,.3,9)
  c.mountain=ridge<.072+.019*hills&&c.h>2.1
  const cold=region.temperature+c.h*.046
  // Prevailing winds lose moisture across an uphill barrier.
  const axis=grid[c.i].axis,wind=V(axis.z,0,-axis.x).normalize()
  if(region.latitude<30)wind.negate()
  let shadow=0
  for(const j of c.links)if(grid[j].axis.dot(wind)<-.01&&raster[j].ridge<.09)shadow=.21
  c.rain=region.moisture+.16/Math.max(1,coast)+.12*interior+.078*c.h-shadow-.18
  c.flow=clamp(c.rain+.62,.12,1.54)
  c.type=c.mountain?MOUNTAIN:cold>.91||region.latitude>73?SNOW:
   c.rain<-.36&&cold<.61&&region.latitude>10&&c.h<3.3?SAND:
   c.rain>.125&&cold<.87?FOREST:PLAIN
 }
 // Constrain grade *before* routing water. This only affects new worlds.
 if(version){
  for(let k=0;k<grid.length;k++){
   let changed=false
   for(const c of land){
    const cap=Math.min(...c.links.map(j=>raster[j].h+(c.mountain?1.65:c.coast===1?.45:.95)))
    if(c.h>cap+1e-6){c.h=Math.floor(cap*10+.00001)/10;changed=true}
   }
   if(!changed)break
  }
 }
 carveDrainage(land,raster,n,mainland)
 for(const c of raster)planet.tiles[c.i]=[c.type,-1,c.h]
 if(mainland){
  settleBasins(planet,grid,raster)
  // Keep the original seats and grow administrative areas over the existing
  // terrain. Secondary centres also serve arid and frozen frontiers.
  const zones=planet.regions={}
  function grow(i,level){
   const owner=planet.tiles[i][1]
   zones[i]=level
   let front=[i]
   for(let k=1;k<level;k++){
    const next=[]
    for(const id of front)for(const {i:n} of grid[id].near){
     const [type,c]=planet.tiles[n]
     if(c!==owner||zones[n]!=null||![PLAIN,FOREST,SAND,SNOW].includes(type))continue
     zones[n]=0;next.push(n)
    }
    front=next
   }
  }
  for(const s of planet.sites)if(s.type==='首府')grow(s.tileId,s.model==='capital'?5:4)
  for(const type of [SNOW,SAND]){
   const seat=grid.find(c=>planet.tiles[c.i][0]===type&&planet.tiles[c.i][1]>=0&&zones[c.i]==null&&
    c.near.filter(n=>planet.tiles[n.i][0]===type&&planet.tiles[n.i][1]===planet.tiles[c.i][1]).length>=4)
   if(seat)grow(seat.i,3)
  }
 }
 else settlePlanet(planet,grid,raster)
 return planet
}


// Priority flood from all coasts; a parent is always lower by at least one
// height increment. Accumulation runs in reverse spill order.
function carveDrainage(land,raster,n,mainland){
 const queue=land.filter(c=>c.coast===1),ordered=[]
 for(const c of queue)c.spill=c.h
 while(queue.length){
  queue.sort((a,b)=>b.spill-a.spill||b.i-a.i)
  const c=queue.pop()
  ordered.push(c)
  for(const j of c.links){
   const d=raster[j]
   if(!d.coast||d.spill!==undefined)continue
   d.spill=Math.max(d.h,Math.round(c.spill*10+1)/10)
   d.down=c;queue.push(d)
  }
 }
 for(const c of ordered.reverse()){
  if(c.down)c.down.flow+=c.flow
  c.depression=c.spill-c.h
  c.h=c.spill
 }
 // Select long, well-watered catchments. Tributaries reuse the channel
 // they drain into. Keep ridgeline summits between valleys.
 const springs=land.filter(c=>c.down&&!c.mountain&&c.type!==SNOW&&c.type!==SAND&&
   c.links.some(j=>raster[j].mountain&&raster[j].h>c.h))
 for(const c of springs){
  c.route=[]
  for(let d=c;d;d=d.down)c.route.push(d)
  c.score=c.route.length+.23*c.h+.7*c.rain+.12*c.route.at(-1).flow
 }
 let budget=Math.round(n*.023)
 for(const s of springs.sort((a,b)=>b.score-a.score)){
  if(budget<=0||s.route.length<Math.max(2,Math.round(Math.sqrt(n)/15)))continue
  const path=[]
  for(const c of s.route){
   if(c.channel)break
   path.push(c)
  }
  if(path.length<2||path.some((c,j)=>c.mountain||c.type===SNOW||
    j<path.length-1&&c.links.some(k=>raster[k].channel)))continue
  for(const c of path){c.type=RIVER;c.channel=true}
  budget-=path.length
 }
 for(const c of land){
  if(c.coast>1&&!c.mountain&&c.type!==SNOW&&(c.basin||c.depression>.51||c.channel&&c.depression>.17)){
   c.type=LAKE
  }else if(c.h<1.15&&c.rain>.18&&c.type!==RIVER&&c.links.some(j=>raster[j].channel)){
   c.type=MARSH
  }
 }
 // Put occasional volcanic vents on ridges and eroded ravines in dry rock.
 const vents=land.filter(c=>c.mountain&&c.h>3&&c.region.latitude<55&&!c.links.some(j=>raster[j].channel))
 vents.sort((a,b)=>b.region.geology-a.region.geology)
 let remaining=Math.round(n/1050)
 for(const c of vents){
  if(!remaining)break
  if(c.links.some(j=>isHot(raster[j].type)))continue
  const flank=c.links.map(j=>raster[j]).filter(d=>d.h<c.h&&[PLAIN,SAND,MOUNTAIN].includes(d.type))
   .sort((a,b)=>b.h-a.h)[0]
  if(!flank)continue
  c.type=VOLCANO;flank.type=LAVA;remaining--
 }
 const gorges=land.filter(c=>(c.type===SAND||c.type===PLAIN&&c.rain<-.1)&&c.h>1&&c.links.some(j=>raster[j].type===MOUNTAIN))
 for(const first of gorges.sort((a,b)=>b.h-a.h)){
  const pair=first.links.map(j=>raster[j]).find(c=>[SAND,PLAIN].includes(c.type)&&c.rain<0&&c.h<=first.h&&first.h-c.h<1.4)
  if(!pair)continue
  if(mainland){
   // Follow a dry fault through the foothills, without cutting across a
   // channel, climbing a ridge or doubling back into an earlier bend.
   const fault=[first,pair]
   while(fault.length<18){
    const prev=fault.at(-2),last=fault.at(-1),N=last.links.length
    const incoming=last.links.indexOf(prev.i)
    const choices=last.links.map((id,k)=>({cell:raster[id],bend:Math.abs((k-incoming+N)%N-N/2)}))
     .filter(({cell:c,bend})=>bend<=1&&[SAND,PLAIN,FOREST].includes(c.type)&&c.coast>1&&
      c.h<=last.h+.25&&!c.channel&&!fault.some(v=>v!==last&&v.links.includes(c.i)))
    const score=({cell:c,bend})=>bend*.28+c.rain+.5*Math.abs(c.h-last.h)
    choices.sort((a,b)=>score(a)-score(b))
    if(!choices.length)break
    fault.push(choices[0].cell)
   }
   if(fault.length<6)continue
   for(const c of fault)c.type=PIT
   break
  }
  const end=pair.links.map(j=>raster[j]).find(c=>c!==first&&[SAND,PLAIN].includes(c.type)&&c.rain<0&&c.h<=pair.h&&pair.h-c.h<1.3)
  if(end)end.type=PIT
  pair.type=first.type=PIT;break
 }
}

// A stable short field note for a generated place. It uses only the world's
// seed, the cell index and its neighbourhood, so regenerating a world code
// produces the same sentences.
function siteStory(planet,grid,raster,c,country,kind){
 const near=c.links.map(i=>raster[i])
 const sea=near.filter(d=>d.type===SEA).length
 const peaks=near.filter(d=>[MOUNTAIN,VOLCANO,SNOW].includes(d.type)).length
 const woods=near.filter(d=>d.type===FOREST).length
 const flats=near.filter(d=>d.type===PLAIN).length
 const seed=planet.terrainSeed??defaultTerrainSeed
 const port=kind==='港口'
 const roll=n=>hash32((seed^Math.imul(n,2654435761))+Math.imul(c.i+1,2654435761))/4294967296
 const pick=(pool,n)=>pool[Math.floor(roll(n)*pool.length)%pool.length]
 const ground=c.channel?
  pick(['河水从城边穿过，两岸是灌溉过的农田。','一条河从城边蜿蜒而过，磨坊的水声整日不停。'],1):
  port?pick(['港口就在城边，潮声整夜拍着堤岸。','码头沿着海岸铺开，桅杆在城外排成一片。'],2):
  sea?pick(['城门向外走不远就是海湾，海风带着盐味。','海就在城边，咸湿的风穿过街巷。'],2):
  peaks>=2?pick(['城背后是连绵的山脊，山道上有来往的驮队。','群山把城围在谷地里，矿道和溪流都从山上下来。'],3):
  woods>=2?pick(['城四周是舒展的林地，林缘长着成片的月草。','林地沿着城郊铺开，伐木与采集是常见的生计。'],4):
  pick(['城坐落在开阔的平地上，田垄一直延伸到远处。','四周地势平缓，适合开垦，也适合商队落脚。'],5)
 const trade=port?'渔船清晨出海，集市上总能看到刚上岸的海产。':
  sea?'海边的渔户把鱼获与海盐送到集市，再换来粮食和布匹。':
  c.channel?'河运把粮食和木料送到下游的集市。':
  peaks>=2?'山里的矿道养活了铁匠铺，也引来收购矿石的商队。':
  woods>=2?'月草与木材从这里运往邻镇，是行脚商常歇脚的地方。':
  flats>=2?'城外的麦田供养着城里的居民，也养着往来的驮马。':'乡道把这座城和附近的集市连在一起。'
 const role=kind==='首府'?(country?country.name+'的行政中心，官署与市集相邻，政令从这里沿商路送往各地。':'官署与市集相邻，政令从这里沿商路送往各地。'):
  kind==='港口'?(country?country.name+'的货物在这里换船，码头每天迎来送往。':'码头每天迎来送往，海船在这里装货与补给。'):
  (country?'村口的乡道通向'+country.name+'的其他地方。':'村口的乡道通向附近的城镇与集市。')
 return ground+trade+role
}

function settlePlanet(planet,grid,raster){
 const candidates=raster.filter(c=>[PLAIN,FOREST].includes(c.type)&&c.region.latitude<64&&c.h<3.9)
 const centers=[],queue=[]
 const names=['苍岚城','北湾城','绯岩城','青屿城','金沙城']
 for(const country of planet.countries){
  if(!candidates.length)break
  const k=centers.length
  const rank=c=>{
   const p=grid[c.i].axis
   const water=c.links.some(j=>isWater(raster[j].type))
   const distance=k?Math.min(...centers.map(d=>grid[d.i].axis.distanceTo(p))):2-p.distanceTo(direction({lat:25,lon:-22}))
   return distance+(water?.20:0)+.05*c.rain-.05*c.h+(c.type===PLAIN?.1:0)
  }
  candidates.sort((a,b)=>rank(b)-rank(a))
  const site=candidates.shift()
  centers.push(site);site.owner=k;queue.push(site)
  planet.sites.push({name:names[k],tileId:site.i,type:'首府',model:k?'city':'capital',weather:'晴',level:1,note:siteStory(planet,grid,raster,site,country,'首府')})
 }
 for(const c of queue)for(const j of c.links){
  const d=raster[j]
  if(d.type===SEA||d.owner!==undefined)continue
  d.owner=c.owner;queue.push(d)
 }
 for(const c of queue)planet.tiles[c.i][1]=c.owner
}

// Found the five seats on the same connected mainland. Crossing a high
// pass, canyon or river is more costly than following a lowland valley.
function settleBasins(planet,grid,raster){
 const seen=new Set()
 let mainland=[]
 for(const cell of raster){
  if(cell.type===SEA||seen.has(cell))continue
  const part=[cell];seen.add(cell)
  for(const c of part)for(const j of c.links){
   const n=raster[j]
   if(n.type!==SEA&&!seen.has(n)){seen.add(n);part.push(n)}
  }
  if(part.length>mainland.length)mainland=part
 }
 const fields=mainland.filter(c=>(c.type===PLAIN||c.type===FOREST)&&c.h<4.3&&c.region.latitude<67)
 for(const c of fields){
  const near=c.links.map(i=>raster[i])
  c.river=near.some(n=>n.type===RIVER)
  c.seaside=near.some(n=>n.type===SEA)
  c.arable=near.filter(n=>[PLAIN,FOREST].includes(n.type)&&Math.abs(c.h-n.h)<.65).length
 }
 const used=[],seats=[]
 function choose(candidates,score){
  let best,value=-Infinity
  for(const c of candidates){
   const v=score(c)
   if(v>value){value=v;best=c}
  }
  return best
 }
 const distance=(a,b)=>grid[a.i].axis.distanceTo(grid[b.i].axis)
 const nearest=c=>Math.min(...used.map(n=>distance(c,n)))
 function add(c,name,model,type,note){
  used.push(c)
  planet.sites.push({name,tileId:c.i,model,type,note,weather:'晴',level:1})
 }
 const names=['苍岚城','北湾城','绯岩城','青屿城','金沙城']
 for(const [i,country] of planet.countries.entries()){
  const c=choose(fields.filter(c=>!used.includes(c)),c=>
   (i?nearest(c):-.32*grid[c.i].axis.distanceTo(direction({lat:25,lon:-22})))+
   (c.river?.21:c.seaside?.12:0)+.035*c.arable-.028*c.h+(c.type===PLAIN?.06:0))
  if(!c)break
  add(c,names[i],i?'city':'capital','首府',siteStory(planet,grid,raster,c,country,'首府'))
  seats.push(c);c.owner=i;c.cost=0
 }
 // Non-negative integer costs fit a sparse bucket queue. A tie retains
 // the first arrival, in seed-stable seat and edge order.
 const buckets=[seats]
 for(let k=0;k<buckets.length;k++)for(const c of buckets[k]||[]){
  if(c.cost!==k)continue
  planet.tiles[c.i][1]=c.owner
  for(const j of c.links){
   const d=raster[j]
   if(d.type===SEA)continue
   const barrier=t=>isHot(t)||t===PIT?12:t===MOUNTAIN?9:isWater(t)?6:t===FOREST?1:0
   const cost=k+5+Math.round(Math.abs(c.h-d.h)*6)+barrier(c.type)+barrier(d.type)
   if(cost>=(d.cost??Infinity))continue
   d.cost=cost;d.owner=c.owner
   ;(buckets[cost]??=[]).push(d)
  }
 }
 // A port and a farming village can develop apart from the capital's
 // two automatic suburban rings. Leave isolated islands unclaimed.
 for(const [i,seat] of seats.entries()){
  const region=fields.filter(c=>c.owner===i)
  const value=c=>.13*c.arable+(c.type===PLAIN?.14:0)-.045*c.h-.46*distance(c,seat)
  const port=choose(region.filter(c=>c.seaside&&nearest(c)>.12),c=>value(c)+(c.river?.25:0))
  if(port)add(port,['白帆港','霜潮港','红礁港','青藤港','琥珀港'][i],'harbor','港口',siteStory(planet,grid,raster,port,planet.countries[i],'港口'))
  const village=choose(region.filter(c=>nearest(c)>.11),c=>value(c)+(c.river?2:0))
  if(village)add(village,['樱露村','白桦村','暮谷村','榉溪村','穗风村'][i],'village','村落',siteStory(planet,grid,raster,village,planet.countries[i],'村落'))
 }
}
