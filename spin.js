'use strict'

// Inertial motion affects only the spherical camera. Velocities are degrees
// per second and exponential drag is integrated over actual frame time.
const spin=(()=>{
 let enabled=true,inside=false,vx=0,vy=0,holdUntil=0,last=0,px=null,py=null
 function pause(ms=1000){
  vx=vy=0;holdUntil=performance.now()+ms
 }
 function pointer(e){
  if(e){px=e.clientX;py=e.clientY}
  if(px===null||flat||!r)return
  const b=cv.getBoundingClientRect()
  const hit=px>=b.left&&px<=b.right&&py>=b.top&&py<=b.bottom&&
   Math.hypot(px-b.left-cw/2,py-b.top-ch/2)<=r*1.035
  if(inside&&!hit)holdUntil=performance.now()+850
  inside=hit
 }
 function start(e,d){
  pointer(e)
  d.wasSpinning=Math.hypot(vx,vy)>8
  pause()
  d.time=e.timeStamp;d.vx=d.vy=0
 }
 function move(d,e,dx,dy){
  const dt=Math.max(6,e.timeStamp-d.time)
  const k=1-Math.exp(-dt/39)
  d.vx+=(-dx*65000/(r*dt)-d.vx)*k
  d.vy+=(dy*65000/(r*dt)-d.vy)*k
  d.time=e.timeStamp
 }
 function release(d,e){
  pointer(e)
  if(flat||d.paint||d.lift||!d.moved)return
  const age=Math.max(0,e.timeStamp-d.time)
  if(age>115)return
  const speed=Math.hypot(d.vx,d.vy)
  if(speed<14)return
  const k=Math.min(1,245/speed)*Math.exp(-age/80)
  vx=d.vx*k;vy=d.vy*k
 }
 function frame(now){
  requestAnimationFrame(frame)
  if(flat||drag||dialog.open||$('#regional')?.open||$('#survey')?.open||document.hidden){last=now;return}
  const gliding=!!(vx||vy)
  if(!gliding&&(!enabled||inside||now<holdUntil)){last=now;return}
  if(now-last<(gliding?12:32))return
  const dt=Math.min(.08,(now-last)/1000);last=now
  if(gliding){
   const decay=Math.exp(-1.5*dt),delta=(1-decay)/1.5
   angle=wrap(angle+vx*delta);tilt=clamp(tilt+vy*delta,-90,90)
   vx*=decay;vy*=Math.abs(tilt)===90?0:decay
   if(Math.hypot(vx,vy)<.95)pause(500)
  }else angle=wrap(angle+dt*1.65/Math.max(1,mag))
  draw()
 }
 function init(){
  document.addEventListener('pointermove',pointer,{passive:true})
  cv.addEventListener('pointerenter',pointer)
  window.addEventListener('resize',()=>pointer())
  document.documentElement.addEventListener('pointerleave',()=>{inside=false;px=py=null})
  document.addEventListener('visibilitychange',()=>pause())
  const toggle=$('#rotate')
  toggle.onclick=()=>{
   enabled=!enabled;pause(0)
   toggle.setAttribute('aria-pressed',enabled)
   toggle.textContent=enabled?'自转 · 开':'自转 · 关'
  }
  pause(1200);requestAnimationFrame(frame)
 }
 return {init,pause,start,move,release,pointer}
})()

