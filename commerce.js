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
  const specialty=({farm:'wheat',lumber:'wood',mine:'root',market:'bread',harbor:'wool',capital:'tonic'})[site.model]||
    (local.includes(FOREST)?'wood':local.includes(MARSH)?'herbs':['wheat','wool','bread','herbs','root'][id%5])
  const data=book.towns[id]??={stock:{},fund:100+rank*40}
  for(const g of goods)data.stock[g]??=g===specialty?23:5+hash32(id+g.charCodeAt(0))%6
  towns.set(id,{id,rank,specialty,name:site.name||'聚落 #'+(id+1),data,routes:[]})
 }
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
  book.cargo.push({from,to,id,amount,player,price,fee,arrival:day+route.days})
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
   for(const id of goods){
    const demand=id==='bread'?t.rank:1
    const yieldCount=id===t.specialty?(date.season===3&&id==='wheat'?1:7):['seed','bulb','herbs','bread'].includes(id)?2:0
    const eating=Math.min(stock[id],demand)
    stock[id]=Math.max(stock[id]-eating,Math.min(64,stock[id]-eating+yieldCount))
    t.data.fund+=eating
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
    else if(stock.root&&n.coins){stock.root--;n.coins--;t.data.fund++;n.hunger=Math.max(0,n.hunger-32)}
    else if(n.hunger>60){n.hunger-=38;n.coins++} // Gather food outside the walls.
    n.energy=clamp(n.energy+(worked?-13:45)+(n.hunger<40?9:-4),0,100)

   }
  }
  for(const t of towns.values()){
   const id=t.specialty
   if(t.data.stock[id]<10)continue
   const targets=t.routes.map(r=>towns.get(r.to)).sort((a,b)=>a.data.stock[id]-b.data.stock[id])
   const b=targets.find(x=>x.data.stock[id]<9&&!book.cargo.some(c=>c.to===x.id&&c.id===id))
   if(b)send(t.id,b.id,id,Math.min(5,10-b.data.stock[id]),day)
  }
 }
 function resident(key){
  return book.citizens[key]??={hunger:15,energy:90,coins:6,shifts:0}
 }
 return {book,towns,send,dawn,factor,transact,resident}
}

function marketPage(sim,tile,text,act){
 const league=sim.league,t=league.towns.get(tile)
 if(!t)text('p','在有常住人口的聚落可以查看库存和委托商队。')
 else{
  text('p',t.name+'　特产 · '+Seasons.names[t.specialty]+'　市库 '+t.data.fund+' 金铢')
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
  text('div',(c.player?'◆ ':'')+'#'+(c.from+1)+' → #'+(c.to+1)+'　'+Seasons.names[c.id]+' × '+c.amount+'　余 '+(c.arrival-sim.calendar().day)+' 天')
 for(const msg of league.book.log.slice(0,5))text('small',msg)
}

// Each stint has a physical destination. Reconstruct a resident's walk from
// game time on streaming in instead of advancing every distant actor per frame.
function routine(n,town,sim){
 const {day,weather,festival}=sim.calendar(),state=sim.league.resident(n.key)
 const {plots,plazas,axes}=town
 const select=(list,k)=>list[k%list.length]||plots[k%plots.length]
 const home=select(plots.filter(p=>!p.shop&&!p.keep),n.id)
 const work=select(plots.filter(p=>n.job==='巡城卫士'?p.keep:n.job==='铁匠'?p.band==='work':n.job.includes('师')?p.role==='academy':p.shop),n.id+3)
 const market=select(plots.filter(h=>h.shop),n.id+day)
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
 const time=sim.s.minutes%1440,i=plan.findIndex(x=>x[0]>time)
 const [from,a,label]=plan[i-1],[to,b]=plan[i]
 const key=[day,i,stay,food].join('/')
 const stop=h=>{
  if(h.p)return h.p(.007*(n.id%3-1),.002+.006*(Math.floor(n.id/3)%3),0).setZ(0)
  return h.clone().setZ(0).add(V(.009*(n.id%3-1),.008*(Math.floor(n.id/3)%3-1),0))
 }
 if(n.trip?.key!==key){
  const path=a===b?[stop(a)]:town.network.path(a.door||stop(a),b.door||stop(b))
  if(a!==b&&path.length){
   if(a.p)path.unshift(stop(a),a.p(0,a.b,0).setZ(0))
   if(b.p)path.push(b.p(0,b.b,0).setZ(0),stop(b))
  }
  if(!path.length)path.push(stop(a))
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
  if(Math.abs(q.x)<.014&&Math.abs(q.y-h.b)<.028)door=h
 }
 return {label,home,work,house,door,pos,walk:length>0,angle:Math.atan2(v.x-w.x,w.y-v.y),location:house?.name||(length?'街道':n.job==='巡城卫士'?'城门':'广场')}
}
