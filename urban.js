'use strict'

// A district is a collection of original cells. Only the visible joins are
// derived here. All roads use a common cross-section at the shared edge.
function planCities(layout,sites,radius,unit,water,centres){
 const blocks=new Map(),roads=new Map(),spans=new Map(),landings=new Set()
 const owner=i=>world.tiles[i]?.[1],type=i=>world.tiles[i]?.[0]
 const edges=i=>terrainEdges(i,layout)
 const settled=i=>rankOf(sites.get(i))>0&&type(i)!==RIVER&&type(i)!==SEA
 const visible=i=>!layout.hex||layout[i].shown
 const urban=new Set(),land=[]
 for(const [id,p] of sites){
  if(!visible(id)||!settled(id))continue
  land.push(id)
  if(['capital','city','fort','town','market','village'].includes(p.model)&&!isWater(type(id)))urban.add(id)
 }
 for(const first of urban){
  const ids=[first]
  urban.delete(first)
  for(const i of ids)for(const n of edges(i)){
   if(owner(i)===owner(n)&&urban.has(n)&&
     (sites.get(i).model==='village')===(sites.get(n).model==='village')&&urban.delete(n))ids.push(n)
  }
  if(!ids.some(i=>rankOf(sites.get(i))>=4)&&ids.length<2)continue
  const group={village:sites.get(first).model==='village',ids,bridges:new Set(),gates:0,walls:0,royal:ids.some(i=>sites.get(i).model==='capital')}
  // Resolve the district centre before any walkable tiles stream in.
  const members=new Set(ids)
  const degree=i=>edges(i).filter(n=>members.has(n)).length
  const score=i=>rankOf(sites.get(i))*10+degree(i)
  group.center=ids.reduce((a,b)=>score(a)>score(b)||score(a)===score(b)&&a<b?a:b)
  for(const i of ids)blocks.set(i,{i,group,edges:edges(i)})
 }
 // Grade the streets locally. Three blocks meeting at a corner use exactly
 // the same height there, even on the twelve pentagons of the globe.
 for(const b of blocks.values()){
  const near=b.edges.filter(n=>blocks.get(n)?.group===b.group)
  const avg=near.reduce((m,n)=>m+radius(n),radius(b.i))/(near.length+1)
  const through=b.edges.length===6&&near.length===2&&Math.abs(b.edges.indexOf(near[0])-b.edges.indexOf(near[1]))===3
  if(b.group.ids.length>1){
   const linear=b.group.village?near.length<3:rankOf(sites.get(b.i))<5&&(near.length===1||through)
   b.layout=linear?'ribbon':'grid'
   b.primary=near.includes(b.group.center)?b.group.center:Math.min(...near)
  }
  b.level=radius(b.i)*.4+avg*.6+unit*.09
  b.outside=b.edges.map(n=>!near.includes(n))
 }
 for(const b of blocks.values()){
  const N=b.edges.length
  b.corners=b.edges.map((n,j)=>{
   const prev=b.edges[(j+N-1)%N]
   const ids=[b.i,n,prev].filter(k=>blocks.get(k)?.group===b.group)
   const primary=Math.min(...ids)===b.i
   return {level:ids.reduce((sum,k)=>sum+blocks.get(k).level,0)/ids.length,
    turret:ids.length<3&&primary,garden:ids.length===3&&primary}
  })
 }
 function port(i,n,join){
  if(!roads.has(i))roads.set(i,new Map())
  roads.get(i).set(n,join)
 }
 const crossSection=(level,width)=>({level,width,surface:level+unit*.022})
 const at=i=>blocks.get(i)?.level??radius(i)+unit*.045
 const threshold=(i,n)=>{
  const b=blocks.get(i)
  if(!b)return at(i)
  const j=b.edges.indexOf(n)
  return (b.corners[j].level+b.corners[(j+1)%b.edges.length].level)/2
 }
 for(const i of land)for(const n of edges(i)){
  if(n<=i||!settled(n)||owner(i)!==owner(n))continue
  const a=sites.get(i),b=sites.get(n)
  const inside=blocks.has(i)&&blocks.get(i).group===blocks.get(n)?.group
  if(!inside&&!a.links.includes(n)&&a.auto&&b.auto&&Math.max(rankOf(a),rankOf(b))<3)continue
  const level=inside?threshold(i,n):Math.max(threshold(i,n),threshold(n,i))
  const join=crossSection(level,inside?.119:.108)
  port(i,n,join);port(n,i,join)
 }

 // Follow opposite banks through up to three water cells. Prefer occupied
 // banks and the shortest alignment. A river cell carries at most one deck.
 const choices=[],vacant=new Set(world.vacant||[])
 for(const a of land){
  if(isWater(type(a)))continue
  for(const start of edges(a)){
   if(type(start)!==RIVER)continue
   let path=[],last=a,i=start
   while(path.length<3&&type(i)===RIVER&&(owner(i)===owner(a)||owner(i)===-1)){
    path.push(i)
    const e=edges(i),j=e.indexOf(last),N=e.length
    if(j<0)break
    for(let turn=2;turn<=N-2;turn++){
     const z=e[(j+turn)%N],bend=Math.abs(turn-N/2)
     if(z<0||owner(a)!==owner(z)||isWater(type(z))||path.includes(z))continue
     const built=settled(z)
     if(!built&&(!blocks.has(a)||!habitable(type(z))||vacant.has(z)||path.length>1))continue
     if(edges(a).includes(z)||(!built&&Math.abs(radius(z)-at(a))>unit*1.55))continue
     // In a bend the two approaches must be separated by a channel.
     if(bend>.5&&(!isWater(type(e[(j+1)%N]))&&turn===2||
        !isWater(type(e[(j+N-1)%N]))&&turn===N-2))continue
     const score=(built?100:0)-path.length*8-bend*2.5-Math.abs(at(a)-at(z))/unit+
      (rankOf(sites.get(a))+rankOf(sites.get(z)))*.22
     const origin=centres?.get(a),target=centres?.get(z)
     const demand=origin&&target?2*Math.sqrt(origin.mass*target.mass)-4*origin.axis.distanceTo(target.axis)/unit:0
     choices.push({a,z,built,path:[...path],score:score+demand})
    }
    if(N!==6)break
    last=i;i=e[(j+3)%N]
   }
  }
 }
 choices.sort((a,b)=>b.score-a.score||a.a-b.a||a.z-b.z)
 const pairs=new Set(),channels=new Map()
 for(const {a,z,path,built} of choices){
  const pair=Math.min(a,z)+'-'+Math.max(a,z)
  if(pairs.has(pair)||path.some(i=>spans.has(i)))continue
  if(!built&&(blocks.get(a).group.bridges.size||landings.has(z)))continue
  pairs.add(pair)
  if(!built)landings.add(z)
  const route=[a,...path,z],width=.13
  const bed=i=>Math.max(radius(i),water[i]?.level??radius(i))
  const joints=route.slice(1).map((n,j)=>{
   const i=route[j]
   const height=k=>type(k)===RIVER?bed(k)+unit*.085:threshold(k,k===a?n:i)
   return crossSection(Math.max(height(i),height(n)),width)
  })
  port(a,path[0],joints[0]);port(z,path.at(-1),joints.at(-1))
  if(blocks.has(a)&&blocks.has(z)&&blocks.get(a).group.village===blocks.get(z).group.village){
   // Both banks belong to one city. Leave the watercourse open, with
   // quays instead of two more walls along the middle of the city.
   let left=blocks.get(a).group,right=blocks.get(z).group
   if(left!==right){
    if(left.ids.length<right.ids.length)[left,right]=[right,left]
    for(const id of right.ids){left.ids.push(id);blocks.get(id).group=left}
    for(const bridge of right.bridges)left.bridges.add(bridge)
    left.royal||=right.royal
   }
   for(const id of path)channels.set(id,a)
  }
  for(const k of [a,z])blocks.get(k)?.group.bridges.add(path[0])
  for(let j=0;j<path.length;j++){
   spans.set(path[j],{a,z,from:route[j],to:route[j+2],first:joints[j],last:joints[j+1]})
  }
 }
 for(const b of blocks.values()){
  b.quay=b.edges.map(n=>blocks.get(channels.get(n))?.group===b.group)
  for(let j=0;j<b.edges.length;j++){
   const prev=(j+b.edges.length-1)%b.edges.length
   if(!b.outside[j]||b.quay[j]){
    if(!b.outside[prev]||b.quay[prev])b.corners[j].turret=false
    continue
   }
   if(b.group.village)continue
   b.group.walls++
   if(roads.get(b.i)?.has(b.edges[j]))b.group.gates++
  }
 }
 return {blocks,roads,spans,landings}
}

// All points stay in the owning module's coordinate space. At a seam we
// interpolate the actual pair of shared polygon vertices, including on a globe.
function cityFrame(c,layout,raised,emit){
 const up=flat?V(0,0,1):c.axis,east=flat?V(1,0,0):c.east,north=flat?V(0,1,0):c.north
 const s=flat?layout.size:c.size
 const ring=flat?layout.hex:c.corners,N=ring.length
 const mix=(a,b,t)=>a.clone().lerp(b,t)
 const lift=(v,z)=>v.clone().addScaledVector(up,z*s)
 const offset=(v,x,y,z)=>lift(v,z).addScaledVector(east,x*s).addScaledVector(north,y*s)
 const edge=(j,t,z)=>mix(raised(ring[j],z),raised(ring[(j+1)%N],z),t)
 function panel(a,b,d,e,color,m=1){
  emit(a,b,d,color,m);emit(a,d,e,color,m)
 }
 function column(base,r,z,h,color,top=color,n=6,taper=1){
  const p=(j,k,alt)=>offset(base,k*r*Math.cos(2*pi*j/n),k*r*Math.sin(2*pi*j/n),alt)
  const center=lift(base,z+h)
  for(let j=0;j<n;j++){
   const m=.83-.18*Math.cos(2*pi*(j+.5)/n)
   const a=p(j,1,z),b=p(j+1,1,z)
   if(taper===0){emit(a,b,center,color,m+.08);continue}
   const u=p(j,taper,z+h),v=p(j+1,taper,z+h)
   panel(a,b,v,u,color,m);emit(center,u,v,top,1.04)
  }
 }
 return {s,up,east,north,N,emit,mix,lift,offset,edge,panel,column}
}

function cityBlock(f,block,site,ports,accent,selected){
 const {s,up,east,north,N,emit,mix,lift,offset,edge,panel,column}=f
 const {i,level,corners,edges,outside,group}=block
 const center=up.clone().multiplyScalar(level)
 const stone='#cdc0a0',pale='#f5e4bc',slate='#554e45',roof='#395c70'
 const streets='#ffdf9d',kerb='#a57951'
 const vertex=j=>edge(j,0,corners[j].level)
 // Tangent building plots, sloping shoulders and a continuous paved plaza.
 const plots=corners.map((_,j)=>{
  const d=edge(j,0,level).sub(center)
  return center.clone().addScaledVector(d.addScaledVector(up,-d.dot(up)),.724)
 })
 const surface=(j,t)=>mix(plots[j],plots[(j+1)%N],t)
 const district=site.model,royal=district==='capital'
 const plaza=royal?.52:.474
 function turret(p,r,h,cap){
  column(p,r,-.085,h+.085,'#d6c9a9')
  column(p,r*1.13,h-.032,.049,slate)
  column(p,r*1.24,h+.014,r*1.44,cap,cap,6,0)
 }
 function wall(a,b,gate){
  const length=a.distanceTo(b)/s
  const inward=up.clone().cross(b.clone().sub(a)).normalize()
  const along=(t,d,z)=>lift(mix(a,b,t).addScaledVector(inward,s*d),z)
  // Blocks of masonry follow the slope. The wide central arch remains
  // open at ground level so that the street runs through both gate towers.
  function beam(x,y,w,z,h,color){
   const A=along(x,-w,z),B=along(y,-w,z),C=along(y,w,z),D=along(x,w,z)
   const [E,F,G,H]=[A,B,C,D].map(v=>lift(v,h))
   panel(A,B,F,E,color,.8);panel(C,D,H,G,color,.93)
   panel(A,E,H,D,color,.61);panel(B,C,G,F,color,.68)
   panel(E,F,G,H,pale)
  }
  if(gate){
   beam(0,1,.064,.245,.086,stone)
   for(const tower of [a,b])turret(tower,.083,.361,accent)
   panel(along(.39,-.067,.315),along(.61,-.067,.315),along(.6,-.067,.238),along(.4,-.067,.238),accent)
   return
  }
  beam(0,1,.05,-.054,.276,stone)
  beam(0,1,.067,.175,.062,'#afa180')
  const count=Math.max(2,Math.round(length*7))
  for(let k=0;k<count;k++){
   beam(k/count,(k+.52)/count,.057,.236,.065,stone)
  }
 }
 for(let j=0;j<N;j++){
  const k=(j+1)%N,n=edges[j],a=vertex(j),b=vertex(k)
  const port=ports?.get(n)
  const shade=.93+.045*Math.cos(j*2*pi/N)
  const lot=t=>surface(j,t)
  const radial=(t,r,z)=>lift(mix(center,lot(t),r),z)
  const avenue=selected?'#ffe366':streets
  emit(center,plots[j],plots[k],'#c8b393',shade)
  // A ring street around each civic center connects all radial streets.
  for(const [r0,r1,color] of [[plaza-.07,plaza+.17,kerb],[plaza-.044,plaza+.144,avenue]]){
   const z=color===kerb?.009:.013
   panel(radial(0,r0,z),radial(1,r0,z),radial(1,r1,z),radial(0,r1,z),color)
  }
  const h=t=>corners[j].level*(1-t)+corners[k].level*t
  const ground=t=>edge(j,t,h(t))
  if(port){
   const w=port.width
   const rim=t=>edge(j,t,port.level)
   const L=.5-w,R=.5+w
   for(const [x,y] of [[0,L],[R,1]]){
    const left=x===0?a:rim(x),right=y===1?b:rim(y)
    panel(lot(x),lot(y),right,left,'#beac88',shade)
    if(outside[j])panel(left,right,lift(right,-.12),lift(left,-.12),stone,.78)
   }
   for(const [x,y,color] of [[L,L+.025,kerb],[L+.025,R-.025,streets],[R-.025,R,kerb]]){
    const u=radial(x,1,.022),v=radial(y,1,.022)
    panel(radial(x,plaza+.01,.022),radial(y,plaza+.01,.022),v,u,color)
    panel(u,v,edge(j,y,port.surface),edge(j,x,port.surface),color)
   }
   if(outside[j])panel(ground(L),ground(R),rim(R),rim(L),stone,.78)
  }else panel(plots[j],plots[k],b,a,'#beac88',shade)
  if(outside[j]){
   const bottom=flat?-.13:.935
   panel(a,b,edge(j,1,bottom),edge(j,0,bottom),'#937d60',shade*.86)
   if(block.quay[j]){
    // Keep the central crossing clear. Short coping stones cap the bank.
    const cap=(t,z)=>lift(mix(a,b,t),z)
    for(const [x,y] of port?[[0,.29],[.71,1]]:[[0,1]]){
     panel(cap(x,0),cap(y,0),cap(y,.07),cap(x,.07),stone)
     panel(cap(x,.07),cap(y,.07),lift(lot(y),.011),lift(lot(x),.011),'#d7c198')
    }
   }else if(port&&!group.village){
    const p=edge(j,.294,port.level),q=edge(j,.706,port.level)
    wall(a,p,false);wall(p,q,true);wall(q,b,false)
    emit(a,p,ground(.294),stone,.77);emit(b,q,ground(.706),stone,.77)
    panel(p,q,ground(.706),ground(.294),stone,.77)
   }else if(!group.village)wall(a,b,false)
  }
  if(!group.village&&corners[j].turret)turret(a,.095,.322,group.royal?roof:accent)
  if(corners[j].garden){
   column(a,.157,-.127,.163,'#89755c','#7ca250',8)
   for(const [dx,dy,h] of [[0,.045,.353],[.08,-.041,.24],[-.067,-.048,.215]]){
    column(offset(a,dx,dy,.029),.07,0,h,h>.3?'#265d4b':'#388052',null,6,0)
   }
  }
  if(outside[j]&&!port){
   const p=lot(.5)
   column(p,.094,-.06,.087,'#887158','#80974b',7)
   column(p,.066,.02,.236,'#27694e',null,6,0)
  }
  // Buildings sit in the wedges between roads, never over a shared edge.
  const home=mix(center,plots[j],.855)
  const x=home.clone().sub(center).normalize(),y=up.clone().cross(x)
  const u=rand(i*419+j*53),market=district==='market'
  if(district==='town'&&j%3===1){
   column(home,.083,0,.33,'#376d48',null,6,0)
   continue
  }
  const house=(dx,dy,z)=>lift(home,z).addScaledVector(x,s*dx).addScaledVector(y,s*dy)
  const H=market?.136:(district==='city'?.235:.12)+u*.124
  const tile=market?(j%2?'#c95434':'#e29d35'):u<.3?'#884638':u<.76?'#bb5537':roof
  const quad=(w,d,z)=>[house(-w,-d,z),house(w,-d,z),house(w,d,z),house(-w,d,z)]
  const base=quad(.093,.118,0),top=quad(.093,.118,H)
  for(let k=0;k<4;k++)panel(base[k],base[(k+1)%4],top[(k+1)%4],top[k],pale,[.89,.66,.77,.95][k])
  const shutter=(side,u,v,b,t,color)=>panel(house(side,u,b),house(side,v,b),house(side,v,t),house(side,u,t),color)
  for(const side of [-.094,.094]){
   shutter(side,-.028,.028,0,.099,slate)
   for(const y of [-.076,.076])shutter(side,y-.017,y+.017,H-.086,H-.037,'#535969')
  }
  const [A,B,C,D]=quad(.119,.143,H),E=house(0,-.099,H+.105),F=house(0,.099,H+.105)
  emit(A,B,E,pale,.82);emit(C,D,F,pale,.74)
  if(market){
   for(let m=0;m<5;m++){
    const color=m%2?pale:tile
    const strip=(a,b,c,d)=>panel(mix(a,b,m/5),mix(a,b,(m+1)/5),mix(c,d,(m+1)/5),mix(c,d,m/5),color)
    strip(B,C,E,F);strip(A,D,E,F)
   }
  }else{
   panel(B,C,F,E,tile,.87);panel(D,A,E,F,tile,1.16)
   if(u>.52)column(house(.056,.065,H),.026,.009,.131,'#736050',slate,4)
  }
 }
 if(royal||district==='fort'){
  if(royal){
   const gold='#e3a138'
   column(center,.261,.004,.325,stone,pale,8)
   column(center,.268,.329,.128,roof,roof,8,.67)
   for(const dx of [-.179,.179])for(const dy of [-.128,.128])turret(offset(center,dx,dy,.03),.081,dy<0?.432:.578,gold)
   turret(center,.149,.825,gold)
   column(center,.155,.655,.033,'#d49d47',pale,8)
   column(center,.165,.695,.023,roof,pale,8)
  }else{
   column(center,.254,0,.49,'#bda989',stone,8)
   column(center,.273,.455,.081,'#8e7965',slate,8)
   for(let j=0;j<8;j++)column(offset(center,.217*Math.cos(j*pi/4),.217*Math.sin(j*pi/4),.535),.059,0,.088,stone,pale,4)
  }
  for(const y of [-1,1]){
   const door=(x,z)=>offset(center,x,y*(royal?.262:.255),z)
   panel(door(-.06,0),door(.06,0),door(.06,.129),door(-.06,.129),slate)
   emit(door(-.06,.128),door(.06,.128),door(0,.184),slate)
   for(const t of [-.105,0,.105]){
    const win=(x,z)=>offset(center,x+t,y*((royal?.262:.255)-Math.abs(t)*.37),z)
    panel(win(-.011,.223),win(.011,.223),win(.011,.289),win(-.011,.289),roof)
   }
  }
  const peak=royal?1.04:.567
  column(center,.014,peak-.058,.294,slate,slate,4)
  const flag=(x,z)=>offset(center,x,0,peak+z)
  panel(flag(0,.23),flag(.24,.19),flag(.19,.083),flag(0,.11),accent,1.2)
 }else if(district==='city'){
  column(center,.208,0,.357,stone,pale,8)
  column(center,.216,.351,.147,roof,roof,8,.42)
  turret(center,.088,.654,accent)
 }else if(district==='market'){
  structure('market',accent,(a,b,c,color,m)=>{
   const place=v=>offset(center,v.x*.345,v.y*.345,v.z*.84+.032)
   emit(place(a),place(b),place(c),color,m)
  },.04)
 }else{
  column(center,.19,0,.07,stone,'#4fadb8',8)
  column(center,.065,.063,.14,pale,accent)
 }
}

// The deck belongs to the river tile for picking. Its ends are the same
// two road cross-sections used on the banks, with reversed winding.
function riverBridge(f,edges,span,bed){
 const {s,up,mix,lift,edge,panel,column}=f
 const {first,last}=span,j=edges.indexOf(span.from),k=edges.indexOf(span.to)
 const p=(t,u,h=0)=>{
  const a=edge(j,.5+u*first.width,first.surface),b=edge(k,.5-u*last.width,last.surface)
  return lift(mix(a,b,t),.145*4*t*(1-t)+h)
 }
 const stone='#beaa88',trim='#f6e0b0',oak='#c2874e'
 for(let idx=0;idx<12;idx++){
  const a=idx/12,b=(idx+1)/12
  const depth=t=>-.077-.28*Math.pow(2*t-1,4)
  panel(p(a,-1),p(a,1),p(b,1),p(b,-1),idx%2?'#dda66b':oak)
  for(const v of [-1,1]){
   const face=(x,y)=>panel(p(a,x,y),p(b,x,y),p(b,v,y),p(a,v,y),trim)
   panel(p(a,v),p(b,v),p(b,v,depth(b)),p(a,v,depth(a)),stone,idx%2?.87:.74)
   panel(p(a,v),p(b,v),p(b,v,.066),p(a,v,.066),'#8f7253')
   panel(p(a,v*.78),p(b,v*.78),p(b,v*.78,.066),p(a,v*.78,.066),stone)
   face(v*.78,.066)
   if(idx%3===0||idx===11){
    const at=p((a+b)/2,v*.907)
    column(at,.032,0,.117,stone,trim,4)
   }
  }
 }
 for(const t of [.128,.872])for(const v of [-.67,.67]){
  const top=p(t,v),depth=Math.max(.24,(top.dot(up)-bed)/s+.16)
  column(top,.063,-depth,depth-.035,stone,stone,6,.81)
 }
}

function bridgeLanding(f,edges,ports,base){
 const {up,mix,lift,edge,panel,column}=f
 const center=up.clone().multiplyScalar(base)
 column(center,.272,-.17,.182,'#907a5c','#e7c794')
 for(const [n,{surface,width}] of ports){
  const j=edges.indexOf(n)
  const foot=t=>mix(center,edge(j,t,base),.34)
  const post=foot(.014)
  column(post,.069,-.09,.405,'#dfcd99','#fcebc9')
  column(post,.093,.315,.136,'#38576e',null,6,0)
  // Tree line beside a clear approach, away from the bridge deck.
  const side=up.clone().cross(edge(j,.5,base).sub(center)).normalize()
  for(const [d,h] of [[-.51,.49],[.43,.32],[.61,.55]]){
   const tree=foot(.5).addScaledVector(side,d*f.s)
   column(tree,.129,-.08,h,'#2e724d',null,6,0)
   column(tree,.091,h*.39,h*.73,'#40894e',null,6,0)
  }
  for(const [a,b,color] of [[-1,-.78,'#956e4e'],[-.78,.78,'#f7d69f'],[.78,1,'#956e4e']]){
   const end=v=>edge(j,.5+v*width,surface)
   const start=v=>lift(mix(center,edge(j,.5+v*width/.22,base),.22),.022)
   panel(start(a),start(b),end(b),end(a),color)
   if(a===-1||b===1){
    const v=a===-1?a:b
    panel(start(v),end(v),edge(j,.5+v*width,base-.15*f.s),lift(start(v),-.14),'#907a5c')
   }
  }
 }
}
