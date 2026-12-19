'use strict'
const journeys=new WeakMap()
function realmLife(scene,map,model){
 const labels=$('#realmLabels'),prompt=$('#interact'),panel=$('#encounter')
 const suffix=[world.name,world.frequency,world.terrainSeed].join('/')+(world.generator===1?'/RA1':'')
 const saveKey='atlas-journey-2/'+suffix
 if(!journeys.has(world)){
  let saved={}
  try{saved=JSON.parse(localStorage.getItem(saveKey)??localStorage.getItem('atlas-journey-1/'+suffix))||{}}catch{}
  journeys.set(world,Realm.decode(saved))
 }
 const story=journeys.get(world)
 function persist(){
  try{localStorage.setItem(saveKey,Realm.encode(story))}catch(e){console.warn('旅程保存失败',e)}
 }
 const room=new T.Group(),people=new T.Group()
 scene.add(room,people)
 let patch,items=[],inside=null,near=null,active=null,elapsed=0,loaded,host,lid
 const point=(q)=>patch.frame.toWorld(q.x,q.y,patch.source.baseZ+patch.terrain.footing(q.x,q.y).z)
 function clear(group){
  group.traverse(o=>o.geometry?.dispose());group.clear()
 }
 const {person,furnish}=realmViews.actors(model,room)
 function setup(next){
  patch=next;clear(people);clear(room);loaded=null;items=[];labels.replaceChildren()
  const town=patch.terrain.town
  if(!town)return
  Realm.restore(story,town,patch.id)
  items=[...town.plots.map(h=>Object.assign(h,{pos:point(h.door)})),...town.locals.map(n=>person(n,people))]
  for(const item of items){
   const button=document.createElement('button')
   button.className=item.kind==='npc'?'citizen':'dwelling'
   button.textContent=(item.kind==='npc'?'◆ ':'⌂ ')+item.name
   button.onclick=()=>api.choose(item)
   item.label=button;labels.append(button)
  }
 }
 function toggle(h){
  if(Realm.toggle(h,story))persist()
 }
 function hinge(h,dt){
  const target=h.open?pi*.5:0
  if(h.angle===target&&h.frame===patch.frame)return
  h.frame=patch.frame
  h.angle+=clamp(target-h.angle,-dt*4,dt*4)
  h.applyPose(patch,h)
 }
 function interior(h){
  if(loaded===h)return
  loaded=h;clear(room)
  if(!h)return
  ;({host,lid}=furnish(h))
  const center=point(h.center),right=point(h.p(h.w,0,0)).sub(center).setZ(0)
  const back=point(h.p(0,-h.b,0)).sub(center).setZ(0)
  room.matrixAutoUpdate=false
  room.matrix.makeBasis(right.multiplyScalar(1.92),back.multiplyScalar(1.94),V(0,0,.6))
  room.matrix.setPosition(center);room.matrixWorldNeedsUpdate=true
 }
 function close(){panel.hidden=true;active=null;persist()}
 const text=(tag,str)=>{const e=document.createElement(tag);e.textContent=str;panel.append(e)}
 const option=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{fn();persist()};panel.append(b)}
 function inspect(kind,msg){
  active=kind;panel.hidden=false;panel.replaceChildren()
  const key=inside?.key+'/chest'
  const chest=story.chests.get(key)||{bread:1,herbs:1}
  text('strong',Realm.labels[kind]+(inside?'　／　'+inside.name:''))
  text('small','金铢 '+story.gold+'　面包 '+story.bread+'　月草 '+story.herbs+'　体力 '+Math.round(story.energy))
  const again=str=>inspect(kind,str)
  if(msg)text('p',msg)
  if(kind==='chest'){
   text('p','箱内　面包 × '+chest.bread+'　月草 × '+chest.herbs)
   for(const [id,name] of [['bread','面包'],['herbs','月草']]){
    for(const sign of [1,-1]){
     if((sign===1?chest:story)[id]<=0)continue
     option((sign===1?'取出':'存放')+name,()=>{
      Realm.transfer(story,key,id,sign);again()
     })
    }
   }
  }else if(kind==='shelf'){
   text('p','《北地行记》　白霜封山时，旅人把月草捣碎，在药房的炼金台上调成回春露。')
   option('翻到下一页',()=>again('边注　每座屋子的木箱都独立保管行囊。记得回到原来的房间。'))
  }else if(kind==='bed'){
   option('休息至体力恢复',()=>{story.energy=100;story.time+=90;again('你休息了一会儿，街上已换了一班巡卫。')})
  }else if(kind==='alchemy'){
   option('调制回春露 · 月草 1',()=>{
    if(!story.herbs)return again('缺少月草。')
    story.herbs--;story.energy=100;again('饮下回春露，体力已恢复。')
   })
  }else{
   if(story.task)text('p','委托　带月草给 '+story.task.name+' · 地块 #'+(Number(story.task.key.split('/')[0])+1))
   if(story.bread)option('吃面包',()=>{story.bread--;story.energy=Math.min(100,story.energy+35);again('恢复了体力。')})
  }
  option(kind==='chest'?'关上木箱':'收起',()=>{close();api.resume()})
 }
 function talk(n,msg){
  active=n;panel.hidden=false;panel.replaceChildren()
  const key=n.key,trust=story.trust.get(key)||0
  text('strong',n.name+'　／　'+n.job)
  text('small','好感 '+trust+'　金铢 '+story.gold+'　月草 '+story.herbs)
  const lines={'巡城卫士':'城门外有狼群。夜里沿着灯火走，别独自穿林。','炼金师':'月草要在露水干透前研碎，药性才留得住。','商旅':'我带来了北方的月草。法师们最近都在收购它。','吟游诗人':'你听过银鹿王的歌吗？他拿一柄断剑换回了春天。','信使':'这一袋封蜡信，要赶在钟声响起前送到。','林地法师':'山上的雪融了，古树正在醒来。','铁匠':'星铁要淬三次火，剑刃才能承受附魔。','牧羊人':'小羊总爱钻进庄园的麦田。','管家':'领主正在议事，访客可以在大厅等候。','店主':'欢迎到访，炉火边还有空位。'}
  text('p',msg||lines[n.job])
  if(story.task)text('small','委托　为 '+story.task.name+' 送去一束月草')
  if(!trust)option('自我介绍',()=>{story.trust.set(key,1);talk(n,'很高兴认识你，旅人。我会记住你的名字。')})
  option('打听消息',()=>talk(n,'沿环路找商旅可以买到月草。俯视地图时，点选屋名可以走到门前。'))
  if(['商旅','炼金师','店主'].includes(n.job))option('买月草 · 3 金铢',()=>{
   if(story.gold<3)return talk(n,'你的钱袋有些轻。')
   story.gold-=3;story.herbs++;talk(n,'收好这束月草。')
  })
  if(!story.task&&!story.cleared.has(key))option('接受委托',()=>{
   story.task={key,name:n.name};talk(n,'请替我带来一束月草。我愿意付八枚金铢。')
  })
  if(story.task?.key===key)option('交付月草',()=>{
   if(!story.herbs)return talk(n,'还没找到吗？去问问商旅吧。')
   story.herbs--;story.gold+=8;story.trust.set(key,trust+3);story.task=null;story.cleared.add(key);talk(n,'愿星辰照亮你的旅程。收下这八枚金铢吧。')
  })
  option('告辞',()=>{close();api.resume()})
 }
 function tick(p,dt){
  if(patch!==map.current)setup(map.current)
  elapsed+=dt;story.time+=dt
  const town=patch.terrain.town
  near=null
  let closest,entered
  const q=town&&patch.frame.toLocal(p.x,p.y)
  if(town)for(const n of items){
   if(n.kind==='house'){
    hinge(n,dt);n.pos.copy(point(n.door))
    const l=n.coords(q.x,q.y)
    n.inDoorway=Math.abs(l.x)<n.entrance.half+.003&&Math.abs(l.y-n.b)<.005
    if(Math.abs(l.x)<n.w&&Math.abs(l.y)<n.b)entered=n
    if(!closest||n.center.distanceToSquared(q)<closest.center.distanceToSquared(q))closest=n
    continue
   }
   if(n===active||n===api.target)continue
   const cycle=(story.time+n.id*13)%36,walk=cycle<29
   const a=n.a+(Math.floor((story.time+n.id*13)/36)*29+Math.min(cycle,29))*.025*(n.id%2?1:-1)
   const waypoint=V(Math.cos(a)*n.d,Math.sin(a)*n.d)
   n.pos.copy(point(waypoint));n.face(a+(n.id%2?0:pi))
   n.animate(walk,elapsed)
  }
  interior(entered||closest)
  if(inside!==entered){inside=entered;api.roomChanged(inside)}
  let best=Infinity
  for(const n of items){
   if(n.kind==='npc'&&inside)continue
   if(n.kind==='house'&&inside&&n!==inside)continue
   const l=n.kind==='npc'?null:n.coords(q.x,q.y)
   const d=n.kind==='npc'?Math.hypot(p.x-n.pos.x,p.y-n.pos.y)/walkScale:Math.hypot(l.x,l.y-n.b)
   if(d<Math.min(best,n.entrance?.reach??.046)&&(!l||Math.abs(l.x)<.032)){best=d;near=n}
  }
  if(inside){
   const f=Realm.target(inside,inside.coords(q.x,q.y))
   if(f)near=f.action==='talk'?host:f
  }
  if(lid)lid(active==='chest',dt)
  prompt.hidden=!!active||!near
  if(!prompt.hidden)prompt.textContent=near.object?'E　使用 · '+near.object:near.inDoorway&&near.open?'请先走过门槛':'E　'+(near.kind==='npc'?'交谈 · ':near.open?'关门 · ':'开门 · ')+near.name
 }
 function draw(cam,wide){
  labels.hidden=!!inside||wide<.72||!!active
  if(labels.hidden)return
  const used=[{x:innerWidth/2,y:innerHeight/2}]
  const priority=n=>n.keep?0:n.index===0?1:n.kind==='npc'&&n.id%3===0?2:n.index<10?3:n.kind==='npc'?4:5
  for(const n of [...items].sort((a,b)=>priority(a)-priority(b))){
   const u=n.pos.clone().project(cam)
   const x=(1+u.x)*innerWidth/2,y=(1-u.y)*innerHeight/2-(n.index===0?36:0)
   const hide=x<50||y<90||x>innerWidth-125||y>innerHeight-95||used.some(q=>Math.abs(q.x-x)<104&&Math.abs(q.y-y)<26)
   n.label.hidden=hide
   if(!hide){used.push({x,y});n.label.style.left=x+'px';n.label.style.top=y+'px'}
  }
 }
 const api={tick,draw,close,bag:()=>inspect('bag'),interact(n=near){if(n&&!(n.open&&n.inDoorway))n.object?inspect(n.action):n.kind==='npc'?talk(n):toggle(n)},
  exert(d){story.energy=Math.max(0,story.energy-d*.68)},
  get rested(){return story.energy>0},
  get inside(){return inside},get talking(){return !!active},get busy(){return items.length>0&&(!active||active==='chest')},
  dispose(){close();labels.replaceChildren();prompt.hidden=true}}
 prompt.onclick=()=>api.use()
 return api
}



