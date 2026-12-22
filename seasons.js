'use strict'
// One simulation per journey. Time is measured in game minutes since day 1.
const Seasons=(()=>{
 const names={ore:'铁矿石',iron:'熟铁',fish:'海鱼',bread:'面包',herbs:'月草',seed:'麦种',wheat:'小麦',root:'霜萝',bulb:'萝种',wood:'木材',wool:'羊毛',tonic:'回春露',sickle:'镰刀',rune:'月纹符'}
 const prices={ore:5,iron:12,fish:4,bread:4,herbs:3,seed:1,wheat:3,root:5,bulb:2,wood:2,wool:8,tonic:10}
 const recipes={
  bread:{input:{wheat:2},duration:60},
  tonic:{input:{herbs:2,root:1},duration:100},
  sickle:{input:{wood:3,wool:1},duration:120},
  rune:{input:{herbs:3,wool:2},duration:240}
 }
 const crops={wheat:{seed:'seed',days:3,seasons:[0,1,2]},root:{seed:'bulb',days:2,seasons:[0,2,3]}}
 const festivals=['萌芽节','长昼集市','丰收祭','霜灯夜']
 function create(story,seed){
  const s=story.sim??={version:1,minutes:480,inventory:{seed:4,bulb:2},farms:{},gifts:{},harvest:{},market:{},events:{},equipped:null,queue:[]}
  let league
  function calendar(day=Math.floor(s.minutes/1440)){
   const season=Math.floor(day/14)%4,date=day%14+1
   const wet=hash32(seed^Math.imul(day+1,92821))%100<[34,19,31,43][season]
   const weather=wet?(season===3?'雪':'雨'):'晴'
   const festival=date===7?festivals[season]:''
   const hour=Math.floor(s.minutes/60)%24
   const clock=[hour,Math.floor(s.minutes%60)].map(x=>String(x).padStart(2,'0')).join(':')
   return {day,season,date,hour,clock,festival,weather,open:hour>=7&&hour<20,
    title:'第 '+(1+Math.floor(day/56))+' 年 · '+'春夏秋冬'[season]+' '+date+' 日　'+clock+'　'+weather+' '+festival}
  }
  const bag=id=>['bread','herbs','gold'].includes(id)?story:s.inventory
  const count=id=>bag(id)[id]??0
  function change(cost={},gain={}){
   const entries=[]
   for(const id of new Set([...Object.keys(cost),...Object.keys(gain)])){
    const minus=cost[id]??0,plus=gain[id]??0
    if((id!=='gold'&&!Object.hasOwn(names,id))||![minus,plus].every(x=>Number.isSafeInteger(x)&&x>=0)||count(id)<minus)return false
    const next=count(id)-minus+plus
    if(!Number.isSafeInteger(next)||id!=='gold'&&next>999)return false
    entries.push([id,next])
   }
   for(const [id,next] of entries)bag(id)[id]=next
   return true
  }
  function advance(minutes){
   if(!Number.isFinite(minutes)||minutes<=0)return
   const prev=calendar().day
   s.minutes+=minutes
   for(let day=prev;day<calendar().day;day++){
    const {season,weather}=calendar(day)
    for(const farm of Object.values(s.farms)){
     for(const plot of farm.plots){
      if(!plot)continue
      const crop=crops[plot.id]
      if(crop.seasons.includes(season)&&(plot.water===day||weather==='雨'))plot.age=Math.min(crop.days,plot.age+1)
     }
     if(farm.sheep&&farm.fed===day)farm.wool++
    }
    s.market={};s.harvest={}
    league?.dawn(day+1)
   }
   for(const job of [...s.queue])if(job.end<=s.minutes&&change({},{[job.id]:1}))s.queue.splice(s.queue.indexOf(job),1)
  }
  function store(key,id,sign){
   if(!Object.hasOwn(names,id)||![1,-1].includes(sign))return false
   const chest=story.chests.get(key)||{bread:1,herbs:1}
   const held=chest[id]??0
   if(held-sign<0||held-sign>999)return false
   if(sign===1?!change({},{[id]:1}):!change({[id]:1}))return false
   if(id===s.equipped&&!count(id))s.equipped=null
   chest[id]=held-sign;story.chests.set(key,chest)
   return true
  }
  function work(id){
   const recipe=recipes[id]
   if(!recipe||s.queue.length>=3||!change(recipe.input))return false
   s.queue.push({id,end:s.minutes+recipe.duration})
   return true
  }
  function price(tile,id,buy){
   const {season,festival}=calendar()
   const demand=clamp((s.market[tile+'/'+id]||0)*.06,-.35,.35)
   const base=prices[id]*(league?.factor(tile,id)??1)*(.9+hash32(seed^tile^season^id.length)%24/100+demand)
   return Math.max(1,Math.round(base*(buy?1:festival?.9:.67)))
  }
  // Daily supply requests draw from the same treasury as town trading.
  function order(tile,n){
   const need={farm:'seed',pasture:'wheat',mine:'wood',works:'ore',academy:'herbs',
    inn:'fish',fort:'iron',oasis:'bulb',market:'wool',port:'wood',lumber:'bread'}
   const industry=n.duty?.work.industry,id=need[industry],ledger=league?.towns.get(tile)?.data
   const {day,open}=calendar()
   if(!ledger||!id||!open||s.events?.[n.key]===day||ledger.stock[id]>=64)return null
   const reward=price(tile,id,true)+2
   if(ledger.fund<reward)return null
   return {id,reward,deliver(){
    const now=calendar()
    if(day!==now.day||!now.open||s.events?.[n.key]===day||ledger.fund<reward||ledger.stock[id]>=64)return false
    if(!change({[id]:1},{gold:reward}))return false
    ledger.stock[id]++
    ledger.fund-=reward
    s.events??={}
    s.events[n.key]=day
    story.trust.set(n.key,(story.trust.get(n.key)||0)+1)
    return true
   }}
  }
  function trade(tile,id,buy){
   if(!calendar().open||!Object.hasOwn(prices,id))return false
   const coin={gold:price(tile,id,buy)},item={[id]:1}
   if(league&&!league.transact(tile,id,buy,coin.gold))return false
   if(!change(buy?coin:item,buy?item:coin))return false
   const ledger=league?.towns.get(tile)?.data
   if(ledger){ledger.stock[id]+=buy?-1:1;ledger.fund+=buy?coin.gold:-coin.gold}
   const key=tile+'/'+id
   s.market[key]=(s.market[key]||0)+(buy?1:-1)
   return true
  }
  function gift(n,id){
   const day=calendar().day
   if(s.gifts[n.key]===day||!['bread','herbs','wool'].includes(id)||!change({[id]:1}))return false
   const favorite=n.job.includes('师')?'herbs':n.job==='牧羊人'?'wool':'bread'
   story.trust.set(n.key,(story.trust.get(n.key)||0)+(id===favorite?3:1));s.gifts[n.key]=day
   return true
  }
  function forage(node,take=false){
   const wait={wood:2,herbs:1,ore:3}[node.id]
   const today=calendar().day,remaining=Math.max(0,(s.regrowth?.[node.key]??0)-today)
   if(!take)return remaining
   if(!wait||remaining||story.energy<5||!change({},{[node.id]:1}))return false
   story.energy-=5
   s.regrowth??={}
   s.regrowth[node.key]=today+wait
   return true
  }
  function gather(tile,t){
   if(s.harvest[tile]||story.energy<5)return false
   const gain=t===FOREST?{wood:2,herbs:1}:t===PLAIN?{herbs:1,seed:1}:t===MARSH?{herbs:2}:null
   if(!gain||!change({},gain))return false
   s.harvest[tile]=true;story.energy-=5
   return true
  }
  function settle(tile,x,y,moisture){
   if(s.farms[tile]||!Number.isFinite(x+y+moisture)||story.energy<10)return false
   story.energy-=10
   s.farms[tile]={x,y,fertile:moisture>.1,plots:[null,null,null,null],sheep:false,wool:0}
   return true
  }
  function tend(tile,slot,op){
   const f=s.farms[tile],{day,season}=calendar()
   if(!f||!Number.isInteger(slot)||slot<0||slot>=4)return false
   const p=f.plots[slot]
   if(op==='sheep'){
    if(f.sheep||!change({gold:12}))return false
    f.sheep=true
   }else if(op==='feed'){
    if(!f.sheep||f.fed===day||!change({wheat:1}))return false
    f.fed=day
   }else if(op==='shear'){
    if(!f.wool||!change({},{wool:f.wool}))return false
    f.wool=0
   }else if(story.energy<2)return false
   else{
    if(op==='water'){
     if(!p||p.water===day)return false
     p.water=day
    }else if(op==='reap'){
     if(!p||p.age<crops[p.id].days||!change({},{[p.id]:2+Number(f.fertile)+Number(s.equipped==='sickle'),[crops[p.id].seed]:1}))return false
     f.plots[slot]=null
    }else if(op==='clear'){
     if(!p)return false
     f.plots[slot]=null
    }else{
     if(p||!Object.hasOwn(crops,op)||!crops[op].seasons.includes(season)||!change({[crops[op].seed]:1}))return false
     f.plots[slot]={id:op,age:0,water:-1}
    }
    story.energy-=2
   }
   return true
  }
  function schedule(n,town){
   const {hour,festival}=calendar()
   const phase=s.minutes%1440
   const homes=town.plots.filter(h=>h.laneRadius===n.d)
   const stop=k=>homes.length?homes[(n.id+k)%homes.length].a:n.a
   const home=stop(0),work=stop(3),square=town.axes[n.id%town.axes.length]+.075*(n.id%3-1)
   const route=[[0,home,'在家附近'],[420,home,'前往工作'],[480,work,'工作'],[720,work,'前往集市'],[780,square,'集市'],[900,square,'返回岗位'],[960,work,'工作'],[1080,work,'归家'],[1170,home,'休息'],[1440,home,'休息']]
   if(festival)for(const k of [2,3,6,7]){route[k][1]=square;route[k][2]=festival}
   const i=route.findIndex(r=>r[0]>phase),[start,a,label]=route[i-1],[end,b]=route[i]
   const part=(phase-start)/(end-start),delta=Math.atan2(Math.sin(b-a),Math.cos(b-a))
   const patrol=n.job==='巡城卫士'
   const angle=patrol?n.a+phase*pi/120:a+delta*part+.045*((n.id%5)-2)
   return {angle,walk:patrol||Math.abs(delta)>.001,reverse:!patrol&&delta<0,label:patrol?'巡逻':label,hour}
  }
  return {get league(){return league},set league(value){league=value},s,calendar,count,change,advance,store,work,trade,price,order,gift,gather,forage,settle,tend,schedule}
 }
 return {create,names,prices,crops,recipes}
})()
