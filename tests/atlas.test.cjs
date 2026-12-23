const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
for(const name of ['three.min','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','entities','realm-views','kingdom','travel','survey-land','expanse']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
const run=s=>vm.runInContext(s,ctx)
test('standard world survives seed import, save and has reciprocal travel edges',()=>{
 const w=run('world=validate(JSON.parse(JSON.stringify(naturalPlanet())));cells=gridFor(world.frequency);world')
 assert.equal(w.tiles.length,16002)
 assert.equal(w.generator,2)
 assert.equal(run('seedCode(40,world.terrainSeed)'),'RA2-40-0001KFD')
 assert.equal(run("parseSeed('RA1-40-0001KFD',14).version"),1)
 assert.throws(()=>run("parseSeed('RA2-14-0001KFD',40)"))
 assert.equal(w.sites.filter(s=>s.type==='首府').length,5)
 assert.equal(w.sites.filter(s=>s.model==='village').length,5)
 const ports=w.sites.filter(s=>s.model==='harbor')
 assert.equal(ports.length,5)
 for(const p of ports)assert.ok(run('cells['+p.tileId+'].near.some(n=>world.tiles[n.i][0]===SEA)'))
 const gorge=run('cells.filter(c=>world.tiles[c.i][0]===PIT)')
 assert.ok(gorge.length>=6)
 const visited=new Set([gorge[0]])
 for(const c of visited)for(const n of c.near)if(gorge.includes(n))visited.add(n)
 assert.equal(visited.size,gorge.length)
 assert.equal(run('planetAreaKm2(cells.length)'),1600200)
 assert.equal(run('parseSeed(seedCode(40,0),6).f'),40)
 assert.equal(run('planetAreaKm2(3242)'),324.2)
 const data=run('travelWorld(false)'),a=data.tile(0)
 assert.ok(data.tile(a.edges[0]).edges.includes(0))
})
test('generated site field notes are seeded, readable and varied',()=>{
 const notes=JSON.parse(run('JSON.stringify(naturalPlanet().sites.map(s=>s.note))'))
 const again=JSON.parse(run('JSON.stringify(naturalPlanet().sites.map(s=>s.note))'))
 assert.deepEqual(notes,again)
 assert.equal(notes.length,15)
 for(const note of notes){assert.ok(note.length>=24&&note.length<=500);assert.ok(!/^行政中心。$/.test(note))}
 assert.ok(new Set(notes).size>=12)
 const sites=JSON.parse(run('JSON.stringify(naturalPlanet().sites.map(s=>({type:s.type,note:s.note})))'))
 for(const site of sites)if(site.type!=='港口')assert.ok(!/港口|渔船|码头/.test(site.note),site.type+' note should not claim a harbor: '+site.note)
 for(const site of sites)if(site.type==='港口')assert.ok(/换船|码头|港|渔船/.test(site.note),'port note should mention its harbor: '+site.note)
 const other=JSON.parse(run('JSON.stringify(naturalPlanet(40,12345).sites.map(s=>s.note))'))
 assert.notDeepEqual(notes,other)
})
test('legacy maps keep their scale through normal imports and cannot cross scales via remap',()=>{
 assert.throws(()=>run('remap(sample(true,14),40)'))
 assert.throws(()=>run('remap(world,14)'))
 assert.equal(run('validate(sample(true,14)).tiles.length'),1962)
})
test('a walking tile covers 100 km² including the pentagons, with normal sized doors and remote houses',()=>{
 const {data,chart,seat,ids}=run(`(()=>{
  const seat=world.sites[0].tileId
  const data=travelWorld(true)
  return {data,chart:travelChart(data,seat),seat,ids:[seat,cells.find(c=>c.near.length===5).i]}
 })()`)
 const metres=run('metresPerUnit')
 for(const id of ids){
  const source=data.tile(id),t=ctx.surveyLand(source,true)
  const frame=(id===seat?chart:ctx.travelChart(data,id)).frame(id,t.ring)
  const pts=frame.offset
  const area=pts.reduce((s,p,j)=>s+p.x*pts[(j+1)%pts.length].y-p.y*pts[(j+1)%pts.length].x,0)/2
  assert.ok(Math.abs(area*metres**2-1e8)<50)
  assert.ok(t.places.length>=3)
  if(id!==seat)continue
  assert.ok(frame.origin.distanceTo(frame.centroid)*metres>800)
  const plots=t.town.plots
  assert.ok(plots.some(h=>h.band==='ward'))
  for(const h of plots){
   const w=frame.toWorld(h.center.x,h.center.y),v=frame.toLocal(w.x,w.y)
   assert.ok(v&&v.distanceTo(h.center.clone().setZ(0))<1e-6)
  }
  assert.equal(t.town.layout,'quarters')
  assert.ok(t.town.bridges.length>0)
  for(const p of t.town.bridges)assert.ok(t.footing(p.x,p.y).road)
  assert.ok(plots.some(h=>h.form==='market'))
  assert.ok(plots.some(h=>h.form==='townhouse'))
  assert.ok(plots.some(h=>h.band==='frontage'))
  assert.ok(plots.some(h=>h.center.length()*run('parcelRadiusM')>2500))
  for(const h of plots){
   const a=frame.toWorld(h.center.x,h.center.y),v=h.p(h.w,0,0),b=frame.toWorld(v.x,v.y)
   assert.ok(a.distanceTo(b)*metres<20)
   if(h.band==='frontage'){
    const gate=Number(h.slot.split('/')[1])
    assert.ok(h.center.distanceTo(t.along(gate,ctx.crossingAt(t.ports.get(source.edges[gate]),id),1))<.62)
    assert.ok(t.town.network.path(h.door,t.town.plazas[0]).length)
   }
   if(h.band==='outpost'||h.band==='frontage'){
    assert.ok(Math.abs(t.floor.sample(h.center.x,h.center.y).z-h.center.z)<.002)
    assert.ok(t.footing(h.door.x,h.door.y).road)
   }
  }
  assert.equal(new Set(plots.map(p=>p.key)).size,plots.length)
  for(const p of t.places){
   const v=p.point
   assert.ok(!t.town.walls(v.x,v.y))
   assert.ok(t.floor.sample(v.x,v.y))
  }
  for(const road of t.routes){
   for(let k=1;k<road.length;k++)assert.ok(road[k].distanceTo(road[k-1])<1.7)
  }
  for(const r of t.town.routes){
   for(const [a,b] of r.sections){
    const c=a.clone().lerp(b,.5),g=t.footing(c.x,c.y)
    assert.ok(g.road && Math.abs(c.z-g.z)<.006)
   }
  }
  const next=source.edges.find(n=>t.ports?.has(n))
  assert.ok(next!==undefined)
  const other=data.tile(next),u=ctx.surveyLand(other,true),fr=chart.frame(next,u.ring)
  for(let k=0;k<=80;k++){
   const a=t.along(source.edges.indexOf(next),k/80,1),b=u.along(other.edges.indexOf(id),1-k/80,1)
   const A=t.footing(a.x,a.y),B=u.footing(b.x,b.y)
   assert.ok(frame.toWorld(a.x,a.y,A.z+source.baseZ).distanceTo(fr.toWorld(b.x,b.y,B.z+other.baseZ))<1e-5)
  }
  const stop=ctx.crossingAt(t.ports.get(next),id)
  const p=t.along(source.edges.indexOf(next),stop,1)
  const q=u.along(other.edges.indexOf(id),1-stop,1)
  assert.ok(t.footing(p.x,p.y).road&&u.footing(q.x,q.y).road)
 }
})
test('streamed vegetation repeats with no extra saved parcels',()=>{
 const source=run('travelWorld(false).tile(world.tiles.findIndex(t=>t[0]===FOREST))')
 const t=ctx.surveyLand(source,false),before=run('snapshot()')
 const first=t.populate(0,0)
 t.populate(5,5)
 assert.ok(first.data.pos.length>0)
 const repeat=t.populate(0,0)
 assert.deepEqual(first.trees,repeat.trees)
 assert.deepEqual(first.data.clumps,repeat.data.clumps)
 const site=t.wild.find(p=>p.kind==='camp')
 assert.ok(site)
 const sample=offset=>t.populate(site.x+offset,site.y-.235)
 const here=sample(0),there=sample(.19)
 const nearby=v=>Math.hypot(v.x-site.x,v.y-site.y+.235)<.12
 const grass=here.data.clumps.filter(nearby)
 assert.ok(grass.length>0)
 assert.deepEqual(grass,there.data.clumps.filter(nearby))
 const trees=scene=>scene.trees.filter(nearby).map(v=>[v.x,v.y,v.kind])
 assert.deepEqual(trees(here),trees(there))
 assert.equal(t.batches.length,2)
 assert.equal(run('snapshot()'),before)
})
test('an expanded map keeps original IDs and connects city, bridge and opposite bank',()=>{
 run(`
  world=validate({...sample(true,6),expanded:true});cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  const middle=cells.find(c=>c.near.length===6&&c.near.every(n=>n.near.length===6))
  const left=middle.near[0].i,right=middle.near[3].i
  world.tiles[middle.i]=[RIVER,0,1]
  world.sites=[left,right].map(tileId=>({tileId,model:'city',expand:false}))
 `)
 const snapshot=run('snapshot()')
 const map=run('travelStream(middle.i,true,{project(){},drop(){}})')
 while(map.pending)map.pump()
 const bridge=map.current
 assert.ok(bridge.terrain.span)
 for(const id of run('[left,right]')){
  const side=map.patches.get(id)
  const u=ctx.crossingAt(side.terrain.ports.get(bridge.id),id)
  const a=side.terrain.along(side.source.edges.indexOf(bridge.id),u,1)
  const b=bridge.terrain.along(bridge.source.edges.indexOf(id),1-u,1)
  const p=side.frame.toWorld(a.x,a.y)
  assert.ok(p.distanceTo(bridge.frame.toWorld(b.x,b.y))<1e-6)
  const g=side.terrain.footing(a.x,a.y),h=bridge.terrain.footing(b.x,b.y)
  assert.ok(g.road&&h.road)
  assert.ok(Math.abs(g.z+side.source.baseZ-h.z-bridge.source.baseZ)<1e-6)
  assert.ok(!map.blocked(p.x,p.y))
  p.lerp(side.frame.origin,.0005)
  assert.ok(map.advance(p))
  assert.equal(map.current.id,id)
  p.copy(map.current.frame.toWorld(a.x*.999,a.y*.999))
  assert.ok(map.at(p.x,p.y).road)
  p.lerp(bridge.frame.origin,.003)
  assert.ok(map.advance(p))
  assert.equal(map.current.id,bridge.id)
 }
 assert.equal(run('snapshot()'),snapshot)
})
test('expanded terrain can spawn on all biome types without missing ground',()=>{
 const data=run(`(()=>{
  world=sample(true,6);world.expanded=true;cells=gridFor(6)
  for(let i=0;i<terrains.length;i++)world.tiles[i]=[i,-1,defaultLevels[i]]
  return travelWorld(false)
 })()`)
 for(let i=0;i<run('terrains.length');i++){
  const t=ctx.surveyLand(data.tile(i),false)
  assert.ok(t.places.length>=3)
  for(const place of t.places){
   const {x,y}=place.point
   const floor=t.floor.sample(x,y)
   assert.ok(floor&&Number.isFinite(floor.z))
   assert.ok(!t.roofs.sample(x,y))
  }
  assert.ok(t.batches.every(b=>b.pos.every(Number.isFinite)))
 }
})
test('riverside villages and port streets keep the bridge and all entrances accessible',()=>{
 const data=run(`(()=>{
  world=sample(true,6);world.expanded=true;cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  world.sites=['village','harbor'].map((model,tileId)=>{
   world.tiles[cells[tileId].near[2].i]=[RIVER,0,1]
   return {tileId,model,expand:false}
  })
  return travelWorld(true)
 })()`)
 for(const [i,layout] of ['village','ribbon'].entries()){
  const t=ctx.surveyLand(data.tile(i),true),town=t.town
  assert.equal(town.layout,layout)
  assert.ok(town.canal.length && town.bridges.length)
  assert.ok(town.canal.some(p=>t.footing(p.x,p.y).wet))
  for(const h of town.plots){
   assert.ok(t.footing(h.front.x,h.front.y).road)
   assert.ok(!town.walls(h.door.x,h.door.y))
   assert.ok(town.network.path(h.door,town.plazas[0]).length)
  }
 }
})

test('Settlement demand moves bridge landings and changes the built width',()=>{
 const versions=run(`(()=>{
  world=sample(true,6);world.expanded=true;cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  const river=cells.find(c=>c.near.length===6&&c.near.every(n=>n.near.length===6))
  world.tiles[river.i]=[RIVER,0,1]
  return [10,900000,10].map(population=>{
   world.sites=[0,3].map((k,i)=>({tileId:river.near[k].i,model:'city',expand:false,population:i?10:population}))
   clearCivilization()
   const span=travelWorld(true).plan.spans.get(river.i)
   return [span.first.stop,span.last.stop,span.first.width]
  })
 })()`)
 assert.deepEqual(versions[0],versions[2])
 assert.ok(versions[1][2]>versions[0][2])
 assert.notDeepEqual(versions[1].slice(0,2),versions[0].slice(0,2))
})

test('Regions radiate 3-2-1, respect asymmetric centres and preserve underlying biomes',()=>{
 run(`
  world=sample(true,6);cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  const hub=cells.find(c=>c.near.length===6&&c.near.every(n=>n.near.length===6))
  world.regions=Object.fromEntries(areaOf(hub.i,3).map(i=>[i,0]))
  world.regions[hub.i]=3
  hub.near.forEach((c,j)=>world.tiles[c.i][0]=[SNOW,SAND,FOREST,PLAIN,SAND,SNOW][j])
 `)
 const raw=run('snapshot()'),levels=run('Array.from(generateSettlements(world,cells).byId.values(),s=>s.civLevel)')
 assert.deepEqual([1,2,3].map(n=>levels.filter(v=>v===n).length),[12,6,1])
 assert.equal(raw,run('snapshot()'))
 assert.equal(run('validate(JSON.parse(snapshot())).regions[hub.i]'),3)
 const second=run(`(()=>{
  const a=hub.near[0].i,b=hub.near[3].i
  world.regions[a]=4;world.regions[b]=1
  const map=generateSettlements(world,cells).byId
  return [a,hub.i,b].map(i=>map.get(i).civLevel)
 })()`)
 assert.deepEqual([...second],[4,3,1])
})
