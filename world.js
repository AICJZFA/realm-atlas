'use strict'
const $=s=>document.querySelector(s)
const maxLevel=12
const structures={none:'仅标注',village:'村落',town:'城镇',city:'城市',capital:'王都',fort:'要塞',camp:'营地',harbor:'港口',farm:'农庄',lumber:'林场',mine:'矿场',market:'集市'}
// The tile ID is authoritative. Coordinates are derived from its axis.
// Read old coordinate-only saves and migrate them without dropping notes.
function anchorSites(sites,grid,oldGrid=null){
 const used=new Set()
 return sites.map(item=>{
  const {lat,lon,...site}=item
  const directionFromOld=oldGrid&&Number.isInteger(site.tileId)?oldGrid[site.tileId].axis:null
  if(directionFromOld||!Number.isInteger(site.tileId)){
   const axis=directionFromOld||direction({lat,lon})
   let best=-Infinity
   for(const c of grid)if(!used.has(c.i)){
    const dot=c.axis.dot(axis)
    if(dot>best){best=dot;site.tileId=c.i}
   }
   if(best===-Infinity)site.tileId=closestCell(grid,axis)
  }
  used.add(site.tileId)
  if(site.model===undefined){
   const legacy={前哨:'fort',城市:'city',营地:'camp',港口:'harbor',村落:'village',王都:'capital',城镇:'town'}
   site.model=Object.hasOwn(legacy,site.type)?legacy[site.type]:'none'
  }
  return site
 })
}
const rand=n=>{let r=Math.sin(n*126.78+43.61)*45731.345;return r-Math.floor(r)}
function sample(blank=false,f=14){
 let countries=['苍岚王国','霜北公国','绯岩帝国','翡翠联邦','金沙王朝'].map((name,i)=>({name,color:['#579ce5','#a58adf','#e86e61','#41b694','#edb34d'][i],group:[0,0,1,0,1][i]}))
 let groups=[{name:'星海同盟',color:'#519de4'},{name:'赤日盟约',color:'#e67856'}]
 let centers=[[-24,-6],[-3,-16],[20,-5],[-12,11],[17,14]]
 let tiles=gridFor(f).map(({axis,i})=>{
 let {lat,lon}=geo(axis),x=lon*65*Math.sqrt(3)/360,z=-lat*49*1.5/180
 let a=x+1.7*Math.sin(z*.55)+1.3*Math.cos(x*.62+z*.3)+rand(i)*2,b=z+1.4*Math.cos(x*.46)+1.1*Math.sin(z*.7)+rand(i+99)*1.7
 let island=[[-25,-6,14,11],[-17,-12,10,8],[-5,-13,14,10],[9,-10,12,8],[21,-4,13,13],[33,-7,7,6],[-14,8,13,13],[-23,10,9,7],[-6,5,9,8],[3,11,10,7],[17,13,13,9],[28,10,8,6],[38,6,4,3],[-35,5,4,3],[-31,17,4,3],[6,22,3,2],[24,-20,4,3],[-36,-16,3,2]].some(([u,v,w,h])=>((a-u)/w)**2+((b-v)/h)**2<1)
 if(!island||blank||((a-3)/6.6)**2+((b-1)/5)**2<1||((a+30)/5)**2+((b-3)/3)**2<1)return [5,-1,0]
 let ds=centers.map(([u,v])=>(a-u)**2+(b-v)**2),k=ds.indexOf(Math.min(...ds))
 let ridge=Math.min(Math.abs(z+11+Math.sin(x*.25)*3)+(x>12||x< -28?20:0),Math.abs(x-20-4*Math.sin(z*.38))+(z>7?20:0),Math.abs(x+15+Math.sin(z*.43)*4)+(z<4?20:0))
 let t=ridge<1.45+rand(i)*1.4?2:z< -15+Math.sin(x*.3)*2&&k===1?4:k===4&&z>9?3:Math.sin(x*.6)+Math.cos(z*.8)+rand(i)*2>1.45?1:0
 return [t,k,defaultLevels[t]]
 })
 return {frequency:f,terrainSeed:defaultTerrainSeed,name:blank?'未命名地图':'晨曦群岛',countries,groups,tiles,sites:blank?[]:anchorSites(defaultSites(),gridFor(f))}
}
let world,tab=0,back=[],forward=[]
const key='atlas-globe-v2',snapshot=()=>JSON.stringify(world)
function validate(w){
 const ok=(a,l)=>Number.isInteger(a)&&a>=-1&&a<l
 if(!w||typeof w.name!=='string'||!w.name.trim()||w.name.length>16||![w.groups,w.countries].every(arr=>Array.isArray(arr)&&arr.length<=100&&arr.every(item=>typeof item.name==='string'&&item.name.trim()&&item.name.length<=10&&/^#[a-f0-9]{6}$/i.test(item.color)))||!w.countries.every(c=>ok(c.group,w.groups.length))||!Array.isArray(w.tiles)||w.tiles.length!==(w.frequency===undefined?3185:sizes.includes(w.frequency)?cellCount(w.frequency):-1))throw Error()
 if(w.expanded!==undefined&&typeof w.expanded!=='boolean')throw Error()
 w.terrainSeed??=defaultTerrainSeed
 if(!Number.isInteger(w.terrainSeed)||w.terrainSeed<0||w.terrainSeed>4294967295)throw Error()
 // Older maps stored only the module and owner.
 for(let tile of w.tiles){
  if(!Array.isArray(tile)||![2,3,4].includes(tile.length))throw Error()
  let [type,owner]=tile
  if(!ok(type,terrains.length)||type<0||!ok(owner,w.countries.length))throw Error()
  if(tile.length===2)tile.push(defaultLevels[type])
  if(tile.length===4&&!styles[type].some(s=>s.key===tile[3]))throw Error()
  if(!Number.isFinite(tile[2])||(type===5?owner!==-1||tile[2]!==0:tile[2]<0||tile[2]>maxLevel))throw Error()
 }
 if(w.regions!==undefined&&(!w.regions||Array.isArray(w.regions)||typeof w.regions!=='object'||
  Object.entries(w.regions).some(([k,v])=>String(+k)!==k||!ok(+k,w.tiles.length)||+k<0||!Number.isInteger(v)||v<0||v>5)))throw Error()
 if(w.vacant!==undefined&&(!Array.isArray(w.vacant)||w.vacant.length>w.tiles.length||w.vacant.some(i=>!Number.isInteger(i)||i<0||i>=w.tiles.length)))throw Error()
 if(w.sites===undefined)w.sites=defaultSites()
 if(!Array.isArray(w.sites)||w.sites.length>cellCount(18))throw Error()
 for(const p of w.sites){
  if(!p||!['name','type','weather','note'].every(k=>typeof p[k]==='string'&&p[k].length<=500))throw Error()
  if(!Number.isInteger(p.level)||p.level<0||p.level>5)throw Error()
  if(p.tileId!==undefined){
   if(!Number.isInteger(p.tileId)||p.tileId<0||p.tileId>=w.tiles.length)throw Error()
  }else if(!Number.isFinite(p.lat)||Math.abs(p.lat)>90||!Number.isFinite(p.lon)||Math.abs(p.lon)>180)throw Error()
  if(p.model!==undefined&&(typeof p.model!=='string'||!Object.hasOwn(structures,p.model)))throw Error()
  if(p.civLevel!==undefined&&(!Number.isInteger(p.civLevel)||p.civLevel<1||p.civLevel>5))throw Error()
  if(p.layout!=null&&!['grid','ring','ribbon','auto'].includes(p.layout))throw Error()
  if(p.storeys!=null&&(!Number.isInteger(p.storeys)||p.storeys<1||p.storeys>128))throw Error()
  if(p.expand!==undefined&&typeof p.expand!=='boolean')throw Error()
  if(p.population!==undefined&&(!Number.isSafeInteger(p.population)||p.population<0))throw Error()
 }
 if(w.frequency===undefined)return remap(w,18)
 w.sites=anchorSites(w.sites,gridFor(w.frequency))
 return w
}
try{world=validate(JSON.parse(localStorage.getItem(key)||localStorage.getItem('atlas-v1')))}catch{world=naturalPlanet(14)}
let cells=gridFor(world.frequency)
function save(){try{localStorage.setItem(key,snapshot());$('#saved').textContent='✓  已自动保存'}catch{$('#saved').textContent='请导出备份'}}

function defaultSites(){
 return [
 ['北境哨所','前哨',44,-12,'降雪',3,'北方山口的观测站，负责监测雪线与北部航道。'],
 ['城市废墟','城市',17,-47,'小雨',2,'森林覆盖了旧城街道。沿高架桥向东，可抵达中央山口。'],
 ['西岸营地','营地',11,-82,'阴',1,'西部海岸的补给站，木材与淡水储备充足。'],
 ['沙漠地带','荒野',-32,49,'沙尘',4,'沙丘向南延伸，沿途仅有一处常年水源。'],
 ['星港','港口',-11,12,'晴',1,'连接群岛内海与南方航线的转运港。'],
 ['森林地带','林区',-23,-39,'薄雾',2,'密林间散布着旧时代的通讯塔。'],
 ['水没都市','遗址',-9,-69,'小雨',3,'潮水淹没了城区低地，仍有几座高塔露出水面。'],
 ['东部工厂','工业区',20,55,'多云',4,'东部山脉脚下的工业设施，外围保留了货运轨道。']
 ].map(([name,type,lat,lon,weather,level,note])=>({name,type,lat,lon,weather,level,note}))
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
