'use strict'

// Local tangent chart. Picking and drawing use the same spherical frame,
// independent of the globe camera and of cuts in the unfolded map.
const regional=(()=>{
 const box=$('#regional'),map=box.querySelector('canvas'),g=map.getContext('2d')
 const radius=Math.sqrt(atlasIndex.total/(4*pi))
 let showGrid=true
 let axis,east,north,scale,w,h,level,owner,dragging,tap,previous
 function orient(p){
  axis=p.clone().normalize()
  east=V(axis.z,0,-axis.x)
  if(east.lengthSq()<1e-14)east.set(1,0,0)
  east.normalize();north=V().crossVectors(axis,east)
 }
 function point(x,y){
  return axis.clone().addScaledVector(east,x/scale).addScaledVector(north,-y/scale).normalize()
 }
 function project(p){
  const k=scale/p.dot(axis)
  return [k*p.dot(east),-k*p.dot(north)]
 }
 // Interpolate heights on triangles joining three adjacent tile centers.
 // Each triangle belongs to its lowest ID. Adjacent triangles interpolate
 // the same shared edge, regardless of camera position.
 function relief(near){
  const contours=new Path2D()
  for(const id of near){
   const c=cells[id]
   for(let j=0;j<c.near.length;j++){
    const b=c.near[j],a=c.near[(j+1)%c.near.length]
    if(id>b.i||id>a.i)continue
    const tri=[a,b,c].map(t=>[...project(t.axis),world.tiles[t.i][2]*100]).sort((p,q)=>p[2]-q[2])
    const [low,mid,high]=tri
    if(high[2]-low[2]<1)continue
    const [x,y]=low,dx=mid[0]-x,dy=mid[1]-y,u=high[0]-x,v=high[1]-y
    const slope=((mid[2]-low[2])*(v+u)-(high[2]-low[2])*(dx+dy))/(dx*v-dy*u)
    g.fillStyle=slope>0?'#15344a':'#fff8d5'
    g.globalAlpha=Math.min(.24,Math.abs(slope)*scale/radius/220)
    g.beginPath()
    for(const p of tri)g.lineTo(p[0],p[1])
    g.fill()
    function between(a,b,z){
     const t=(z-a[2])/(b[2]-a[2])
     return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]
    }
    for(let z=Math.floor(low[2]/50)*50+50;z<high[2];z+=50){
     contours.moveTo(...between(low,high,z))
     contours.lineTo(...(z<=mid[2]?between(low,mid,z):between(mid,high,z)))
    }
   }
  }
  g.globalAlpha=1;g.strokeStyle='#3646375e';g.lineWidth=1.1;g.stroke(contours)
 }
 function draw(){
  if(!box.open)return
  const d=Math.min(2,devicePixelRatio||1)
  w=map.clientWidth;h=map.clientHeight
  if(!w||!h)return
  if(map.width!==Math.round(w*d)||map.height!==Math.round(h*d)){
   map.width=Math.round(w*d);map.height=Math.round(h*d)
  }
  const km=Math.max(Math.min(w,h)/16,Math.max(w,h)/36)*level
  scale=radius*km
  g.setTransform(d,0,0,d,w*d/2,h*d/2)
  g.clearRect(-w/2,-h/2,w,h)
  owner=closestCell(cells,axis)
  const focus=atlasIndex.locate(axis),near=areaOf(owner,5)
  const borders=new Path2D()
  for(const id of near){
   const c=cells[id],path=new Path2D()
   for(const v of c.corners)path.lineTo(...project(v))
   path.closePath();borders.addPath(path)
   g.fillStyle=biomeFor(id).color
   g.fill(path);g.strokeStyle=g.fillStyle;g.lineWidth=2;g.stroke(path)
  }
  relief(near)
  const regions=new Path2D(),lots=new Path2D(),chosen=new Path2D()
  atlasIndex.nearby(axis,Math.atan(Math.hypot(w,h)/2/scale),(id,x,dx,y,dy)=>{
   function xy(u,v){
    const lon=2*pi*(x+dx*u-.5),s=clamp(2*(y+dy*v)-1,-1,1),c=Math.sqrt(1-s*s)
    return project(V(c*Math.sin(lon),s,c*Math.cos(lon)))
   }
   function rect(path,a,b,v,t){
    // Approximate parallels with extra segments at polar caps.
    const n=Math.max(1,Math.ceil(dx*48))
    path.moveTo(...xy(a,v))
    for(let i=1;i<=n;i++)path.lineTo(...xy(a+(b-a)*i/n,v))
    for(let i=n;i>=0;i--)path.lineTo(...xy(a+(b-a)*i/n,t))
    path.closePath()
   }
   rect(regions,0,1,0,1)
   if((!showGrid||level<1.8)&&id!==focus.region)return
   for(let first of [0,3,7]){
    const n=first===3?4:3
    for(let j=0;j<n;j++){
     const active=id===focus.region&&first+j===focus.lot
     rect(active?chosen:lots,j/n,(j+1)/n,first/10,(first+n)/10)
    }
   }
  })
  if(showGrid){
   g.lineWidth=.65;g.strokeStyle='#273d483b';g.stroke(lots)
   g.lineWidth=.8;g.strokeStyle='#193e4538';g.stroke(regions)
  }
  g.lineWidth=3;g.strokeStyle='#27362c52';g.stroke(borders)
  g.lineWidth=1.5;g.strokeStyle='#fff4ccbd';g.stroke(borders)
  g.fillStyle='#ffda6380';g.fill(chosen);g.strokeStyle='#ffec92';g.stroke(chosen)
  g.textAlign='center';g.font='bold 14px sans-serif';g.lineJoin='round'
  for(const id of near){
   const site=society().byId.get(id)
   if(!site?.name)continue
   const [x,y]=project(cells[id].axis)
   g.lineWidth=4;g.strokeStyle='#25291fd9';g.fillStyle='#fff8dd'
   g.strokeText(site.name,x,y-20);g.fillText(site.name,x,y-20)
  }
  g.beginPath();g.arc(0,0,5,0,2*pi);g.fillStyle='#282a22';g.fill()
  g.strokeStyle='#fff6d6';g.lineWidth=2;g.stroke()
  const x=-w/2+18,y=h/2-122
  g.beginPath();g.moveTo(x,y-5);g.lineTo(x,y);g.lineTo(x+km,y);g.lineTo(x+km,y-5)
  g.strokeStyle='#243331';g.stroke();g.textAlign='left';g.font='12px sans-serif'
  g.strokeText('1 km',x,y-9);g.fillStyle='white';g.fillText('1 km',x,y-9)
  box.querySelector('output').textContent='#'+(owner+1)+' · '+terrains[world.tiles[owner][0]]+' · '+altitude(world.tiles[owner][2])+'\n区域 '+(focus.region+1)+' / 精细地块 '+(focus.lot+1)
 }
 function open(id,p,initial=1){
  if(box.open)return
  spin.pause();window.phoneUI?.closePanel()
  const saved=previous?.world===world&&previous.id===id
  orient(p||(saved?previous.axis:cells[id].axis))
  level=initial;tap=dragging=null;box.showModal();draw()
 }
 function close(){
  dragging=tap=null;box.close()
 }
 function back(){
  close()
  if(flat)plane.zoom=1.6
  else mag=1
  focusPoint({tileId:owner})
 }
 function enter(){
  previous={world,id:owner,axis}
  close();survey.open(owner)
 }
 function zoom(factor,x=0,y=0,u=x,v=y){
  if(!box.open)return
  const next=level*factor
  if(next<.78)return back()
  if(next>=3.6)return enter()
  orient(point(x-u/factor,y-v/factor));level=next;draw()
 }
 map.onpointerdown=e=>{
  map.setPointerCapture(e.pointerId)
  dragging={x:e.clientX,y:e.clientY,moved:false}
 }
 map.onpointermove=e=>{
  if(!dragging)return
  const dx=dragging.x-e.clientX,dy=dragging.y-e.clientY
  if(!dragging.moved&&Math.hypot(dx,dy)<5)return
  dragging={x:e.clientX,y:e.clientY,moved:true};tap=null
  orient(point(dx,dy));draw()
 }
 map.onpointerup=e=>{
  if(dragging&&!dragging.moved){
   const x=e.clientX,y=e.clientY,now=e.timeStamp
   if(tap&&now-tap.time<380&&Math.hypot(x-tap.x,y-tap.y)<26){enter();return}
   orient(point(x-w/2,y-h/2));draw()
   tap={x,y,time:now}
  }
  dragging=null
 }
 map.ondblclick=e=>{if(box.open&&e.button===0)enter()}
 map.onlostpointercapture=()=>{dragging=null}
 window.phoneUI.gestures(map,([,,a],[,,b])=>{
  dragging=tap=null
  zoom((b/a)**1.2)
 })
 box.onwheel=e=>{
  e.preventDefault()
  const delta=e.deltaY*(e.deltaMode===1?20:e.deltaMode===2?h:1)
  zoom(Math.exp(-clamp(delta,-440,440)*.002),e.clientX-w/2,e.clientY-h/2)
 }
 box.oncancel=e=>{e.preventDefault();back()}
 $('#regionGrid').onclick=e=>{
  showGrid=!showGrid;e.currentTarget.setAttribute('aria-pressed',String(showGrid));draw()
 }
 $('#regionBack').onclick=back
 $('#regionEnter').onclick=enter
 $('#regionIn').onclick=()=>zoom(1.55)
 $('#regionOut').onclick=()=>zoom(1/1.55)
 window.addEventListener('resize',draw)
 return {open,zoom}
})()
