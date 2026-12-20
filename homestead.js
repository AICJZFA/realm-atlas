'use strict'
// Meshes are disposable. Saved plots refer only to tile-local positions.
function farmViews(scene,map,model){
 const visible=new Map()
 function clear(id){
  const v=visible.get(id)
  scene.remove(v.node);v.node.traverse(o=>o.geometry?.dispose());visible.delete(id)
 }
 function update(sim){
  const day=sim.calendar().day
  for(const id of visible.keys())if(!map.patches.has(id)||!sim.s.farms[id])clear(id)
  for(const [id,patch] of map.patches){
   const f=sim.s.farms[id]
   if(!f)continue
   const signature=JSON.stringify([day,f])
   if(visible.get(id)?.signature===signature&&visible.get(id).frame===patch.frame)continue
   if(visible.has(id))clear(id)
   const node=new T.Group()
   scene.add(node)
   visible.set(id,{signature,node,frame:patch.frame})
   function at(dx,dy){
    const x=f.x+dx/walkScale,y=f.y+dy/walkScale
    return patch.frame.toWorld(x,y,patch.source.baseZ+patch.terrain.footing(x,y).z)
   }
   for(let i=0;i<4;i++){
    const crop=f.plots[i],dx=(i%2-.5)*.106,dy=(Math.floor(i/2)-.5)*.106
    const origin=at(dx,dy)
    const bed=model(node,(shell,box)=>{
     box(0,0,.1,.1,-.01,.014,crop?.water===day?'#50392b':'#986444')
     for(const a of [-1,1]){
      box(a*.049,0,.005,.102,.002,.008,'#c69757')
      box(0,a*.049,.102,.005,.002,.008,'#c69757')
     }
     if(crop)for(const x of [-.029,0,.029])for(const y of [-.029,0,.029]){
      const t=crop.age/Seasons.crops[crop.id].days
      const h=.01+t*.038
      shell(x,y,.004,.004,.004,h,'#699444',5,.48)
      shell(x,y,.009,.009,h,.014,t<1?'#9aba54':crop.id==='root'?'#bd87ca':'#ffce54',6,.35)
     }
    })
    bed.position.copy(origin)
    const x=at(dx+.03,dy).sub(origin).normalize(),y=at(dx,dy+.03).sub(origin).normalize()
    const z=x.clone().cross(y).normalize()
    bed.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,z.clone().cross(x),z))
   }
   if(f.sheep){
    const sheep=model(node,(shell,box)=>{
     for(const x of [-.014,.014])for(const y of [-.009,.009])box(x,y,.006,.006,0,.02,'#4d382b')
     shell(0,0,.026,.018,.012,.026,'#efe7d5',8,.8)
     box(.023,0,.018,.019,.021,.019,'#644835')
     for(const y of [-.01,.01])box(.027,y,.005,.003,.032,.005,'#191818')
    })
    sheep.position.copy(at(.145,.03))
   }
  }
 }
 return {update,dispose(){for(const id of visible.keys())clear(id)}}
}

function journeyMenus(sim,story,ui){
 const {text,option,panel,close,refresh,place}=ui
 const {names,recipes,crops}=Seasons
 const items=()=>Object.keys(names).filter(id=>sim.count(id)>0)
 function open(tab='行囊',msg=''){
  ui.pause()
  const {tile,terrain,local,inside}=place(),day=sim.calendar()
  const farm=sim.s.farms[tile],biome=terrain.b
  const openLand=(!terrain.town||terrain.places&&Math.hypot(local.x,local.y)>1.1)&&
   !terrain.reserved?.some(p=>Math.hypot(p.x-local.x,p.y-local.y)<p.r)
  const atFarm=farm&&Math.hypot(local.x-farm.x,local.y-farm.y)<.05
  panel.hidden=false;panel.replaceChildren()
  text('strong','旅程手册　／　'+tab)
  text('small',day.title+'　·　金铢 '+story.gold+'　体力 '+Math.floor(story.energy))
  const nav=document.createElement('div');nav.className='journalNav';panel.append(nav)
  for(const title of ['行囊','制作','田园','商路','居民','模型','见闻']){
   const b=document.createElement('button');b.textContent=title;b.disabled=tab===title
   b.onclick=()=>open(title);nav.append(b)
  }
  if(msg)text('p',msg)
  const act=(label,fn,success='已完成',fail='材料或体力不足')=>option(label,()=>{
   const ok=fn();refresh();open(tab,ok?success:fail)
  })
  if(tab==='行囊'){
   text('p',items().map(k=>names[k]+' × '+sim.count(k)).join('　')||'行囊空空')
   if(story.bread)act('吃面包',()=>{if(!sim.change({bread:1}))return false;story.energy=Math.min(100,story.energy+35);return true},'恢复了体力。')
   if(sim.count('tonic'))act('喝回春露',()=>{if(!sim.change({tonic:1}))return false;story.energy=100;return true})
   for(const k of ['sickle','rune'])if(sim.count(k))act((sim.s.equipped===k?'卸下':'装备')+names[k],()=>{
    sim.s.equipped=sim.s.equipped===k?null:k;return true
   })
   if(!inside&&openLand)act('采集 · 5 体力',()=>sim.gather(tile,biome.type),'已收入行囊。','仅限森林、平原和湿地，每块地每天一次，需要 5 点体力。')
   text('small','等待会推进制作和商店营业时间。过夜结算作物和牲畜。')
   act('等一小时',()=>{sim.advance(60);return true})
   act('休息到明早',()=>{sim.advance(1440-sim.s.minutes%1440+480);story.energy=100;return true},'新的一天开始了。')
  }else if(tab==='商路')marketPage(sim,tile,text,act)
  else if(tab==='居民'){
   if(!terrain.town)text('p','这里没有常住居民。')
   else{
    text('small','街区　'+terrain.town.sectors.map(x=>x.zone).join(' · '))
    for(const n of terrain.town.locals){
     const r=sim.league.resident(n.key),state=routine(n,terrain.town,sim)
     text('p',n.name+' · '+n.job+'　'+state.label+'　'+state.location)
     text('small','住所 '+state.home.name+'　工作地 '+state.work.name+'　精力 '+r.energy+'　饥饿 '+r.hunger+'　积蓄 '+r.coins)
    }
   }
  }else if(tab==='模型')modelLibrary.menu(panel,text,()=>open(tab))
  else if(tab==='制作'){
   text('small','最多同时制作三件。镰刀提高收成，月纹符降低奔跑消耗。')
   for(const [id,r] of Object.entries(recipes)){
    const cost=Object.entries(r.input).map(([k,n])=>names[k]+' × '+n).join('、')
    act(names[id]+' · '+cost+' · '+r.duration+' 分钟',()=>sim.work(id),'已开始制作。','材料不足或工位已满。')
   }
   for(const job of sim.s.queue)text('p',names[job.id]+'　剩余 '+Math.max(0,Math.ceil(job.end-sim.s.minutes))+' 分钟')
  }else if(tab==='田园'){
   if(!farm){
    text('p','在平原或林间寻找一片平缓空地。四块苗床共用一座小农场，每个地块可建一座。')
    act('在脚下开垦 · 10 体力',()=>{
     const {x,y}=local
     if(inside||!openLand||![PLAIN,FOREST].includes(biome.type)||terrain.extent(x,y)>.94)return false
     const g=terrain.footing(x,y),env=terrain.climateAt(x,y,g.z)
     if(g.road||g.wet||env.slope>.32||terrain.obstacles.some(o=>Math.hypot(o.x-x,o.y-y)<.024))return false
     return sim.settle(tile,x,y,env.moisture)
    },'建好苗床了。','请避开城镇、树木、道路、边界、水面和陡坡，并检查体力。')
   }else if(!atFarm){
    text('p','靠近农场后管理苗床。距离 '+Math.round(Math.hypot(local.x-farm.x,local.y-farm.y)*parcelRadiusM)+' 米。')
    if(!inside)option('走向农场',()=>{close();ui.walk(farm)})
   }
   else{
    text('small',(farm.fertile?'沃土 · 额外收成':'普通土壤')+'　雨天自动浇水。小麦冬眠，霜萝夏眠。')
    farm.plots.forEach((p,i)=>{
     const prefix='田 '+(i+1)+'　'
     if(!p){
      text('small',prefix+'休耕')
      for(const [k,c] of Object.entries(crops))if(c.seasons.includes(day.season))act('种'+names[k]+' · '+sim.count(c.seed)+' 粒',()=>sim.tend(tile,i,k))
     }else{
      const c=crops[p.id],ripe=p.age>=c.days
      text('small',prefix+names[p.id]+'　'+p.age+'/'+c.days+' 天'+(p.water===day.day?' · 已浇水':''))
      if(ripe)act('收获',()=>sim.tend(tile,i,'reap'))
      else if(p.water!==day.day)act('浇水',()=>sim.tend(tile,i,'water'))
      if(!c.seasons.includes(day.season))act('清除休眠作物',()=>sim.tend(tile,i,'clear'))
     }
    })
    text('small','牧栏　'+(farm.sheep?(farm.fed===day.day?'已喂食':'待喂食'):'空置'))
    if(!farm.sheep)act('领养绵羊 · 12 金铢',()=>sim.tend(tile,0,'sheep'),'绵羊已到牧栏。','金铢不足。')
    else{
     if(farm.fed!==day.day)act('喂食 · 小麦 1',()=>sim.tend(tile,0,'feed'))
     if(farm.wool)act('剪羊毛 × '+farm.wool,()=>sim.tend(tile,0,'shear'))
    }
   }
  }else{
   text('p',story.task?'委托　给 '+story.task.name+' 送月草 · 地块 #'+(+story.task.key.split('/')[0]+1):'暂无委托，和城镇居民交谈可接受委托。')
   text('p','完成委托 '+story.cleared.size+'　相识 '+story.trust.size+'　农场 '+Object.keys(sim.s.farms).map(id=>'#'+(+id+1)).join('、'))
   text('small','每季 14 天，第 7 日为节庆。集市每日 07 至 20 时营业，节庆收购价提高。')
   if(day.festival&&!sim.s.events[day.day]&&terrain.town)act('领取'+day.festival+'赠礼',()=>{
    if(!sim.change({},{herbs:2,bulb:2}))return false
    sim.s.events[day.day]=true;return true
   })
  }
  option('收起',close)
 }
 return open
}
