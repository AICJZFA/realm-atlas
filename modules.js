'use strict'
// All parts are solid triangles. Local coordinates are east, north and height.
function parts(type,seed,face,types=[]){
 const point=(x,y,z)=>[x,y,z]
 function peak(x,y,r,h,base,tip,cap=0){
  let ring=Array.from({length:6},(_,j)=>point(x+r*Math.cos(j*pi/3),y+r*Math.sin(j*pi/3),-.025))
  let top=point(x+r*.1,y,h)
  const cut=a=>a.map((v,j)=>v+(top[j]-v)*(1-cap))
  for(let j=0;j<6;j++){
   let a=ring[j],b=ring[(j+1)%6],m=[.78,.95,1.08,1.04,.9,.74][j]
   if(cap){
    let u=cut(a),v=cut(b)
    face(a,b,u,base,m);face(b,v,u,base,m)
    face(u,v,top,tip,m)
   }else face(a,b,top,base,m)
  }
 }
 if(type===1){
  peak(-.32,.18,.32,.92,'#225e46')
  peak(.28,.2,.33,1.05+rand(seed)*.24,'#267b4d')
  peak(.06,-.33,.3,.76,'#175743')
  if(types.filter(t=>t===FOREST).length>=2){
   peak(-.47,-.25,.2,.53,'#367d4f');peak(.45,-.25,.19,.65,'#256542')
  }
 }else if(type===2){
  peak(-.1,.13,.75,1.05+rand(seed)*.58,'#857b70','#fffdf1',types.includes(SNOW)?.62:.36)
  peak(.36,-.27,.39,.75,'#776e65','#eee5d6',.25)
 }else if(type===4&&(types.some(isWater)||rand(seed)>.53)){
  peak(-.1,.07,.61,.51,'#aacbd6','#f6ffff',.75)
 }else if(type===0&&rand(seed)>.63){
  peak(-.2,.1,.29,.16,'#9bca63');peak(.24,0,.24,.12,'#a9d372')
  }else if(type===MARSH){
  for(const [x,y] of [[-.44,.28],[.4,-.21],[-.32,-.34]]){
   peak(x,y,.15,.095,'#abc65a')
   for(let j=-1;j<=1;j++){
    const z=.28+rand(seed+j)*.26
    face([x-.05,y,0],[x+.05,y,0],[x+j*.18,y,z],j?'#436638':'#d1d759',1)
   }
  }
 }else if(type===LAKE&&rand(seed)>.29||type===RIVER&&rand(seed)>.81){
  for(const y of [-.11,.08]){
   const w=type===LAKE?.4:.18
   face([-w,y,-.048],[w,y,-.048],[w*.35,y+.046,-.048],'#91e9f3',1)
  }
 }else if(type===LAVA){
  for(const [x,y] of [[-.3,.13],[.15,-.2]]){
   face([x-.12,y,-.036],[x+.27,y+.08,-.036],[x+.07,y-.07,-.036],'#ffd568',1)
  }
 }else if(type===VOLCANO){
  face([-.15,.04,.74],[.11,.08,.74],[.02,-.13,.74],'#ffe460',1)
 }else if(type===5&&rand(seed)>.83){
  for(let y of [-.17,.12])face([-.43,y,.01],[.2,y,.01],[.42,y+.067,.01],'#79ccde',1)
 }
}
function moduleIcon(type){
 const cv=document.createElement('canvas')
 cv.width=160;cv.height=106;cv.className='model'
 const g=cv.getContext('2d')
 g.translate(80,62)
 function poly(points,color,m=1){
  g.fillStyle=color;g.beginPath()
  for(let [x,y,z] of points)g.lineTo(x*57,-y*29-z*39)
  g.closePath();g.fill()
  if(m<1){g.fillStyle='rgba(0,0,0,'+(1-m)+')';g.fill()}
 }
 const ring=Array.from({length:6},(_,i)=>[Math.cos(i*pi/3-pi/6),Math.sin(i*pi/3-pi/6),0])
 for(let j=0;j<6;j++){
  let a=ring[j],b=ring[(j+1)%6]
  poly([a,b,[b[0],b[1],-.39],[a[0],a[1],-.39]],type===5?'#1a6f9c':'#ac8961',j===5?.71:.94)
 }
 if(type===SAND){
  const faces=[]
  for(let j=0;j<6;j++){
   const a=ring[j],b=ring[(j+1)%6]
   let prev=[]
   for(let n=0;n<=7;n++){
    const row=[]
    for(let u=0;u<=n;u++){
     const x=(a[0]*(n-u)+b[0]*u)/7,y=(a[1]*(n-u)+b[1]*u)/7
     const d=duneProfile(x*1.7,y*2-.45*x)
     row.push([x,y,d.height*Math.min(1,(7-n)/2)])
     if(u)faces.push([prev[u-1],row[u-1],row[u]])
     if(u&&u<n)faces.push([prev[u-1],row[u],prev[u]])
    }
    prev=row
   }
  }
  const depth=f=>f.reduce((s,v)=>s+v[1]-v[2],0)
  faces.sort((a,b)=>depth(b)-depth(a))
  for(const f of faces){
   const [a,b,c]=f.map(v=>V(...v))
   const light=b.sub(a).cross(c.sub(a)).normalize().dot(V(-.56,.48,.68))
   poly(f,'#ffcf77',.78+.31*light)
  }
 }else if(sections[type]){
  const links=type===RIVER?[null,1,null,null,1,null]:[]
  const neighbors=ring.map((_,j)=>links[j]?0:-1)
  const point=(j,r,h)=>V(ring[j][0]*r,ring[j][1]*r,h)
  const faces=[]
  sculpt(type,1,neighbors,point,0,1,()=>0,(a,b,c,color,m=1)=>{
   faces.push({vertices:[a.toArray(),b.toArray(),c.toArray()],color,m,depth:a.y+b.y+c.y})
  },()=>false,neighbors.map(n=>n===0?type:-1),true)
  faces.sort((a,b)=>b.depth-a.depth)
  for(const f of faces)poly(f.vertices,f.color,f.m)
 }else poly(ring,ground[type])
 parts(type,type===4?4:1,(a,b,c,color,m)=>poly([a,b,c],color,m))
 return cv
}
const globe=(()=>{
 const canvas=$('#globe'),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,18)
 const context=canvas.getContext('webgl2',{antialias:true,alpha:true})
 const renderer=context&&new T.WebGLRenderer({canvas,context,antialias:true,alpha:true})
 const ray=new T.Raycaster(),chunks=[],batch=48
 const sitesByTile=new Map()
 let city=null
 let highlighted=-1
 let relief=[],landscapes=[],unit,builtFor,scale,step,signature='',lastW,lastH
 const material=new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{planar:{value:false}},
  vertexShader:`
   attribute vec3 pigment;
   uniform bool planar;
   varying vec3 tint;
   void main(){
    vec3 n=planar?vec3(0.,.24,.97):normalize(normalMatrix*position);
    float sun=dot(n,vec3(-.45,.56,.69));
    float rim=pow(1.0-clamp(n.z,0.,1.),4.);
    tint=pigment*(.81+.25*sun)+rim*vec3(.055,.13,.18);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`varying vec3 tint;
   void main(){
    gl_FragColor=vec4(tint,1.);
   }`
 })
 const rgb=new Map()
 function unpack(hex){
  if(!rgb.has(hex))rgb.set(hex,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255))
  return rgb.get(hex)
 }
 function radius(i){return (flat?0:1)+step*world.tiles[i][2]}
 function raised(v,h){return flat?V(v.x,v.y,h):v.clone().multiplyScalar(h)}
 function moduleShape(c,neighbors,tri){
  const {i}=c,[t,k,level]=world.tiles[i],country=world.countries[k]
  const {axis}=c,layout=activeGrid()
  const corners=flat?layout.hex:c.corners,size=flat?layout.size:c.size
  const group=country?.group,sea=t===SEA,h=radius(i)
  const types=neighbors.map(n=>world.tiles[n]?.[0]??-1)
  const biome=biomeFor(i)
  const ownerColor=tab===2?country?.color:world.groups[group]?.color
  const color=political()&&!sea?(ownerColor||'#b9bfab'):biome.color
  const center=flat?V(0,0,h):raised(axis,h)
  const point=(j,r,z)=>raised(corners[j],z).lerp(flat?V(0,0,z):raised(axis,z),1-r)
  function boundary(n){
   const other=world.tiles[n]
   return layers[2]&&!sea&&other&&other[0]!==SEA&&(tab===3?group!==world.countries[other[1]]?.group:k!==other[1])
  }
  if(!political()&&(t===SAND||isHot(t))){
   landscapeMesh(i,landscapes,layout,radius,unit,tri,boundary)
   return
  }
  if(!political()&&t===MOUNTAIN){
   mountainMesh(i,relief,point,radius,unit,tri,boundary)
   return
  }
  if(!political()&&sections[t]){
   sculpt(t,i,neighbors,point,h,unit,radius,tri,boundary,types,false,relief,biome)
  }else{
   const inset=tab===1?.069:.047,shade=(political()?1:.961+biome.random(5)*.078)
   const inner=corners.map(p=>raised(p,h).lerp(center,inset))
   const lip=corners.map(p=>raised(p,h-Math.min(.003,size*.052)))
   for(let j=0;j<inner.length;j++){
    const b=(j+1)%corners.length,u=types[j]
    const shore=!political()&&!sea&&bank(t,u)
    if(shore){
     const a1=inner[j].clone().lerp(center,.25),b1=inner[b].clone().lerp(center,.25)
     tri(center,a1,b1,color,shade)
     tri(a1,inner[j],inner[b],shore,shade);tri(a1,inner[b],b1,shore,shade)
    }else tri(center,inner[j],inner[b],color,shade)
   }
   for(let j=0;j<corners.length;j++){
    const b=(j+1)%corners.length,n=neighbors[j],other=world.tiles[n],edge=boundary(n)
    const rim=edge?'#fff2b9':color,m=edge?1:tab===1?.63:.79
    tri(inner[j],lip[j],lip[b],rim,m)
    tri(inner[j],lip[b],inner[b],rim,m)
    if(!other||level>other[2]||!political()&&sections[types[j]]){
     const bottom=!other?-Math.min(.08,size*.78):!political()&&sections[types[j]]?(flat?0:1)-Math.min(.02,size*.2):Math.min(h,radius(n))-Math.min(size*.09,.008)
     const a0=raised(corners[j],bottom),b0=raised(corners[b],bottom)
     const rock=sea?'#145579':political()?color:t===SNOW?'#91bccb':t===SAND?'#b5783b':'#876f54'
     const side=.8+.11*Math.cos(j*pi/3)
     tri(lip[j],a0,b0,rock,side);tri(lip[j],b0,lip[b],rock,side)
    }
   }
  }
  if(political()||city?.landings.has(i)||sitesByTile.get(i)?.model&&sitesByTile.get(i).model!=='none')return
  const s=Math.min(size,.118)
  function local([x,y,z]){
   if(flat)return V(center.x+x*s,center.y+y*s,center.z+z*s)
   return center.clone().addScaledVector(c.east,x*s).addScaledVector(c.north,y*s).addScaledVector(axis,z*s)
  }
  if(sections[t]){
   const z=relief[i]?.level??h+unit*sections[t][3]
   if(flat)center.z=z
   else center.copy(axis).multiplyScalar(z)
  }
  details(biome,(a,b,d,col,m)=>tri(local(a),local(b),local(d),col,m))
 }
 // Cache geometry in tile-local coordinates. On the moving projection only
 // new or changed joins need retessellation. Packing does not change IDs.
 const templates=[],dirty=new Set()
 let packedVersion=-1
 function template(c,layout){
  const i=c.i,edges=terrainEdges(i,layout),previous=templates[i]
  // On the hemisphere a new neighbor with the same material, border
  // and elevation can use exactly the same mesh.
  let key=''
  if(surface==='projection'){
   for(const n of edges){
    const other=world.tiles[n]
    key+=other?String.fromCharCode(1+other[0],2+other[1],1+Math.round(other[2]*10)):'---'
   }
   const b=city?.blocks.get(i),span=city?.spans.get(i),ports=city?.roads.get(i)
   // Keep detailed buildings cached during a pan if their geometry and
   // actual road neighbors haven't changed, even as their slots move.
   if(b||span||ports)key+=JSON.stringify([edges,b?.level,b?.corners,b?.outside,b?.quay,
    b?.group.royal,span,ports&&[...ports],city.landings.has(i)])
  }
  if(previous&&previous.key===key)return previous
  const pos=[],colors=[]
  const emit=(a,b,d,hex,m=1)=>{
   const [red,green,blue]=unpack(hex)
   for(const v of [a,b,d]){
    pos.push(v.x,v.y,v.z)
    colors.push(red*m,green*m,blue*m)
   }
  }
  const site=sitesByTile.get(i),block=city?.blocks.get(i),span=city?.spans.get(i),ports=city?.roads.get(i)
  const accent=world.countries[world.tiles[i][1]]?.color||'#367b9a'
  if(!block)moduleShape(c,edges,emit)
  if(block){
   cityBlock(cityFrame(c,layout,raised,emit),block,site,ports,accent,highlighted===i)
  }else if(span){
   riverBridge(cityFrame(c,layout,raised,emit),edges,span,relief[i]?.level??radius(i))
  }else if(city?.landings.has(i)){
   bridgeLanding(cityFrame(c,layout,raised,emit),edges,ports,radius(i)+unit*.077)
  }else if(site&&site.model!=='none'){
   const s=Math.min(.25,flat?layout.size:c.size)*.95
   const up=flat?V(0,0,1):c.axis
   const east=flat?V(1,0,0):c.east,north=flat?V(0,1,0):c.north
   // Seat the foundation on the actual sculpted mesh, including slopes,
   // rather than positioning a marker at an unrelated geographic point.
   const type=world.tiles[i][0]
   const uneven=type===MOUNTAIN||type===VOLCANO||type===SAND
   const baseZ=relief[i]?.level??radius(i)
   const seat=baseZ+s*(type===MOUNTAIN?.37:type===VOLCANO?.39:type===SAND?.15:.036)
   const v=V()
   // Cut a terrace inside the footprint, without moving shared edges or
   // editing the saved elevation. The original relief returns on removal.
   if(uneven||sections[type]){
    for(let j=0;j<pos.length;j+=3){
     v.fromArray(pos,j)
     const z=v.dot(up),dist=Math.sqrt(Math.max(0,v.lengthSq()-z*z))/s
     if(dist>.81)continue
     const delta=seat-.045*s-z
     v.addScaledVector(up,delta).toArray(pos,j)
    }
   }
   const local=v=>up.clone().multiplyScalar(seat+v.z*s).addScaledVector(east,v.x*s).addScaledVector(north,v.y*s)
   // Each side draws a half road up to the same shared edge. A cut
   // in a projection never gets a road across unrelated neighbors.
   const corners=flat?layout.hex:c.corners
   for(const [n,join] of ports||[]){
    const j=edges.indexOf(n)
    if(j===-1)continue
    const a=corners[j],b=corners[(j+1)%corners.length]
    const z=join.surface
    const endpoint=t=>raised(a,z).lerp(raised(b,z),t)
    const start=t=>up.clone().multiplyScalar(seat+.004*s).lerp(raised(a,seat+.004*s).lerp(raised(b,seat+.004*s),t),.68)
    const width=join.width
    const rise=z-seat
    if(rise>.18*s){
     // Masonry steps bridge a steep terrace. The last tread reaches
     // exactly the same elevation as the road on the uphill neighbor.
     const steps=Math.min(12,Math.ceil(rise/(s*.115)))
     const vertex=(side,t,level)=>start(.5+side*width).lerp(endpoint(.5+side*width),t).addScaledVector(up,(level-t)*rise)
     const quad=(a,b,c,d,color)=>{emit(a,b,c,color);emit(a,c,d,color)}
     for(let j=1;j<=steps;j++){
      const t=(j-1)/steps,v=j/steps
      const A=vertex(-1,t,v),B=vertex(1,t,v),C=vertex(1,v,v),D=vertex(-1,v,v)
      quad(A,B,C,D,'#e2cf9c')
      quad(vertex(-1,t,t),vertex(1,t,t),B,A,'#a59173')
      quad(A,D,vertex(-1,v,-.07),vertex(-1,t,-.07),'#a58e72')
      quad(B,C,vertex(1,v,-.07),vertex(1,t,-.07),'#8e7964')
     }
     continue
    }
    for(const [left,right,tone] of [[-1,-.76,'#987653'],[-.76,.76,'#ead19a'],[.76,1,'#987653']]){
     const l=.5+left*width,r=.5+right*width
     const A=start(l),B=start(r),C=endpoint(r),D=endpoint(l)
     emit(A,B,C,tone);emit(A,C,D,tone)
    }
   }
   structure(site.model,accent,(a,b,d,hex,m)=>emit(local(a),local(b),local(d),hex,m),type===MOUNTAIN?.44:uneven?.22:.13)
   if(highlighted===i){
    // The selection band is also a mesh, occluded by the buildings.
    const band=(j,r)=>local(V(r*Math.cos(pi/2+j*pi/3),r*Math.sin(pi/2+j*pi/3),.009))
    for(let j=0;j<6;j++){
     const a=band(j,.716),b=band(j+1,.716),d=band(j,.779),e=band(j+1,.779)
     emit(a,d,e,'#ffdf71');emit(a,e,b,'#ffdf71')
    }
   }
  }
  // In a projection, add the tile center before rounding to GPU precision.
  // Rounding offsets first opens hairline gaps along shared edges.
  return templates[i]={key,pos:(flat?Float64Array:Float32Array).from(pos),colors:Float32Array.from(colors)}
 }
 function rebuild(chunk,layout){
  const ids=[],parts=[]
  let count=0
  for(let i=chunk*batch;i<Math.min((chunk+1)*batch,cells.length);i++){
   if(flat&&!layout[i].shown)continue
   const shape=template(cells[i],layout)
   parts.push({i,shape});count+=shape.pos.length
  }
  let obj=chunks[chunk]
  if(!obj){
   obj=new T.Mesh(new T.BufferGeometry(),material)
   scene.add(obj);chunks[chunk]=obj
  }
  obj.visible=count>0
  if(!obj.visible)return
  if(!obj.geometry.attributes.position||obj.geometry.attributes.position.array.length<count){
   obj.geometry.dispose()
   const g=obj.geometry=new T.BufferGeometry()
   const capacity=Math.ceil(count/900)*900
   g.setAttribute('position',new T.BufferAttribute(new Float32Array(capacity),3))
   g.setAttribute('pigment',new T.BufferAttribute(new Float32Array(capacity),3))
  }
  const g=obj.geometry,{position,pigment}=g.attributes
  let cursor=0
  for(const {i,shape:{pos,colors}} of parts){
   pigment.array.set(colors,cursor)
   const first=cursor/9
   ids.length=first+pos.length/9;ids.fill(i,first)
   if(flat){
    const {x,y}=layout[i].axis
    for(let j=0;j<pos.length;j+=3){
     position.array[cursor++]=pos[j]+x
     position.array[cursor++]=pos[j+1]+y
     position.array[cursor++]=pos[j+2]
    }
   }else{position.array.set(pos,cursor);cursor+=pos.length}
  }
  obj.userData.ids=ids
  g.setDrawRange(0,count/3)
  position.needsUpdate=pigment.needsUpdate=true
  g.boundingSphere=null;g.boundingBox=null
 }
 function invalidate(){signature='';clearCivilization()}
 function update(indices){
  clearCivilization()
  if(!signature)return
  function clear(i){if(i>=0){dirty.add(Math.floor(i/batch));templates[i]=null}}
  for(const i of indices){
   clear(i)
   for(const n of cells[i].near)clear(n.i)
   if(flat)for(const n of activeGrid()[i].edges)clear(n)
  }
 }
 const visibleParts=[]
 function refreshTiles(){
  visibleParts.length=0
  const layout=activeGrid()
  if(flat&&layout.version!==packedVersion){
   packedVersion=layout.version
   for(let i=0;i<cells.length;i+=batch)dirty.add(i/batch)
  }
  if(dirty.size&&!political()){
   const next=buildRelief(layout,radius,unit)
   for(const c of layout)if(next[c.i]?.key!==relief[c.i]?.key){
    dirty.add(Math.floor(c.i/batch));templates[c.i]=null
   }
   relief=next
   const nextLand=buildLandscapes(layout,radius,unit)
   for(const c of layout)if(nextLand[c.i]?.key!==landscapes[c.i]?.key){
    dirty.add(Math.floor(c.i/batch));templates[c.i]=null
   }
   landscapes=nextLand
  }
  if(dirty.size&&sitesByTile.size){
   // Rebuild both newly joined and detached cells. The projection changes
   // edge identities even when neighboring terrain and elevation match.
   const next=planCities(layout,sitesByTile,radius,unit,relief)
   if(surface!=='projection')for(const plan of [city,next])if(plan){
    for(const field of [plan.blocks,plan.spans,plan.roads])for(const i of field.keys()){
     dirty.add(Math.floor(i/batch));templates[i]=null
    }
   }
   city=next
  }
  for(const k of dirty)rebuild(k,layout)
  dirty.clear()
  for(const obj of chunks)if(obj.visible){
   obj.position.set(flat?plane.x:0,flat?plane.y:0,flat?-plane.focusZ:0)
   obj.updateMatrixWorld()
   visibleParts.push(obj)
  }
 }
 function render(visible){
  canvas.hidden=!visible
  if(!visible)return
  const showSites=!tab||tab===CIV||tab===1&&op===5||layers[3]
  const mode=[tab,layers[2],showSites,surface,world.terrainSeed].join('/')
  const selected=tab?-1:world.sites[sel[0]]?.tileId??-1
  if(highlighted!==selected){
   for(const i of [highlighted,selected])if(i>=0&&i<cells.length){
    templates[i]=null;dirty.add(Math.floor(i/batch))
   }
   highlighted=selected
  }
  material.uniforms.planar.value=flat
  if(builtFor!==world||signature!==mode){
   builtFor=world;signature=mode
   city=null;sitesByTile.clear()
   if(showSites)for(const [id,p] of society().byId)sitesByTile.set(id,p)
   step=Math.min(.032,.67/Math.sqrt(cells.length))*(flat?1.52:1)
   while(chunks.length>Math.ceil(cells.length/batch)){
    const obj=chunks.pop();obj.geometry.dispose();scene.remove(obj)
   }
   unit=Math.min(.17,Math.sqrt(4*pi/(cells.length*1.5*Math.sqrt(3))))
   relief=[];landscapes=[];templates.length=0;dirty.clear();packedVersion=-1
   for(let i=0;i<cells.length;i+=batch)dirty.add(i/batch)
  }
  const d=Math.min(document.body.classList.contains('phone')?1.5:2,devicePixelRatio||1)
  scale=r
  if(cw!==lastW||ch!==lastH){
   lastW=cw;lastH=ch
   if(renderer){renderer.setPixelRatio(d);renderer.setSize(cw,ch,false)}
   else {canvas.width=cw*d;canvas.height=ch*d}
  }
  if(flat)camera.rotation.set(plane.pitch*deg,0,plane.yaw*deg,'ZXY')
  else camera.rotation.set(-tilt*deg,angle*deg,0,'YXZ')
  camera.position.set(0,0,6).applyQuaternion(camera.quaternion)
  refreshTiles()
  Object.assign(camera,{left:-cw/(2*r),right:cw/(2*r),top:ch/(2*r),bottom:-ch/(2*r)})
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  if(renderer)renderer.render(scene,camera)
  else rasterize(canvas,visibleParts,camera)
 }
 function pick(x,y){
  if(canvas.hidden||!scale)return
  ray.setFromCamera({x:x*2/cw,y:-y*2/ch},camera)
  const hit=ray.intersectObjects(visibleParts,false)[0]
  if(!hit)return
  const i=hit.object.userData.ids[hit.faceIndex]
  return {i}
 }
 function screen(p,h=1){
  let pt=raised(p,h)
  if(flat){pt.x+=plane.x;pt.y+=plane.y;pt.z-=plane.focusZ}
  pt.project(camera)
  return [pt.x*cw/2,-pt.y*ch/2]
 }
 // Snapshot the same visible edge graph and the starting camera. The
 // close-up scene never modifies the planetary camera or the save.
 function survey(i){
  if(canvas.hidden)render(true)
  const layout=activeGrid(),sites=society().byId
  const heights=political()?buildRelief(layout,radius,unit):relief
  const land=political()?buildLandscapes(layout,radius,unit):landscapes
  const plan=city||planCities(layout,sites,radius,unit,heights)
  const c=cells[i],h=radius(i),s=flat?layout.size:c.size
  const focus=flat?layout[i].axis.clone().add(V(plane.x,plane.y,h-plane.focusZ)):raised(c.axis,h)
  return {i,layout,c,h,s,radius,unit,raised,heights,land,plan,focus,site:sites.get(i),
   edges:terrainEdges(i,layout),scene,visibleParts,camera:camera.clone(),rect:cv.getBoundingClientRect(),
   renderer,canvas,restore(){lastW=lastH=0}}
 }
 return {render,update,invalidate,pick,screen,radius,survey,get city(){return city}}
})()

// Software depth buffer for browsers where hardware acceleration is disabled.
// It uses the same triangle lists and camera as the WebGL path.
function rasterize(canvas,chunks,camera,local=false){
 const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height
 const frame=g.createImageData(w,h),pixels=frame.data,depth=new Float32Array(w*h)
 const mat=camera.matrixWorldInverse.elements,sx=camera.projectionMatrix.elements[0]*w/2
 const perspective=camera.isPerspectiveCamera
 for(const mesh of chunks){
  if(!mesh.visible||!mesh.geometry.attributes.pigment)continue
  const {position,pigment}=mesh.geometry.attributes,xyz=position.array,rgb=pigment.array
  const {x:ox,y:oy,z:oz}=mesh.position,count=Math.min(xyz.length,mesh.geometry.drawRange.count*3)
  const pts=new Float32Array(xyz.length)
  const transform=local?new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).elements:null
  for(let j=0;j<count;j+=3){
   if(local){
    const a=xyz[j],b=xyz[j+1],c=xyz[j+2],m=transform
    const z=-(a*m[2]+b*m[6]+c*m[10]+m[14])
    const factor=perspective?sx/z:sx
    pts[j]=(a*m[0]+b*m[4]+c*m[8]+m[12])*factor+w/2
    pts[j+1]=h/2-(a*m[1]+b*m[5]+c*m[9]+m[13])*factor
    pts[j+2]=z>camera.near?1/z:-1
    continue
   }
   const a=xyz[j]+ox,b=xyz[j+1]+oy,c=xyz[j+2]+oz
   pts[j]=(a*mat[0]+b*mat[4]+c*mat[8])*sx+w/2
   pts[j+1]=h/2-(a*mat[1]+b*mat[5]+c*mat[9])*sx
   pts[j+2]=(flat?4:0)+a*mat[2]+b*mat[6]+c*mat[10]
  }
  function paint(pts,j,color){
   const x=pts[j],y=pts[j+1],z=pts[j+2],b=pts[j+3],c=pts[j+4],u=pts[j+6],v=pts[j+7]
   let det=(b-x)*(v-y)-(u-x)*(c-y)
   if(Math.abs(det)<1e-6)return
   const minX=Math.max(0,Math.ceil(Math.min(x,b,u))),maxX=Math.min(w-1,Math.max(x,b,u))
   const minY=Math.max(0,Math.ceil(Math.min(y,c,v))),maxY=Math.min(h-1,Math.max(y,c,v))
   const light=local||flat?255:255*(.81+.25*((.45*(w/2-x)+.56*(h/2-y))/sx+.69*z))
   for(let row=minY;row<=maxY;row++)for(let col=minX;col<=maxX;col++){
    const s=((col-x)*(v-y)-(row-y)*(u-x))/det,t=((row-y)*(b-x)-(col-x)*(c-y))/det
    if(s<-.0001||t<-.0001||s+t>1.0001)continue
    const k=row*w+col,d=z+s*(pts[j+5]-z)+t*(pts[j+8]-z)
    if(d<depth[k])continue
    depth[k]=d
    pixels[k*4]=rgb[color]*light;pixels[k*4+1]=rgb[color+1]*light;pixels[k*4+2]=rgb[color+2]*light;pixels[k*4+3]=255
   }
  }
  // A single large terrain face may run from behind the camera to the
  // horizon. Clip crossing edges before projection; throwing out the whole
  // triangle would leave a hole directly beneath the walker.
  function clip(j){
   const points=[],m=transform
   for(let k=j;k<j+9;k+=3){
    const x=xyz[k],y=xyz[k+1],z=xyz[k+2]
    points.push(V(x*m[0]+y*m[4]+z*m[8]+m[12],x*m[1]+y*m[5]+z*m[9]+m[13],-(x*m[2]+y*m[6]+z*m[10]+m[14])))
   }
   const polygon=[]
   for(let k=0;k<3;k++){
    const a=points[k],b=points[(k+1)%3]
    if(a.z>camera.near)polygon.push(a)
    if((a.z>camera.near)!==(b.z>camera.near))polygon.push(a.clone().lerp(b,(camera.near-a.z)/(b.z-a.z)))
   }
   const projected=[]
   for(const p of polygon){
    const factor=perspective?sx/p.z:sx
    projected.push(p.x*factor+w/2,h/2-p.y*factor,1/p.z)
   }
   paint(projected,0,j)
   if(polygon.length===4)paint([...projected.slice(0,3),...projected.slice(6)],0,j)
  }
  for(let j=0;j<count;j+=9){
   if(Math.max(pts[j+2],pts[j+5],pts[j+8])<0)continue
   if(local&&Math.min(pts[j+2],pts[j+5],pts[j+8])<0)clip(j)
   else paint(pts,j,j)
  }
 }
 g.putImageData(frame,0,0)
}
