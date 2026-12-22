const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
Object.assign(ctx,{TextDecoder,TextEncoder,ArrayBuffer,Uint8Array,DataView,Blob,URL,performance})
for(const name of ['three.min','glb-loader','model-library','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','entities','seasons','commerce','realm-views','kingdom','travel','survey-land','expanse','wild-life']){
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
  if(!state.door){
   if(state.house)state.house.level=state.floor
   assert.ok(!town.walls(state.pos.x,state.pos.y),JSON.stringify([t,state.house?.key,state.floor,state.house?.coords(state.pos.x,state.pos.y)]))
   if(state.house)state.house.level=0
  }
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

function districts(large=false){
 return run(`(()=>{
  world=sample(true,6);cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  world.expanded=${large}
  const a=cells.find(c=>c.near.length===6).i
  const b=cells[a].near[0].i
  const c=cells[b].near.find(n=>n.i!==a&&!cells[a].near.includes(n)).i
  world.sites=[{tileId:a,name:'A',model:'capital',storeys:9,layout:'grid',expand:false},
   {tileId:c,name:'C',model:'town',layout:'ring',expand:false}]
  clearCivilization()
  const travel=travelWorld(true)
  const sim=Seasons.create(Realm.decode(),9)
  sim.league=tradeLeague(sim,society().byId,cells,world.tiles,travel.plan)
  const route=sim.league.towns.get(a).routes.find(r=>r.to===c)
  const tiles=route.path.map(i=>surveyLand(travel.tile(i),true))
  return {a,c,sim,route,tiles,travel,chart:travelChart(travel,a)}
 })()`)
}
test('A gridded capital connects every front door and all nine floors',()=>{
 const {tiles}=districts(),town=tiles[0].town
 assert.ok(town.blocks)
 assert.ok(!tiles.at(-1).town.blocks)
 for(const h of town.plots){
  const path=town.network.path(town.plazas[0],h.door)
  assert.ok(path.length,h.name)
  for(let j=1;j<path.length;j++)for(let k=0;k<=25;k++){
   const p=path[j-1].clone().lerp(path[j],k/25)
   assert.ok(!town.walls(p.x,p.y),h.name)
  }
 }
 const h=town.plots.find(p=>p.keep)
 assert.equal(h.floors,9)
 for(const up of [true,false])for(let flight=0;flight<8;flight++){
  const i=up?flight:7-flight
  for(let j=0;j<=40;j++){
   const q={x:(i%2?-1:1)*h.w*.7,y:(.6-(up?j:40-j)/40*1.05)*h.b}
   assert.ok(!Realm.blocked(h,q,.002))
   Realm.step(h,q)
   assert.ok(Realm.elevation(h,q)>=0)
  }
  assert.equal(h.level,i+Number(up))
 }
})
test('Physical caravans follow roads across shared seams and resume mid-route',()=>{
 const {a,c,route,tiles,sim,chart,travel}=districts()
 assert.ok(sim.change({},{wool:3}))
 assert.ok(sim.league.send(a,c,'wool',3,0,true))
 const cargo=sim.league.book.cargo[0]
 assert.equal(sim.league.position(cargo).tile,a)
 const road=run('caravanRoad')
 let prior
 tiles.forEach((t,i)=>{
  const path=road(t,route.path[i-1],route.path[i+1])
  assert.ok(path.length>=2)
  const frame=chart.frame(route.path[i],t.ring)
  const project=v=>frame.toWorld(v.x,v.y,t.src.baseZ+t.footing(v.x,v.y).z)
  if(prior)assert.ok(prior.distanceTo(project(path[0]))<.001,'gate '+prior.distanceTo(project(path[0])))
  prior=project(path.at(-1))
  for(let j=1;j<path.length;j++)for(let k=1;k<30;k++){
   const v=path[j-1].clone().lerp(path[j],k/30)
   assert.ok(t.footing(v.x,v.y).road,'unpainted '+i+' '+v.x+','+v.y)
   assert.ok(!t.town?.walls(v.x,v.y))
  }
 })
 sim.advance((cargo.arrival*1440-sim.s.minutes)/2)
 assert.equal(sim.league.position(cargo).tile,route.path[1])
 const restored=Realm.decode(JSON.parse(Realm.encode({sim:sim.s})))
 const next=Seasons.create(restored,9)
 next.league=run('tradeLeague')(next,run('society().byId'),run('cells'),run('world.tiles'),travel.plan)
 assert.deepEqual(next.league.position(next.league.book.cargo[0]),sim.league.position(cargo))
})
test('Upper-floor schedules do not move the player and custom GLB triggers are separate from collision',()=>{
 const {tiles,sim}=districts(),town=tiles[0].town
 const routine=run('routine')
 sim.s.minutes=200
 const resident=town.locals.find(n=>routine(n,town,sim).floor>0)
 assert.ok(resident)
 const h=routine(resident,town,sim).house
 let descended=false
 for(let k=410;k<=510;k+=.1){
  sim.s.minutes=k
  const a=routine(resident,town,sim)
  if(a.house===h&&a.pos.z>0&&a.pos.z<h.loft.top)descended=true
  assert.equal(h.level,0)
 }
 assert.ok(descended)
 const library=run('modelLibrary')
 library.records.set('house',{rules:{zones:[{x:0,y:0,w:15,d:15,floor:2,mode:'碰撞'},{x:0,y:60,w:20,d:20,mode:'交互',action:'制作'}]}})
 try{
  assert.ok(!Realm.blocked(h,{x:0,y:0},.002))
  h.level=1
  assert.ok(Realm.blocked(h,{x:0,y:0},.002))
  assert.equal(library.zone(h,{x:0,y:.6*h.b},'交互').action,'制作')
 }finally{library.records.delete('house')}
})

test('Expanded cargo follows the full road through rural bends',()=>{
 const {tiles,route}=districts(true)
 tiles.forEach((t,i)=>{
  const path=run('caravanRoad')(t,route.path[i-1],route.path[i+1])
  assert.ok(path.length>20)
  // Measure from the polygon centroid, not the relocated settlement.
  assert.ok(path.some(p=>p.clone().add(t.ring.anchor).length()>20))
  for(const [id,p] of [[route.path[i-1],path[0]],[route.path[i+1],path.at(-1)]]){
   if(id!=null)assert.ok(p.distanceTo(t.along(t.joints.indexOf(id),run("crossingAt")(t.ports.get(id),t.src.i),1))<1e-5)
  }
 })
})

test('Resource allocation follows real neighbours and keeps civic doors usable',()=>{
 const {site,t}=run(`(()=>{
  world=sample(true,6);world.expanded=true;cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  const seat=cells.find(c=>c.near.length===6)
  world.sites=[{tileId:seat.i,name:"星城",model:"capital",expand:false}]
  seat.near.forEach(({i},j)=>world.tiles[i]=[[SEA,-1,0],[MOUNTAIN,0,4],[PLAIN,1,1],[FOREST,0,1],[RIVER,0,1],[PLAIN,0,1]][j])
  clearCivilization()
  const site=society().byId.get(seat.i)
  return {site,t:surveyLand(travelWorld(true).tile(seat.i),true)}
 })()`)
 assert.equal(site.uses[0],'port')
 assert.equal(site.uses[1],'mine')
 assert.equal(site.uses[2],'fort')
 for(const kind of ['academy','works','mine','port','fort']){
  const plot=t.town.plots.find(h=>h.industry===kind)
  assert.ok(plot,kind)
  assert.ok(t.footing(plot.door.x,plot.door.y).road)
  assert.ok(!t.town.walls(plot.door.x,plot.door.y))
 }
 for(const h of t.town.plots.filter(p=>p.band==='outpost')){
  if(h.zone===t.places.find(p=>p.kind==='port').name)for(const x of [-h.w,h.w])for(const y of [-h.b,h.b]){
   const q=h.p(x,y,0),base=t.footing(q.x,q.y)
   assert.ok(base.road&&Math.abs(base.z-q.z)<.002,h.name)
  }
  assert.ok(t.footing(h.front.x,h.front.y).road,h.name)
  assert.ok(t.town.network.path(h.door,t.town.plazas[0]).length,h.name)
  for(let k=0;k<=8;k++){
   const q=h.door.clone().lerp(h.front,k/8)
   assert.ok(!t.town.walls(q.x,q.y),h.name)
  }
 }
 for(const route of t.town.routes)for(const section of route.sections){
  const road=section[0].clone().lerp(section[1],.5)
  for(const {hub,branches,approach} of section.spurs||[]){
   const path=[road,...approach,hub]
   const segments=path.slice(1).map((p,i)=>[path[i],p]).concat(branches.map(p=>[hub,p]))
   for(const [start,end] of segments){
   for(let k=0;k<=20;k++){
    const q=start.clone().lerp(end,k/20)
    assert.ok(!t.town.walls(q.x,q.y),'blocked courtyard path')
    assert.ok(t.footing(q.x,q.y).road,'unconnected courtyard')
   }
  }
 }
 }
 const sim=towns(Realm.decode()),routine=run('routine')
 const workers=t.town.locals.filter(n=>n.duty)
 assert.equal(workers.length,t.town.plots.filter(h=>h.industry).length)
 assert.equal(new Set(workers.map(n=>n.key)).size,workers.length)
 for(const n of workers){
  const {home,work}=n.duty
  assert.equal(home.zone,work.zone)
  sim.s.minutes=180
  assert.equal(routine(n,t.town,sim).house,home)
  let walking=0
  for(let time=495;time<=690;time+=4){
   sim.s.minutes=time
   const action=routine(n,t.town,sim)
   assert.ok(Number.isFinite(action.pos.x)&&!action.house,n.job)
   assert.ok(!t.town.walls(action.pos.x,action.pos.y),n.job)
   if(action.walk)walking++
  }
  assert.ok(walking,n.job)
 }
 const rigs=t.moving.rigs
 for(const kind of ['boat','cart','hoist'])assert.ok(rigs.some(r=>r.kind===kind))
 assert.equal(rigs.at(-1).end,t.moving.pos.length)
 assert.ok(t.moving.pos.every(Number.isFinite))
 const pier=t.places.find(p=>p.kind==='pier').point
 assert.ok(pier.distanceTo(t.places.find(p=>p.kind==='port').point)<.7)
 assert.ok(t.footing(pier.x,pier.y).road)
})
test('Iron production requires fuel and ore and prosperity survives saving',()=>{
 const sim=Seasons.create(Realm.decode(),3)
 const sites=new Map([[0,{model:'town',uses:{0:'works'}}]])
 sim.league=run('tradeLeague')(sim,sites,[{near:[]}],[[0]],{spans:new Map()})
 const data=sim.league.towns.get(0).data
 Object.assign(data.stock,{iron:0,ore:0,wood:10,wheat:20})
 sim.league.dawn(1)
 assert.equal(data.stock.iron,0)
 data.stock.ore=4
 sim.league.dawn(2)
 assert.equal(data.stock.iron,2)
 assert.equal(data.stock.ore,1)
 assert.equal(JSON.parse(JSON.stringify(data)).prosperity,2)
})

test('Guild deliveries consume real inventory and town funds once per day across saves',()=>{
 const npc={key:'0/guild/farm',duty:{work:{industry:'farm'}}}
 const story=Realm.decode(),sim=towns(story)
 const ledger=sim.league.towns.get(0).data
 const funds=ledger.fund,gold=story.gold,seeds=sim.count('seed'),stock=ledger.stock.seed
 const order=sim.order(0,npc)
 assert.equal(order.id,'seed')
 assert.ok(order.deliver())
 assert.equal(order.deliver(),false)
 assert.equal(sim.count('seed'),seeds-1)
 assert.equal(story.gold,gold+order.reward)
 assert.equal(story.trust.get(npc.key),1)
 assert.equal(ledger.stock.seed,stock+1)
 assert.equal(ledger.fund,funds-order.reward)
 const restored=towns(Realm.decode(JSON.parse(Realm.encode(story))))
 assert.equal(restored.order(0,npc),null)
 restored.advance(1440)
 const next=restored.order(0,npc)
 assert.ok(next)
 assert.ok(restored.change({seed:restored.count('seed')}))
 const balance=restored.count('gold')
 assert.equal(next.deliver(),false)
 assert.equal(restored.count('gold'),balance)
 restored.advance(800)
 assert.equal(restored.order(0,npc),null)
})

test('Wild resource regrowth uses distinct nodes, survives reload and charges only on success',()=>{
 const story=Realm.decode(),sim=Seasons.create(story,11)
 const ore={id:'ore',key:'52/gallery/ore'},herb={id:'herbs',key:'52/grove/herbs'}
 const energy=story.energy
 assert.equal(sim.forage(ore,true),true)
 assert.equal(sim.forage(ore,true),false)
 assert.equal(story.energy,energy-5)
 assert.equal(sim.count('ore'),1)
 assert.equal(sim.forage(herb,true),true)
 const restored=Realm.decode(JSON.parse(Realm.encode(story)))
 const next=Seasons.create(restored,11)
 next.advance(1440)
 assert.equal(next.forage(ore),2)
 assert.equal(next.forage(herb),0)
 assert.equal(next.forage({...ore,key:'53/gallery/ore'}),0)
 next.advance(2880)
 restored.energy=4
 assert.equal(next.forage(ore,true),false)
 assert.equal(next.forage(ore),0)
 restored.energy=6
 assert.equal(next.forage(ore,true),true)
 assert.equal(next.count('ore'),2)
})

test('A gallery has a clear ground route and solid walls; wild features avoid shared roads',()=>{
 const t=run(`(()=>{
  world=sample(true,6);world.expanded=true;cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,-1,1]);world.sites=[]
  clearCivilization()
  return surveyLand(travelWorld(true).tile(0),true)
 })()`)
 assert.equal(t.wild.length,3)
 const cave=t.tunnels[0]
 assert.ok(cave)
 for(let v=-.24;v<.21;v+=.004){
  const y=cave.y+v
  assert.ok(!t.roofs.sample(cave.x,y))
  assert.ok(Number.isFinite(t.footing(cave.x,y).z))
  if(v>cave.from)assert.ok(t.roofs.sample(cave.x+.064,y))
 }
 for(const place of t.wild){
  assert.ok(!t.footing(place.x,place.y).road)
  assert.ok(!t.roofs.sample(place.point.x,place.point.y))
 }
 assert.equal(t.resources.length,new Set(t.resources.map(r=>r.key)).size)
})

test('Seasonal deer choose high summer and low winter ranges without crossing sea',()=>{
 const counts=run(`(()=>{
  const grid=[[1,2],[0,2],[0,1]].map(neighbors=>({near:neighbors.map(i=>({i}))}))
  const tiles=[[PLAIN,0,1],[MOUNTAIN,0,3],[SEA,0,0]]
  return [0,1,2,3].map(s=>[0,1].map(i=>herdOrigins(i,s,grid,tiles).length))
 })()`)
 assert.deepEqual(JSON.parse(JSON.stringify(counts)),[[1,1],[0,2],[1,1],[2,0]])
})
