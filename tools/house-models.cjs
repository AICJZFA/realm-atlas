// Export the actual closed-door exterior batches from the reference world.
// Keep the local doorway facing -Y, with dimensions in metres.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const dir=process.argv[2]
if(!dir)throw Error('Usage: node tools/house-models.cjs OUTPUT_DIRECTORY')
const ctx=vm.createContext({flat:false,surface:'globe',window:{addEventListener(){}}})
for(const name of ['three.min','grid','terrain','biomes','geography','world','civilization','projection','relief','landscapes','settlements','urban','entities','realm-views','kingdom','travel','survey-land','expanse']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
const {city,village,unit}=vm.runInContext(`(()=>{
 world=naturalPlanet(40,73129,2)
 cells=gridFor(40)
 const data=travelWorld(true)
 const terrain=name=>surveyLand(data.tile(world.sites.find(s=>s.name===name).tileId),true)
 return {city:terrain('苍岚城'),village:terrain('樱露村'),unit:parcelRadiusM}
})()`,ctx)
function model(terrain,form,high=false){
 const h=terrain.town.plots.find(h=>h.form===form&&(!high||h.h>.04))
 if(!h)throw Error('Missing sample for '+form)
 const [start,,,end]=h.ranges,vertices=[],colors=[]
 for(let k=start;k<end;k+=3){
  const [x,y,z]=terrain.props.pos.slice(k,k+3),p=h.coords(x,y)
  vertices.push([p.x*unit,-p.y*unit,(z-h.center.z)*unit])
  if((k-start)%9===0)colors.push(terrain.props.colors.slice(k,k+3))
 }
 return {vertices,colors,form,key:h.key}
}
const meshes=[model(village,'cottage'),model(city,'market',true),model(city,'spire'),
 model(city,'hip',true),model(city,'townhouse',true),model(city,'gable',true)]
fs.mkdirSync(dir,{recursive:true})
fs.writeFileSync(path.join(dir,'homes.json'),JSON.stringify({meshes,unit}))
