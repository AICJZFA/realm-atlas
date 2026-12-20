'use strict'

// Globe-space continental shelves and mountain belts, with seeded coast
// erosion. The same relief is sampled at all five grid resolutions.
// A seed describes the initial world only. No player data is embedded.
function seedCode(f,seed,version=1){
 return 'RA'+version+'-'+f+'-'+seed.toString(36).toUpperCase().padStart(7,'0')
}
function parseSeed(raw,f){
 const text=raw.trim().normalize('NFC')
 if(!text||text.length>80)throw Error('请输入数字、文字或完整世界码')
 const m=/^RA([01])-(0|6|10|14|18|40)-([A-Z0-9]{7})$/i.exec(text)
 let seed,version=1
 if(m){version=+m[1];f=+m[2];seed=parseInt(m[3],36)}
 else if(/^RA\d+-/i.test(text))throw Error('世界码的版本、规格或长度有误')
 else if(/^\d+$/.test(text))seed=Number(text)
 else{
  seed=2166136261
  for(const c of text)seed=Math.imul(seed^c.codePointAt(0),16777619)>>>0
 }
 if(seed>4294967295||!sizes.includes(f))throw Error('数字种子范围为 0 至 4294967295')
 return {seed,f,version,code:seedCode(f,seed,version)}
}
function naturalPlanet(f=40,seed=defaultTerrainSeed,version=1){
 const planet=sample(true,f),grid=gridFor(f),n=grid.length
 planet.terrainSeed=seed;planet.name='岚海星'
 if(version)planet.generator=version
 const roll=n=>hash32(seed^Math.imul(n,2654435761))/4294967296
 const rotation=new T.Euler((roll(1)-.5)*1.45,roll(2)*2*pi,(roll(3)-.5)*.85)
 const point=([lat,lon])=>{
  const p=direction({lat,lon})
  return version?p.applyEuler(rotation):p
 }
 const masses=[
  [43,-60,33],[35,-20,30],[10,-49,26],[11,-79,12],[62,-94,13],
  [-21,-7,26],[-39,-28,23],[-56,-37,13],[-17,23,10],
  [15,63,30],[38,93,35],[51,133,21],[0,105,13],[18,33,12],
  [-25,82,15],[-41,103,21],[-44,125,13],[-18,130,7],
  [22,-159,23],[-7,-135,28],[-34,-116,19],[-45,-94,13],[52,176,11],
  [-83,156,19],[-75,-166,15],[-73,8,10]
 ].map(([lat,lon,r],i)=>[point([lat,lon]),2*Math.sin(r*.825*deg/2)*(version?.78+.44*roll(40+i):1)])
 const chains=[
  [[63,-74],[48,-59],[39,-50],[33,-28],[25,-17],[11,-21]],
  [[37,-75],[18,-63],[-3,-59]], [[-12,-13],[-30,-25],[-47,-34],[-59,-36]],
  [[14,43],[17,62],[30,79],[47,99],[51,132]],
  [[-20,79],[-36,94],[-47,106]],[[31,-158],[11,-154],[-6,-140],[-25,-118],[-42,-96]],
  [[-71,-163],[-77,155]]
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
 carveDrainage(land,raster,n)
 for(const c of raster)planet.tiles[c.i]=[c.type,-1,c.h]
 settlePlanet(planet,grid,raster)
 return planet
}


// Priority flood from all coasts; a parent is always lower by at least one
// height increment. Accumulation runs in reverse spill order.
function carveDrainage(land,raster,n){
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
  const end=pair.links.map(j=>raster[j]).find(c=>c!==first&&[SAND,PLAIN].includes(c.type)&&c.rain<0&&c.h<=pair.h&&pair.h-c.h<1.3)
  if(end)end.type=PIT
  pair.type=first.type=PIT;break
 }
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
  planet.sites.push({name:names[k],tileId:site.i,type:'首府',model:k?'city':'capital',weather:'晴',level:1,note:country.name+'的行政中心。'})
 }
 for(const c of queue)for(const j of c.links){
  const d=raster[j]
  if(d.type===SEA||d.owner!==undefined)continue
  d.owner=c.owner;queue.push(d)
 }
 for(const c of queue)planet.tiles[c.i][1]=c.owner
}
