'use strict'
// Inventory is stored in town ledgers. Cargo leaves the source immediately,
// and remains in transit until the destination settles its next dawn.
function tradeLeague(sim,sites,layout,tiles,plan){
 const {s}=sim
 const book=s.league??={towns:{},cargo:[],log:[],citizens:{}}
 const towns=new Map(),goods=Object.keys(Seasons.prices)
 const record=t=>{book.log.unshift(t);book.log.length=Math.min(16,book.log.length)}
 for(const [id,site] of sites){
  if(!rankOf(site)||!habitable(tiles[id][0]))continue
  const rank=rankOf(site),local=layout[id].near.map(c=>tiles[c.i][0])
  const industries=[...new Set(Object.values(site.uses||{}))]
  const products=industries.map(k=>estates[k][2])
  const specialty=products.find(k=>['ore','fish','wool','wheat'].includes(k))||({farm:'wheat',lumber:'wood',mine:'ore',market:'bread',harbor:'fish',capital:'tonic'})[site.model]||
    (local.includes(FOREST)?'wood':local.includes(MARSH)?'herbs':['wheat','wool','bread','herbs','root'][id%5])
  const data=book.towns[id]??={stock:{},fund:100+rank*40}
  for(const g of goods)data.stock[g]??=g===specialty?23:5+hash32(id+g.charCodeAt(0))%6
  towns.set(id,{id,rank,specialty,industries,products,name:site.name||'聚落 #'+(id+1),data,routes:[]})
 }
 const paths=plan.freight||freightRoutes(sites,layout,tiles,plan)
 for(const src of towns.values())src.routes=paths.get(src.id).routes
 function factor(tile,id){
  const t=towns.get(tile)
  return t?clamp(1.35-.037*t.data.stock[id],.62,1.6):1
 }
 function send(from,to,id,amount,day,player=false){
  const a=towns.get(from),b=towns.get(to),route=a?.routes.find(r=>r.to===to)
  if(!route||!b||!goods.includes(id)||!Number.isInteger(amount)||amount<1)return false
  const price=Math.max(1,Math.floor(sim.price(to,id,false)*amount))
  const fee=player?route.days:0
  if(b.data.fund<price||player&&price<=fee)return false
  if(player){
   if(!sim.change({[id]:amount,gold:fee}))return false
  }else{
   if(a.data.stock[id]<amount)return false
   a.data.stock[id]-=amount
  }
  b.data.fund-=price
  book.cargo.push({from,to,id,amount,player,price,fee,depart:player?s.minutes:day*1440,arrival:day+route.days})
  return true
 }
 function transact(tile,id,buy,price){
  const t=towns.get(tile)
  if(!t)return true
  const {stock,fund}=t.data
  if(buy?stock[id]<1:fund<price)return false
  return true
 }
 function dawn(day){
  const date=sim.calendar(day)
  for(const c of [...book.cargo]){
   const a=towns.get(c.from),b=towns.get(c.to)
   if(!b||!a||!a.routes.some(r=>r.to===c.to)){
    if(c.player&&!sim.change({},{[c.id]:c.amount,gold:c.fee||0}))continue
    if(!c.player&&book.towns[c.from])book.towns[c.from].stock[c.id]+=c.amount
    if(book.towns[c.to])book.towns[c.to].fund+=c.price
   }else{
    if(c.arrival>day)continue
    b.data.stock[c.id]+=c.amount
    if(c.player)sim.change({},{gold:c.price})
    else a.data.fund+=c.price
    record((c.player?'你的货物 · ':'')+a.name+' → '+b.name+'　'+Seasons.names[c.id]+' × '+c.amount+'　结算 '+c.price+' 金铢')
   }
   book.cargo.splice(book.cargo.indexOf(c),1)
  }
  for(const t of towns.values()){
   const {stock}=t.data
   const provisions=stock.bread+stock.wheat*3+stock.fish
   const growth=provisions>=t.rank*3&&t.data.fund>100?1:provisions<t.rank?-2:0
   t.data.prosperity=clamp((t.data.prosperity??0)+growth,0,28)
   for(const id of goods){
    const demand=id==='bread'?t.rank:1
    const yieldCount=id==='iron'?0:id===t.specialty?(date.season===3&&id==='wheat'?1:7+Math.floor(t.data.prosperity/7)):t.products.includes(id)?3:['seed','bulb','herbs','bread'].includes(id)?2:0
    const eating=Math.min(stock[id],demand)
    stock[id]=Math.max(stock[id]-eating,Math.min(64,stock[id]-eating+yieldCount))
    t.data.fund+=eating
   }
   if(t.industries.includes('works')&&stock.ore>=2&&stock.wood&&stock.iron<63){
    stock.ore-=2;stock.wood--;stock.iron+=2
   }
   // Bakeries mill local and imported grain before households shop.
   const families=t.rank*3+3
   const flour=Math.min(stock.wheat,Math.ceil(Math.max(0,families-stock.bread)/3))
   stock.wheat-=flour;stock.bread+=flour*3
   // Daily settlement also runs for unloaded districts.
   for(let k=0;k<families;k++){
    const n=resident(t.id+'/citizen/'+((k+day)%families))
    const g=['bread','tonic','seed','herbs','bulb','herbs','wood','wool'][(k+day)%families%8]
    const worked=n.energy>=30&&n.hunger<85
    if(worked){
     const pay=Math.min(2,t.data.fund);t.data.fund-=pay;n.coins+=pay;n.shifts++;stock[g]=Math.max(stock[g],Math.min(64,stock[g]+1))
    }
    n.hunger=Math.min(100,n.hunger+35)
    if(stock.bread&&n.coins>=2){stock.bread--;n.coins-=2;t.data.fund+=2;n.hunger=Math.max(0,n.hunger-40)}
    else if(stock.fish&&n.coins){stock.fish--;t.data.fund++;n.coins--;n.hunger=Math.max(0,n.hunger-36)}
    else if(stock.root&&n.coins){stock.root--;n.coins--;t.data.fund++;n.hunger=Math.max(0,n.hunger-32)}
    else if(n.hunger>60){n.hunger-=38;n.coins++} // Gather food outside the walls.
    n.energy=clamp(n.energy+(worked?-13:45)+(n.hunger<40?9:-4),0,100)

   }
  }
  for(const t of towns.values()){
   const id=[...new Set([t.specialty,...t.products])].filter(g=>t.data.stock[g]>=10)
    .sort((a,b)=>t.data.stock[b]-t.data.stock[a])[0]
   if(!id)continue
   const targets=t.routes.map(r=>towns.get(r.to)).sort((a,b)=>a.data.stock[id]-b.data.stock[id])
   const b=targets.find(x=>x.data.stock[id]<9&&!book.cargo.some(c=>c.to===x.id&&c.id===id))
   if(b)send(t.id,b.id,id,Math.min(5,10-b.data.stock[id]),day)
  }
 }
 function resident(key){
  return book.citizens[key]??={hunger:15,energy:90,coins:6,shifts:0}
 }
 function position(c){
  const route=towns.get(c.from)?.routes.find(r=>r.to===c.to)
  if(!route)return null
  const depart=c.depart??(c.arrival-route.days)*1440
  const fraction=clamp((s.minutes-depart)/Math.max(1,c.arrival*1440-depart),0,.999999)
  const distance=fraction*(route.path.length-1),k=Math.round(distance)
  const {path}=route
  return {tile:path[k],prev:path[k-1],next:path[k+1],fraction,
   part:k===0?distance*2:k===path.length-1?(distance-k+.5)*2:distance-k+.5}
 }
 return {book,towns,send,position,dawn,factor,transact,resident}
}

function marketPage(sim,tile,text,act){
 const league=sim.league,t=league.towns.get(tile)
 if(!t)text('p','在有常住人口的聚落可以查看库存和委托商队。')
 else{
  if(t.industries.length)text('p',t.industries.map(k=>estates[k][0]).join(' · '))
  text('p',t.name+'　特产 · '+Seasons.names[t.specialty]+'　市库 '+t.data.fund+' 金铢')
  text('small','繁荣度 '+(t.data.prosperity||0)+' / 28　每 7 点提高特产日产量')
  text('small','商品　／　库存　／　买入价 → 卖出价')
  for(const [id,num] of Object.entries(t.data.stock))text('div',Seasons.names[id]+'　'+num+'　'+sim.price(tile,id,true)+' → '+sim.price(tile,id,false))
  text('small',t.routes.length?'托运时预付运费，抵达后自动收款。报价已锁定。':'附近无可通行的陆路或桥梁。')
  for(const r of t.routes){
   const b=league.towns.get(r.to)
   text('p',b.name+' · '+r.days+' 天　运费 '+r.days+' 金铢')
   text('small',r.path.map(i=>'#'+(i+1)).join(' → '))
   for(const id of Object.keys(Seasons.prices)){
    const qty=Math.min(3,sim.count(id)),value=sim.price(b.id,id,false)*qty
    if(value<=r.days)continue
    act('寄送'+Seasons.names[id]+' × '+qty+' · 收 '+value,()=>league.send(tile,b.id,id,qty,sim.calendar().day,true),'商队已启程。','货物、运费或对方市库不足。')
   }
  }
 }
 text('small','在途商队 · '+league.book.cargo.length)
 for(const c of league.book.cargo.filter(c=>c.player||[c.from,c.to].includes(tile)).slice(0,12))
  text('div',(c.player?'◆ ':'')+'#'+(c.from+1)+' → #'+(c.to+1)+'　'+Seasons.names[c.id]+' × '+c.amount+'　途经 #'+((league.position(c)?.tile??c.from)+1)+'　余 '+(c.arrival-sim.calendar().day)+' 天')
 for(const msg of league.book.log.slice(0,5))text('small',msg)
}

// Each stint has a physical destination. Reconstruct a resident's walk from
// game time on streaming in instead of advancing every distant actor per frame.
function routine(n,town,sim){
 const {day,weather,festival}=sim.calendar(),state=sim.league.resident(n.key)
 const {plots,plazas,axes}=town
 const select=(list,k)=>list[k%list.length]||plots[k%plots.length]
 const home=n.duty?.home||select(plots.filter(p=>!p.shop&&!p.keep),n.id)
 const work=n.duty?.work||select(plots.filter(p=>n.job==='巡城卫士'?p.keep:n.job==='铁匠'?p.band==='work':n.job.includes('师')?p.role==='academy':p.shop),n.id+3)
 const market=n.duty?.station||select(plots.filter(h=>h.shop),n.id+day)
 const square=plazas[n.id%plazas.length]||town.street(axes[0],.425)
 const stay=state.energy<30,food=state.hunger>50
 const office=stay?home:food?market:festival?square:work
 const noon=weather==='晴'?square:market
 const start=410+n.id%32
 const plan=[[0,home,'休息'],[start,home,'出门'],[start+63,office,stay?'休养':food?'买食物':festival||'工作'],[690,office,'午休'],[750,noon,'午餐'],[840,noon,'返工'],[905,office,stay?'休养':'工作'],[1040,office,'采购'],[1100,market,'购物'],[1150,market,'归家'],[1230,home,'休息'],[1440,home,'休息']]
 if(n.job==='巡城卫士'&&!stay)for(const k of [2,3,6,7]){
  plan[k][1]=town.layout!=="radial"?plazas[(n.id+k)%plazas.length]:town.street(axes[(n.id+k)%axes.length],.425)
  plan[k][2]='巡逻'
 }
 if(!stay&&!food&&!festival&&!n.duty&&town.plots.some(h=>h.band==='outpost')){
  const taverns=plots.filter(h=>h.name.endsWith('酒馆'))
  const stops=plots.filter(h=>h.industry==='market'||h.industry==='inn')
  if(n.job==='商旅'&&stops.length){
   for(const k of [2,3,6,7]){
    plan[k][1]=stops[(n.id+day+(k>=6?1:0))%stops.length].front
    plan[k][2]=k%2?'赶集':'沿街叫卖'
   }
  }
  if(taverns.length&&['吟游诗人','商旅'].includes(n.job)){
   for(const k of [8,9]){
    plan[k][1]=taverns[(day+n.id)%taverns.length]
    plan[k][2]=n.job==='吟游诗人'?'酒馆演奏':'酒馆用餐'
   }
  }
 }
 // A circuit between two actual frontages keeps the working day outdoors.
 // Shift changes and sleeping still go through the indoor/stair path.
 if(n.duty){
  const a=work.front,b=n.duty.station.front
  const job=({farm:'晾晒麦穗',port:'清点渔获',mine:'转运矿石',works:'检查炉温',fort:'巡视防线',academy:'收集星图',
   pasture:'照料羊群',market:'整理摊位',inn:'接待旅客',oasis:'配制草药',lumber:'搬运原木'})[work.industry]
  plan.length=0
  plan.push([0,home,'休息'],[start,home,'出门'])
  for(let k=0;k<2;k++){
   const begin=k?815:start+35,end=k?1070:705
   if(stay)plan.push([begin,home,'休养'])
   else if(food)plan.push([begin,market,'买食物'])
   else if(festival)plan.push([begin,work,festival])
   else{
    for(let m=0;m<8;m++)plan.push([begin+(end-begin)*m/8,[a,b,b,a][m%4],m%2?'值守':job])
   }
   plan.push([end,stay?home:a,k?'收工':'午休'])
   if(!k)plan.push([746,home,'午餐'],[780,home,'返工'])
  }
  plan.push([1120,home,'休息'],[1440,home,'休息'])
 }
 const time=sim.s.minutes%1440,i=plan.findIndex(x=>x[0]>time)
 const [from,a,label]=plan[i-1],[to,b]=plan[i]
 const key=[day,i,stay,food].join('/')
 // Actor paths carry relative Z. A citizen never changes the player's active floor.
 function indoors(h){
  if(!h.p&&n.duty)return [h.clone().setZ(0)]
  if(!h.p)return [h.clone().setZ(0).add(V(.009*(n.id%3-1),.008*(Math.floor(n.id/3)%3-1),0))]
  const level=h.floors>1&&h!==market?1+n.id%(h.floors-1):0
  const at=(x,y,k)=>h.p(x*h.w,y*h.b,0).setZ(k*(h.loft?.top||0))
  const route=[at(0,1,0),at(0,.73,0)]
  for(let k=0;k<level;k++){
   const sign=k%2?-1:1
   route.push(at(sign*.69,.73,k),at(sign*.69,.56,k),at(sign*.69,-.34,k+1),
    at(sign*.69,-.45,k+1),at(sign*.41,-.45,k+1),at(sign*.41,.73,k+1),at(0,.73,k+1))
  }
  route.push(at(.115*(n.id%3-1),.15+.17*(Math.floor(n.id/3)%3),level))
  return route
 }
 if(n.trip?.key!==key){
  const first=indoors(a),last=indoors(b)
  const path=a===b?[first.at(-1)]:town.network.path(a.door||first[0],b.door||last[0])
  if(a!==b&&path.length){
   if(a.p)path.unshift(...first.reverse())
   if(b.p)path.push(...last)
  }
  if(!path.length)path.push(first.at(-1))
  let length=0
  const distances=path.map((v,j)=>length+=j?path[j-1].distanceTo(v):0)
  n.trip={key,path,distances,length}
 }
 const {path,distances,length}=n.trip,d=length*(time-from)/(to-from)
 const j=Math.max(1,distances.findIndex(v=>v>d)),v=path[j-1],w=path[j]||v
 const pos=v.clone().lerp(w,(d-distances[j-1])/(distances[j]-distances[j-1]||1))
 let house=null,door=null
 for(const h of [a,b])if(h.coords){
  const q=h.coords(pos.x,pos.y)
  if(Math.abs(q.x)<h.w&&Math.abs(q.y)<h.b)house=h
  if(pos.z<.001&&Math.abs(q.x)<.014&&Math.abs(q.y-h.b)<.028)door=h
 }
 const floor=house?.loft?Math.round(pos.z/house.loft.top):0
 return {label,home,work,house,floor,door,pos,walk:length>0,angle:Math.atan2(v.x-w.x,w.y-v.y),location:house?house.name+' · '+(floor+1)+' 层':n.duty?work.zone:(length?'街道':n.job==='巡城卫士'?'城门':'广场')}
}

function freightRoutes(sites,layout,tiles,plan){
 const towns=new Map()
 for(const [id,p] of sites)if(rankOf(p)&&habitable(tiles[id][0]))towns.set(id,{id,routes:[]})
 // Candidate routes use real neighbours. River crossings must follow bridge spans.
 for(const src of towns.values()){
  const queue=[src.id],prev=new Map([[src.id,null]])
  const region=id=>sites.get(id)?.sourceId??id
  let distant=0
  for(let k=0;k<queue.length&&distant<3;k++){
   const i=queue[k],span=plan.spans.get(i)
   for(const {i:j} of layout[i].near){
    if(prev.has(j))continue
    const next=plan.spans.get(j)
    if(span&&span.from!==j&&span.to!==j||next&&next.from!==i&&next.to!==i)continue
    if(!next&&!habitable(tiles[j][0]))continue
    prev.set(j,i)
    queue.push(j)
    if(!towns.has(j))continue
    const foreign=region(j)!==region(src.id)
    if(foreign&&src.routes.some(r=>region(r.to)===region(j)))continue
    if(!foreign&&src.routes.filter(r=>region(r.to)===region(j)).length>=4)continue
    const path=[]
    for(let v=j;v!=null;v=prev.get(v))path.unshift(v)
    if(foreign)distant++
    src.routes.push({to:j,path,days:Math.ceil((path.length-1)/3)})
   }
  }
 }
 if(plan.centres)reinforceRoutes(towns,layout,tiles,plan)
 return towns
}

// Demand is routed simultaneously. Busy links get cheaper on the next
// pass, unused ones decay. Keep the old route if a local search hits its cap.
function reinforceRoutes(towns,layout,tiles,plan){
 const key=(a,b)=>Math.min(a,b)+'/'+Math.max(a,b)
 const mass=i=>plan.centres.get(i)?.mass||1
 const pos=i=>plan.centres.get(i)?.axis||layout[i].axis
 const links=new Map()
 function cost(i,j){
  const id=key(i,j)
  if(!links.has(id)){
   const length=pos(i).distanceTo(pos(j))/layout[i].axis.distanceTo(layout[j].axis)
   const slope=Math.abs(tiles[i][2]-tiles[j][2])
   links.set(id,length*(1+.13*slope+((plan.spans.has(i)||plan.spans.has(j)) ? .45 : 0)))
  }
  return links.get(id)/(1+.95*(1-Math.exp(-(plan.flow.get(id)||0)/12)))
 }
 plan.flow=new Map()
 for(let pass=0;pass<4;pass++){
  const loads=new Map()
  for(const src of towns.values()){
   if(!src.routes.length)continue
   if(pass){
    const targets=new Set(src.routes.map(r=>r.to)),dist=new Map([[src.id,0]]),prev=new Map(),open=new Set([src.id])
    let budget=180
    while(open.size&&targets.size&&budget-->0){
     let i
     for(const v of open)if(i==null||dist.get(v)<dist.get(i))i=v
     open.delete(i);targets.delete(i)
     const span=plan.spans.get(i)
     for(const {i:j} of layout[i].near){
      const next=plan.spans.get(j)
      if(span&&span.from!==j&&span.to!==j||next&&next.from!==i&&next.to!==i)continue
      if(!next&&!habitable(tiles[j][0]))continue
      const total=dist.get(i)+cost(i,j)
      if(total>=(dist.get(j)??Infinity))continue
      dist.set(j,total);prev.set(j,i);open.add(j)
     }
    }
    for(const route of src.routes)if(!targets.has(route.to)){
     const path=[]
     for(let v=route.to;v!=null;v=prev.get(v))path.unshift(v)
     route.path=path;route.days=Math.ceil((path.length-1)/3)
    }
   }
   for(const {path,to} of src.routes)for(let k=1;k<path.length;k++){
    const id=key(path[k-1],path[k])
    loads.set(id,(loads.get(id)||0)+Math.sqrt(mass(src.id)*mass(to)))
   }
  }
  for(const [id,v] of plan.flow)plan.flow.set(id,v*.38)
  for(const [id,v] of loads)plan.flow.set(id,(plan.flow.get(id)||0)+v*.62)
 }
}

// Each patch owns only its local piece. Neighbours share a computed crossing.
function caravanRoad(t,prev,next){
 const end=id=>t.along(t.joints.indexOf(id),.5,1).setZ(0)
 const town=t.town
 if(!town&&t.src.scale>1){
  if(t.span)return (prev===t.span.from?[...t.routes[0]]:[...t.routes[0]].reverse()).map(v=>v.clone().setZ(0))
  const arm=id=>t.routes.find(line=>line.neighbor===id)||[]
  return [...arm(prev)].reverse().concat(V(),arm(next)).map(v=>v.clone().setZ(0))
 }
 if(!town)return t.span?[end(prev),end(next)]:[end(prev),V(),end(next)]
 const market=town.plazas[0]||town.plots[0].front
 const gate=id=>town.network.exits.get(id)
 const a=prev==null?market:gate(prev),b=next==null?market:gate(next)
 return a&&b?town.network.path(a,b):[]
}
function freightView(scene,map,model,sim){
 const carts=new Map()
 function create(c){
  const root=new T.Group(),wheels=[],legs=[]
  scene.add(root)
  model(root,(post,box)=>{
   box(0,-.053,.081,.118,.022,.014,'#653d24')
   box(0,-.053,.079,.108,.036,.048,c.player?'#1f7881':'#953d26')
   box(0,-.053,.084,.115,.084,.009,'#f3d899')
   box(0,-.053,.012,.116,.036,.058,'#e4b857')
   for(const x of [-.028,.028])box(x,.02,.005,.095,.025,.005,'#815538')
   // Harness, horse, mane, head and driver.
   box(0,.079,.041,.083,.043,.035,'#835135')
   box(0,.105,.024,.029,.069,.032,'#805033')
   box(0,.12,.029,.048,.092,.021,'#976342')
   box(0,.092,.012,.016,.075,.035,'#3b2d24')
   box(0,.075,.044,.01,.043,.037,'#e2b452')
   post(0,.012,.016,.014,.038,.033,'#30536a')
   post(0,.012,.012,.012,.071,.018,'#e8ba86')
   post(0,.012,.017,.016,.089,.008,'#45372a')
   box(.03,-.1,.003,.003,.08,.086,'#543c29')
   box(.03,-.127,.003,.054,.128,.035,c.player?'#26d7c0':'#e5ad47')
  })
  for(const sign of [-1,1])for(const k of [0,1]){
   const wheel=model(root,(post,box)=>{
    post(0,0,.025,.025,-.004,.008,'#392922',12,1)
    for(const s of [-1,1])box(0,0,.038,.005,s*.005,.002,'#d6a464')
   })
   wheel.position.set(.043*sign,k?-.086:-.02,.025);wheel.rotation.y=pi/2
   wheels.push(wheel)
   const leg=model(root,(_,box)=>box(0,0,.009,.012,-.046,.047,'#4e3521'))
   leg.position.set(sign*.014,k?.108:.051,.047);legs.push(leg)
  }
  return {root,wheels,legs}
 }
 function remove(c,v){
  v.root.removeFromParent();v.root.traverse(o=>o.geometry?.dispose());carts.delete(c)
 }
 function update(){
  const seen=new Set()
  for(const c of sim.league.book.cargo){
   const loc=sim.league.position(c),patch=loc&&map.patches.get(loc.tile)
   if(!patch||!patch.source.civil)continue
   let v=carts.get(c)
   if(!v){v=create(c);carts.set(c,v)}
   seen.add(c)
   if(v.patch!==patch){
    v.patch=patch
    v.path=caravanRoad(patch.terrain,loc.prev,loc.next)
    v.length=0
    v.distances=v.path.map((p,i)=>v.length+=i?p.distanceTo(v.path[i-1]):0)
   }
   const d=v.length*loc.part,j=v.distances.findIndex(x=>x>d)
   v.root.visible=j>=1
   if(j<1)continue
   const a=v.path[j-1],b=v.path[j],q=a.clone().lerp(b,(d-v.distances[j-1])/(v.distances[j]-v.distances[j-1]))
   const z=patch.source.baseZ+patch.terrain.footing(q.x,q.y).z
   const p=patch.frame.toWorld(q.x,q.y,z),heading=patch.frame.toWorld(b.x,b.y,z).sub(p)
   v.root.position.copy(p);v.root.rotation.z=Math.atan2(-heading.x,heading.y)
   v.wheels.forEach(w=>w.rotation.z=d*walkScale/.025)
   v.legs.forEach((leg,k)=>leg.rotation.x=.48*Math.sin(d*walkScale*25+(k===1||k===2?pi:0)))
  }
  for(const [c,v] of carts)if(!seen.has(c))remove(c,v)
 }
 return {update,dispose(){for(const [c,v] of carts)remove(c,v)}}
}
