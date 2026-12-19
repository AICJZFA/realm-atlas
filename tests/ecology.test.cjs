const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
for(const name of ['three.min','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','entities','realm-views','kingdom','travel','survey-land']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
const run=s=>vm.runInContext(s,ctx)
test('Unicode, numeric and versioned codes recreate a world across grid settings',()=>{
 const parse=run('parseSeed'),code=run('seedCode')
 for(const seed of [0,73129,4294967295])assert.equal(parse(code(18,seed),6).seed,seed)
 for(const invalid of ['RA2-14-0000001','RA1-18-ZZZZZZZ','RA1-3-001','4294967296',' '])assert.throws(()=>parse(invalid,14))
 const a=parse('月桂山谷',10),b=parse(a.code.toLowerCase(),18)
 assert.deepEqual(a,b)
 const generate=run('naturalPlanet')
 assert.deepEqual(generate(a.f,a.seed),generate(b.f,b.seed,b.version))
 assert.notDeepEqual(generate(10,a.seed).tiles,generate(10,1).tiles)
 assert.equal(generate(18,73129,0).sites[0].tileId,120)
})
test('One elevation step always measures 100 m and both edges share climate',()=>{
 for(const f of [0,6,10,14,18]){
  const {tile}=run('world=validate(naturalPlanet('+f+',73129));cells=gridFor(world.frequency);travelWorld(false)')
  const a=tile(0)
  assert.ok(Math.abs(a.baseZ*run('parcelRadiusM')-run('world.tiles[0][2]')*100)<1e-6)
  a.edges.forEach((i,j)=>{
   const b=tile(i)
   for(const u of [0,.25,.5,.75,1]){
    const l=a.environment(j,u,1),r=b.environment(b.edges.indexOf(0),1-u,1)
    for(const k in l)assert.ok(Math.abs(l[k]-r[k])<1e-9)
   }
  })
 }
})
test('Forest changes with elevation and exposure, manual stands are stable',()=>{
 const climate=run('localClimate'),src={baseZ:0},env={latitude:40,wet:0}
 const low=climate(src,env,0),high=climate(src,env,7)
 assert.ok(low.temperature>high.temperature&&low.pine<high.pine)
 assert.equal(climate(src,env,0,2).forest,0)
 const make=run(`(()=>{
  world=sample(true,6);cells=gridFor(6)
  world.tiles=cells.map(()=>[FOREST,0,1,'oak'])
  return ()=>surveyLand(travelWorld(false).tile(0),false).obstacles
 })()`)
 const forest=make()
 assert.ok(forest.length>20&&forest.every(t=>t.kind==='oak'))
 assert.deepEqual(make(),forest)
})
