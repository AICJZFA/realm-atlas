'use strict'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const pi=Math.PI,deg=pi/180,T=THREE,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const sizes=[0,6,10,14,18,40],cellCount=f=>f===0?32:10*f*f+2
const parcelM2=100000
const planetAreaKm2=count=>count===cellCount(40)?count*100:count*parcelM2/1e6
const grids=new Map()
function direction({lat,lon}){
 const a=lat*deg,b=lon*deg
 return V(Math.cos(a)*Math.sin(b),Math.sin(a),Math.cos(a)*Math.cos(b))
}
function geo(v){return {lat:Math.asin(Math.min(1,Math.max(-1,v.y)))/deg,lon:Math.atan2(v.x,v.z)/deg}}
function closestCell(grid,v){
 let best=-2,index=0
 for(let c of grid){
  const score=c.axis.dot(v)
  if(score>best){best=score;index=c.i}
 }
 return index
}
function at(p){return Number.isInteger(p?.tileId)?p.tileId:closestCell(cells,direction(p))}

// Dual of a triangulated icosahedron. The same 3D corner belongs to three tiles.
function gridFor(f){
 if(!sizes.includes(f))throw Error('Unknown grid')
 if(grids.has(f))return grids.get(f)
 const geoBase=new T.IcosahedronGeometry(1,Math.max(0,f-1))
 const points=geoBase.getAttribute('position'),lookup=new Map(),grid=[]
 let faces=[]
 function vertex(axis){
  axis.normalize()
  const k=axis.toArray().map(x=>Math.round(x*1e5)).join(',')
  if(!lookup.has(k)){
   lookup.set(k,grid.length)
   grid.push({axis,i:grid.length,tri:[],links:new Set()})
  }
  return lookup.get(k)
 }
 for(let i=0;i<points.count;i+=3)
  faces.push([0,1,2].map(j=>vertex(V().fromBufferAttribute(points,i+j))))
 geoBase.dispose()
 // One tile per original vertex and face makes a 12 + 20 football.
 if(f===0){
  const edges=new Map(),dual=[]
  for(let face of faces){
   const center=vertex(face.reduce((v,i)=>v.add(grid[i].axis),V()))
   face.forEach((a,j)=>{
    const b=face[(j+1)%3],key=Math.min(a,b)*12+Math.max(a,b)
    if(edges.has(key))dual.push([a,center,edges.get(key)],[b,center,edges.get(key)])
    else edges.set(key,center)
   })
  }
  faces=dual
 }
 for(let ids of faces)for(let a of ids)for(let b of ids)if(a!==b)grid[a].links.add(b)
 // Use repulsion along the incident edges to keep the tile areas uniform.
 const spacing=Math.sqrt(8*pi/(Math.sqrt(3)*grid.length))
 const passes=f===40?80:f*7
 for(let n=0;n<passes;n++){
  const next=grid.map(c=>{
   let result=c.axis.clone()
   for(let id of c.links){
    const axis=grid[id].axis
    const d=c.axis.distanceTo(axis)/spacing
    result.addScaledVector(axis,-.026/Math.max(.22,d**5))
   }
   return result.normalize()
  })
  grid.forEach((c,i)=>c.axis.copy(next[i]))
 }
 for(let ids of faces){
  const [a,b,c]=ids.map(i=>grid[i].axis)
  let corner=V().subVectors(b,a).cross(V().subVectors(c,a)).normalize()
  if(corner.dot(a)<0)corner.negate()
  for(let id of ids)grid[id].tri.push({corner,ids})
 }
 for(let c of grid){
  c.east=V(c.axis.z,0,-c.axis.x).normalize()
  if(c.east.lengthSq()<.1)c.east.set(1,0,0)
  c.north=V().crossVectors(c.axis,c.east)
  const bearing=t=>Math.atan2(t.corner.dot(c.north),t.corner.dot(c.east))
  c.tri.sort((a,b)=>bearing(a)-bearing(b))
  c.corners=c.tri.map(t=>t.corner)
  c.near=c.tri.map((t,j)=>{
   const next=c.tri[(j+1)%c.tri.length]
   return grid[t.ids.find(i=>i!==c.i&&next.ids.includes(i))]
  })
  c.size=Math.min(...c.corners.map(p=>p.distanceTo(c.axis)))
  delete c.links;delete c.tri
 }
 if(grid.length!==cellCount(f)||grid.filter(c=>c.near.length===5).length!==12||grid.some(c=>![5,6].includes(c.near.length)||c.near.includes(undefined)))throw Error('Invalid sphere')
 grids.set(f,grid)
 return grid
}
function areaOf(i,radius){
 let ids=new Set([i]),front=[i]
 for(let n=1;n<radius;n++){
  const next=[]
  for(let a of front)for(let b of cells[a].near)if(b&&!ids.has(b.i)){
   ids.add(b.i);next.push(b.i)
  }
  front=next
 }
 return [...ids]
}
function oldIndex({lat,lon}){
 let best=Infinity,id=0,y=24-lat*49/180
 for(let j=Math.max(0,Math.round(y)-1);j<=Math.min(48,Math.round(y)+1);j++){
  const x=lon*65/360+32-(j&1)/2,k=Math.round(x)
  const d=3*(k-x)**2+2.25*(j-y)**2
  if(d<best){best=d;id=j*65+(k+65)%65}
 }
 return id
}
function remap(w,f){
 if(w.frequency===f)return w
 if((w.frequency===40)!==(f===40))throw Error("跨尺度请新建星球")
 const old=w.frequency===undefined?null:gridFor(w.frequency)
 const source=gridFor(f).map(c=>old?closestCell(old,c.axis):oldIndex(geo(c.axis)))
 const next={...w,frequency:f,tiles:source.map(i=>w.tiles[i].slice()),sites:anchorSites(w.sites,gridFor(f),old)}
 if(w.vacant){
  const blocked=new Set(w.vacant)
  next.vacant=source.flatMap((i,j)=>blocked.has(i)?[j]:[])
 }
 return next
}

// Equal area on the sphere: longitude times sin(latitude). Round cumulative
// populations, then derive each band's actual latitude from its population.
const atlasIndex=(()=>{
 const total=planetAreaKm2(cellCount(40)),bands=Math.round(Math.sqrt(pi*total)/2)
 const cut=i=>Math.round(total*(1-Math.cos(pi*i/bands))/2)
 function band(y){
  let lo=0,hi=bands
  while(hi-lo>1){
   const mid=(lo+hi)>>1
   if(cut(mid)<=y)lo=mid
   else hi=mid
  }
  return [cut(lo),cut(hi)-cut(lo)]
 }
 function locate(point){
  const y=clamp((point.y+1)/2,0,1)*total,x=(Math.atan2(point.x,point.z)/(2*pi)+.5)%1
  const [start,width]=band(y),v=(y-start)/width
  const first=v<.3?0:v<.7?3:7,n=first===3?4:3
  return {region:start+Math.floor(x*width),lot:first+Math.floor((x*width%1)*n)}
 }
 function center(region,lot){
  if(!Number.isInteger(region)||region<0||region>=total||!Number.isInteger(lot)||lot<0||lot>=10)throw RangeError('无效地块')
  const [start,width]=band(region)
  const first=lot<3?0:lot<7?3:7,n=first===3?4:3
  const y=2*(start+width*(first+n/2)/10)/total-1
  const lon=2*pi*((region-start+(lot-first+.5)/n)/width-.5)
  const r=Math.sqrt(1-y*y)
  return V(r*Math.sin(lon),y,r*Math.cos(lon))
 }
 // Visit only bands and columns intersecting a spherical cap. Longitudes
 // stay unwrapped until assigning IDs, including across the date line.
 function nearby(point,radians,visit){
  const lat=Math.asin(clamp(point.y,-1,1)),x=Math.atan2(point.x,point.z)/(2*pi)+.5
  const span=Math.abs(lat)+radians>=pi/2?.5:Math.asin(Math.sin(radians)/Math.cos(lat))/(2*pi)
  const low=(Math.sin(Math.max(-pi/2,lat-radians))+1)*total/2
  const high=(Math.sin(Math.min(pi/2,lat+radians))+1)*total/2
  let [start,width]=band(low)
  while(start<=high&&start<total){
   const left=Math.floor((x-span)*width),right=Math.min(left+width-1,Math.floor((x+span)*width))
   for(let j=left;j<=right;j++)visit(start+(j+width)%width,j/width,1/width,start/total,width/total)
   start+=width
   if(start<total)width=band(start)[1]
  }
 }
 return {locate,center,total,nearby}
})()
