'use strict'

// Explicit sites and annotations belong to the save. Their satellites and
// roads are derived from real sphere neighbors, never from the camera.
const CIV=4
const political=()=>tab===2||tab===3
const ranks=['','营地','村落','城镇','城市','王都']
const typical=['none','camp','village','town','city','capital']
const grade={none:0,camp:1,farm:1,village:2,lumber:2,mine:2,town:3,harbor:3,fort:3,market:3,city:4,capital:5}
function rankOf(site){
 return !site||site.model==='none'?0:site.civLevel??grade[site.model]
}
const rankLabel=n=>n?n+' 级 · '+ranks[n]:'未建聚落'
const habitable=t=>[PLAIN,FOREST,SAND,SNOW].includes(t)
let regionalSites
function clearCivilization(){regionalSites=null}
function society(){
 if(regionalSites?.world!==world)regionalSites=generateSettlements(world,cells)
 return regionalSites
}
function generateSettlements(w,grid){
 const byId=new Map(),blocked=new Set(w.vacant||[]),cores=[]
 for(const site of w.sites){
  const p={...site,links:[],civLevel:rankOf(site),districts:0}
  byId.set(site.tileId,p)
  if(w.regions?.[site.tileId]==null&&p.civLevel>=3&&p.expand!==false&&w.tiles[p.tileId][0]!==SEA)cores.push(p)
 }
 populateRegions(w,grid,byId,blocked)
 const scoreSeed=(id,k)=>hash32(w.terrainSeed^Math.imul(id+1,9719)^Math.imul(k+1,4799))/4294967296
 cores.sort((a,b)=>b.civLevel-a.civLevel||a.tileId-b.tileId)
 // In each wave all cores compete for land before the next ring grows.
 // A coastal or mountain city can have fewer districts than a plains city.
 for(const root of cores){root.front=[root];root.roles=new Set()}
 for(let ring=1;ring<=2;ring++){
  for(const root of cores){
   const core=root.tileId,rank=root.civLevel,owner=w.tiles[core][1]
   const limit=(ring===1?[0,0,0,2,4,6]:[0,0,0,0,4,8])[rank]
   if(!limit||!root.front.length)continue
   const available=new Map()
   for(const parent of root.front){
    const from=parent.tileId
    for(const cell of grid[from].near){
     const i=cell.i,[t,k,z]=w.tiles[i]
     if(k!==owner||blocked.has(i)||byId.has(i)||!habitable(t))continue
     const slope=Math.abs(z-w.tiles[from][2])
     if(slope>3.6||z>7.5)continue
     const neighbors=cell.near.map(n=>w.tiles[n.i][0])
     if(neighbors.includes(LAVA)||neighbors.includes(VOLCANO))continue
     const water=neighbors.some(isWater),coast=neighbors.includes(SEA),rock=neighbors.includes(MOUNTAIN)
     const score=scoreSeed(i,core)*.72+(water?.48:0)+(t===PLAIN?.48:t===SAND?-.44:0)-slope*.26-z*.07
     if(!available.has(i)||available.get(i).score<score)
      available.set(i,{i,parent,score,coast,rock,t,water})
    }
   }
   root.front=[]
   const choices=Array.from(available.values()).sort((a,b)=>b.score-a.score||a.i-b.i)
   for(const {i,parent,coast,rock,t,water} of choices.slice(0,limit)){
    const u=scoreSeed(i,117)
    const roles=root.roles
    let model
    if(ring===1&&rank>=4&&root.districts===0)model=rank===5?'city':'town'
    else if(coast&&ring===1&&!roles.has('harbor'))model='harbor'
    else if(rock&&u<.7&&ring===1&&!roles.has('fort'))model='fort'
    else if(rock&&ring===2&&!roles.has('mine'))model='mine'
    else if(t===FOREST&&!roles.has('lumber')&&(ring===2||u<.72))model='lumber'
    else if(t===PLAIN&&water&&ring===2&&!roles.has('farm'))model='farm'
    else if(ring===1&&rank>=4&&!roles.has('market'))model='market'
    else if(ring===1&&rank>=4)model=u<.34?'market':u<.68?'town':'village'
    else if(t===PLAIN&&!roles.has('farm'))model='farm'
    else model=t===PLAIN&&u<.54?'farm':u<.89?'village':'camp'
    // Every link goes to a settlement at or below its parent's level.
    if(grade[model]>parent.civLevel)model=typical[parent.civLevel]
    const p={tileId:i,model,civLevel:grade[model],type:structures[model],auto:true,
     sourceId:core,parentId:parent.tileId,expand:false,links:[parent.tileId],
     name:root.name.slice(0,13)+' · '+structures[model]+' '+(root.districts+1),
     weather:root.weather,level:0,note:''}
    roles.add(model);byId.set(i,p);parent.links.push(i)
    root.front.push(p);root.districts++
   }
  }
 }
 for(const root of cores){delete root.front;delete root.roles}
 for(const [id,p] of byId)if(rankOf(p)&&habitable(w.tiles[id][0]))
  p.uses=landUses(w,grid,id,p)
 return {byId,world:w}
}
function setVacant(id,value){
 const blocked=new Set(world.vacant||[])
 if(value)blocked.add(id)
 else blocked.delete(id)
 if(blocked.size)world.vacant=Array.from(blocked)
 else delete world.vacant
}


// Only ownership and level overrides persist. A zero selects automatic
// development. Flood each connected national area independently.
function populateRegions(w,grid,byId,blocked){
 const pending=new Set(Object.keys(w.regions||{}).map(Number).filter(i=>
  !blocked.has(i)&&habitable(w.tiles[i][0])&&w.tiles[i][1]>=0))
 for(const first of pending){
  const owner=w.tiles[first][1],part=[first],country=w.countries[owner]
  pending.delete(first)
  for(const i of part)for(const {i:n} of grid[i].near)
   if(w.tiles[n][1]===owner&&pending.delete(n))part.push(n)
  const ids=new Set(part),fixed=new Map()
  for(const i of part){
   const level=w.regions[i]||rankOf(byId.get(i))
   if(level)fixed.set(i,level)
  }
  if(!fixed.size){
   const mean=grid[first].axis.clone().set(0,0,0)
   for(const i of part)mean.add(grid[i].axis)
   mean.normalize()
   const score=i=>grid[i].axis.distanceToSquared(mean)+
    grid[i].near.filter(n=>!ids.has(n.i)).length/grid.length
   fixed.set(part.reduce((a,b)=>score(b)<score(a)?b:a),part.length>18?5:part.length>7?4:3)
  }
  const queue=[...fixed].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(([i,level])=>({i,level,root:i,dist:0}))
  const best=new Map()
  for(const item of queue){
   const {i,root,level,dist}=item,old=best.get(i)
   if(old&&(old.level>level||old.level===level&&old.dist<=dist))continue
   best.set(i,item)
   for(const {i:n} of grid[i].near)if(ids.has(n)&&!fixed.has(n))
    queue.push({i:n,level:Math.max(1,level-1),root,parent:i,dist:dist+1})
  }
  for(const [i,{level,root,parent}] of best){
   const old=byId.get(i),t=w.tiles[i][0],coast=grid[i].near.some(n=>w.tiles[n.i][0]===SEA)
   const belt=t===SNOW?'冰原':t===SAND?'沙海':coast?'海岸':t===FOREST?'林地':'平原'
   const role=level>=4?typical[level]:level===3?(coast?'harbor':t===SAND?'market':t===SNOW?'fort':'town'):
    level===2?(t===FOREST?'lumber':'village'):t===PLAIN&&!coast?'farm':'camp'
   const model=rankOf(old)===level?old.model:role
   const name=old?.name||country.name+' · '+belt+structures[model]+' '+(i+1)
   byId.set(i,{weather:t===SNOW?'降雪':'晴',note:'',level:0,...old,tileId:i,name,model,
    type:old?.type||structures[model],civLevel:level,regional:true,belt,expand:false,
    sourceId:root,parentId:parent,links:[],districts:0,auto:!old})
  }
  for(const [i,{parent,root}] of best)if(parent!=null){
   byId.get(root).districts++;byId.get(parent).links.push(i);byId.get(i).links.push(parent)
  }
 }
}

const estates={
 farm:['麦田','农夫','wheat'],pasture:['牧场','牧羊人','wool'],mine:['矿场','矿工','ore'],
 port:['码头','渔夫','fish'],fort:['要塞','守备官','wood'],works:['冶铁工坊','铁匠','iron'],
 academy:['魔法学院','星术师','tonic'],lumber:['林场','伐木工','wood'],oasis:['绿洲药园','药剂师','herbs'],
 inn:['驿站','驿使','bread'],market:['集市','商旅','bread']
}
// Reserve one road-facing estate per productive valley or shore.
function landUses(w,grid,id,site){
 const [type,owner,h]=w.tiles[id],rank=rankOf(site)
 const sides=grid[id].near.map(n=>w.tiles[n.i])
 const uses={},taken=new Set()
 function assign(kind,score){
  const options=sides.map(([t,k,z],j)=>({j,value:score(t,k,Math.abs(h-z))+
   .1*hash32(w.terrainSeed^id*79^j*1987)/4294967296})).filter(q=>q.value>0&&!taken.has(q.j))
  const best=options.sort((a,b)=>b.value-a.value)[0]
  if(best){uses[best.j]=kind;taken.add(best.j)}
 }
 if(rank>=2)assign('port',t=>t===SEA?3:t===LAKE?1:-1)
 assign('mine',(t,k,s)=>t===MOUNTAIN?1+s:-1)
 if(rank>=3)assign('fort',(t,k,s)=>!isWater(t)&&(k>=0&&k!==owner||s>1.7||site.model==='fort')?1+s:-1)
 if(rank>=4)assign('academy',(t,k,s)=>habitable(t)?(t===FOREST?4:2)-s*.2:-1)
 if(rank>=3&&sides.some(([t])=>[MOUNTAIN,RIVER,FOREST].includes(t)))assign('works',t=>t===RIVER?4:t===FOREST?3:habitable(t)?1:-1)
 if(type===SAND)assign('oasis',t=>t===RIVER?4:habitable(t)?1:-1)
 if(type===FOREST)assign('lumber',t=>t===FOREST?2:habitable(t)?1:-1)
 if(type===PLAIN)assign('farm',(t,k,s)=>t===RIVER?4:habitable(t)?3-s:-1)
 if(type===PLAIN||type===SNOW)assign('pasture',(t,k,s)=>habitable(t)?1+Math.min(s,1):-1)
 return uses
}
