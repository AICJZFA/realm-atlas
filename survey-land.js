'use strict'

// Coordinates in the local scene are in tile radii, with Z up. The coarse
// facets are sampled from the same height fields as the atlas, before adding
// the smaller ridges, vegetation and water detail.
function surveyLand(src,civil){
 const {i,c,edges,unit,h,layout,heights,land,radius,plan,site}=src
 const b=biomeFor(i),t=b.type,N=edges.length
 const block=civil&&plan.blocks.get(i),span=civil&&plan.spans.get(i)
 const built=civil&&rankOf(site)&&!span
 const ports=plan.roads.get(i)
 const seed=hash32(i+1^world.terrainSeed)
 let channel=0
 const random=()=>hash32(seed^Math.imul(++channel,19609))/4294967296
 const stream=!!src.seams,flat=!!layout.hex
 const sides=stream?N:6,step=2*pi/sides
 const ring=Array.from({length:sides},(_,j)=>V(-Math.sin(step*j),Math.cos(step*j)))
 const normals=ring.map((a,j)=>a.clone().lerp(ring[(j+1)%sides],.5).divideScalar(Math.cos(step/2)**2))
 const extent=(x,y)=>normals.reduce((d,v)=>Math.max(d,x*v.x+y*v.y),0)
 const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
 function noise(x,y,k){
  x=x*k+4;y=y*k+2
  const X=Math.floor(x),Y=Math.floor(y),u=smooth(x-X),v=smooth(y-Y)
  const n=(a,d)=>hash32(seed^Math.imul(a,73856093)^Math.imul(d,19349663))/2147483648-1
  return ((1-u)*n(X,Y)+u*n(X+1,Y))*(1-v)+((1-u)*n(X,Y+1)+u*n(X+1,Y+1))*v
 }
 // Bin triangles once. The walker, the ground mesh and every prop query
 // the same barycentric surface. A second layer records roofs and walls.
 function field(rate=16){
  const bins=new Map(),bin=n=>Math.floor(n*rate)
  function put(a,b,c,color){
   const u=b.x-a.x,v=b.y-a.y,x=c.x-a.x,y=c.y-a.y,det=u*y-v*x
   if(Math.abs(det)<1e-10)return
   const f={a,b,c,color,u,v,x,y,det}
   for(let j=bin(Math.min(a.x,b.x,c.x));j<=bin(Math.max(a.x,b.x,c.x));j++)
    for(let k=bin(Math.min(a.y,b.y,c.y));k<=bin(Math.max(a.y,b.y,c.y));k++){
     const id=j*128+k
     if(!bins.has(id))bins.set(id,[])
     bins.get(id).push(f)
    }
  }
  function sample(x,y){
   let high=-Infinity,color
   for(const f of bins.get(bin(x)*128+bin(y))||[]){
    const dx=x-f.a.x,dy=y-f.a.y
    const u=(dx*f.y-dy*f.x)/f.det,v=(dy*f.u-dx*f.v)/f.det
    if(u<-.00002||v<-.00002||u+v>1.00002)continue
    const z=f.a.z*(1-u-v)+f.b.z*u+f.c.z*v
    if(z>high){high=z;color=f.color}
   }
   return color?{z:high,color}:null
  }
  return {put,sample}
 }
 const wide=src.scale>1
 const coarse=field(),floor=field(wide?1:16),roads=field(wide?2:16),roofs=field(wide?2:16)
 const raw=flat?layout.hex:c.corners,up=flat?V(0,0,1):c.axis
 const project=p=>{
  if(flat)return V(p.x/src.s,p.y/src.s,(p.z-h)/unit)
  const z=p.dot(up)
  return V(p.dot(c.east)/z/src.s,p.dot(c.north)/z/src.s,(p.length()-h)/unit)
 }
 const outline=raw.map(project)
 const point=(j,r,z)=>src.raised(raw[j],z).lerp(up.clone().multiplyScalar(z),1-r)
 const surface=(a,d,e,color)=>coarse.put(project(a),project(d),project(e),color)
 const noBorder=()=>false
 if(t===MOUNTAIN)mountainMesh(i,heights,point,radius,unit,surface,noBorder,flat)
 else if(isHot(t)||t===SAND)landscapeMesh(i,land,layout,radius,unit,surface,noBorder,stream?16:26)
 else if(sections[t])sculpt(t,i,edges,point,h,unit,radius,surface,noBorder,edges.map(n=>world.tiles[n]?.[0]??-1),false,heights,b)
 const hasRelief=!!sections[t]||t===MOUNTAIN||t===SAND
 const coast=edges.map(n=>world.tiles[n]?.[0]??-1)
 const shoreColor=(channelColors[b.key]||sections[t]?.slice(6))?.[1]
 const shallows='#56c5cb'
 const wet=color=>t===SEA||color===shallows||isWater(t)&&(color===b.color||color===shoreColor)||
  t===MOUNTAIN&&(color==='#7bdbe2'||color==='#4bbedd')
 const fire=color=>isHot(t)&&['#ffca42','#ff8a21','#f5571b','#ff6b1b'].includes(color)
 // The continuous chart uses the planet's real polygon, including at poles.
 function base(x,y){
  const d=extent(x,y)
  const u=(Math.atan2(-x,y)/(pi*2)+1)%1*sides,j=Math.floor(u)%sides
  const a=ring[j],m=ring[(j+1)%sides]
  const k=d>1e-7?clamp(((x/d-a.x)*(m.x-a.x)+(y/d-a.y)*(m.y-a.y))/a.distanceToSquared(m),0,1):0
  const coord=(j+k)*N/sides,l=Math.floor(coord)%N,w=coord%1
  const other=coast[l],fade=smooth((1-d)*6)
  let color=b.color,z=0
  if(hasRelief){
   const e=outline[l],f=outline[(l+1)%N]
   const p=coarse.sample((e.x*(1-w)+f.x*w)*d*.9998,(e.y*(1-w)+f.y*w)*d*.9998)
   if(p){z=p.z;color=p.color}
  }else if(d>.84+.04*noise(x,y,6)&&t!==SEA)color=bank(t,other)||b.color
  const rough=noise(x,y,5)*.6+noise(x,y,13)*.25+noise(x,y,28)*.15
  if(wet(color)){
   z=z*(stream?groundScale:.62)+.0025*Math.sin(y*67+noise(x,y,8)*2)+.001*rough
  }else if(fire(color))z=z*.54+.007*rough
  else if(hasRelief){
   const scale=stream&&(t===MOUNTAIN||isWater(t))?groundScale:t===MOUNTAIN?.48:t===SAND?.8:isHot(t)?.54:.62
   const relief=t===MOUNTAIN?.119:t===SAND?.013:isHot(t)?.065:t===PIT?.06:.023
   z=scale*z+relief*rough*fade*(stream?.26:1)
  }else{
   z=(noise(x,y,2.6)*.067+rough*.051)*(stream?.32:1)*(.46+.54*fade)
   if(isWater(other)&&d>.74)z-=.031*smooth((d-.74)*4)
  }
  if(built&&!block&&!wide)z*=smooth((d-.68)*5)
  return {z:clamp(z,-1.45,1.8),color}
 }
 function habitatAt(x,y){
  if(wide){x/=src.scale;y/=src.scale}
  const d=clamp(extent(x,y),0,1)
  const j=Math.floor((Math.atan2(-x,y)/(pi*2)+1)%1*sides)%sides
  const a=ring[j],m=ring[(j+1)%sides]
  const u=d?clamp(((x/d-a.x)*(m.x-a.x)+(y/d-a.y)*(m.y-a.y))/a.distanceToSquared(m),0,1):0
  return src.environment(j,u,d)
 }
 function climateAt(x,y,z,anchor){
  const env=anchor?habitatAt(x+anchor.x,y+anchor.y):habitatAt(x,y),r=.016
  const h=(x,y)=>floor.sample(x,y)?.z??z
  const dx=(h(x+r,y)-h(x-r,y))/(2*r),dy=(h(x,y+r)-h(x,y-r))/(2*r)
  const slope=Math.hypot(dx,dy)
  // Use the local north vector (polygon sector zero is not necessarily north).
  const north=dy*raw[0].dot(c.north)/c.size+
    dx*(raw[0].dot(c.north)*Math.cos(step)-raw[1].dot(c.north))/(c.size*Math.sin(step))
  return {...localClimate(src,env,z,slope,Math.sign(c.axis.y)*north/(1+slope)),cover:env.cover}
 }
 const batches=[],palette=new Map()
 function batch(keep=true){
  const pos=[],colors=[],rawColors=[]
  function emit(a,b,c,hex,m=1){
   if(!palette.has(hex))palette.set(hex,new T.Color(hex))
   const col=palette.get(hex)
   for(const v of [a,b,c]){
    pos.push(v.x,v.y,v.z)
    colors.push(col.r*m,col.g*m,col.b*m)
    rawColors.push(Math.sqrt(col.r*m),Math.sqrt(col.g*m),Math.sqrt(col.b*m))
   }
  }
  function quad(a,b,c,d,hex,m=1){emit(a,b,c,hex,m);emit(a,c,d,hex,m)}
  const data={pos,colors,rawColors,emit,quad}
  if(keep)batches.push(data)
  return data
 }
 const ground=batch(),props=batch()
 const along=(j,u,r)=>ring[j].clone().lerp(ring[(j+1)%sides],u).multiplyScalar(r)
 let low=Infinity,high=-Infinity
 const limits=z=>{low=Math.min(low,z);high=Math.max(high,z)}
 if(wide)return expanseLand({src,civil,b,t,site,built,block,span,ports,along,extent,ring,base,noise,smooth,wet,fire,
  floor,roads,roofs,ground,props,batches,batch,climateAt,habitatAt,random})
 // Civic meshes use the same shared gates, road ports and angles, with a
 // regular local frame. Extra height on steep transitions is compressed.
 const accent=world.countries[world.tiles[i][1]]?.color||'#367b9a'
 const streetZ=src.streetZ??h,scale=stream?buildingScale:.77
 const paving=new Set(['#c8b393','#beac88','#ffdf9d','#a57951','#e7c794','#956e4e','#f7d69f'])
 const townFace=(a,b,c,color,m=1)=>{
  if(color==='#937d60')return
  const local=v=>V(v.x/unit,v.y/unit,(v.z-streetZ)/unit*scale)
  const [A,B,C]=[a,b,c].map(local)
  props.emit(A,B,C,color,m)
  if(paving.has(color)||span&&(color==='#dda66b'||color==='#c2874e'))roads.put(A,B,C,color)
  else roofs.put(A,B,C,color)
 }
 let joints=edges.slice(),district=block
 if(N!==sides){
  joints.push(-1)
  if(block)district={...block,edges:joints,corners:[...block.corners,{level:(block.corners[0].level+block.corners[4].level)/2,turret:true}],
   outside:[...block.outside,true],quay:[...block.quay,false]}
 }
 const loop=ring.map(v=>v.clone().multiplyScalar(unit))
 const axis=V(0,0,1),horizontal={axis,east:V(1),north:V(0,1),corners:loop,size:unit}
 const frame=cityFrame(horizontal,{hex:loop,size:unit},(v,z)=>v.clone().setZ(z),townFace)
 const town=stream&&built&&habitable(t)?borough({props,roads,roofs,site,block,joints,along,ports,streetZ,unit,random}):null
 if(town){}else if(block)cityBlock(frame,district,site,ports,accent,false)
 else if(span)riverBridge(frame,joints,span,streetZ-unit*.12)
 else if(civil&&plan.landings.has(i))bridgeLanding(frame,joints,ports,streetZ+unit*.077)
 else if(built){
  const local=v=>V(v.x*.93,v.y*.93,v.z*.69+.012)
  structure(site.model,accent,(a,b,c,col,m)=>{
   const [A,B,C]=[a,b,c].map(local)
   props.emit(A,B,C,col,m)
   if(Math.max(A.z,B.z,C.z)<.046)roads.put(A,B,C,col)
   else roofs.put(A,B,C,col)
  })
  // Join the approaches along the edge of the settlement, outside its
  // occupied plots. Leave a narrower path as it crosses the village green.
  if(stream&&ports?.size>1){
   for(let k=0;k<sides;k++){
    const [a,b,c,d]=[along(k,0,.64),along(k,1,.64),along(k,1,.745),along(k,0,.745)]
    for(const p of [a,b,c,d])p.z=.017
    props.quad(a,b,c,d,'#d8ba83')
    roads.put(a,b,c,'road');roads.put(a,c,d,'road')
   }
  }
  for(const [n,port] of ports||[]){
   const j=joints.indexOf(n)
   if(j<0)continue
   const road=(r,d,z)=>along(j,.5+d*port.width/r,r).setZ(z)
   const z=(port.surface-streetZ)/unit*scale
   const [A,B,C,D]=[road(.67,-1,.018),road(.67,1,.018),road(1,1,z),road(1,-1,z)]
   props.quad(A,B,C,D,'#f3d79c');roads.put(A,B,C,'road');roads.put(A,C,D,'road')
  }
 }
 // A lone city gate ends in a trail on the neighboring unoccupied tile.
 // Ease the approach down to its natural terrain rather than ending in air.
 if(stream&&civil&&!built)for(const [n,port] of ports||[]){
  if(port.freight&&!span){
   const edge=joints.indexOf(n)
   const level=(port.surface-streetZ)/unit*scale
   const verge=(r,s)=>{
    const v=along(edge,.5,1),p=v.clone().multiplyScalar(r)
    const d=along(edge,.5+s*port.width,1).sub(v)
    p.addScaledVector(d,.44+.56*r)
    const h=base(p.x,p.y).z+.006
    return p.setZ(h+(level-h)*smooth((r-.64)/.36))
   }
   for(let k=0;k<32;k++){
    const a=verge(k/32,-1),b=verge(k/32,1),c=verge((k+1)/32,1),d=verge((k+1)/32,-1)
    props.quad(a,b,c,d,'#c3a06b');roads.put(a,b,c,'road');roads.put(a,c,d,'road')
   }
   continue
  }
  if(port.trail!==i)continue
  const j=joints.indexOf(n),z=(port.surface-streetZ)/unit*scale
  const trail=(r,side)=>{
   const p=along(j,.5+port.width*side*(r-.46)/.54,r)
   return p.setZ(z+(base(p.x,p.y).z+.005-z)*smooth((1-r)/.52))
  }
  for(let k=0;k<10;k++){
   const r=1-.05*k,a=trail(r,-1),b=trail(r,1),c=trail(r-.05,1),d=trail(r-.05,-1)
   props.quad(a,b,c,d,'#d8ba83')
   roads.put(a,b,c,'road');roads.put(a,c,d,'road')
  }
 }
 const rim=[],resolution=stream?32:42
 function vertex(x,y,j,u,d){
  let {z,color}=base(x,y)
  if(town){
   z=town.z-.001
   color=block?'#92895d':b.color
  }else if(block){
   const paved=roads.sample(x,y)
   z=(paved?.z??(block.level-streetZ)/unit*scale)-.027
   color='#ab9977'
  }
  if(stream){
   const road=roads.sample(x,y)
   // Shared edge samples are evaluated at identical fractions on both
   // sides, with a graded band into each interior. No retaining skirts.
   const start=town?.routes[j]?.frontage?.95:town?.78:block?.8:isWater(t)?.48:isHot(t)||t===PIT?.5:t===MOUNTAIN?.26:.08
   const mix=smooth((d-start)/(1-start))
   const edgeZ=src.seams[j](u)-src.baseZ
   z+=mix*(edgeZ-z)
   if(!built&&!road&&!isWater(t)&&!isWater(coast[j])&&!isHot(t)&&!isHot(coast[j])&&t!==PIT&&coast[j]!==PIT){
    const grade=clamp((radius(edges[j])-h)*groundScale/unit/2,-.68,.68)
    z-=grade*(1-d)*smooth((d-.46)/.54)*Math.sin(pi*u)
   }
   if(!built&&!road&&!isWater(t)&&!isHot(t)&&d>.69&&coast[j]===SEA){
    const depth=(1-d)-(.075+.053*noise(x,y,5)+.03*noise(x,y,10))*Math.sin(u*pi)
    if(depth<.001){color=shallows;z+=(-src.baseZ-z)*smooth((1-d)*24)}
    else if(depth<.078)color=t===SNOW?'#bbdce3':'#edd391'
   }
   // Carry the approach grade under both curbs, tapering into the terrain.
   // Leave bridge spans open beneath the deck and preserve the shared seam.
   const route=town?.routes[j]
   if(route?.port&&d<1-1e-7){
    const apothem=Math.cos(step/2),start=.67/apothem
    const t=clamp((d-start)/(1-start),0,1)
    const deck=town.z+.003+((route.port.surface-streetZ)/unit*scale-town.z-.003)*t
    const offset=Math.abs(u-.5)*d-route.port.width
    const weight=smooth((d-start+.06)/.06)*smooth((.11-offset)/.07)
    z+=(deck-.002-z)*weight
   }
   if(road&&d<1-1e-7){
    if(town||ports?.get(edges[j])?.trail===i)z=road.z-.002
    else z=Math.min(z,road.z-(span?.018:.008))
   }
  }
  if(stream&&!built&&!roads.sample(x,y)&&t===MOUNTAIN&&!wet(color)&&!b.manual){
   const {frost}=localClimate(src,src.environment(j,u,d),z)
   const cold=frost+.055*noise(x,y,8)
   color=cold>1?'#ebf4fa':cold>.86?'#918b80':cold>.69?'#93975d':z<.2?'#719656':'#897f73'
  }
  if(stream&&!built&&!b.manual&&!wet(color)&&color!=='#edd391'&&(t===PLAIN||t===FOREST)){
   const env=src.environment(j,u,d),zone=localClimate(src,env,z)
   const variation=noise(x,y,4)*.11+noise(x,y,11)*.04
   if(zone.temperature+variation*10<-5)color='#e1ebec'
   else if(zone.temperature+variation*10<2)color='#a0aa85'
   else if(zone.moisture+variation<-.41)color='#c3af67'
   else if(env.cover+variation>.44)color=zone.pine>.65?'#52785a':'#6c9753'
   else if(env.cover+variation>.17)color='#87a951'
   else color=zone.moisture>.24?'#8db359':'#a9bb65'
  }
  limits(z)
  return {p:V(x,y,z),color}
 }
 function facet(a,b,c){
  const color=a.color===c.color||a.color===b.color?a.color:b.color
  const m=.97+.14*noise(a.p.x,a.p.y,4)+.095*(random()-.5)
  floor.put(a.p,b.p,c.p,color)
  ground.emit(a.p,b.p,c.p,color,m)
 }
 for(let j=0;j<sides;j++){
  let prev=[]
  for(let k=0;k<=resolution;k++){
   const line=[]
   for(let n=0;n<=k;n++){
    const v=along(j,k?n/k:0,k/resolution)
    const p=vertex(v.x,v.y,j,k?n/k:0,k/resolution);line.push(p)
    if(n)facet(prev[n-1],line[n-1],p)
    if(n&&n<k)facet(prev[n-1],p,prev[n])
    if(!stream&&k===resolution&&n<k)rim.push(p)
   }
   prev=line
  }
 }
 const bottom=low-.14
 const cut=t===SEA?'#174365':t===SNOW?'#779cae':isHot(t)?'#392f37':t===SAND?'#a86c3f':'#695445'
 for(let k=0;k<rim.length;k++){
  const a=rim[k],b=rim[(k+1)%rim.length]
  const strip=(v,d)=>v.p.clone().setZ(Math.max(bottom+.008,v.p.z-d))
  const bottomOf=v=>v.p.clone().setZ(bottom)
  const A=strip(a,.029),B=strip(b,.029),C=strip(a,.065+.013*noise(A.x,A.y,5)),D=strip(b,.065+.013*noise(B.x,B.y,5))
  ground.quad(a.p,b.p,B,A,a.color,.69)
  ground.quad(A,B,D,C,cut,1.55)
  ground.quad(C,D,bottomOf(b),bottomOf(a),cut,.94)
 }
 function footing(x,y){
  const g=floor.sample(x,y)||{z:0,color:b.color},road=roads.sample(x,y)
  if(road&&road.z>=g.z-.025)return {z:road.z,color:road.color,road:true}
  return {...g,wet:wet(g.color),hot:fire(g.color)}
 }
 const obstacles=[]
 const context={town,stream,src,climateAt,habitatAt,props,footing,floor,roofs,obstacles,extent,b,noise,random,wet,fire,block,built,span,roads,along,limits,ports,joints,site}
 if(!town)surveyObjects(context)
 return {...context,batches,low,high,bottom,ring}
}

// All detail is seeded by the tile. Trees in the overview become stands
// of their respective species, with a clear path through the understory.
function surveyObjects(ctx){
 const {props,footing,obstacles,extent,b,noise,random,block,built,span,along,limits,ports,joints}=ctx
 const t=b.type,r=random
 function solid(x,y,z,w,h,col,n=5,taper=.43){
  if(ctx.stream&&!block){w*=.38;h*=.38}
  const rot=r()*pi
  const at=(j,d,z)=>V(x+w*d*Math.cos(rot+j*2*pi/n),y+w*d*Math.sin(rot+j*2*pi/n),z)
  for(let j=0;j<n;j++){
   const a=at(j,1,z),c=at(j+1,1,z),e=at(j,taper,z+h),f=at(j+1,taper,z+h)
   props.quad(a,c,f,e,col,.84+r()*.18)
   if(taper)props.emit(e,f,V(x,y,z+h*1.07),col,1.16)
  }
 }
 function tuft(x,y,z,s,col){
  for(let k=0;k<4;k++){
   const a=k*1.57+r()*.62,u=Math.cos(a),v=Math.sin(a)
   props.emit(V(x-v*s*.13,y+u*s*.13,z-.005),V(x+v*s*.13,y-u*s*.13,z-.005),
    V(x+u*s*.4,y+v*s*.4,z+s*(.54+.49*r())),col,.86+.31*r())
  }
 }
 const stand=t===FOREST?forestStand(b):[]
 function tree(x,y,kind,vigor){
  const z=footing(x,y).z
  const size=(ctx.stream?.052:.156)*vigor*(.61+r()*.87),width=size*(.65+.35*r())
  const tree={x,y,z,kind,r:width*.108+(ctx.stream?.002:.009),crown:width*.42,height:size*1.2,start:props.pos.length}
  obstacles.push(tree)
  const local=([a,d,e])=>V(x+a,y+d,z+e)
  details({...b,type:FOREST},(a,d,e,col,m)=>props.emit(local(a),local(d),local(e),col,m),
   [{x:0,y:0,height:size,width,kind}])
  tree.end=props.pos.length
  limits(z+size)
 }
 const grassland=[FOREST,PLAIN].includes(t)
 const river=t===RIVER||t===LAKE||t===MARSH
 const path=(x,y)=>Math.abs(x+.105*Math.sin(4*y+.57)+.06*noise(x,y,3))
 if(block){
  const deck=footing(0,0).z
  // Close-up masonry follows the same octagonal tower and the nearest
  // street-facing sides. Recessed windows and gates leave the avenue clear.
  if(ctx.site.model==='city'){
   const step=pi/4
   const doors=new Set()
   for(const [n] of ports||[]){
    const v=along(joints.indexOf(n),.5,1)
    doors.add(Math.floor((Math.atan2(v.y,v.x)+2*pi)/step)%8)
   }
   for(let k=0;k<8;k++){
    const a=(k+.5)*step,u=Math.cos(a),v=Math.sin(a)
    const p=(x,z,w=.002)=>{
     const d=.208*Math.cos(step/2)+w
     return V(u*d-v*x,v*d+u*x,deck+z)
    }
    const face=(l,h,r,top,col,w)=>props.quad(p(l,h,w),p(r,h,w),p(r,top,w),p(l,top,w),col)
    const arch=(x,z,w,h,col,d)=>{
     face(x-w,z,x+w,z+h,col,d)
     for(let i=0;i<8;i++){
      const at=j=>p(x+w*Math.cos(j*pi/8),z+h+w*Math.sin(j*pi/8),d)
      props.emit(p(x,z+h,d),at(i),at(i+1),col)
     }
    }
    for(const z of [.106,.19]){
     face(-.08,z,.08,z+.009,'#9c805b',.004)
     face(-.08,z+.009,.08,z+.012,'#f1dcb2',.005)
     for(const x of [-.042,0,.042]){
      arch(x,z+.024,.014,.025,'#735943',.003)
      arch(x,z+.025,.010,.024,'#325069',.004)
      face(x-.001,z+.024,x+.001,z+.058,'#e4c790',.005)
     }
    }
    face(-.079,0,.079,.015,'#9c805b')
    if(doors.has(k)){
     arch(0,0,.049,.056,'#f8e3b7',.004)
     arch(0,0,.041,.056,'#4e4236',.005)
     arch(0,0,.034,.054,'#884d31',.006)
     face(-.001,0,.001,.088,'#372d25',.007)
     for(const z of [.014,.053])face(-.034,z,.034,z+.004,'#412e23',.007)
     for(const x of [-.058,.058]){
      face(x-.011,.034,x+.011,.087,'#325675',.006)
      face(x-.011,.07,x+.011,.074,'#eaba61',.007)
     }
    }else for(const x of [-.036,.036])arch(x,.037,.015,.033,'#38576b',.003)
   }
  }
  // Porticoes face the actual street entrances rather than compass points.
  if(['capital','fort'].includes(ctx.site.model))for(const [n] of ports||[]){
   const dir=along(joints.indexOf(n),.5,1).normalize(),side=V(-dir.y,dir.x)
   const p=(u,d,z)=>dir.clone().multiplyScalar(d).addScaledVector(side,u).setZ(deck+z)
   const panel=(x,y,d,z,h,color)=>props.quad(p(x,d,z),p(y,d,z),p(y,d,z+h),p(x,d,z+h),color)
   const lintel=(w,d,z,h,color)=>{
    panel(-w,w,d,z,h,color)
    for(const e of [-w,w])props.quad(p(e,d,z),p(e,d,z+h),p(e,.205,z+h),p(e,.205,z),color,.79)
    props.quad(p(-w,d,z+h),p(w,d,z+h),p(w,.205,z+h),p(-w,.205,z+h),color)
   }
   lintel(.084,.268,0,.176,'#b59b79')
   lintel(.091,.282,.173,.019,'#efd7a1')
   panel(-.052,.052,.269,.001,.126,'#382723')
   for(let j=-3;j<3;j++)panel(j*.016,j*.016+.014,.271,.005,.112,'#75432c')
   for(const z of [.031,.099])panel(-.048,.048,.272,z,.008,'#322f2d')
   for(const sign of [-1,1]){
    const a=p(sign*.069,.27,0)
    solid(a.x,a.y,deck,.015,.17,'#e6d0a4',7,.83)
    solid(a.x,a.y,deck+.154,.02,.021,'#f0d39d',7,.92)
    const x=sign*.106
    panel(x-.023,x+.023,.259,.108,.115,'#294c73')
    panel(x-.023,x+.023,.26,.126,.008,'#e2b24d')
    props.emit(p(x-.023,.259,.108),p(x+.023,.259,.108),p(x,.259,.08),'#294c73')
   }
   props.emit(p(-.052,.27,.127),p(.052,.27,.127),p(0,.27,.156),'#513224')
  }
  // Street lamps and masonry footings follow the radial avenues, leaving
  // the carriageway and gates free for the player.
  for(const [id] of ports||[]){
   const j=joints.indexOf(id)
   for(const u of [.309,.691]){
    const {x,y}=along(j,u,.69),z=footing(x,y).z
    solid(x,y,z-.029,.018,.05,'#968471')
    solid(x,y,z+.018,.006,.117,'#4d4d43')
    solid(x,y,z+.132,.016,.03,'#ffce76',6,.95)
    solid(x,y,z+.161,.023,.019,'#385064',6,0)
   }
  }
  return
 }
 const bridgeFrom=span&&along(joints.indexOf(span.from),.5,1)
 const bridgeTo=span&&along(joints.indexOf(span.to),.5,1)
 const bridge=span&&new T.Line3(bridgeFrom,bridgeTo)
 const clear=(x,y)=>built&&extent(x,y)<.81||span&&bridge.closestPointToPoint(V(x,y),true,V()).distanceTo(V(x,y))<.19
 const taken=[]
 for(let k=0;k<(ctx.stream?1100:540);k++){
  const x=r()*1.72-.86,y=r()*2-1
  if(extent(x,y)>(ctx.stream?.982:.921)||clear(x,y)||(!ctx.stream&&path(x,y)<.085)||built)continue
  const g=footing(x,y),v=noise(x,y,5)
  if(g.road)continue
  let kind='',size=.94
  if(ctx.stream&&(grassland||river||t===MOUNTAIN)){
   if(g.wet||g.hot||g.color==='#edd391'||b.key==='redrock'||b.key==='tundra')continue
   const env=ctx.climateAt(x,y,g.z)
   const locked=t===FOREST&&b.manual
   const cluster=noise(x,y,3.6)*.36+v*.23
   const chance=locked?.81:env.cover*env.forest*clamp(.86+.42*env.moisture+cluster,.07,1.35)
   if(r()>chance)continue
   if(locked&&b.key!=='mixed')kind=b.key
   else if(b.key==='mangrove'||b.key==='savanna')kind=b.key
   else if(r()<(locked?b.blend:env.pine))kind=env.temperature<4?'cedar':'pine'
   else kind=env.temperature>22&&env.moisture>.15?'rainforest':v>.34?'birch':'oak'
   size=env.vigor*(1+cluster*.44)*(locked?1:.45+.67*env.forest)
  }else if(t===FOREST){
   const tree=stand.reduce((a,p)=>Math.hypot(x-p.x,y-p.y)<Math.hypot(x-a.x,y-a.y)?p:a)
   const distance=Math.hypot(x-tree.x,y-tree.y)
   if(distance>.24+.5*b.density+v*.21&&r()>.13)continue
   kind=tree.kind;size=.85*tree.height+.22
  }else if(t===PLAIN&&v>.37&&r()<.35&&b.key!=='tundra'){
   kind=b.key==='savanna'?'savanna':b.key==='prairie'?'birch':'oak';size=.72
  }else if(river&&!g.wet&&r()<(t===MARSH?.61:.27)&&v>-.21&&g.color!=='#e0d086'){
   kind=b.key==='mangrove'?'mangrove':b.cold>.6?'pine':'oak';size=.74
  }else if(t===MOUNTAIN&&g.z<.27&&r()<.45&&b.key!=='redrock'){kind='pine';size=.5}
  if(!kind)continue
  const gap=size*(ctx.stream?.054:.114-.036*b.density)
  if(taken.some(p=>Math.hypot(x-p.x,y-p.y)<gap))continue
  tree(x,y,kind,size);taken.push({x,y})
 }
 const count=built?320:grassland||river?2160:810
 for(let k=0;k<count;k++){
  const x=1.72*r()-.86,y=r()*2-1
  if(extent(x,y)>.987||clear(x,y))continue
  const p=footing(x,y),v=noise(x,y,8),q=r()
  if(p.road)continue
  const z=p.z
  if(ctx.stream&&!p.wet&&(grassland||t===MOUNTAIN)&&!b.manual){
   const env=localClimate(ctx.src,ctx.habitatAt(x,y),z)
   if(env.frost>.94){
    if(q<.11)solid(x,y,z-.008,.01+.018*r(),.009+.014*r(),env.frost>1?'#dae5e9':'#8a8880')
    continue
   }
   if(env.moisture<-.42&&q>.27)continue
  }
  if(p.wet){
   if(t===MARSH&&v>.18&&q<.72){
    if(b.key==='lily')solid(x,y,z-.003,.011+.014*r(),.008,'#769340',7,.95)
    else tuft(x,y,z,.041+.054*q,'#b4b052')
   }else if((b.key==='polar'||b.key==='glacierLake')&&q<.052){
    solid(x,y,z-.015,.025+r()*.067,.023+r()*.024,'#d9f2f6',6,.83)
   }else if(t===SEA&&b.key==='reef'&&q<.037)solid(x,y,z-.016,.02,.024,'#dbb68e')
   else if(q<.207){
    const w=.009+r()*.044
    props.emit(V(x-w,y,z+.002),V(x+w,y,z+.004),V(x+.008,y+.004,z+.005),q<.034?'#f2ffff':'#82d3e4')
   }
   continue
  }
  if(p.hot){
   if(v>.29&&q<.36)solid(x,y,z-.008,.023*r()+.004,.026,'#5d4540')
   else if(q<.136)solid(x,y,z,.007,.01+r()*.014,'#ffd868')
   continue
  }
  if(grassland||river){
   if(path(x,y)<.06&&grassland)continue
   if(q<.055)solid(x,y,z-.008,.008+.019*r(),.011+.028*r(),v>0?'#8b8672':'#9da394')
   else if(q<.095&&b.key!=='tundra'){
    tuft(x,y,z,.025,'#619131')
    solid(x,y,z+.014,.005,.009,q<.074?'#ffe676':'#fff1cf',5,.93)
   }else if(v>-.48){
    const color=b.key==='prairie'||b.key==='savanna'||t===MARSH?'#d4be5a':v>.28?'#92bd43':q<.5?'#537f35':'#7ea83a'
    tuft(x,y,z,(ctx.stream?.28:1)*(.008+q*.027),color)
   }
  }else if(t===SAND){
   if(q<.05||b.key==='gravel'&&q<.23)solid(x,y,z-.014,.022*r()+.009,.014+.026*r(),'#b07644')
   else if(q<.07)tuft(x,y,z,.041,'#98854b')
  }else if(t===SNOW){
   if(q<.095&&b.key==='serac')solid(x,y,z-.014,.025+.027*r(),.064+.144*r(),'#c2e5ed',5,.16)
   else if(q<.064)solid(x,y,z-.01,.025*r()+.012,.02+.045*r(),b.key==='moraine'?'#848c93':'#ecf8ff')
  }else if(q<.32){
   const col=t===PIT?'#94594a':isHot(t)?'#4d4044':p.color
   solid(x,y,z-.038,.009+.031*r(),.04+.046*q,col,5,.33)
  }
 }
}
