'use strict'

// IDs are part of the save format. New materials are appended to the list.
const PLAIN=0,FOREST=1,MOUNTAIN=2,SAND=3,SNOW=4,SEA=5
const PIT=6,RIVER=7,LAKE=8,MARSH=9,VOLCANO=10,LAVA=11
const terrainKinds=[
 // name, starting height, surface color, combined landform, editor hint
 ['平原',1,'#98c662','大平原','平原遇水形成砂岸，靠近沙漠时逐渐转为旱草地。'],
 ['森林',1,'#4d9b62','密林','从橡树林到针叶林，坡地会逐渐过渡为针阔混交林。'],
 ['山地',3,'#a29882','山脉','成片铺出大山，沿线拖出山脉。调高单块可抬起主峰，靠近雪原时雪线下降。'],
 ['沙漠',1,'#eabb68','沙丘群','沙丘沿风向起伏，连片沙漠会形成绵延的沙脊。'],
 ['雪原',2,'#dceff4','冰原','相邻雪原形成冰原，水边出现浮冰。'],
 ['海洋',0,'#227fac','海域','沿岸自动生成浅海，河流在这里入海。放置海洋会清除领土。'],
 ['坑洞',1,'#b98656','大裂谷','两个坑洞连成裂隙，三个以上连成大裂谷。拖动可画出拐弯和分支。'],
 ['河流',1,'#82b76a','水系','从山脚拖出河流，河道可分叉、汇入湖泊或流向海洋。'],
 ['湖泊',1,'#369fbe','大湖','相邻湖泊会连成整片水面，河流自动汇入。'],
 ['湿地',1,'#69a588','沼泽','水道穿过芦苇，连接河流和湖泊形成湿地水网。'],
 ['火山',3,'#584740','火山群','两三块相邻火山合成一座大火山，熔岩沿山坡流向熔岩湖。'],
 ['熔岩',1,'#693f37','熔岩湖','相邻熔岩汇成熔岩湖，遇水形成深色的冷却岩岸。']
]
const terrains=terrainKinds.map(t=>t[0]),defaultLevels=terrainKinds.map(t=>t[1])
const ground=terrainKinds.map(t=>t[2])
const isWater=t=>t===SEA||t===RIVER||t===LAKE||t===MARSH
const isHot=t=>t===VOLCANO||t===LAVA
// A flattened projection has its own visible edges. Never join two cells
// across a cut or leave a channel pointing into empty space.
function terrainEdges(i,layout=activeGrid()){
 if(flat&&layout[i].shown)return layout[i].edges
 return cells[i].near.map(c=>c.i)
}
function joins(type,other){
 if(type===PIT)return other===PIT
 if(isWater(type))return isWater(other)
 if(isHot(type))return isHot(other)&&(type===LAVA||other===LAVA)
 return false
}
function landform(i){
 const type=world.tiles[i][0],layout=activeGrid(),seen=new Set([i]),touch=new Set()
 const projected=flat&&layout[i].shown
 for(const id of seen){
  const edges=projected?layout[id].edges:cells[id].near.map(c=>c.i)
  for(const n of edges)if(n>=0){
   const other=world.tiles[n][0]
   if(other===type)seen.add(n)
   else touch.add(other)
  }
 }
 const count=seen.size
 let name=count===1?terrains[type]:type===PIT&&count===2?'裂隙':terrainKinds[type][3]
 if(type===MOUNTAIN&&count>1&&count<=10){
  const dense=[...seen].some(n=>terrainEdges(n,layout).filter(k=>seen.has(k)).length>=3)
  if(dense||count===2)name='大山'
 }
 if(type===VOLCANO&&(count===2||count===3))name='大火山'
 const list=[]
 if(type===RIVER&&[...seen].some(n=>{const e=terrainEdges(n,layout);return e.some(k=>world.tiles[k]?.[0]===MOUNTAIN)&&e.filter(k=>isWater(world.tiles[k]?.[0])).length<2}))list.push('山泉')
 if(type===RIVER&&touch.has(SEA))list.push('入海口')
 if((type===LAKE||type===MARSH)&&touch.has(RIVER))list.push('河流汇入')
 if(type===RIVER&&touch.has(LAKE))list.push('入湖口')
 if(type===RIVER&&touch.has(MARSH))list.push('湿地水网')
 if(isHot(type)&&[...touch].some(isWater))list.push('冷却岩岸')
 if((type===VOLCANO&&touch.has(LAVA))||(type===LAVA&&touch.has(VOLCANO)))list.push('熔岩流')
 if(type===SAND&&[...touch].some(isWater))list.push('绿洲')
 if(type===MOUNTAIN&&touch.has(SNOW))list.push('积雪山脊')
 return {count,name,summary:[name+(count>1?' · '+count+' 块':''),...list].join('　/　')}
}

// Material of a shared bank as seen from the land side.
function bank(type,other){
 if(other<0||other===type)return
 if(isHot(other))return '#766052'
 if(isWater(other)){
  if(type===SNOW)return '#b4d9e3'
  if(type===SAND)return '#93bc64'
  if(type===MOUNTAIN)return '#a4aaa1'
  return type===FOREST?'#8bb568':'#e7d28b'
 }
 if(other===SNOW)return '#c3d4c9'
 if(other===SAND)return '#cabb70'
 if(type===FOREST&&other===PLAIN)return '#77ad59'
 if(type===PLAIN&&other===FOREST)return '#77ad59'
}


// Cross-sections from the center outward: floor radius, bank radius,
// rim radius, height of floor/bank/rim, then the four material bands.
const sections={
 [PIT]:    [.30,.52,.72,-.62,-.29,.045, '#291e28','#693f37','#aa6443','#e3b577'],
 [RIVER]:  [.27,.36,.49,-.06,-.04,.02,  '#269cc8','#59d6de','#e0d086','#88b966'],
 [LAKE]:   [.68,.78,.87,-.06,-.04,.015, '#208dbb','#4bc8d0','#ead18d','#89b564'],
 [MARSH]:  [.36,.53,.69,-.06,-.04,.03,  '#398c97','#60b5ad','#a9be65','#71ab70'],
 [VOLCANO]:[.21,.32,.42,.72,.96,.83,    '#ff7526','#ffb336','#372e35','#584740'],
 [LAVA]:   [.53,.66,.80,-.05,-.015,.06, '#f86521','#ffb033','#aa4027','#563c39']
}
function wideLink(t,u){
 return (t===LAKE&&(u===LAKE||u===SEA))||(t===LAVA&&u===LAVA)
}
// Each sector is either a closed bank, or a half-channel meeting the
// opposite bank at a common edge profile. All pieces keep the owning ID.
function sculpt(t,i,neighbors,point,h,unit,radius,tri,boundary,types,icon=false,field=[],biome=null){
 const profile=sections[t].slice(),N=neighbors.length
 const shape=biome&&channelShapes[biome.key]
 if(shape&&t!==RIVER)profile.splice(0,shape.length,...shape)
 const widthScale=t===RIVER?(shape?.[0]??1)*clamp(.94+.09*(biome?.wet??0)+.13*(biome?.random(67)??.5),.83,1.08):1
 if(biome){
  // Vary the cross-section inside each tile. Outlet positions remain shared.
  const factor=biome.scale-1
  if(t===PIT){profile[3]*=1+factor*.58;profile[4]*=1+factor*.4}
  if(t===MARSH||t===LAKE||t===PIT){
   profile[0]+=.18*factor;profile[1]+=.13*factor;profile[2]+=.08*factor
  }
  const colors=channelColors[biome.key]
  if(colors)profile.splice(6,4,...colors)
  if(t!==PIT)profile[6]=biome.color
 }
 const other=types||neighbors.map(n=>world.tiles[n]?.[0]??-1)
 const open=other.map((u,j)=>joins(t,u)||(!icon&&neighbors[j]===field[i]?.spring&&u===MOUNTAIN)),wide=other.map(u=>wideLink(t,u))
 const level=field[i]?.level??h+unit*profile[3]
 // Sample the water or valley height once per outlet, and the exact
 // meeting height where three connected cells meet at a corner.
 const outlets=neighbors.map((n,j)=>{
  if(!open[j])return null
  if(other[j]===SEA)return radius(n)
  if(other[j]===MOUNTAIN)return h
  if(field[i]&&field[n]){
   if(t===LAKE)return level
   if(other[j]===LAKE)return field[n].level
   return (level+field[n].level)/2
  }
  return (h+radius(n))*.5-unit*(t===PIT?-sections[PIT][3]:isHot(t)?.05:.06)
 })
 const corners=neighbors.map((n,j)=>{
  const prev=(j+N-1)%N,m=neighbors[prev]
  const joined=open[j]&&open[prev]&&(
   t===PIT||t===LAVA&&other[j]===LAVA&&other[prev]===LAVA||
   isWater(t)&&isWater(other[j])&&isWater(other[prev]))
  if(joined){
   if(other[j]===SEA||other[prev]===SEA)return {joined,z:radius(other[j]===SEA?n:m)}
   const z=field[i]?(level+field[n].level+field[m].level)/3:
    (h+radius(n)+radius(m))/3+unit*sections[t][3]
   return {joined,z}
  }
  const a=open[j]?j:prev
  const z=!open[a]||other[a]===MOUNTAIN?h:other[a]===SEA?radius(neighbors[a]):(h+radius(neighbors[a]))/2
  return {joined:false,z}
 })
 const center=point(0,0,level)
 const rings=other.map((_,j)=>{
  const prev=(j+N-1)%N,{joined,z}=corners[j]
  const mouth=open[j]||open[prev]
  const wobble=((biome?.random(52+j)??rand(i*19+j))-.5)*(t===PIT?.074:t===MARSH?.12:t===LAKE?.07:0)
  const row=[0,1,2].map(k=>{
   // For a straight river the distance across the channel is constant.
   // A turn interpolates the two mouths, instead of adding a pond.
   let r=profile[k]+wobble
   if(t===RIVER)r=(mouth?[.45,.61,.78]:[.225,.31,.405])[k]*widthScale
   if(t===PIT&&mouth)r=(profile[k]+[.13,.07,.07][k])+wobble
   const bed=mouth?outlets[open[j]?j:prev]:level
   const grade=joined?z:bed
   const waterline=level+(grade-level)*r
   let altitude=joined||k===0?waterline:h+unit*profile[3+k]
   if(field[i]&&!joined&&k>0)altitude=waterline+unit*(k===1?.018:.082)
   return point(j,r,altitude)
  })
  row.push(point(j,1,z))
  return row
 })
 function quad(a,b,c,d,color,m=1){
  tri(a,b,c,color,m);tri(a,c,d,color,m)
 }
 const blend=(a,b,k)=>a.clone().lerp(b,k)
 for(let j=0;j<N;j++){
  const b=(j+1)%N,A=rings[j],B=rings[b],n=neighbors[j],u=other[j]
  const light=.93+.13*Math.cos(j*2*pi/N+1)
  const floor=profile[6]
  const bankColor=isHot(t)&&isWater(u)?'#373742':isHot(u)&&isWater(t)?'#62615c':u===SNOW?'#e2ebea':profile[9]
  const edge=(v,z)=>blend(point(j,1,z),point(b,1,z),v)
  tri(center,A[0],B[0],floor,1)
  let lip
  if(!open[j]){
   quad(A[0],B[0],B[1],A[1],profile[7],light)
   quad(A[1],B[1],B[2],A[2],profile[8],light*.94)
   quad(A[2],B[2],B[3],A[3],bankColor,light)
   lip=[[0,corners[j].z],[1,corners[b].z]]
  }else{
   const bed=outlets[j],broad=wide[j]
   const top=u===SEA||u===MOUNTAIN?bed:isWater(t)?bed+unit*.08:(h+radius(n))*.5
   const width=t===PIT?.28:isHot(t)?.32:.275
   function side(corner){
    if(corner.joined||broad){
     return [.042,.08,.135].map(v=>[v,bed])
    }
    return [[.09,top],[width*.67,bed+(top-bed)*.32],[width,bed]]
   }
   const left=side(corners[j]),right=side(corners[b])
   const L=left.map(([v,z])=>edge(v,z)).reverse()
   const R=right.map(([v,z])=>edge(1-v,z)).reverse()
   L.push(A[3]);R.push(B[3])
   quad(A[0],B[0],R[0],L[0],floor)
   for(let k=0;k<3;k++){
    const color=k===2?bankColor:profile[7+k]
    const wetA=broad||corners[j].joined,wetB=broad||corners[b].joined
    quad(A[k],L[k],L[k+1],A[k+1],wetA?floor:color,wetA?1:light)
    quad(B[k],B[k+1],R[k+1],R[k],wetB?floor:color,wetB?1:1.92-light)
   }
   lip=[[0,corners[j].z],...left,...right.map(([v,z])=>[1-v,z]).reverse(),[1,corners[b].z]]
  }
  // A step or an exposed edge needs a retaining wall. Never wall off
  // a joined channel. Thin political outlines follow the sculpted lip.
  if(icon)continue
  const mark=boundary(n),base=n<0?-Math.min(.08,unit*.78):radius(n)
  for(let k=1;k<lip.length;k++){
   const [x,z]=lip[k-1],[y,w]=lip[k]
   const a=edge(x,z),d=edge(y,w)
   if(!open[j]||u===SEA||u===MOUNTAIN){
    const foot=Math.min(base,z,w)-unit*.08
    quad(a,d,edge(y,foot),edge(x,foot),isHot(t)?'#493939':isWater(t)?'#7c9157':'#8d664b',light)
   }
   if(mark){
    const outline=(v,z,r)=>blend(point(j,r,z+unit*.012),point(b,r,z+unit*.012),v)
    quad(outline(x,z,1),outline(y,w,1),outline(y,w,.955),outline(x,z,.955),'#fff2b9')
   }
  }
 }
}
