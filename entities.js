'use strict'
// Positions in room space use the floor centre as origin, +Y towards the back.
const Realm = (()=>{
 const labels={chest:'木箱',shelf:'书架',bed:'床铺',alchemy:'炼金台',bag:'行囊'}
 function dwelling(spec){
  const {tile,slot,role,p,b,index}=spec
  const key=tile+'/plot/'+slot,shop=role==='shop'||spec.band==='work'
  if(!slot||!Number.isInteger(tile)||!(spec.w>.015&&b>.016&&spec.h>.023))throw Error('地段或门洞尺寸无效')
  const entrance={key:key+'/door',half:.011,height:.023,reach:.046,clear:1.25}
  const fixture=(action,x,y,w,d)=>({key:key+'/'+action,action,x,y,w,d,object:labels[action]})
  const fixtures=[
   fixture('chest',-.33,-.30,.15,.1),
   fixture(shop?'alchemy':'bed',-.406,-.06,.138,.25),
   fixture('shelf',.432,-.03,.115,.36),
   fixture('talk',0,.282,.37,.09)
  ]
  const loft=spec.keep?{x0:spec.w*.52,x1:spec.w,y0:b*.56,y1:-b*.34,top:.019}:null
  if(loft)Object.assign(fixtures[2],{x:.374,y:.38,w:.07,d:.08})
  const host={kind:'npc',key:key+'/host',name:spec.name.split(' · ')[0]+'主人',
   job:spec.keep?'管家':shop?'商旅':'店主',id:1000+index,x:-.105,y:.372}
  const anchors={hinge:p(-entrance.half,b,0),threshold:p(0,b,0),floor:p(0,0,.001)}
  for(const f of [...fixtures,host])anchors[f.action||'host']=p(f.x*1.92*spec.w,-f.y*1.94*b,.001+(loft&&f.action==='shelf'?loft.top:0))
  return {...spec,key,anchors,loft,kind:'house',shop,entrance,fixtures,host,door:p(0,b+.022,.003),open:false,angle:0}
 }
 function roomPoint(h,q){return {x:q.x/(1.92*h.w),y:-q.y/(1.94*h.b)}}
 function blocked(h,q,m){
  const X=Math.abs(q.x),{w,b,entrance:e}=h
  if(X>w+m||Math.abs(q.y)>b+m)return false
  if(X>=w-m||q.y<=-b+m)return true
  if(q.y>=b-m&&(X>e.half-m||h.angle<e.clear))return true
  if(m<=.001)return false
  const {x,y}=roomPoint(h,q)
  if(h.loft&&q.y<h.loft.y0){
   if(Math.abs(q.x-h.loft.x0)<m+.001)return true
   if(q.x>h.loft.x0)return q.y<-.94*b||Math.abs(x-.374)<.05&&y>.32
  }
  return y>.36||h.fixtures.some(f=>Math.abs(x-f.x)<f.w/2+m/(1.92*w)&&Math.abs(y-f.y)<f.d/2+m/(1.94*b))
 }
 function target(h,q){
  const {x,y}=roomPoint(h,q)
  if(h.loft&&q.x>h.loft.x0&&q.y<h.loft.y0)return q.y<=h.loft.y1?h.fixtures[2]:null
  if(y<-.25&&Math.abs(x)<.125)return null
  let best=.31,result=null
  for(const f of h.fixtures){
   const distance=Math.hypot(Math.max(0,Math.abs(x-f.x)-f.w/2),Math.max(0,Math.abs(y-f.y)-f.d/2))
   if(distance<best){best=distance;result=f}
  }
  return result
 }
 function toggle(h,story){
  if(h.open&&h.inDoorway)return false
  h.open=!h.open
  if(h.open)story.doors.add(h.entrance.key)
  else story.doors.delete(h.entrance.key)
  return true
 }
 function transfer(story,key,id,sign){
  if(!['bread','herbs'].includes(id)||![1,-1].includes(sign))return false
  const chest=story.chests.get(key)||{bread:1,herbs:1}
  if((sign===1?chest:story)[id]<=0)return false
  story[id]+=sign;chest[id]-=sign;story.chests.set(key,chest)
  return true
 }
 function decode(saved={}){
  const pairs=v=>Array.isArray(v)?v.filter(a=>Array.isArray(a)&&a.length===2):[]
  return {version:2,sim:saved.sim,gold:saved.gold??18,herbs:saved.herbs||0,bread:saved.bread??1,energy:saved.energy??100,
   trust:new Map(pairs(saved.trust)),task:saved.task,cleared:new Set(Array.isArray(saved.cleared)?saved.cleared:[]),
   doors:new Set(Array.isArray(saved.doors)?saved.doors:[]),chests:new Map(pairs(saved.chests)),time:saved.time||0}
 }
 const encode=story=>JSON.stringify(story,(_,v)=>v instanceof Map||v instanceof Set?[...v]:v)
 // Resolve legacy indexes lazily, including tiles that have never streamed in.
 function restore(story,town,tile){
  function move(store,old,key){
   if(!store.has(old))return
   if(store instanceof Set)store.add(key)
   else if(!store.has(key))store.set(key,store.get(old))
   store.delete(old)
  }
  function person(n){
   const old=tile+'/'+n.id
   move(story.trust,old,n.key);move(story.cleared,old,n.key)
   if(story.task?.key===old)story.task.key=n.key
  }
  for(const h of town.plots){
   const old=tile+'/'+h.index
   move(story.doors,old,h.entrance.key)
   move(story.chests,old,h.key+'/chest')
   h.open=story.doors.has(h.entrance.key)
   person(h.host)
  }
  town.locals.forEach(person)
 }
 return {dwelling,blocked,target,toggle,transfer,labels,decode,encode,restore}
})()
