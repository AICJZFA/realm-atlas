// Geometry regressions for the independent detail scene. No browser needed.
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
for(const name of ['three.min','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','survey-land']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
vm.runInContext(`
 world=sample(true,6)
 cells=gridFor(6)
 const unit=Math.sqrt(4*pi/(cells.length*1.5*Math.sqrt(3)))
 function detailTest(type,sides,style){
  const c=cells.find(v=>v.near.length===sides),i=c.i
  world.tiles=cells.map(()=>[PLAIN,0,1])
  world.tiles[i]=[type,0,type===SEA?0:2]
  if(style)world.tiles[i].push(style)
  const radius=id=>1+world.tiles[id][2]*.02
  const before=snapshot()
  const info={c,i,edges:terrainEdges(i,cells),layout:cells,s:c.size,h:radius(i),unit,radius,
   raised:(v,z)=>v.clone().multiplyScalar(z),heights:buildRelief(cells,radius,unit),
   land:buildLandscapes(cells,radius,unit),plan:planCities(cells,new Map(),radius,unit,[])}
  const patch=surveyLand(info,false)
  return {patch,unchanged:before===snapshot()}
 }
`,ctx)
test('All twelve surfaces have a finite, walkable six-sided detail mesh',()=>{
 for(let t=0;t<12;t++){
  const {patch,unchanged}=ctx.detailTest(t,t%2===0?5:6)
  assert.ok(unchanged)
  assert.equal(patch.ring.length,6)
  assert.equal(patch.b.type,t)
  for(const batch of patch.batches){
   assert.equal(batch.pos.length,batch.colors.length)
   assert.ok(batch.pos.every(Number.isFinite))
   assert.ok(batch.colors.every(Number.isFinite))
  }
  for(let i=0;i<6;i++){
   const v=patch.ring[i].clone().multiplyScalar(.92)
   assert.ok(Math.abs(patch.extent(v.x,v.y)-.92)<1e-6)
   assert.ok(Number.isFinite(patch.footing(v.x,v.y).z))
  }
 }
})
test('Reopening a mixed forest preserves its tree locations and pinned style',()=>{
 const a=ctx.detailTest(1,6,'mixed').patch,b=ctx.detailTest(1,6,'mixed').patch
 assert.equal(a.b.key,'mixed')
 assert.ok(a.obstacles.length>10)
 assert.deepEqual(a.obstacles,b.obstacles)
})
