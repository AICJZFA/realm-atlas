'use strict'

function surveyScene(src,civil){
 const scene=new T.Scene(),hardware=!!src.renderer
 const leaves=hardware?understory():null
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true})
 // World-space grain keeps surfaces detailed at walking distance without texture assets.
 if(hardware)material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vLand;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vLand=(modelMatrix*vec4(position,1.)).xyz;')
  shader.fragmentShader=`varying vec3 vLand;
  float fieldHash(vec2 p){
   vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
   a+=dot(a,a.yzx+19.19);
   return fract((a.x+a.y)*a.z);
  }
  float fieldNoise(vec2 p){
   vec2 q=floor(p),u=fract(p);
   u=u*u*(3.-2.*u);
   return mix(mix(fieldHash(q),fieldHash(q+vec2(1,0)),u.x),
    mix(fieldHash(q+vec2(0,1)),fieldHash(q+1.),u.x),u.y);
  }
  `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 uvLand=vLand.xy+vLand.z*vec2(.53,.94);
   float fade=1.-smoothstep(1.6,6.,distance(cameraPosition,vLand));
   float grain=fieldNoise(uvLand*6.)*.54+fieldNoise(uvLand*31.)*.30+fieldNoise(uvLand*190.)*.16;
   diffuseColor.rgb*=1.+fade*(grain-.55)*.76;
   if(diffuseColor.g>diffuseColor.r*1.05 && diffuseColor.g>diffuseColor.b*1.38){
    float growth=fieldNoise(uvLand*14.)*.54+fieldNoise(uvLand*67.)*.3+fieldNoise(uvLand*243.)*.16;
    diffuseColor.rgb*=mix(vec3(.52,.60,.63),vec3(1.46,1.29,1.15),smoothstep(.23,.77,growth));
   }
   vec3 slope=abs(normalize(cross(dFdx(vLand),dFdy(vLand))));
   if(slope.z<.33 && diffuseColor.r>diffuseColor.g*1.5 && diffuseColor.g>diffuseColor.b*1.25){
    float grainWood=fieldNoise(vec2(185.*(vLand.x+vLand.y),7.*vLand.z));
    diffuseColor.rgb*=1.+fade*(grainWood-.54)*.84;
   }
   if(slope.z>.95 && diffuseColor.r>diffuseColor.g*1.48 && diffuseColor.g>diffuseColor.b*1.25){
    vec2 p=uvLand*vec2(38.,65.);
    p.x+=mod(floor(p.y),2.)*.5;
    vec2 edge=abs(fract(p)-.5);
    float edgeD=max(edge.x,edge.y);
    float seam=smoothstep(.405,.5,edgeD);
    diffuseColor.rgb*=1.-fade*(seam*.19+.12*fieldHash(floor(p)))* (1.-smoothstep(.12,.42,fwidth(p.y)));
   }
  `)
 }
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
  patch.leafMesh?.geometry.dispose()
  patch.leafSource=patch.leafMesh=null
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
  leaves?.build(patch,data,trees)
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
    if(tree.cardEnd){
     const pos=patch.leafMesh.geometry.attributes.position
     if(hide)pos.array.fill(0,tree.cardStart,tree.cardEnd)
     else pos.array.set(patch.leafSource.subarray(tree.cardStart,tree.cardEnd),tree.cardStart)
     pos.needsUpdate=true
    }
    if(hide)attr.array.fill(0,tree.start,tree.end)
    else attr.array.set(patch.canopy.subarray(tree.start,tree.end),tree.start)
    attr.needsUpdate=true
   }
  }
 }
 const horizon=hardware?daySky(scene):null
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
 const coat='#225474',dark='#2a2937',brown='#623c2d',brass='#f0bc63',scarf='#983a35'
 model(body,(s,b)=>{
  s(0,0,.132,.089,.366,.19,coat,10,.75)
  s(0,0,.098,.078,.54,.201,coat,10,1.32)
  s(0,0,.13,.095,.715,.068,coat,10,.51)
  s(0,0,.11,.091,.515,.043,brown)
  b(0,.09,.061,.015,.52,.035,brass)
  b(-.119,.007,.058,.093,.458,.076,brown)
  b(-.119,.01,.062,.099,.505,.027,'#ad6e38')
  s(0,0,.056,.058,.743,.09,'#bd7e58')
  s(0,.012,.071,.078,.806,.122,'#efb77e',10,1.08)
  s(0,.018,.047,.063,.789,.035,'#dc9b6c',8,1.43)
  for(const side of [-1,1]){
   b(.031*side,.086,.014,.007,.856,.012,dark)
   s(.072*side,.014,.012,.017,.839,.034,'#d5986d')
  }
  s(0,-.018,.085,.083,.855,.093,'#352732',11)
  s(0,-.011,.085,.086,.943,.051,'#463032',11,.55)
  for(let i=0;i<19;i++){
   const a=i*2.4,back=Math.sin(a)
   const z=.847+.047*back+.018*Math.cos(4*a)
   s(.07*Math.cos(a),.074*back,.026,.026,z,.955-z,i%3?'#38282b':'#553731',5,1.42)
  }
  s(0,0,.093,.098,.754,.046,scarf,12,.91)
  s(0,0,.097,.099,.756,.009,brass,12)
  for(const side of [-1,1])b(.092*side,.073,.044,.021,.721,.031,brass)
 })
 // Layered cloak with a brass hem, ridges and a split at the centre.
 const cloak=group(body,0,-.05,.76)
 model(cloak,(_,box,tri)=>{
  function fold(i,t){
   const f=(i-9)/9
   return [f*(.133+.069*t),-.052-.074*t+.088*f*f+.022*Math.sin(i*2.12)*(.25+t),-t*(.441+.034*Math.sin(i*.84)-.04*Math.abs(f))]
  }
  for(let i=0;i<18;i++){
   const c=['#19415c','#235773','#286482','#184059'][i%4]
   for(const [a,b,col] of [[0,.08,'#153950'],[.08,.94,c],[.94,.963,brass],[.963,1,c]]){
    tri(fold(i,a),fold(i+1,a),fold(i,b),col)
    tri(fold(i+1,a),fold(i+1,b),fold(i,b),col)
   }
  }
  const diamond=(x,z)=>[x,-.123-.15*Math.abs(z),z]
  for(const side of [-1,1]){
   tri(diamond(0,-.054),diamond(side*.042,-.133),diamond(0,-.196),brass)
   tri(diamond(0,-.087),diamond(side*.022,-.135),diamond(0,-.165),coat)
  }
 })
 // Both views use the same forged blade and grip profile, in hero-height units.
 function weapon(parent){
  const blade=group(parent)
  model(blade,(s,b,tri)=>{
   s(0,0,.024,.024,-.135,.22,'#3d2421')
   for(let i=0;i<6;i++)s(0,0,.026,.026,-.11+i*.031,.008,'#a66737')
   s(0,0,.041,.041,-.16,.048,brass,6,.75)
   b(0,0,.25,.052,.074,.036,'#cb8739')
   for(const k of [-1,1]){
    b(k*.126,0,.036,.063,.064,.06,brass)
    const a=[k*.047,0,.105],c=[k*.032,0,.54],tip=[0,0,.667]
    for(const side of [-1,1]){
     const u=[0,side*.019,.105],v=[0,side*.016,.54]
     const col=k===side?'#ebf8fc':'#7fabc6'
     tri(a,c,u,col);tri(u,c,v,col);tri(c,v,tip,col)
     tri([0,side*.02,.136],[k*.009,side*.018,.179],[0,side*.019,.39],'#3f6979')
    }
   }
   s(0,0,.057,.041,.06,.083,'#ffd06c',6,.5)
   b(0,-.04,.039,.018,.073,.042,'#10a6a6')
  })
  return blade
 }
 const viewRig=group(scene),wrist=group(viewRig),held=weapon(wrist)
 const turn=new T.Quaternion().setFromAxisAngle(V(1,0,0),-pi/2)
 model(wrist,(s,b)=>{
  b(0,-.023,.137,.133,-.072,.142,'#593422')
  for(let i=0;i<4;i++)b(-.037,-.082,.09,.044,-.069+.032*i,.029,'#996040')
  b(-.066,-.043,.047,.112,-.003,.049,'#bf8050')
 })
 const sleeve=group(viewRig)
 const axisZ=V(0,0,1),armLine=V()
 model(sleeve,s=>{
  s(0,0,.126,.111,-.59,.34,coat,9,.86)
  s(0,0,.11,.103,-.29,.255,'#693e2a',8,.76)
  for(const z of [-.29,-.12,-.06])s(0,0,z<-.2?.117:.094,.098,z,.026,brass,8)
 })
 const castOrb=group(viewRig)
 model(castOrb,s=>s(0,0,.077,.077,0,.125,'#93faff',7,.46))
 viewRig.traverse(o=>{o.castShadow=false;o.receiveShadow=false})
 function hands(camera,enabled,step,moving){
  horizon?.update(camera,life.daylight,life.elapsed,life.weather)
  viewRig.visible=enabled&&!raft.visible
  if(!viewRig.visible)return
  const hero=life.hero,hit=hero.recoil,attack=hero.swing,guard=Number(hero.defending)
  viewRig.position.copy(camera.position)
  viewRig.quaternion.copy(camera.quaternion).multiply(turn)
  const size=Math.tan(camera.fov*pi/360)
  viewRig.scale.set(.016*size,.016,.016*size)
  const sway=moving?.031*Math.sin(step):.006*Math.sin(life.elapsed*2)
  const side=Math.min(.60,camera.aspect*.68)
  wrist.position.set(side*(1-attack*1.65-guard*.32)+sway,1+attack*.24,-.70+attack*.36+guard*.41+hit*.12+sway)
  wrist.rotation.set(-.56-attack*.61+guard*.48,-.32+attack*1.45-guard*.85+hit*.31,.13*attack)
  sleeve.position.copy(wrist.position)
  armLine.set(side+.17,.46,-1.32).sub(wrist.position)
  sleeve.scale.z=armLine.length()/.59
  sleeve.quaternion.setFromUnitVectors(axisZ,armLine.normalize().negate())
  held.visible=hero.r.blade
  castOrb.visible=hero.cast>0
  castOrb.position.set(-.22*(1-hero.cast),1+hero.cast*1.4,-.36+hero.cast*.32)
 }
 const sword=weapon(body)
 const mail=group(body)
 model(mail,(s,b)=>{
  s(0,0,.113,.086,.561,.173,'#8297a0',10,1.14)
  for(const x of [-.19,.19])s(x*.75,0,.061,.07,.688,.079,'#bec9c6',7,.7)
 })
 const tail=group(body,-.064,-.068,.771)
 model(tail,(_,box,tri)=>{
  tri([0,0,0],[-.103,0,0],[-.09,-.227,-.26],scarf)
  tri([0,0,0],[-.09,-.227,-.26],[.019,-.203,-.226],'#e04b2c')
 })
 for(const sign of [-1,1]){
  const arm=group(body,.139*sign,0,.728),leg=group(actor,.059*sign,0,.459)
  const knee=group(leg,0,0,-.229)
  limbs.push({arm,leg,knee,sign})
  if(sign===1){arm.add(sword);sword.position.set(.014,.04,-.381)}
  model(arm,(s,box)=>{
   s(0,0,.038,.044,-.205,.219,coat,8,1.23)
   s(0,.01,.038,.041,-.345,.15,brown,8,1.2)
   s(0,.01,.043,.044,-.33,.02,brass)
   s(0,.022,.034,.037,-.413,.076,'#44292a')
  })
  model(leg,(s,box)=>{
   s(0,0,.047,.052,-.24,.25,dark,8,1.17)
  })
  model(knee,(s,box)=>{
   s(0,0,.04,.043,-.208,.218,brown,8,1.25)
   s(0,0,.054,.054,-.065,.03,'#a76636')
   box(0,.023,.081,.131,-.23,.052,'#48352d')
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
 const vapour=material.clone()
 vapour.transparent=true;vapour.opacity=.18;vapour.depthWrite=false
 const clouds=Array.from({length:8},()=>model(scene,s=>s(0,0,.012,.012,.001,.015,'#b4a790',6,.52)))
 for(const puff of clouds){puff.material=vapour;puff.castShadow=false}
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
   frame.toWorld(site.x,site.y-.086,source.baseZ+terrain.footing(site.x,site.y-.086).z+.009,lamp.position)
   lamp.intensity=.22+.04*Math.sin(time*13)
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
  const {swing,cast,recoil,defending,dodging}=life.hero
  const guard=Number(defending),stride=moving?Math.sin(step):0
  sword.rotation.set(-1.04-.6*swing,.39-guard*1.3,.2)
  body.position.z=Math.abs(stride)*.028-(dodging?.094:0)
  body.rotation.set((moving?-.08:0)+.21*recoil-(dodging?.38:0),stride*.04,-stride*.1+swing*.62)
  cloak.rotation.x=-.09-(moving?.23:.024)+Math.sin(life.elapsed*2.7)*.024+stride*.072
  cloak.rotation.y=stride*.11
  tail.rotation.y=.18+stride*.16
  tail.rotation.x=moving?-.34-.15*Math.sin(step):0
  for(const {arm,leg,knee,sign} of limbs){
   leg.rotation.x=sign*stride*.54+(dodging?.35:0)
   knee.rotation.x=moving?-.65*Math.max(0,-sign*Math.cos(step)):0
   arm.rotation.x=-leg.rotation.x*.65+(sign>0?.39+1.13*swing+.65*guard:cast*1.45)
   arm.rotation.y=sign>0?swing+.5*guard:0
  }
  if(leaves)leaves.time.value=life.elapsed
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
  fog.color.set(light<.4?'#526786':light<.69?'#e3b992':'#d7e4dc')
  fog.density=(life.inside?0:wet?.22:.135)*close
  scene.fog=close>.005?fog:null
 }
 function dispose(){
  leaves?.dispose()
  horizon?.material.dispose()
  life.dispose()
  scene.traverse(obj=>obj.geometry?.dispose())
  material.dispose();vapour.dispose();sun.shadow.dispose()
 }
 return {map,life,scene,actor,pose,hands,dispose,clearView,refreshDetail,
  get terrain(){return map.current.terrain},
  get landscape(){return [...map.patches.values()].flatMap(p=>p.meshes)}}
}

function daySky(scene){
 const uniforms={basis:{value:new T.Matrix4()},day:{value:1},clock:{value:0},rainy:{value:0}}
 const material=new T.ShaderMaterial({
  depthWrite:false,uniforms,
  vertexShader:`uniform mat4 basis;
   varying vec3 ray;
   void main(){
    ray=(basis*vec4(position.xy,1.,1.)).xyz;
    gl_Position=vec4(position.xy,1.,1.);
   }`,
  fragmentShader:`varying vec3 ray;
   uniform float day,clock,rainy;
   float h(vec2 p){
    vec3 u=fract(p.xyx*vec3(.1099,.1287,.0871));
    u+=dot(u,u.yzx+33.33);
    return fract((u.x+u.y)*u.z);
   }
   float n(vec2 p){
    vec2 q=floor(p),a=fract(p);a=a*a*(3.-2.*a);
    return mix(mix(h(q),h(q+vec2(1,0)),a.x),mix(h(q+vec2(0,1)),h(q+1.),a.x),a.y);
   }
   float fb(vec2 p){
    float amp=.53,res=0.;
    for(int i=0;i<5;i++){
     res+=amp*n(p);
     p=mat2(1.65,1.26,-1.26,1.65)*p+3.47;
     amp*=.51;
    }
    return res;
   }
   void main(){
    vec3 d=normalize(ray);
    float z=max(d.z,0.);
    vec2 p=d.xy*1.23/(z+.11)+vec2(clock*.006,0.);
    float f=fb(p);
    float cloud=smoothstep(.49-rainy*.2,.64,f)*smoothstep(.0,.11,z);
    vec3 air=mix(vec3(.89,.93,.95),vec3(.20,.51,.83),smoothstep(0.,.48,z));
    vec3 vapor=mix(vec3(.66,.75,.85),vec3(1.,.99,.94),smoothstep(.48,.7,f+1.8*(f-fb(p+.041))));
    vec3 sky=mix(air,vapor,cloud);
    sky=mix(sky,vec3(.57,.63,.69),rainy*.55);
    sky=mix(vec3(.08,.13,.24)+.12*cloud,sky,smoothstep(.17,.87,day));
    sky+=vec3(.44,.19,.055)*(1.-smoothstep(.0,.25,z))*max(0.,1.-abs(day-.48)*3.4);
    gl_FragColor=vec4(sky,1.);
   }`
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material)
 mesh.frustumCulled=false;mesh.renderOrder=900
 scene.add(mesh)
 return {material,update(camera,day,time,weather){
  camera.updateMatrixWorld()
  uniforms.basis.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
  uniforms.day.value=day;uniforms.clock.value=time;uniforms.rainy.value=weather==='晴'?0:1
 }}
}

// A small procedural foliage atlas. Grass blades and leaf silhouettes are
// drawn once. The crossed planes stand in 3D and receive the scene lighting.
function understory(){
 const atlas=document.createElement('canvas')
 atlas.width=512;atlas.height=256
 const ctx=atlas.getContext('2d')
 let seed=78439
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const tone=n=>'rgb('+[n,n,n].join(',')+')'
 const grad=ctx.createLinearGradient(0,40,0,256)
 grad.addColorStop(0,'white');grad.addColorStop(1,'#777')
 for(let i=0;i<175;i++){
  const x=42+random()*172,w=1+random()*4
  const dx=(x-128)*.48+random()*49-24
  const y=253-random()*18,tip=Math.max(5,y-(55+random()*188)*(1-Math.abs(x-128)/200))
  ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(x-w,256)
  ctx.quadraticCurveTo(x,y-79,x+dx,tip)
  ctx.quadraticCurveTo(x+w,y-68,x+w,256);ctx.fill()
 }
 for(let i=0;i<445;i++){
  const a=random()*pi*2,r=Math.sqrt(random())*110
  ctx.fillStyle=tone(138+Math.floor(random()*117))
  ctx.beginPath();ctx.ellipse(384+r*Math.cos(a),128+r*Math.sin(a),4+random()*10,3+random()*4,a+random(),0,pi*2);ctx.fill()
 }
 const map=new T.CanvasTexture(atlas)
 const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true,alphaTest:.39})
 const time={value:0}
 mat.onBeforeCompile=shader=>{
  shader.uniforms.breeze=time
  // Keep backlit blades translucent in appearance on either side.
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
   '#include <normal_fragment_begin>\n normal=normalize(mat3(viewMatrix)*vec3(0.,0.,1.));')
  shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    transformed.x+=uv.y*uv.y*(uv.x>.5?.004:.0016)*sin(breeze*1.9+position.x*5.+position.y*2.);
  `)
 }
 function build(patch,data,trees){
  const xyz=[],uv=[],colors=[],indices=[],normals=[]
  const {frame,source}=patch
  const colorCache=new Map()
  function card(p,a,w,h,color,leaf){
   if(!colorCache.has(color))colorCache.set(color,new T.Color(color))
   const c=colorCache.get(color),i=xyz.length/3,x=w*Math.cos(a),y=w*Math.sin(a)
   for(const [k,z] of [[-1,0],[1,0],[1,1],[-1,1]]){
    xyz.push(p.x+x*k,p.y+y*k,p.z+h*z)
    const m=z?1.14:.57
    colors.push(c.r*m,c.g*m,c.b*m)
    uv.push((leaf?.5:0)+(k>0?.493:.007),z)
    normals.push(0,0,1)
   }
   indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(const {x,y,z,w,a,c} of data.clumps||[]){
   const p=frame.toWorld(x,y,source.baseZ+z)
   for(let j=0;j<3;j++)card(p,a+j*pi/3,w*1.31,w*.87,c,false)
   if(Math.sin(a*7)>.04){
    p.x+=Math.cos(a)*w*1.5;p.y+=Math.sin(a)*w*1.5
    card(p,a+.7,w,w*.63,c,false);card(p,a+2.2,w,w*.67,c,false)
   }
  }
  for(const tree of trees){
   if(!tree.sprays)continue
   tree.cardStart=xyz.length
   for(const leaf of tree.sprays){
    const {x,y,z}=leaf.point
    const p=frame.toWorld(x,y,source.baseZ+z)
    p.z-=leaf.r*.46
    card(p,leaf.a,leaf.r*.61,leaf.r,leaf.color,true)
    card(p,leaf.a+pi/2,leaf.r*.61,leaf.r,leaf.color,true)
   }
   tree.cardEnd=xyz.length
  }
  if(!xyz.length)return
  const geo=new T.BufferGeometry()
  for(const [name,array,size] of [['position',xyz,3],['uv',uv,2],['color',colors,3],['normal',normals,3]])geo.setAttribute(name,new T.Float32BufferAttribute(array,size))
  geo.setIndex(indices)
  const mesh=new T.Mesh(geo,mat)
  mesh.receiveShadow=true
  patch.detail.add(mesh)
  patch.leafMesh=mesh
  patch.leafSource=trees.length?geo.attributes.position.array.slice():null
 }
 return {build,time,dispose(){map.dispose();mat.dispose()}}
}
