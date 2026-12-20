const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
for(const name of ['three.min','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','entities','realm-views','kingdom','travel','survey-land']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
const run=s=>vm.runInContext(s,ctx)
test('standard world survives seed import, save and has reciprocal travel edges',()=>{
 const w=run('world=validate(JSON.parse(JSON.stringify(naturalPlanet())));cells=gridFor(world.frequency);world')
 assert.equal(w.tiles.length,16002)
 assert.equal(run('planetAreaKm2(cells.length)'),1600200)
 assert.equal(run('parseSeed(seedCode(40,0),6).f'),40)
 assert.equal(run('planetAreaKm2(3242)'),324.2)
 const data=run('travelWorld(false)'),a=data.tile(0)
 assert.ok(data.tile(a.edges[0]).edges.includes(0))
})
test('fine addresses round trip including polar bands and shared world corners',()=>{
 const index=run('atlasIndex')
 for(let region of [0,1,800100,index.total-1])for(let lot=0;lot<10;lot++){
  const id=index.locate(index.center(region,lot))
  assert.equal(id.region,region)
  assert.equal(id.lot,lot)
 }
 const a=run('cells[0]'),b=a.near[0]
 assert.deepEqual(index.locate(a.corners[0]),index.locate(b.corners.find(v=>v===a.corners[0])))
})
test('legacy maps keep their scale and cannot be stretched',()=>{
 assert.throws(()=>run('remap(sample(true,14),40)'))
 assert.throws(()=>run('remap(world,14)'))
 assert.equal(run('validate(sample(true,14)).tiles.length'),1962)
})
test('visible regions cover poles and longitude seam without duplicate IDs',()=>{
 const index=run('atlasIndex')
 for(const lat of [-90,-89.5,-20,0,89.9,90]){
  const ids=new Set(),point=run('direction({lat:'+lat+',lon:180})')
  index.nearby(point,.02,(id,x,dx,y,dy)=>{
   assert.ok(!ids.has(id)&&id>=0&&id<index.total)
   assert.ok(Math.abs(dx*dy*index.total-1)<1e-9)
   ids.add(id)
  })
  assert.ok(ids.has(index.locate(point).region))
  for(const lon of [-179.8,179.8]){
   assert.ok(ids.has(index.locate(run('direction({lat:'+lat+',lon:'+lon+'})')).region))
  }
 }
})
