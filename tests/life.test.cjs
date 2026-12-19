const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
for(const name of ['three.min','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','entities','seasons','realm-views','kingdom','travel','survey-land']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
const run=s=>vm.runInContext(s,ctx)
const Realm=run('Realm'),Seasons=run('Seasons')
test('Serializing the journey preserves farms, equipment, jobs and a once-only harvest',()=>{
 const story=Realm.decode(),sim=Seasons.create(story,18)
 assert.ok(sim.settle(2,.15,.25,.2))
 assert.equal(sim.settle(2,0,0,.4),false)
 assert.ok(sim.tend(2,0,'wheat'))
 assert.ok(sim.tend(2,0,'sheep'))
 for(let day=0;day<3;day++){
  assert.ok(sim.tend(2,0,'water'))
  assert.equal(sim.tend(2,0,'water'),false)
  sim.advance(1440)
 }
 assert.ok(sim.tend(2,0,'reap'))
 assert.equal(sim.tend(2,0,'reap'),false)
 assert.equal(sim.count('wheat'),3)
 assert.ok(sim.tend(2,0,'feed'))
 assert.ok(sim.work('bread'))
 const saved=Realm.decode(JSON.parse(Realm.encode(story)))
 const next=Seasons.create(saved,18)
 next.advance(1440)
 assert.equal(saved.bread,2)
 assert.ok(next.tend(2,0,'shear'))
 assert.equal(next.count('wool'),1)
 assert.ok(next.change({},{wood:3}))
 assert.ok(next.work('sickle'))
 next.advance(120)
 next.s.equipped='sickle'
 assert.ok(next.store('house/chest','sickle',-1))
 assert.equal(next.s.equipped,null)
 assert.ok(next.store('house/chest','sickle',1))
 assert.equal(next.store('house/chest','sickle',1),false)
})
test('Inventory debits are atomic, trade closes at night and gifts reset daily',()=>{
 const story=Realm.decode(),sim=Seasons.create(story,234)
 const n={key:'1/citizen/0',job:'炼金师'}
 assert.equal(sim.change({bread:1,wool:1},{gold:88}),false)
 assert.equal(story.bread,1)
 assert.equal(story.gold,18)
 assert.ok(sim.trade(1,'herbs',true))
 assert.ok(sim.gift(n,'herbs'))
 assert.equal(story.trust.get(n.key),3)
 assert.equal(sim.gift(n,'bread'),false)
 sim.advance(720)
 assert.equal(sim.trade(1,'herbs',true),false)
 sim.advance(720)
 assert.ok(sim.gift(n,'bread'))
 assert.equal(story.trust.get(n.key),4)
 sim.advance(1440*5)
 assert.ok(sim.calendar().festival)
 sim.advance(1440*36)
 assert.equal(sim.calendar().season,3)
 assert.ok(sim.settle(3,0,0,0))
 assert.equal(sim.tend(3,0,'wheat'),false)
 assert.ok(sim.tend(3,0,'root'))
})
test('Ring roads, tapered gates, doors, loft and schedules share local coordinates',()=>{
 const town=run(`(()=>{
  world=sample(true,6);cells=gridFor(6)
  world.tiles=cells.map(()=>[PLAIN,0,1])
  world.sites=[{tileId:0,model:'capital',expand:false}]
  return surveyLand(travelWorld(true).tile(0),true).town
 })()`)
 const road=town.routes.find(x=>x.port)
 assert.equal(road.sections.length,13)
 const widths=road.sections.map(([a,b])=>a.distanceTo(b))
 assert.ok(widths.every((w,i)=>!i||w>=widths[i-1]-1e-7))
 for(const h of town.plots){
  const a=h.anchors.threshold
  assert.ok(town.walls(a.x,a.y))
  h.angle=Math.PI/2
  assert.ok(!town.walls(a.x,a.y))
  for(let j=0;j<20;j++){
   const v=h.p(0,h.b+(Math.abs(h.laneRadius-h.d)-h.b)*j/19,0)
   assert.ok(!town.walls(v.x,v.y),h.name+' approach')
  }
 }
 const keep=town.plots.find(h=>h.keep)
 assert.ok(keep.anchors.shelf.z>keep.anchors.floor.z)
 const sim=Seasons.create(Realm.decode(),10),npc=town.locals[1]
 assert.equal(sim.schedule(npc,town).label,'工作')
 sim.advance(300)
 assert.equal(sim.schedule(npc,town).label,'集市')
 sim.advance(420)
 assert.equal(sim.schedule(npc,town).label,'休息')
})
