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
const habitable=t=>[PLAIN,FOREST,SAND].includes(t)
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
  if(p.civLevel>=3&&p.expand!==false&&w.tiles[p.tileId][0]!==SEA)cores.push(p)
 }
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
 return {byId,world:w}
}
function setVacant(id,value){
 const blocked=new Set(world.vacant||[])
 if(value)blocked.add(id)
 else blocked.delete(id)
 if(blocked.size)world.vacant=Array.from(blocked)
 else delete world.vacant
}

