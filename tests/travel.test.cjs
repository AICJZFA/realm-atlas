const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
for(const name of ['three.min','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','entities','realm-views','kingdom','travel','survey-land']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
const run=s=>vm.runInContext(s,ctx)
run(`
 function resetWorld(f){
  cells=gridFor(f);world=sample(true,f)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  flat=false
 }
 function site(i,model){world.sites.push({tileId:i,model,expand:false})}
 function patchOf(data,chart,i){
  const source=data.tile(i),terrain=surveyLand(source,data.civil)
  return {source,terrain,frame:chart.frame(i,terrain.ring)}
 }
 function edgeSample(a,id,u,r=1){
  const {source,terrain,frame}=a
  const j=source.edges.indexOf(id),p=terrain.along(j,u,r)
  const g=terrain.floor.sample(p.x,p.y),foot=terrain.footing(p.x,p.y)
  return {q:frame.toWorld(p.x,p.y,g.z+source.baseZ),z:foot.z+source.baseZ,road:foot.road,wet:foot.wet}
 }
`)
function checkJoin(a,b,road=false){
 // Probe both curbs as well as the entire seam. Bridge portals have a
 // different width from city streets and rural exits.
 const width=road?(a.terrain.ports?.get(b.source.i)?.width??b.terrain.ports?.get(a.source.i)?.width??a.terrain.span.first.width):0
 const samples=Array.from({length:65},(_,k)=>k/64)
 if(road){
  assert.ok(width>=.026&&width<=.036)
  for(const sign of [-1,1])samples.push(.5+sign*width*.99)
 }
 for(const u of samples){
  const l=ctx.edgeSample(a,b.source.i,u),r=ctx.edgeSample(b,a.source.i,1-u)
  assert.ok(l.q.distanceTo(r.q)<1e-6,`mismatched terrain at ${u}: ${l.q.toArray()} vs ${r.q.toArray()}`)
  if(!road||Math.abs(.5-u)<width){
   assert.ok(Math.abs(l.z-r.z)<1e-6,`walking height at ${u}: ${l.z} vs ${r.z}`)
   if(road)assert.ok(l.road&&r.road)
  }
 }
}
test('Shared mountains, river mouths and the five-sided polar neighbors agree in a flat atlas',()=>{
 const patches=run(`
  resetWorld(6);flat=true
  const pent=cells.find(c=>c.near.length===5)
  const ring=pent.near.map(n=>n.i)
  const mats=[MOUNTAIN,MOUNTAIN,RIVER,RIVER,SEA]
  world.tiles[pent.i]=[MOUNTAIN,0,6]
  ring.forEach((n,k)=>world.tiles[n]=[mats[k],0,[3,7,2,1,0][k]])
  const geoData=travelWorld(true),chart=travelChart(geoData,pent.i)
  ;[pent.i,...ring].map(i=>patchOf(geoData,chart,i))
 `)
 assert.equal(patches[0].terrain.ring.length,5)
 for(let k=1;k<=5;k++){
  checkJoin(patches[0],patches[k])
  checkJoin(patches[k],patches[k%5+1])
 }
 assert.ok(ctx.edgeSample(patches[3],patches[4].source.i,.5).wet)
 assert.ok(ctx.edgeSample(patches[4],patches[3].source.i,.5).wet)
})
test('City streets, a two-cell bridge and both gates have matching walkable decks',()=>{
 const patches=run(`
  resetWorld(6)
  const middle=cells.find(c=>c.near.length===6&&c.near.every(n=>n.near.length===6))
  const opposite=(c,id)=>c.near[(c.near.findIndex(n=>n.i===id)+3)%6]
  const a=middle.near[0],d=middle.near[3],e=opposite(d,middle.i),f=opposite(a,middle.i)
  const line=[f,a,middle,d,e].map(c=>c.i)
  site(f.i,'city');site(a.i,'capital');site(e.i,'city')
  world.tiles[f.i][2]=4;world.tiles[a.i][2]=3
  world.tiles[middle.i]=[RIVER,0,2];world.tiles[d.i]=[RIVER,0,1]
  const cityData=travelWorld(true),tangent=travelChart(cityData,middle.i)
  line.map(i=>patchOf(cityData,tangent,i))
 `)
 assert.ok(patches[2].terrain.span&&patches[3].terrain.span)
 for(let k=1;k<patches.length;k++)checkJoin(patches[k-1],patches[k],true)
 const stream=run('travelStream(middle.i,true,{project(){},drop(){}})')
 for(const patch of patches.slice(1,4)){
  const id=patch.source.i
  while(!stream.patches.has(id)&&stream.pending)stream.pump()
  for(const neighbor of patch.source.edges.filter(i=>patches.some(p=>p.source.i===i))){
   for(const r of [.84,.91,.98,.999]){
    const {q}=ctx.edgeSample(patch,neighbor,.5,r)
    assert.ok(!stream.blocked(q.x,q.y),`blocked roadway on ${id} at ${r}`)
   }
  }
 }
})
test('Long walks transport the click destination, release distant cells and never edit the save',()=>{
 run('resetWorld(6);world.tiles=cells.map(()=>[SEA,-1,0])')
 const before=run('snapshot()'),start=run('cells.find(c=>c.near.length===5).i')
 let freed=0,rebases=0
 const stream=ctx.travelStream(start,true,{project(){},drop(){freed++}})
 const visited=new Set([start])
 for(let k=0;k<9;k++){
  const a=stream.current
  const id=a.source.edges.find(n=>!visited.has(n))
  while(stream.pending&&!stream.patches.has(id))stream.pump()
  const b=stream.patches.get(id)
  assert.ok(b)
  const {q:p}=ctx.edgeSample(b,a.id,.5,.998),goal=b.frame.origin.clone()
  p.z=0
  assert.ok(!stream.blocked(p.x,p.y))
  const center=stream.center
  assert.ok(stream.advance(p,goal))
  assert.equal(stream.current.id,id)
  if(center!==stream.center)rebases++
  assert.ok(goal.distanceTo(b.frame.origin)<1e-6)
  assert.ok(stream.find(p.x,p.y).local.distanceTo(b.terrain.along(b.source.edges.indexOf(a.id),.5,.998))<1e-6)
  assert.ok(stream.patches.size<30)
  stream.advance(goal)
  visited.add(id)
 }
 assert.ok(rebases>0&&freed>0)
 assert.equal(before,run('snapshot()'))
})
test('A single walled capital gets a walkable exit without adding a settlement to the save',()=>{
 const [city,trail]=run(`
  resetWorld(0)
  const seat=cells.find(c=>c.near.length===5).i
  site(seat,'capital')
  const lone=travelWorld(true),small=travelChart(lone,seat)
  const pathId=lone.plan.blocks.get(seat).group.exit.n
  ;[seat,pathId].map(i=>patchOf(lone,small,i))
 `)
 checkJoin(city,trail,true)
 assert.equal(run('world.sites.length'),1)
 assert.equal(run('travelWorld(false).tile(seat).site.model'),'capital')
 const natural=run('patchOf(travelWorld(false),small,seat)')
 assert.ok(!natural.terrain.block)
 assert.ok(!ctx.edgeSample(natural,trail.source.i,.5).road)
})
test('Changing grid size grows the world, not the individual parcels',()=>{
 for(const frequency of [0,6,10,14,18]){
  ctx.freq=frequency
  const [count,area,errors]=run(`(()=>{
   resetWorld(freq)
   const origin=cells.find(c=>c.near.length===5)
   const data=travelWorld(false),view=travelChart(data,origin.i)
   const errors=areaOf(origin.i,3).map(i=>{
    const n=cells[i].corners.length
    const ring=cells[i].corners.map((_,k)=>V(-Math.sin(2*pi*k/n),Math.cos(2*pi*k/n)))
    const pts=view.frame(i,ring).offset
    const area=pts.reduce((s,p,j)=>s+p.x*pts[(j+1)%n].y-p.y*pts[(j+1)%n].x,0)/2
    return Math.abs(area*metresPerUnit**2-parcelM2)
   })
   return [cells.length,planetAreaKm2(cells.length),errors]
  })()`)
  assert.equal(area,count/10)
  assert.ok(Math.max(...errors)<1,`frequency ${frequency} missed by ${Math.max(...errors)} square metres`)
 }
})
test('A door opens in the same street coordinates and the solid walls stay closed',()=>{
 const town=run(`(()=>{
  resetWorld(14)
  site(0,'village')
  return surveyLand(travelWorld(true).tile(0),true).town
 })()`)
 assert.ok(town.plots.length>=5&&town.locals.length>=3)
 for(const house of town.plots){
  const blocked=(x,y)=>{
   const p=house.p(x,y,0)
   return town.walls(p.x,p.y)
  }
  assert.ok(blocked(0,house.b))
  house.angle=Math.PI/2
  for(let k=-5;k<=5;k++)assert.equal(blocked(0,house.b+k*.001),false,house.name)
  assert.ok(blocked(house.w,0))
  house.angle=0
  assert.ok(blocked(0,house.b))
 }
})

test('Legacy save migrates once and survives plot reordering and renaming',()=>{
 run('resetWorld(14);site(0,"village")')
 const town=run('surveyLand(travelWorld(true).tile(0),true).town')
 const R=run('Realm'),h=town.plots[0],npc=town.locals[0]
 const story=R.decode({doors:['0/0','5/1'],chests:[['0/0',{bread:2,herbs:0}]],
  task:{key:'0/1000'},trust:[['0/1000',2]],cleared:['0/'+npc.id]})
 R.restore(story,town,0)
 assert.equal(story.task.key,h.host.key)
 assert.equal(story.trust.get(h.host.key),2)
 assert.ok(story.cleared.has(npc.key))
 assert.ok(h.open&&story.doors.has('5/1'))
 assert.ok(R.transfer(story,h.key+'/chest','bread',1))
 assert.ok(!R.transfer(story,h.key+'/chest','herbs',1))
 town.plots.reverse();h.name='新店';h.open=false
 const saved=R.decode(JSON.parse(R.encode(story)))
 R.restore(saved,town,0)
 assert.ok(h.open)
 assert.equal(saved.chests.get(h.key+'/chest').bread,1)
 h.inDoorway=true
 assert.equal(R.toggle(h,saved),false)
})
test('Replacement renderer keeps doors and semantic fixture actions without any mesh',()=>{
 const town=run(`(()=>{
  resetWorld(14);site(0,'village')
  const old=realmViews.house
  realmViews.house=()=>()=>{}
  try{return surveyLand(travelWorld(true).tile(0),true).town}
  finally{realmViews.house=old}
 })()`)
 const R=run('Realm')
 assert.equal(new Set(town.plots.map(h=>h.key)).size,town.plots.length)
 for(const h of town.plots){
  const q={x:0,y:h.b}
  assert.ok(R.blocked(h,q,.002))
  h.angle=Math.PI/2
  assert.ok(!R.blocked(h,q,.002))
  for(const f of h.fixtures){
   const p={x:f.x*h.w*1.92,y:-f.y*h.b*1.94}
   assert.equal(R.target(h,p).key,f.key)
   assert.ok(R.blocked(h,p,.002))
  }
 }
})
