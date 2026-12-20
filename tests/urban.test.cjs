// Run with node --test atlas/tests/urban.test.cjs
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const ctx=vm.createContext({flat:false,rand:()=>.5})
for(const name of ['three.min','grid','terrain','civilization','urban']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8'),ctx,{filename:name+'.js'})
}
const grid=ctx.gridFor(6),near=i=>grid[i].near.map(c=>c.i)
ctx.cells=grid
const center=grid.find(c=>c.near.length===6&&c.near.every(n=>n.near.length===6)).i
const unit=.104
function setup(){
 const tiles=grid.map(()=>[0,0,1]),sites=new Map()
 ctx.world={tiles}
 const radius=i=>1+tiles[i][2]*.03
 function add(i,model='city',owner=0){
  sites.set(i,{tileId:i,model,links:[]})
  tiles[i][1]=owner
 }
 function plan(){return ctx.planCities(grid,sites,radius,unit,[])}
 return {tiles,sites,add,plan}
}
test('A complete city ring has only eighteen outer wall segments',()=>{
 const {add,plan,tiles}=setup()
 add(center,'capital')
 near(center).forEach((id,j)=>{add(id);tiles[id][2]=1+j*2})
 const before=JSON.stringify(tiles),p=plan(),c=p.blocks.get(center)
 assert.equal(c.group.ids.length,7)
 assert.equal(c.group.walls,18)
 assert.equal(c.group.gates,0)
 assert.ok(c.outside.every(x=>!x))
 assert.equal(p.roads.get(center).size,6)
 for(const b of p.blocks.values())b.edges.forEach((id,j)=>{
  const n=p.blocks.get(id)
  if(!n)return
  const k=n.edges.indexOf(b.i)
  assert.equal(n.outside[k],false)
  assert.ok(Math.abs(b.corners[j].level-n.corners[(k+1)%n.edges.length].level)<1e-10)
  assert.equal(p.roads.get(b.i).get(id),p.roads.get(id).get(b.i))
 })
 assert.equal(JSON.stringify(tiles),before)
})
test('Removing the middle cell or changing ownership splits the district',()=>{
 const {add,plan,sites,tiles}=setup()
 const [a,,,z]=near(center)
 add(a,'capital');add(center,'town');add(z)
 assert.equal(plan().blocks.get(a).group.ids.length,3)
 sites.delete(center)
 assert.equal(plan().blocks.get(a).group.ids.length,1)
 add(center,'city',1)
 assert.equal(plan().roads.size,0)
 tiles[center][1]=0
 add(z,'village')
 const p=plan()
 assert.equal(p.blocks.get(a).group.ids.length,2)
 assert.equal(p.blocks.get(a).group.gates,1)
 assert.ok(p.roads.get(z).has(center))
})
test('A pentagonal capital joins its ring of five neighbors',()=>{
 const {add,plan}=setup()
 const i=grid.find(c=>c.near.length===5).i
 add(i,'capital');for(const n of near(i))add(n)
 const p=plan()
 assert.equal(p.blocks.get(i).group.walls,15)
 assert.equal(p.roads.get(i).size,5)
})
test('Both banks use the same deck, and a lake or rival country blocks it',()=>{
 const {add,plan,tiles}=setup()
 const [a,,,z]=near(center)
 add(a,'capital');add(z)
 tiles[center]=[7,-1,1]
 const p=plan(),span=p.spans.get(center),b=p.blocks.get(a)
 assert.equal(p.spans.size,1)
 assert.equal(b.group,p.blocks.get(z).group)
 assert.equal(b.group.bridges.size,1)
 assert.equal(b.group.walls,10)
 assert.equal(b.quay[b.edges.indexOf(center)],true)
 assert.equal(p.roads.get(span.from).get(center),span.first)
 assert.equal(p.roads.get(span.to).get(center),span.last)
 tiles[z][1]=1
 assert.equal(plan().spans.size,0)
 tiles[z][1]=0
 for(const material of [0,5,8,9]){
  tiles[center][0]=material
  assert.equal(plan().spans.size,0)
 }
})
test('Three river tiles align exactly at the two intermediate joints',()=>{
 const {add,plan,tiles}=setup()
 const [l,,,r]=near(center)
 const opposite=i=>near(i)[(near(i).indexOf(center)+3)%6]
 const a=opposite(l),z=opposite(r)
 add(a,'capital');add(z)
 for(const i of [l,center,r])tiles[i]=[7,0,i===l?3:1]
 const p=plan()
 assert.equal(p.spans.size,3)
 assert.equal(p.blocks.get(a).group.bridges.size,1)
 for(const [id,span] of p.spans){
  if(p.spans.has(span.to))assert.equal(span.last,p.spans.get(span.to).first)
  assert.ok(span.first.surface>1&&span.last.surface>1)
  assert.ok(near(id).includes(span.from)&&near(id).includes(span.to))
 }
})
test('A neutral river with an empty bank has one landing and no saved buildings',()=>{
 const {add,plan,tiles,sites}=setup()
 const [a,,,z]=near(center)
 add(a,'capital');tiles[center]=[7,-1,1]
 const p=plan()
 assert.equal(p.landings.size,1)
 assert.ok(p.landings.has(z))
 assert.equal(sites.size,1)
 ctx.world.vacant=[z]
 assert.equal(plan().landings.size,0)
})

test('Residential villages form an open street and stop at farms or a border',()=>{
 const {add,plan}=setup()
 const [a,b,c,d]=near(center)
 add(center,'village');add(a,'village');add(b,'farm');add(c,'village',1);add(d,'village')
 const p=plan(),block=p.blocks.get(center)
 assert.equal(block.layout,'ribbon')
 assert.equal(block.group.walls,0)
 assert.equal(block.group.ids.length,3)
 assert.ok(!p.blocks.has(c)&&!p.blocks.has(b))
 assert.ok(p.roads.get(center).has(a)&&p.roads.get(center).has(d))
})
