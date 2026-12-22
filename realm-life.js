'use strict'
const journeys=new WeakMap()
function realmLife(scene,map,model,hardware){
 const labels=$('#realmLabels'),prompt=$('#interact'),panel=$('#encounter')
 const suffix=[world.name,world.frequency,world.terrainSeed].join('/')+(world.generator?'/RA'+world.generator:'')
 const originalKey='atlas-journey-2/'+suffix
 const saveKey=originalKey+(world.expanded?'/large':'')
 if(!journeys.has(world)){
  let saved={}
  try{saved=JSON.parse(localStorage.getItem(saveKey)??(world.expanded?localStorage.getItem(originalKey):null)??localStorage.getItem('atlas-journey-1/'+suffix))||{}}catch{}
  journeys.set(world,Realm.decode(saved))
 }
 const story=journeys.get(world)
 const sim=Seasons.create(story,world.terrainSeed),farms=farmViews(scene,map,model)
 sim.league=tradeLeague(sim,society().byId,cells,world.tiles,map.current.source.plan)
 const freight=freightView(scene,map,model,sim)
 let player,saveTimer=0,day=-1
 const clock=$('#journeyClock')
 function persist(){
  try{localStorage.setItem(saveKey,Realm.encode(story))}catch(e){console.warn('旅程保存失败',e)}
 }
 const hero=ranger(sim,story,persist)
 const pack=Trail.inventory(sim,story,persist)
 const room=new T.Group(),people=new T.Group()
 scene.add(room,people)
 let patch,items=[],inside=null,near=null,active=null,elapsed=0,loaded,host,lid
 const point=(q)=>patch.frame.toWorld(q.x,q.y,patch.source.baseZ+patch.terrain.footing(q.x,q.y).z)
 function clear(group){
  group.traverse(o=>o.geometry?.dispose());group.clear()
 }
 const {person,furnish}=realmViews.actors(model,room)
 const wild=wildLife(people,model,sim,point,person,hero)
 function setup(next){
  patch=next;clear(people);clear(room);loaded=null;items=[];labels.replaceChildren()
  const town=patch.terrain.town
  for(const place of patch.terrain.places||[]){
   const button=document.createElement('button')
   button.className='landmark';button.hidden=true
   button.onclick=()=>api.visit(place)
   place.label=button;labels.append(button)
  }
  wild.setup(patch)
  if(!town)return
  Realm.restore(story,town,patch.id)
  items=[...town.plots.map(h=>Object.assign(h,{pos:point(h.door)})),...town.locals.map(n=>person(n,people))]
  for(const item of items){
   const button=document.createElement('button')
   button.className=item.kind==='npc'?'citizen':'dwelling'
   button.textContent=(item.kind==='npc'?'◆ '+(item.duty?item.job+' · ':''):'⌂ ')+item.name
   button.onclick=()=>api.choose(item)
   item.label=button;labels.append(button)
  }
 }
 function toggle(h){
  if(Realm.toggle(h,story))persist()
 }
 function hinge(h,dt){
  const target=h.open||h.occupiedDoor||h.inDoorway&&h.angle>=h.entrance.clear?pi*.5:0
  if(h.angle===target&&h.frame===patch.frame)return
  h.frame=patch.frame
  h.angle+=clamp(target-h.angle,-dt*4,dt*4)
  h.applyPose(patch,h)
 }
 function interior(h){
  if(loaded===h&&(!h||h.shownLevel===h.level))return
  loaded=h;clear(room)
  if(!h)return
  h.shownLevel=h.level
  ;({host,lid}=furnish(h))
  const center=point(h.center),right=point(h.p(h.w,0,0)).sub(center).setZ(0)
  const back=point(h.p(0,-h.b,0)).sub(center).setZ(0)
  room.matrixAutoUpdate=false
  room.matrix.makeBasis(right.multiplyScalar(1.92),back.multiplyScalar(1.94),V(0,0,.6))
  center.z+=(h.level*(h.loft?.top||0))*walkScale
  room.matrix.setPosition(center);room.matrixWorldNeedsUpdate=true
 }
 function close(){panel.hidden=true;active=null;panel.className='';persist()}
 function screen(kind){
  active=kind;panel.className=kind;panel.replaceChildren();panel.hidden=false;panel.scrollTop=0
  return panel
 }
 const text=(tag,str)=>{const e=document.createElement(tag);e.textContent=str;panel.append(e)}
 const option=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{fn();persist()};panel.append(b)}
 const journal=journeyMenus(sim,story,{text,option,panel,pack,
  pause(){screen('journal')},walk:f=>api.walk(f),
  place(){return {tile:patch.id,terrain:patch.terrain,inside,local:patch.frame.toLocal(player.x,player.y)}},
  refresh(){farms.update(sim);api.resume()},
  close(){close();api.resume()}
 })
 function inspect(kind,msg){
  screen(kind)
  const key=inside?.rooms[inside.level].fixtures[0].key
  text('strong',Realm.labels[kind]+(inside?'　／　'+inside.name:''))
  if(kind!=='chest')text('small','金铢 '+story.gold+'　面包 '+story.bread+'　月草 '+story.herbs+'　体力 '+Math.round(story.energy))
  const again=str=>inspect(kind,str)
  if(msg)text('p',msg)
  if(kind==='chest'){
   const locked=inside.keep&&(story.trust.get(inside.host.key)||0)<2
   if(locked)text('p','这是管家的私人物品。与管家的好感达到 2 后可以使用。')
   else{
    pack.chest(panel,key)
   }
  }else if(kind==='shelf'){
   text('p','《北地行记》　白霜封山时，旅人把月草捣碎，在药房的炼金台上调成回春露。')
   option('翻到下一页',()=>again('边注　每座屋子的木箱都独立保管行囊。记得回到原来的房间。'))
  }else if(kind==='bed'){
   option('休息至体力恢复',()=>{story.energy=100;sim.advance(90);again('你休息了一会儿，街上已换了一班巡卫。')})
  }else if(kind==='alchemy'){
   option('调制回春露 · 月草 1',()=>{
    if(!story.herbs)return again('缺少月草。')
    sim.change({herbs:1});story.energy=100;again('饮下回春露，体力已恢复。')
   })
  }else{
   if(story.task)text('p','委托　带月草给 '+story.task.name+' · 地块 #'+(Number(story.task.key.split('/')[0])+1))
   if(story.bread)option('吃面包',()=>{story.bread--;story.energy=Math.min(100,story.energy+35);again('恢复了体力。')})
  }
  option(kind==='chest'?'关上木箱':'收起',()=>{close();api.resume()})
 }
 function trade(n,town,msg){
  const scroll=panel.querySelector('.market')?.scrollTop||0
  screen('trade')
  text('strong',n.name+'　·　交易所')
  text('small','金铢 '+story.gold+'　'+(msg||'每次交易一件，价格随城镇库存变化。'))
  const stock=sim.league.towns.get(town)?.data.stock
  const pair=Trail.el(panel,'div','market')
  for(const buy of [true,false]){
   const list=Trail.el(pair,'div','')
   Trail.el(list,'h3','',buy?'购入 · 商人货架':'售出 · 我的行囊')
   for(const id of Object.keys(Seasons.prices)){
    const count=buy?stock?.[id]:sim.count(id)
    if(count===0||(!buy&&!count))continue
    const price=sim.price(town,id,buy),name=Seasons.names[id]
    const item=Trail.button(list,'',()=>{
     const ok=sim.calendar().open&&sim.trade(town,id,buy)
     persist();pack.draw()
     trade(n,town,ok?(buy?'购入':'售出')+name+' × 1':'未成交，请检查时间、金铢与库存。')
    })
    item.insertAdjacentHTML('beforeend',Trail.icon(id))
    Trail.el(item,'span','',name+(count==null?'':' × '+count))
    Trail.el(item,'b','','◈ '+price)
   }
   if(list.children.length===1)Trail.el(list,'small','','空空如也')
  }
  pair.scrollTop=scroll
  option('继续交谈',()=>talk(n))
  option('告辞',()=>{close();api.resume()})
 }
 function talk(n,msg){
  screen('conversation');active=n
  Trail.el(panel,'div','face').innerHTML=portrait([...n.key].reduce((a,c)=>a+c.charCodeAt(0),0))
  const key=n.key,trust=story.trust.get(key)||0
  text('strong',n.name+'　／　'+n.job)
  text('small','好感 '+trust+'　金铢 '+story.gold+'　月草 '+story.herbs)
  const lines={'巡城卫士':'城门外有狼群。夜里沿着灯火走，别独自穿林。','炼金师':'月草要在露水干透前研碎，药性才留得住。','商旅':'我带来了北方的月草。法师们最近都在收购它。','吟游诗人':'你听过银鹿王的歌吗？他拿一柄断剑换回了春天。','信使':'这一袋封蜡信，要赶在钟声响起前送到。','林地法师':'山上的雪融了，古树正在醒来。','铁匠':'星铁要淬三次火，剑刃才能承受附魔。','牧羊人':'小羊总爱钻进庄园的麦田。','管家':'领主正在议事，访客可以在大厅等候。','店主':'欢迎到访，炉火边还有空位。'}
  const stock=sim.league.towns.get(patch.id)?.data.stock
  text('p',msg||(n.duty?'我在'+n.duty.work.zone+'当'+n.job+'，收工后就回'+n.duty.home.name.split(' · ').at(-1)+'。':lines[n.job])||'欢迎，旅人。')
  if(n.job==='吟游诗人'&&n.activity?.includes('酒馆演奏')){
   option('听一首旅歌',()=>talk(n,'雪落在北方的石阶，潮声带走远航的帆。留一盏灯给归客，留一把火到明天。'))
  }
  if(n.duty&&stock){
   const order=sim.order(patch.id,n)
   if(order){
    const item=Seasons.names[order.id]
    text('small','今日收购 · '+item+' × 1　随身 '+sim.count(order.id)+' 份')
    option('交付'+item+' · 得 '+order.reward+' 金铢',()=>talk(n,order.deliver()?'来得正好！收下这 '+order.reward+' 枚金铢吧。':'交付失败，请检查行囊和收购时间。'))
   }else if(sim.s.events?.[key]===sim.calendar().day)text('small','今日收购已完成')
   const id=n.product,name=Seasons.names[id]
   text('small',name+' · 城镇库存 '+stock[id]+' 份')
   if(sim.calendar().open&&stock[id]>0)option('购买'+name+' · '+sim.price(patch.id,id,true)+' 金铢',()=>{
    talk(n,sim.trade(patch.id,id,true)?'收好啦，这份'+name+'归你了。':'交易未完成，请检查金铢和库存。')
   })
  }
  if(story.task)text('small','委托　为 '+story.task.name+' 送去一束月草')
  if(trust>=3)text('p','老朋友，欢迎回来。'+(story.cleared.has(key)?'上次的月草帮了我大忙。':'每季第七日，城里有节庆赠礼。'))
  if(n.key.includes('/citizen/')){
   const r=sim.league.resident(n.key)
   text('small','精力 '+r.energy+'　饥饿 '+r.hunger+'　工作 '+r.shifts+' 日')
   if(story.bread&&r.hunger)option('分享面包',()=>{if(sim.change({bread:1})){r.hunger=Math.max(0,r.hunger-45);story.trust.set(key,trust+1)}talk(n,'谢谢你，正好有点饿。')})
  }
  if(!trust)option('自我介绍',()=>{story.trust.set(key,1);talk(n,'很高兴认识你，旅人。我会记住你的名字。')})
  option('打听消息',()=>talk(n,n.duty?'每天早上七点到晚上八点可以来做买卖。赶上午休，我会回家吃饭。':'沿环路找商旅可以买到月草。俯视地图时，点选屋名可以走到门前。'))
  const date=sim.calendar()
  text('small',(n.activity||'接待访客')+'　'+date.title+(sim.s.gifts[key]===date.day?'　今日已送礼':''))
  if(sim.s.gifts[key]!==date.day)for(const id of ['bread','herbs','wool'])if(sim.count(id)){
   option('赠送'+Seasons.names[id],()=>talk(n,sim.gift(n,id)?'谢谢，我会记住这份心意。':'今天已经收到过礼物了。'))
  }
  if(!n.duty&&['商旅','炼金师','店主'].includes(n.job)){
   const marketTile=n.tradeTile??patch.id
   if(date.open)option('看看货物',()=>trade(n,marketTile))
   else text('p','今天打烊了，明早七点再来吧。')
  }
  if(!n.duty&&!story.task&&!story.cleared.has(key))option('接受委托',()=>{
   story.task={key,name:n.name};talk(n,'请替我带来一束月草。我愿意付八枚金铢。')
  })
  if(story.task?.key===key)option('交付月草',()=>{
   if(!story.herbs)return talk(n,'还没找到吗？去问问商旅吧。')
   sim.change({herbs:1},{gold:8});story.trust.set(key,trust+3);story.task=null;story.cleared.add(key);talk(n,'愿星辰照亮你的旅程。收下这八枚金铢吧。')
  })
  option('告辞',()=>{close();api.resume()})
  const choices=Trail.el(panel,'div','choices')
  choices.append(...panel.querySelectorAll(':scope > button'))
 }
 function tick(p,dt,camera,playing){
  if(patch!==map.current)setup(map.current)
  player=p
  if(!active){
   elapsed+=dt;story.time+=dt;sim.advance(dt*3)
   saveTimer+=dt
   if(saveTimer>20){persist();saveTimer=0}
  }
  const date=sim.calendar()
  freight.update()
  const light=api.daylight
  $('#survey').style.setProperty('--night',Math.max(0,(1-light)*.71))
  if(clock.textContent!==date.title)clock.textContent=date.title
  if(day!==date.day||map.pending||Object.keys(sim.s.farms).length){farms.update(sim);day=date.day}
  const town=patch.terrain.town
  near=null
  let closest,entered=null
  const q=patch.frame.toLocal(p.x,p.y)
  if(town)for(const n of items){
   if(n.kind==='house'){
    hinge(n,dt);n.occupiedDoor=false;n.pos.copy(point(n.door))
    const l=n.coords(q.x,q.y)
    n.inDoorway=Math.abs(l.x)<n.entrance.half+.003&&Math.abs(l.y-n.b)<.005
    if(Math.abs(l.x)<n.w&&Math.abs(l.y)<n.b){entered=n;Realm.step(n,l)}
    if(!closest||n.center.distanceToSquared(q)<closest.center.distanceToSquared(q))closest=n
    continue
   }
   if(n===active||n===api.target)continue
   const action=routine(n,town,sim)
   n.activity=action.label+' · '+action.location
   n.house=action.house
   if(action.door)action.door.occupiedDoor=true
   n.floor=action.floor
   n.actor.visible=!n.house||n.house.level===action.floor||Math.abs(n.house.level* .022-action.pos.z)<.0219
   n.pos.copy(point(action.pos));n.pos.z+=action.pos.z*walkScale;n.face(action.angle)
   n.animate(action.walk,elapsed)
   if(hardware)modelLibrary.character(n.actor,'citizen',.088,action.walk,elapsed)
  }
  if(inside?.shell)inside.shell.visible=true
  if(entered?.shell)entered.shell.visible=false
  interior(entered||closest)
  if(inside!==entered){inside=entered;api.roomChanged(inside)}
  let best=Infinity,score=Infinity
  // Score the visible vertical extent of a door or character relative to
  // the sight line. Retain the original proximity and room checks.
  function aim(pos,height){
   if(!camera)return 0
   const foot=pos.clone().project(camera)
   const head=pos.clone().add(V(0,0,height)).project(camera)
   if(foot.z>1||head.z>1)return Infinity
   const dy=Math.max(0,foot.y,-head.y)
   return Math.hypot(head.x*camera.aspect,dy)
  }
  for(const n of items){
   if(n.kind==='npc'&&(inside!==n.house||inside&&inside.level!==n.floor))continue
   if(n.kind==='house'&&inside&&(n!==inside||inside.level))continue
   const l=n.kind==='npc'?null:n.coords(q.x,q.y)
   const d=n.kind==='npc'?Math.hypot(p.x-n.pos.x,p.y-n.pos.y)/walkScale:Math.hypot(l.x,l.y-n.b)
   const range=modelLibrary.rules(l?'door':'citizen')?.reach/parcelRadiusM||n.entrance?.reach||.046
   if(d>=range*(modelLibrary.rules('hero')?.reach||1)||l&&Math.abs(l.x)>=.032)continue
   const error=aim(n.pos,l?n.entrance.height*walkScale:.088)
   const rank=d+.065*error
   if(rank<score&&(error<.47||d<.012)){best=d;score=rank;near=n}
  }
  if(inside){
   const local=inside.coords(q.x,q.y)
   const zone=modelLibrary.zone(inside,local,'交互')
   const f=zone?{object:zone.label||zone.action,binding:zone}:Realm.target(inside,local)
   if(f&&!(near?.kind==='npc'&&best<.012&&f.action==='talk')){
    const at=f.x==null?null:inside.p(f.x*1.92*inside.w,-f.y*1.94*inside.b,0)
    const pos=at&&point(at)
    if(pos)pos.z+=inside.level*(inside.loft?.top||0)*walkScale
    if(!pos||aim(pos,.09)<.8||!near)near=f.action==='talk'?host:f
   }
  }
  hero.tick(active||!playing?0:dt)
  const find=wild.tick(q,elapsed,active?0:dt,date,playing&&!inside)
  if(!inside&&!near&&find)near=find
  if(!inside&&!near&&sim.s.farms[patch.id]){
   const f=sim.s.farms[patch.id],pos=patch.frame.toLocal(p.x,p.y)
   if(Math.hypot(pos.x-f.x,pos.y-f.y)<.05)near={object:'农场',action:'farm'}
  }
  if(hardware&&host)modelLibrary.character(host.actor,'citizen',.088,false,elapsed)
  if(lid)lid(active==='chest',dt)
  prompt.hidden=!!active||!near
  const cfg=binding(near)
  if(!prompt.hidden)prompt.textContent=cfg?'E　'+(cfg.label||cfg.action):near.object?'E　使用 · '+near.object:near.inDoorway&&near.open?'请先走过门槛':'E　'+(near.kind==='npc'?'交谈 · ':near.open?'关门 · ':'开门 · ')+near.name
 }
 function draw(cam,wide,z){
  labels.hidden=!!inside||(patch.terrain.places?z<.58:wide<.72)||!!active
  if(labels.hidden)return
  const used=[{x:innerWidth/2,y:innerHeight/2}]
  const overview=patch.terrain.places&&z>.84
  let pins=''
  for(const place of patch.terrain.places||[]){
   const button=place.label
   button.hidden=true
   if(!overview)continue
   const q=point(place.point),distance=Math.round(Math.hypot(q.x-player.x,q.y-player.y)*metresPerUnit)
   if(distance<35)continue
   q.project(cam)
   const x=(1+q.x)*innerWidth/2,y=(1-q.y)*innerHeight/2
   if(x<4||y<120||x>innerWidth-4||y>innerHeight-72||used.length>6)continue
   const sign=x<innerWidth/2?-1:1
   const options=[[72*sign,0],[58*sign,-44],[58*sign,44],[0,-46],[0,46]]
   for(const [dx,dy] of options){
    const X=clamp(x+dx,66,innerWidth-66),Y=y+dy
    if(Y<136||Y>innerHeight-100||used.some(p=>Math.abs(p.x-X)<(p===used[0]?82:128)&&Math.abs(p.y-Y)<44))continue
    const label=place.name.length>5?place.name.slice(0,4)+'…':place.name
    button.textContent=label+' · '+(distance<1000?distance+' m':(distance/1000).toFixed(1)+' km')
    button.hidden=false;button.style.left=X+'px';button.style.top=Y+'px'
    pins+='M'+x+' '+y+'L'+X+' '+Y+'M'+(x-3)+' '+y+'a3 3 0 1 0 6 0a3 3 0 1 0 -6 0'
    used.push({x:X,y:Y})
    break
   }
  }
  $('#journeyPins').setAttribute('d',pins)
  if(overview){
   for(const item of items)item.label.hidden=true
   return
  }
  const priority=n=>n.keep?0:n.index===0?1:n.kind==='npc'&&n.id%3===0?2:n.index<10?3:n.kind==='npc'?4:5
  for(const n of [...items].sort((a,b)=>priority(a)-priority(b))){
   const u=n.pos.clone().project(cam)
   const x=(1+u.x)*innerWidth/2,y=(1-u.y)*innerHeight/2-(n.index===0?36:0)
   const hide=!!n.house||used.length>Math.max(3,Math.floor(innerWidth/85))||x<50||y<125||x>innerWidth-125||y>innerHeight-95||used.some(q=>Math.abs(q.x-x)<136&&Math.abs(q.y-y)<42)
   n.label.hidden=hide
   if(!hide){used.push({x,y});n.label.style.left=x+'px';n.label.style.top=y+'px'}
  }
 }
 function binding(n){
  if(!n)return
  const rule=n.binding||modelLibrary.rules(n.kind==='house'?'door':n.kind==='npc'?'citizen':'')
  if(rule?.action&&rule.action!=='默认')return rule
 }
 function useDefault(n){
  if(n.action==='wild'){
   screen('wild')
   if(n.node){
    const done=sim.forage(n.node,true),wait=sim.forage(n.node)
    text('strong',done?Seasons.names[n.node.id]+' × 1 已放入行囊':'暂时无法采集')
    text('p',wait?'还有 '+wait+' 天再生。　体力 '+Math.floor(story.energy):'需要 5 点体力和行囊空间。')
   }else{
    text('strong','游侠营火')
    option('补满水囊',()=>{hero.r.flask=3;close();api.resume()})
    text('p','烤一份面包，恢复 30 点体力。沿林缘找月草，矿道尽头有矿石。')
    if(story.energy<100&&story.bread)option('吃面包休息',()=>{
     if(sim.change({bread:1}))story.energy=Math.min(100,story.energy+30)
     close();api.resume()
    })
   }
   option('继续探索',()=>{close();api.resume()})
   persist()
  }
  else if(n.action==='farm')journal('田园')
  else if(n.object)inspect(n.action)
  else if(n.kind==='npc')talk(n)
  else toggle(n)
 }
 function interact(n=near){
  if(!n||n.open&&n.inDoorway)return
  const cfg=binding(n)
  if(!cfg)return useDefault(n)
  const action=cfg.action
  if(action==='查看'){
   active='inspect';panel.hidden=false;panel.replaceChildren()
   text('strong',cfg.label||'查看');text('p',n.name||inside?.name||'')
  }else if(action==='制作'||action==='行囊')journal(action)
  else inspect(action==='炼金'?'alchemy':'bed')
  if(n.kind)option(n.kind==='npc'?'交谈':n.open?'关门':'开门',()=>{close();useDefault(n);api.resume()})
  if(action==='查看')option('收起',()=>{close();api.resume()})
 }
 const api={hero,tick,draw,close,screen,pack,journal,
  get people(){return items},get mode(){return active},get stamina(){return Math.round(story.energy)},get gold(){return story.gold},
  bag:()=>journal(modelLibrary.rules('hero')?.action==='制作'?'制作':'行囊'),interact,
  obstructs(x,y,X,Y){
   const radius=modelLibrary.rules('citizen')?.radius
   if(!radius)return false
   return items.some(n=>{
    if(n.kind!=='npc'||!n.actor.visible||n.house!==inside)return false
    const d=Math.hypot(X-n.pos.x,Y-n.pos.y)
    return d<radius/metresPerUnit&&d<Math.hypot(x-n.pos.x,y-n.pos.y)
   })
  },
  exert(d){story.energy=Math.max(0,story.energy-d*(sim.s.equipped==='rune'?.32:.68))},
  get rested(){return story.energy>0},
  get inside(){return inside},get talking(){return !!active},get busy(){return !active||active==='chest'},
  get elapsed(){return elapsed},
  get daylight(){return .18+.82*clamp(Math.sin((sim.s.minutes%1440-360)*pi/720)+.21,0,1)},
  get weather(){return sim.calendar().weather},get farm(){return sim.s.farms[patch.id]},
  dispose(){freight.dispose();farms.dispose();window.removeEventListener('pagehide',persist);close();labels.replaceChildren();prompt.hidden=true}}
 window.addEventListener('pagehide',persist)
 prompt.onclick=()=>api.use()
 return api
}



