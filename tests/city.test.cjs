const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
for(const name of ['three.min','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','entities','seasons','commerce','realm-views','kingdom','travel','survey-land']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
const run=s=>vm.runInContext(s,ctx)
const Realm=run('Realm'),Seasons=run('Seasons')

function fixture(){
 return run(`(()=>{
  world=sample(true,6);cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  world.sites=[{tileId:0,name:'A',model:'capital',expand:false}]
  clearCivilization()
  return surveyLand(travelWorld(true).tile(0),true).town
 })()`)
}
test('All entrances have a traversable path to the first inn',()=>{
 const town=fixture()
 const start=town.plots[0].door
 for(const h of town.plots){
  const path=town.network.path(start,h.door)
  assert.ok(path.length,h.name)
  for(let j=1;j<path.length;j++)for(let k=0;k<=30;k++){
   const p=path[j-1].clone().lerp(path[j],k/30)
   assert.ok(!town.walls(p.x,p.y),h.name+' at '+p.x+','+p.y)
  }
 }
})
test('Three floors share continuous stair heights, separate storage and enclosed upper walls',()=>{
 const h=fixture().plots.find(p=>p.keep)
 assert.equal(h.floors,3)
 const travel=(flight,up)=>{
  let z=h.level*h.loft.top
  for(let j=0;j<=40;j++){
   const t=up?j/40:1-j/40
   const q={x:(flight?-1:1)*.72*h.w,y:(.59-.97*t)*h.b}
   assert.ok(!Realm.blocked(h,q,.002))
   Realm.step(h,q)
   const next=Realm.elevation(h,q)
   assert.ok(Math.abs(next-z)<.001)
   z=next
  }
  assert.equal(h.level,flight+Number(up))
 }
 travel(0,true);travel(1,true)
 h.angle=1.55
 assert.ok(Realm.blocked(h,{x:0,y:h.b},.002))
 assert.equal(new Set(h.rooms.map(r=>r.fixtures[0].key)).size,3)
 travel(1,false);travel(0,false)
 assert.ok(!Realm.blocked(h,{x:0,y:h.b},.002))
})
function towns(story,bridge=true){
 const sim=Seasons.create(story,32)
 const sites=new Map([[0,{model:'farm'}],[2,{model:'lumber'}]])
 const layout=[[1],[0,2],[1]].map(ns=>({near:ns.map(i=>({i}))}))
 const spans=new Map(bridge?[[1,{from:0,to:2}]]:[])
 sim.league=run('tradeLeague')(sim,sites,layout,run('[[PLAIN],[RIVER],[FOREST]]'),{spans})
 return sim
}
test('No route over open water; paid cargo is settled exactly once after reloading',()=>{
 const s=Realm.decode()
 assert.equal(towns(s,false).league.towns.get(0).routes.length,0)
 const a=towns(s)
 assert.ok(a.league.send(0,2,'bread',1,0,true))
 assert.equal(s.bread,0)
 const pay=a.league.book.cargo[0].price
 const restored=Realm.decode(JSON.parse(Realm.encode(s)))
 const b=towns(restored)
 b.advance(1440)
 assert.equal(restored.gold,17+pay)
 assert.ok(!b.league.book.cargo.some(x=>x.player))
 b.advance(1440)
 assert.equal(restored.gold,17+pay)
 assert.ok(b.league.book.log.length)
 assert.ok(b.league.resident('0/citizen/1').shifts>0)
 const market=b.league.towns.get(0).data
 market.stock.bread=0
 assert.equal(b.trade(0,'bread',true),false)
 assert.equal(restored.gold,17+pay)
})
test('Citizens spend nights indoors, commute through doorways and seek food',()=>{
 const town=fixture(),sim=towns(Realm.decode()),n=town.locals[1],routine=run('routine')
 sim.s.minutes=120
 assert.equal(routine(n,town,sim).house,routine(n,town,sim).home)
 let door=false
 for(let t=410;t<=520;t+=.2){
  sim.s.minutes=t
  const state=routine(n,town,sim)
  door||=!!state.door
  if(!state.door)assert.ok(!town.walls(state.pos.x,state.pos.y))
 }
 assert.ok(door)
 sim.league.resident(n.key).hunger=90
 assert.equal(routine(n,town,sim).label,'买食物')
})

test('Walking from the threshold reaches each level and furniture without crossing a wall',()=>{
 const town=fixture()
 for(const h of [town.plots.find(h=>h.keep),town.plots.find(h=>h.floors===2)]){
  const queue=[[0,0,Math.floor(h.b*500)]],visited=new Set(),targets=new Set(),levels=new Set()
  h.angle=1.56
  for(let i=0;i<queue.length;i++){
   const [level,x,y]=queue[i]
   const q={x:x/500,y:y/500}
   const key=level+','+x+','+y
   if(visited.has(key)||Math.abs(q.x)>h.w||Math.abs(q.y)>h.b)continue
   visited.add(key);h.level=level
   if(Realm.blocked(h,q,.002))continue
   Realm.step(h,q)
   levels.add(h.level)
   const f=Realm.target(h,q)
   if(f)targets.add(f.key)
   for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]])queue.push([h.level,x+dx,y+dy])
  }
  assert.equal(levels.size,h.floors)
  for(const room of h.rooms)for(const f of room.fixtures)assert.ok(targets.has(f.key),f.key)
 }
})

test('A broken connection returns freight and its fee, then seasons keep stocks nonnegative',()=>{
 const story=Realm.decode(),a=towns(story)
 assert.ok(a.league.send(0,2,'bread',1,0,true))
 const b=towns(story,false)
 b.advance(1440)
 assert.equal(story.gold,18)
 assert.equal(story.bread,1)
 const c=towns(story)
 c.advance(1440*56)
 for(const {data} of c.league.towns.values()){
  assert.ok(data.fund>=0)
  assert.ok(Object.values(data.stock).every(q=>q>=0&&Number.isInteger(q)))
 }
 assert.ok(c.league.book.log.length)
})
test('Local GLB parser accepts a triangle and rejects external resources',async()=>{
 Object.assign(ctx,{TextDecoder,TextEncoder,ArrayBuffer,Uint8Array,DataView,Blob,URL,performance})
 for(const name of ['glb-loader','model-library'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx)
 const json={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],
  accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,1]}],
  bufferViews:[{buffer:0,byteLength:36}],buffers:[{byteLength:36}]}
 function glb(){
  let data=JSON.stringify(json)
  while(data.length%4)data+=' '
  const size=28+data.length+36
  const f=Buffer.concat([Buffer.from(new Uint32Array([0x46546c67,2,size,data.length,0x4e4f534a]).buffer),Buffer.from(data),
   Buffer.from(new Uint32Array([36,0x004e4942]).buffer),Buffer.from(new Float32Array([0,0,0,1,0,0,0,1,1]).buffer)])
  return f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength)
 }
 const parse=run('modelLibrary.parse')
 assert.equal((await parse(glb())).triangles,1)
 json.buffers[0].uri='other.bin'
 await assert.rejects(parse(glb()),/嵌入/)
 await assert.rejects(parse(new ArrayBuffer(4)),/GLB/)
})

test('Both ribbon districts can walk to their shared avenue',()=>{
 const pair=run(`(()=>{
  world=sample(true,6);cells=gridFor(6)
  world.terrainSeed=81
  world.tiles=cells.map(()=>[FOREST,0,1])
  const ids=[0,cells[0].near[0].i]
  world.sites=ids.map(tileId=>({tileId,name:'A'+tileId,model:'city',expand:false}))
  clearCivilization()
  const atlas=travelWorld(true)
  return ids.map(id=>({id,town:surveyLand(atlas.tile(id),true).town}))
 })()`)
 for(const {id,town} of pair){
  const other=pair.find(p=>p.id!==id).id
  const route=town.routes.find(r=>r.neighbor===other)
  assert.ok(route.internal)
  const end=town.network.exits.get(other)
  assert.ok(end)
  const [l,r]=route.sections.at(-1)
  assert.ok(end.distanceTo(l.clone().lerp(r,.5).setZ(0))<1e-8)
  assert.equal(town.layout,'ribbon')
  assert.ok(town.plots.some(h=>h.band==='frontage'))
  assert.ok(!town.plots.some(h=>h.band==='corner'))
  assert.ok(town.plots.every(h=>h.front))
  for(const house of town.plots){
   const path=town.network.path(house.door,end)
   assert.ok(path.length,house.key)
   for(let i=1;i<path.length;i++)for(let k=0;k<=24;k++){
    const p=path[i-1].clone().lerp(path[i],k/24)
    assert.ok(!town.walls(p.x,p.y),house.key)
   }
  }
 }
})

test('Three adjoining districts share a centre, stable plots and supported roads',()=>{
 const generate=reverse=>run(`(()=>{
  world=sample(true,6);cells=gridFor(6);world.terrainSeed=3011
  world.tiles=cells.map(()=>[PLAIN,0,1])
  const ids=[0,cells[0].near[0].i,cells[0].near[1].i]
  world.tiles[ids[1]][2]=2
  world.sites=ids.map((tileId,j)=>({tileId,name:'N'+j,model:j===1?'capital':'city',expand:false}))
  if(${reverse})world.sites.reverse()
  clearCivilization()
  const atlas=travelWorld(true)
  return ids.map(i=>surveyLand(atlas.tile(i),true))
 })()`)
 const towns=generate(false),repeat=generate(true)
 for(const [j,land] of towns.entries()){
  const {town,block}=land
  assert.equal(block.group.center,towns[1].block.i)
  assert.equal(town.layout,'grid')
  const addresses=t=>t.plots.map(h=>[h.key,h.center.x,h.center.y])
  assert.deepEqual(addresses(town),addresses(repeat[j].town))
  for(const h of town.plots){
   assert.ok(h.front,h.key)
   for(const other of town.plots){
    if(h===other)continue
    const p=h.coords(other.center.x,other.center.y)
    assert.ok(Math.abs(p.x)>=h.w+other.w||Math.abs(p.y)>=h.b+other.b,h.key+' / '+other.key)
   }
   const path=town.network.path(h.door,town.plazas[0])
   assert.ok(path.length)
   for(let k=1;k<path.length;k++)for(let m=0;m<=12;m++){
    const q=path[k-1].clone().lerp(path[k],m/12)
    assert.ok(!town.walls(q.x,q.y),h.key)
   }
  }
  for(const r of town.routes.filter(r=>r.internal)){
   for(const [a,b] of r.sections){
    assert.ok(Math.abs(a.distanceTo(b)-2*r.width)<1e-6)
    const p=a.clone().lerp(b,.5),ground=land.floor.sample(p.x,p.y)
    assert.ok(Math.abs(p.z-ground.z)<.006,'road gap '+(p.z-ground.z))
   }
  }
 }
})

test('Both sides of each shared street have accessible homes and shops up to the common corner',()=>{
 const lands=run(`(()=>{
  world=sample(true,6);cells=gridFor(6);world.terrainSeed=3011
  world.tiles=cells.map(()=>[PLAIN,0,1])
  world.sites=[0,cells[0].near[0].i,cells[0].near[1].i].map((tileId,j)=>({tileId,name:'North',model:j===1?'capital':'city',expand:false}))
  clearCivilization()
  const atlas=travelWorld(true)
  return world.sites.map(s=>surveyLand(atlas.tile(s.tileId),true))
 })()`)
 const keys=new Set()
 for(const land of lands){
  const {town}=land
  const houses=town.plots.filter(h=>h.band==='frontage')
  for(const [j,r] of town.routes.entries()){
   if(!r.internal)continue
   const row=houses.filter(h=>h.slot.startsWith('frontage/'+j+'/'))
   assert.ok(row.some(h=>h.shop))
   assert.ok(row.some(h=>!h.shop))
   assert.ok(row.some(h=>Math.hypot(h.center.x,h.center.y)>.79))
  }
  const corners=town.plots.filter(h=>h.band==='corner')
  assert.equal(corners.length,1)
  for(const h of [...houses,...corners]){
   assert.ok(!keys.has(h.key));keys.add(h.key)
   const door=h.anchors.threshold
   assert.ok(town.walls(door.x,door.y))
   h.angle=Math.PI/2
   assert.ok(!town.walls(door.x,door.y))
   h.angle=0
   assert.ok(land.footing(h.front.x,h.front.y).road)
   assert.ok(!town.walls(h.door.x,h.door.y))
   assert.equal(land.roads.sample(h.center.x,h.center.y).color,"#906446") // interior floor
   assert.ok(Math.abs(land.floor.sample(h.center.x,h.center.y).z-town.z)<.006)
   const path=town.network.path(h.door,town.plots[0].door)
   assert.ok(path.length)
   for(let k=1;k<path.length;k++)for(let m=0;m<=16;m++){
    const q=path[k-1].clone().lerp(path[k],m/16)
    assert.ok(!town.walls(q.x,q.y),h.key)
   }
  }
 }
 assert.ok(keys.size>=3*9)
})
