'use strict'

// Only the active travel patch owns these actors. World positions are
// projected afresh when the tangent chart changes at a shared border.
// A resident pair stays in each habitat. One seasonal migrant per source
// moves to a neighbouring summer upland or sheltered winter lowland.
function herdOrigins(id,season,grid,tiles){
 const safe=i=>!isWater(tiles[i][0])&&!isHot(tiles[i][0])&&tiles[i][0]!==PIT
 const range=i=>[i,...grid[i].near.map(c=>c.i)].filter(safe)
 const destination=i=>{
  if(season===0||season===2)return i
  const score=j=>tiles[j][2]*(season===1?1:-1)+(tiles[j][0]===FOREST?.45:0)+hash32(i*391+j)/4294967296*.35
  return range(i).reduce((a,b)=>score(a)>score(b)?a:b,i)
 }
 return range(id).filter(i=>destination(i)===id)
}
function wildLife(group,model,sim,point,person,hero){
 let patch,herd,pickups,lights,camp,glow,habitat,hunter,trader,season
 const locate=(obj,x,y,h=0)=>{
  obj.position.copy(point({x,y}))
  obj.position.z+=h*walkScale
 }
 function animal(wolf,i){
  const root=new T.Group()
  group.add(root)
  const cold=patch.terrain.t===SNOW
  const coat=wolf?'#58616b':cold?'#e0c6a1':['#aa6233','#d99556','#996143'][i%3]
  model(root,(s,b)=>{
   b(0,0,.041,.089,.036,.036,coat)
   b(0,-.041,.03,.012,.045,.021,'#fce6bd')
   b(0,.039,.025,.026,.05,wolf?.025:.051,coat)
   const h=wolf?.07:.096
   b(0,.055,.034,.043,h,.024,coat)
   b(0,.078,.017,.013,h,.012,'#332c28')
   for(const sign of [-1,1]){
    s(sign*.012,.047,.008,.008,h+.021,.019,coat,5,0)
    b(sign*.017,.065,.004,.005,h+.013,.005,'#241e21')
    if(i===0){
     b(sign*.018,.056,.004,.004,h+.026,.039,'#edcf91')
     b(sign*.024,.056,.016,.004,h+.049,.004,'#edcf91')
     b(sign*.031,.056,.003,.004,h+.049,.013,'#edcf91')
    }
   }
  })
  const legs=[]
  for(const a of [-1,1])for(const b of [-1,1]){
   const leg=model(root,(_,box)=>box(0,0,.009,.01,-.041,.042,'#513929'))
   leg.position.set(a*.014,b*.029,.041)
   legs.push(leg)
  }
  return {root,legs,x:(i-1)*.043,y:wolf?.151:-.071+i*.026,rest:0}
 }
 function setup(next){
  patch=next
  const land=patch.terrain
  camp=land.wild?.find(p=>p.kind==='camp')
  habitat=land.wild?.find(p=>p.kind==='grove')
  herd=habitat?[0,1].map(i=>animal(false,i)):[]
  season=-1;trader=null
  if(camp){
   const nearby=[patch.id,...cells[patch.id].near.map(c=>c.i)].filter(id=>sim.league.towns.has(id))
   if(nearby.length){
    const tile=nearby[sim.calendar().day%nearby.length]
    trader=person({kind:'npc',key:tile+'/merchant/camp',name:'行脚商·诺瓦',job:'商旅',
     tradeTile:tile,id:tile*19+7,activity:'游侠营地 · '+sim.league.towns.get(tile).name+' 商队'},group)
   }
  }
  hunter=habitat?animal(true,3):null
  if(hunter)hunter.hp=75
  pickups=(land.resources||[]).map(node=>{
   const obj=model(group,(s,b)=>{
    if(node.id==='wood'){
     b(0,0,.05,.33,0,.09,'#75432d')
     b(0,.164,.041,.01,.014,.066,'#dfad72')
     b(.036,.05,.055,.066,.033,.061,'#985e3f')
    }else for(let i=0;i<7;i++){
     const a=i*2.4,x=.059*Math.cos(a),y=.059*Math.sin(a)
     if(node.id==='ore')s(x,y,.042,.042,0,.091+.057*Math.sin(i)**2,i%2?'#5ec9d4':'#abe6eb',5,0)
     else{
      s(x,y,.029,.025,0,.084,'#45934d',5,.12)
      s(x,y,.022,.022,.065,.028,i%2?'#c788ff':'#ffe6aa',5,.5)
     }
    }
   })
   return {obj,node}
  })
  lights=[]
  if(habitat)for(let i=0;i<22;i++)lights.push(model(group,s=>s(0,0,.008,.008,0,.013,i%3?'#afffeb':'#fff19b',5,.4)))
  if(camp){
   glow=model(group,s=>{
    for(let i=0;i<8;i++)s(.047*Math.cos(i*2.4),.047*Math.sin(i*2.4),.061,.061,0,.13+.06*Math.cos(i),i%2?'#ff6723':'#ffd44d',5,0)
   })
  }
 }
 function tick(q,time,dt,date,playing){
  if(!q)return
  let near,best=.043
  if(trader){
   const phase=Math.sin(time*.48),x=camp.x+.065*phase,y=camp.y-.167
   trader.actor.visible=date.open
   locate(trader.actor,x,y)
   trader.face(Math.cos(time*.48)>0?-pi/2:pi/2)
   trader.animate(Math.abs(phase)<.93,time)
   if(date.open&&Math.hypot(q.x-x,q.y-y)<.043)near=trader
  }
  for(const {obj,node} of pickups){
   const d=Math.hypot(q.x-node.x,q.y-node.y)
   obj.visible=d<1&&!sim.forage(node)
   if(!obj.visible)continue
   locate(obj,node.x,node.y)
   if(d<best){best=d;near={object:'采集'+Seasons.names[node.id],action:'wild',node}}
  }
  if(camp){
   locate(glow,camp.x,camp.y-.086)
   glow.scale.z=1+.2*Math.sin(time*11)+.09*Math.sin(time*19)
   if(!near&&Math.hypot(q.x-camp.x,q.y-camp.y+.086)<.062)near={object:'营火休息',action:'wild'}
  }
  if(!habitat)return near
  if(season!==date.season){
   season=date.season
   for(const a of herd.splice(2)){
    a.root.traverse(o=>o.geometry?.dispose())
    a.root.removeFromParent()
   }
   for(const id of herdOrigins(patch.id,season,cells,world.tiles)){
    const a=animal(false,2)
    a.x=.098*Math.cos(id);a.y=.098*Math.sin(id)
    a.origin=id
    herd.push(a)
   }
  }
  const {x,y}=habitat,visible=Math.hypot(q.x-x,q.y-y)<1.6
  for(const [i,light] of lights.entries()){
   light.visible=visible
   if(visible)locate(light,x+.13*Math.cos(i+time*.26),y+.145*Math.sin(i*6.7+time*.36),.026+.017*Math.sin(time*2+i))
  }
  function move(a,dx,dy,speed){
   const d=Math.hypot(dx,dy)||1,m=Math.min(d,speed*dt)
   let X=a.x+dx*m/d,Y=a.y+dy*m/d
   const r=Math.max(1,Math.hypot(X,Y)/.156)
   a.x=X/r;a.y=Y/r
   locate(a.root,x+a.x,y+a.y)
   a.root.rotation.z=Math.atan2(-dx,dy)
   a.legs.forEach((leg,i)=>leg.rotation.x=Math.sin(time*10)*.52*(i===0||i===3?1:-1)*Math.min(1,m*2000))
  }
  const night=date.hour<7||date.hour>=18
  const target=herd.filter(a=>a.rest<=sim.s.minutes).sort((a,b)=>Math.hypot(a.x-hunter.x,a.y-hunter.y)-Math.hypot(b.x-hunter.x,b.y-hunter.y))[0]
  const chase=night&&target&&hunter.rest<=sim.s.minutes
  const r=hero.r
  hunter.root.visible=visible&&night&&r.marked[patch.id]!==date.day&&r.rest<=sim.s.minutes
  if(hunter.root.visible){
   if(!hunter.hp)hunter.hp=75
   const dx=q.x-x-hunter.x,dy=q.y-y-hunter.y,d=Math.hypot(dx,dy)
   if(playing&&d<.32){
    if(d*parcelRadiusM>1.95)move(hunter,dx,dy,Math.min(.115,8/parcelRadiusM))
    hero.engage(hunter,patch.id,d*parcelRadiusM,dt)
   }else if(chase){
    const dx=target.x-hunter.x,dy=target.y-hunter.y
    move(hunter,dx,dy,.057)
    if(Math.hypot(dx,dy)<.014){
     target.rest=sim.s.minutes+360
     hunter.rest=sim.s.minutes+160
    }
   }else move(hunter,-hunter.x,.15-hunter.y,.018)
  }
  for(const [i,a] of herd.entries()){
   a.root.visible=visible&&a.rest<=sim.s.minutes
   if(!a.root.visible)continue
   const dx=a.x-hunter.x,dy=a.y-hunter.y
   const avoid=chase&&Math.hypot(dx,dy)<.095
   const season=date.season*pi/2
   const u=.073*Math.sin(time*.32+i*2)+.066*Math.cos(season)
   const v=.075*Math.cos(time*.27+i*2)+.065*Math.sin(season)
   move(a,avoid?dx-dy*.6:u-a.x,avoid?dy+dx*.6:v-a.y,avoid?.043:.017)
  }
  return near
 }
 return {setup,tick}
}
