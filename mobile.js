'use strict'
window.phoneUI=(()=>{
 const phone=matchMedia('(max-width:700px), (pointer:coarse) and (max-width:1100px)')
 const body=document.body,sheet=$('#sheet'),dock=[...$('#dock').children]
 let explore=false,reveal,timer,lastTap=0,lastId=-1
 function tip(message){
  $('#tip').textContent=message
  clearTimeout(timer)
  timer=setTimeout(()=>$('#tip').textContent='',2400)
 }
 function panel(open){
  clearTimeout(reveal)
  sheet.hidden=!open
  body.classList.remove('menuOpen')
  sheet.classList.remove("tall")
  if(open)sheet.scrollTop=0
 }
 function mode(){
  return explore&&!tab?3:!tab?0:tab===1&&op===5?2:1
 }
 function sync(){
  if(!phone.matches)return
  if(tab)explore=false
  body.dataset.mode=mode()
  $('#visit').hidden=mode()!==2||adjustId<0
  dock.forEach((b,i)=>b.setAttribute('aria-pressed',mode()===i))
  $('#viewMode').textContent=({globe:'球体',world:'展开',projection:'投影'})[surface]+' ▾'
  for(const k of ['undo','redo'])$('#'+k+'Tap').disabled=$('#'+k).disabled
  if(placing)panel(false)
 }
 function layout(){
  body.classList.toggle('phone',phone.matches)
  if(phone.matches){
   sheet.append($('aside'),$('#detail'))
   panel(!!tab)
  }else{
   $('main').prepend($('aside'));$('article').append($('#detail'))
   panel(false);explore=false
  }
  sync()
 }
 $('#visit').onclick=()=>{panel(false);survey.open(adjustId)}
 function edit(id){
  explore=false
  spin.pause();setPanels(true)
  tab=1;op=5;adjustId=id;turning=false;placing='';erase=false;hoverId=-1
  show();panel(true)
 }
 function pick(id){
  if(!phone.matches||placing||![0,2,3].includes(mode()))return false
  clearTimeout(reveal)
  if(id==null){panel(false);return true}
  const now=performance.now()
  if(explore||lastId===id&&now-lastTap<330){
   lastId=-1;panel(false);survey.open(id)
  }else{
   lastTap=now;lastId=id
   if(sheet.hidden)reveal=setTimeout(()=>{if(cells[id]&&!dialog.open&&!$('#survey').open)edit(id)},335)
   else edit(id)
  }
  return true
 }
 dock.forEach((b,i)=>b.onclick=()=>{
  clearTimeout(reveal)
  if(i===mode()&&i!==3){panel(sheet.hidden);return}
  const id=adjustId
  explore=i===3
  if(i===2){edit(id);return}
  if(i===1){switchTo(1);op=0;show();panel(true);return}
  switchTo(0);panel(false)
  if(explore)tip('点选地块进入探索')
 })
 $('#menu').onclick=()=>{clearTimeout(reveal);sheet.hidden=true;body.classList.toggle('menuOpen')}
 $('nav').addEventListener('click',e=>{
  if(!phone.matches||!e.target.closest('button'))return
  body.classList.remove('menuOpen')
  if(e.target.hasAttribute('data-tab'))panel(true)
 })
 $('#viewMode').onclick=()=>$('#views').children[({globe:1,projection:2,world:0})[surface]].click()
 for(const k of ['undo','redo'])$('#'+k+'Tap').onclick=()=>$('#'+k).click()
 const grip=$('#grip')
 let y
 grip.onpointerdown=e=>{y=e.clientY;grip.setPointerCapture(e.pointerId)}
 grip.onpointerup=e=>{
  const dy=e.clientY-y
  if(dy< -20)sheet.classList.add('tall')
  else if(dy>20)panel(false)
 }
 grip.onclick=e=>{if(!e.detail||Math.abs(e.clientY-y)<20)panel(false)}
 // Delay brush contact until a first stroke or tap confirms a single finger.
 function gestures(target,zoom){
  const points=new Map(),down=target.onpointerdown,move=target.onpointermove,up=target.onpointerup
  let pending,multi=false
  const pair=()=>{
   const [a,b]=points.values(),[x,y]=pos(a),[u,v]=pos(b)
   return [(x+u)/2,(y+v)/2,Math.max(1,Math.hypot(x-u,y-v))]
  }
  target.onpointerdown=e=>{
   if(e.pointerType!=='touch')return down(e)
   target.setPointerCapture(e.pointerId)
   points.set(e.pointerId,e)
   if(points.size===1){
    if(target===cv&&phone.matches){
     if(body.classList.contains('menuOpen')){panel(false);multi=true;return}
     clearTimeout(reveal);pending=e
    }else down(e)
   }else{
    pending=null;multi=true
    if(target===cv&&drag){
     const d=drag;drag=null
     if(d.paint||d.lift)changed(d.old,true)
    }
   }
  }
  target.onpointermove=e=>{
   if(!points.has(e.pointerId))return move(e)
   const prev=points.size===2&&pair()
   points.set(e.pointerId,e)
   if(multi){
    if(prev)zoom(prev,pair())
    return
   }
   if(pending){
    if(Math.hypot(pending.clientX-e.clientX,pending.clientY-e.clientY)<5)return
    down(pending);pending=null
   }
   move(e)
  }
  function end(e,cancel){
   if(!points.delete(e.pointerId)){if(!cancel)up(e);return}
   if(!multi&&!cancel){
    if(pending)down(pending)
    up(e)
   }
   pending=null
   if(!points.size)multi=false
  }
  target.onpointerup=e=>end(e,false)
  target.onpointercancel=e=>end(e,true)
  const lost=target.onlostpointercapture
  target.onlostpointercapture=e=>{end(e,true);lost?.(e)}
 }
 gestures(cv,([x,y,d],[u,v,f])=>{
  spin.pause()
  if(!$("#survey").open&&!tab&&!placing&&f>d&&(flat?plane.zoom:mag)*f/d>=(flat?15:8)){
   const hit=globe.pick(u,v)
   if(hit){panel(false);survey.open(hit.i);return}
  }
  if($('#survey').open)return
  if(flat){panPlane(x,y,u,v);zoomPlane(f/d,u,v);return}
  const before=unproject(x,y)
  mag=clamp(mag*f/d,.65,12);r=Math.min(cw*.36,ch*.401)*mag
  const after=unproject(u,v)
  angle=wrap(angle+(before&&after?before.lon-after.lon:(x-u)*65/r))
  tilt=clamp(tilt+(before&&after?before.lat-after.lat:(v-y)*65/r),-90,90)
  draw()
 })
 gestures($("#surveyStage"),survey.pinch)
 phone.addEventListener('change',layout);layout()
 return {sync,pick,gestures,edit,selectMode:()=>phone.matches&&mode()===2}
})()
