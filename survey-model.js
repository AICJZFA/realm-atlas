'use strict'

function surveyScene(src,civil){
 const scene=new T.Scene(),hardware=!!src.renderer
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true})
 function mesh(parent,data,shadow=true){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(data.pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(data.colors,3))
  geometry.computeVertexNormals()
  if(!hardware){
   const n=geometry.attributes.normal.array,p=data.rawColors
   for(let k=0;k<n.length;k+=3){
    const m=.71+.33*Math.abs(-.53*n[k]+.46*n[k+1]+.73*n[k+2])
    p[k]*=m;p[k+1]*=m;p[k+2]*=m
   }
   geometry.setAttribute('pigment',new T.Float32BufferAttribute(p,3))
  }
  const obj=new T.Mesh(geometry,material)
  obj.castShadow=shadow;obj.receiveShadow=true
  parent.add(obj)
  return obj
 }
 // Keep the canonical tile positions so changing the tangent chart never
 // re-seeds a forest or moves a house. Materials are shared across patches.
 function project(patch){
  const {terrain,frame,source}=patch,point=V()
  patch.meshes??=[]
  terrain.batches.forEach((data,k)=>{
   if(!data.pos.length)return
   const obj=patch.meshes[k],attr=obj?.geometry.attributes.position
   const pos=attr?.array||new Float32Array(data.pos.length)
   for(let j=0;j<pos.length;j+=3){
    frame.toWorld(data.pos[j],data.pos[j+1],data.pos[j+2]+source.baseZ,point).toArray(pos,j)
   }
   if(!obj){
    patch.meshes[k]=mesh(scene,{...data,pos},k===1)
    data.pos=new Float32Array(data.pos)
    data.colors.length=data.rawColors.length=0
   }else{
    attr.needsUpdate=true
    obj.geometry.computeVertexNormals()
    obj.geometry.computeBoundingSphere()
   }
   if(k&&!terrain.populate&&terrain.obstacles.length)patch.canopy=pos.slice()
  })
  for(const tree of terrain.obstacles){
   tree.hidden=false
   tree.tip=frame.toWorld(tree.x,tree.y,tree.z+tree.height+source.baseZ)
  }
 }
 // The large polygon and its houses persist as the camera moves. Only
 // the nearby undergrowth and trunks have to be rebuilt while walking.
 function animateIndustry(patch,time){
  const data=patch.terrain.moving
  if(!data)return
  const geometry=patch.meshes[patch.terrain.batches.indexOf(data)].geometry
  const attr=geometry.attributes.position,out=attr.array,p=V()
  for(const {kind,origin:o,axis:a,start,end} of data.rigs){
   const phase=o.x*7+o.y*11
   const angle=kind==='mill'?time*.81:kind==='boat'?.039*Math.sin(time*1.4):0
   const c=Math.cos(angle),s=Math.sin(angle)
   const drift=kind==='cart'?.095*Math.sin(time*.71):kind==='sheep'?.012*Math.sin(time*.76+phase):0
   const lift=kind==='boat'?.004*Math.sin(time*1.7):kind==='hoist'?.025*(1+Math.sin(time*.83)):0
   for(let i=start;i<end;i+=3){
    p.fromArray(data.pos,i)
    const d=(p.x-o.x)*a.x+(p.y-o.y)*a.y,z=p.z-o.z
    const offset=d*(c-1)-z*s+drift
    patch.frame.toWorld(p.x+offset*a.x,p.y+offset*a.y,patch.source.baseZ+o.z+d*s+z*c+lift,p).toArray(out,i)
   }
  }
  attr.needsUpdate=true
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
 }
 function releaseDetail(patch){
  if(!patch.detail)return
  scene.remove(patch.detail)
  patch.detail.geometry.dispose()
  patch.detail=null;patch.canopy=null;patch.detailFrame=null
  patch.terrain.obstacles=[]
 }
 function refreshDetail(p){
  if(!map.current.terrain.populate)return
  // Extend the search by about 300 m across a boundary. The neighbor
  // supplies its own trunks before the character reaches the seam.
  for(const patch of map.patches.values()){
   const local=patch.frame.toLocal(p.x,p.y,.065)
   if(!local){releaseDetail(patch);continue}
   if(patch.detailFrame===patch.frame&&patch.detailAt.distanceToSquared(local)<.18**2)continue
   releaseDetail(patch)
   populate(patch,local)
  }
 }
 function populate(patch,local){
  const {terrain,source,frame}=patch
  const {data,trees}=terrain.populate(local.x,local.y)
  const pos=new Float32Array(data.pos.length),v=V()
  for(let j=0;j<pos.length;j+=3)
   frame.toWorld(data.pos[j],data.pos[j+1],data.pos[j+2]+source.baseZ,v).toArray(pos,j)
  patch.detailAt=local;patch.detailFrame=frame
  patch.detail=mesh(scene,{...data,pos})
  terrain.obstacles=trees
  for(const tree of trees)tree.tip=frame.toWorld(tree.x,tree.y,tree.z+tree.height+source.baseZ)
  patch.canopy=trees.length?pos:null
 }
 function drop(patch){
  releaseDetail(patch)
  patch.imports?.removeFromParent()
  for(const obj of patch.meshes){scene.remove(obj);obj.geometry.dispose()}
 }
 const map=travelStream(src.i,civil,{project,drop})
 // The camera can be over one tile while the character is on another.
 function clearView(camera,close){
  const eye=camera.position,at=actor.position
  const dx=eye.x-at.x,dy=eye.y-at.y,dist=dx*dx+dy*dy
  for(const patch of map.patches.values()){
   if(!patch.canopy)continue
   const attr=(patch.detail||patch.meshes[1]).geometry.attributes.position
   for(const tree of patch.terrain.obstacles){
    const q=tree.tip,t=clamp(((q.x-at.x)*dx+(q.y-at.y)*dy)/(dist||1),0,1)
    const hide=close&&q.z>at.z+(eye.z-at.z)*t-.026&&
     Math.hypot(at.x+t*dx-q.x,at.y+t*dy-q.y)<tree.crown*walkScale+.041
    if(!!hide===!!tree.hidden)continue
    tree.hidden=hide
    if(hide)attr.array.fill(0,tree.start,tree.end)
    else attr.array.set(patch.canopy.subarray(tree.start,tree.end),tree.start)
    attr.needsUpdate=true
   }
  }
 }
 const sky=new T.HemisphereLight(0xfff5dc,0xa3b6c8,1.94)
 sky.position.set(0,0,1)
 const sun=new T.DirectionalLight(0xffedcc,2.35)
 const sunlight=V(-2.3,-1.45,3.5)
 sun.castShadow=true
 sun.shadow.mapSize.set(1536,1536)
 Object.assign(sun.shadow.camera,{left:-1.4,right:1.4,bottom:-1.4,top:1.4,near:.14,far:8})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00032;sun.shadow.normalBias=.0035;sun.shadow.radius=2
 scene.add(sky,sun,sun.target)
 const fog=new T.FogExp2(0xf7eed7,.72)
 // Small original expedition figure. Limbs pivot at the shoulders and hips.
 function group(parent,x=0,y=0,z=0){
  const part=new T.Group();parent.add(part);part.position.set(x,y,z);return part
 }
 function model(parent,build){
  const pos=[],colors=[],rawColors=[]
  function triangle(a,b,c,hex,m=1){
   const rgb=new T.Color(hex)
   for(const p of [a,b,c]){
    pos.push(...p);colors.push(rgb.r*m,rgb.g*m,rgb.b*m)
    rawColors.push(Math.sqrt(rgb.r*m),Math.sqrt(rgb.g*m),Math.sqrt(rgb.b*m))
   }
  }
  function shell(x,y,w,d,z,h,col,n=8,taper=.87,tilt=0){
   const point=(j,k,z,dy=0)=>[x+w*k*Math.cos(j*2*pi/n+tilt),y+d*k*Math.sin(j*2*pi/n+tilt)+dy,z]
   for(let j=0;j<n;j++){
    const A=point(j,1,z),B=point(j+1,1,z),C=point(j+1,taper,z+h),D=point(j,taper,z+h)
    triangle(A,B,D,col);triangle(B,C,D,col);triangle(D,C,[x,y,z+h],col)
    triangle(B,A,[x,y,z],col,.76)
   }
  }
  const box=(x,y,w,d,z,h,col)=>shell(x,y,w*.707,d*.707,z,h,col,4,1,pi/4)
  build(shell,box,triangle)
  return mesh(parent,{pos,colors,rawColors})
 }
 const life=realmLife(scene,map,model,hardware)
 const actor=group(scene),body=group(actor),limbs=[]
 actor.scale.setScalar(.083)
 const coat='#267077',dark='#243441',brown='#783f2b',brass='#f4b74e',scarf='#c93d29'
 model(body,(s,box)=>{
  s(0,0,.195,.125,.312,.235,coat,8,.78)
  s(0,0,.16,.133,.511,.155,coat,8,1.15)
  s(0,0,.181,.136,.421,.05,brown)
  s(0,0,.172,.161,.651,.075,scarf,9)
  s(0,.027,.133,.12,.732,.145,'#e7a672')
  for(const x of [-.058,.058])box(x,.143,.019,.012,.797,.031,dark)
  s(0,-.032,.168,.144,.706,.147,dark,10,1.04)
  s(0,0,.184,.163,.847,.118,'#295263',10,.69)
  s(0,0,.129,.112,.964,.037,'#387781',10,.31)
  s(0,.063,.182,.159,.868,.023,'#203a49',10)
  // Leather pack, pocket, brass clasp and bedroll.
  box(0,-.148,.262,.136,.382,.262,'#83472c')
  box(0,-.174,.273,.125,.555,.086,'#be733f')
  box(0,-.231,.168,.038,.409,.104,'#af6036')
  box(0,-.254,.055,.018,.483,.039,brass)
  for(const x of [-.086,.086])box(x,-.238,.025,.019,.53,.118,'#633622')
  box(0,-.172,.354,.096,.642,.076,'#d4b277')
  for(const x of [-.106,.106])box(x,-.172,.041,.108,.639,.086,brown)
 })
 const sword=group(body,.226,.033,.38)
 model(sword,(s,b)=>{
  b(0,0,.044,.046,-.095,.18,brown)
  b(0,0,.21,.045,.07,.04,brass)
  s(0,0,.049,.023,.11,.39,'#c9ebf1',4,.75)
  s(0,0,.037,.018,.5,.12,'#f2f3db',4,0)
 })
 const mail=group(body)
 model(mail,(s,b)=>{
  s(0,0,.198,.145,.442,.21,'#8297a0',10,1.04)
  for(const x of [-.19,.19])s(x,0,.091,.1,.59,.09,'#bec9c6',7,.7)
 })
 const tail=group(body,-.117,-.11,.69)
 model(tail,(_,box,tri)=>{
  tri([0,0,0],[-.103,0,0],[-.09,-.227,-.26],scarf)
  tri([0,0,0],[-.09,-.227,-.26],[.019,-.203,-.226],'#e04b2c')
 })
 for(const sign of [-1,1]){
  const arm=group(body,.183*sign,0,.631),leg=group(actor,.083*sign,0,.366)
  limbs.push({arm,leg,sign})
  model(arm,(s,box)=>{
   s(0,0,.061,.069,-.222,.225,coat,7,1.16)
   s(0,0,.062,.071,-.227,.063,brass)
   s(0,.014,.054,.058,-.299,.088,brown)
  })
  model(leg,(s,box)=>{
   s(0,0,.071,.08,-.235,.237,dark,7,1.075)
   s(0,0,.071,.082,-.346,.159,brown)
   box(0,.022,.137,.197,-.362,.082,'#48352d')
  })
 }
 const raft=group(actor)
 raft.name='raft'
 model(raft,(s,box)=>{
  s(0,0,.494,.754,-.078,.104,'#753d29',8,1.06)
  s(0,0,.488,.732,.023,.013,'#cc8747')
  for(const side of [-1,1])box(.415*side,0,.072,.82,.022,.084,'#754329')
 })
 const shadow=group(actor)
 model(shadow,s=>s(0,0,.24,.16,.008,.003,'#493d2a',10,1))
 // A local weather volume follows the traveller. Lighting uses the nearest
 // lantern or hearth so a large city never allocates a light per building.
 const lamp=new T.PointLight(0xffa04d,0,1.14,1.7)
 scene.add(lamp)
 const rain=model(scene,(_,box,tri)=>{
  for(let i=0;i<350;i++){
   const x=Math.sin(i*38.1)*.74,y=Math.sin(i*16.3)*.74,z=i/350
   tri([x,y,z],[x+.002,y,z],[x+.011,y,z+.057],'#9dc7da')
  }
 })
 const snow=model(scene,(s,box,tri)=>{
  for(let i=0;i<210;i++){
   const x=Math.sin(i*38.1)*.74,y=Math.sin(i*16.3)*.74,z=i/210
   tri([x,y,z],[x+.007,y,z],[x+.003,y,z+.009],'#ffffff')
  }
 })
 const clouds=Array.from({length:5},()=>model(scene,s=>s(0,0,.03,.03,.001,.042,'#bab3a9',6,.52)))
 function atmosphere(p,close){
  const {terrain,frame,source}=map.current,q=frame.toLocal(p.x,p.y)
  const time=life.elapsed,light=life.daylight
  const outdoor=close>.4&&!life.inside&&q&&!terrain.tunnels?.some(t=>Math.abs(q.x-t.x)<.055&&q.y-t.y>t.from&&q.y-t.y<t.to)
  for(const part of [rain,snow]){
   part.visible=!!outdoor&&life.weather===(part===rain?'雨':'雪')
   if(!part.visible)continue
   const pos=part.geometry.attributes.position,n=pos.count/3
   for(let i=0;i<n;i++){
    const z=((i/n+1-(time*(part===rain?1.47:.24))%1)%1)-.19
    pos.setZ(i*3,z);pos.setZ(i*3+1,z);pos.setZ(i*3+2,z+(part===rain?.057:.009))
   }
   pos.needsUpdate=true
   part.position.copy(actor.position)
   part.position.x+=.046*Math.sin(time*1.3)
  }
  lamp.intensity=0
  let nearest=.17,flue
  for(const puff of clouds)puff.visible=false
  if(!outdoor)return
  for(const site of terrain.wild||[])if(site.kind==='camp'&&Math.hypot(q.x-site.x,q.y-site.y+.086)<.22){
   frame.toWorld(site.x,site.y-.086,source.baseZ+terrain.footing(site.x,site.y-.086).z+.022,lamp.position)
   lamp.intensity=1.45+.21*Math.sin(time*13)
   flue=lamp.position.clone()
  }
  for(const h of terrain.town?.plots||[]){
   const d=Math.hypot(h.center.x-q.x,h.center.y-q.y)
   if(d>nearest)continue
   nearest=d
   const l=h.p(h.w-.005,h.b+.007,.017)
   frame.toWorld(l.x,l.y,l.z+source.baseZ,lamp.position)
   lamp.intensity=1.6*(1-light)
   if(h.profile!=='adobe'&&h.industry!=='fort'){
    const chimney=h.p(-h.w*.68,-.01,h.h+.041)
    flue=frame.toWorld(chimney.x,chimney.y,chimney.z+source.baseZ)
   }else flue=null
  }
  if(flue)clouds.forEach((puff,i)=>{
   const t=(time*.38+i*.2)%1
   puff.visible=true
   puff.position.copy(flue).add(V(.16*t+.018*Math.sin(time+i),0,t*.47))
   puff.scale.setScalar(Math.sin(t*pi)*1.1+.12)
  })
 }
 function pose(p,yaw,step,moving,close){
  refreshDetail(p)
  if(hardware){
   modelLibrary.character(actor,"hero",1,moving,performance.now()/1000)
   for(const patch of map.patches.values())modelLibrary.buildings(patch,scene)
  }
  const h=map.at(p.x,p.y)
  raft.visible=!!(h.wet||h.hot)
  shadow.visible=!raft.visible&&!hardware
  actor.position.set(p.x,p.y,h.z+(raft.visible?.004:.0016))
  actor.rotation.z=yaw
  sword.visible=life.hero.r.blade&&!raft.visible
  mail.visible=life.hero.r.armor
  sword.rotation.x=-.7-life.hero.swing*1.05
  sword.rotation.y=.38-life.hero.swing*.95
  sword.position.y=.055+life.hero.swing*.22
  body.position.z=moving?Math.abs(Math.sin(step))*.031:0
  tail.rotation.y=.18+Math.sin(step)*.16
  for(const {arm,leg,sign} of limbs){
   leg.rotation.x=moving?sign*Math.sin(step)*.5:0
   arm.rotation.x=-leg.rotation.x*.74
  }
  atmosphere(p,close)
  animateIndustry(map.current,life.elapsed)
  const light=life.daylight,wet=life.weather!=='晴'
  sky.intensity=(life.inside?1.65:.68+1.26*light)*(wet?.9:1)
  sun.intensity=(life.inside?1.3:2.35*light)*(wet?.62:1)
  sun.color.set(light<.35?'#9bbafa':light<.7?'#ffc481':'#ffedcc')
  sun.target.position.copy(actor.position)
  sun.position.copy(actor.position).add(sunlight)
  for(const patch of map.patches.values()){
   const q=patch.frame.origin
   const near=patch===map.current||Math.hypot(p.x-q.x,p.y-q.y)<1.76*walkScale
   if(patch.meshes[1])patch.meshes[1].castShadow=near
   if(patch.terrain.populate){
    const visible=close<.2||patch===map.current||p.distanceTo(q)<1.4*walkScale*patch.source.scale
    for(const part of patch.meshes)part.visible=visible
   }
  }
  fog.density=(life.inside?0:.11)*close
  scene.fog=close>.005?fog:null
 }
 function dispose(){
  life.dispose()
  scene.traverse(obj=>obj.geometry?.dispose())
  material.dispose();sun.shadow.dispose()
 }
 return {map,life,scene,actor,pose,dispose,clearView,refreshDetail,
  get terrain(){return map.current.terrain},
  get landscape(){return [...map.patches.values()].flatMap(p=>p.meshes)}}
}
