'use strict'

const survey=(()=>{
 const box=$('#survey'),back=$('#surveyBack'),stage=$('#surveyStage'),cloud=$('#flightMist')
 const camera=new T.PerspectiveCamera(48,1,.003,260),fly=new T.OrthographicCamera()
 const keys=new Set(),p=V(),ray=new T.Raycaster()
 let src,local,canvas,engine,pointer,go,screenW,screenH,overview,selected,origin
 let timeline=0,dir=0,last=0,tid=0,zoom=0,goal=0,yaw=0,pitch=.29,step=0,facing=0,moving=false
 const prefs={click:false,sense:1,invert:false,fov:70,mark:true,mini:true,first:false}
 try{Object.assign(prefs,JSON.parse(localStorage.getItem('atlas-controls-8')))}catch{}
 const save=()=>{try{localStorage.setItem('atlas-controls-8',JSON.stringify(prefs))}catch{}}
 const atlas=travelAtlas(()=>local.life.hero.r),touch=()=>matchMedia('(pointer:coarse)').matches
 let first=!!prefs.first,free=false,pending=false
 const walkView=()=>box.open&&local&&!dir&&!local.life.talking&&goal<.38
 function capture(temporary=false){
  if((prefs.click&&!temporary)||touch()||locked()||pending||!box.open||local?.life.talking||goal>=.38)return
  free=false
  if(!stage.requestPointerLock)return
  pending=true
  try{stage.requestPointerLock()?.catch(()=>{pending=false})}catch{pending=false}
 }
 document.addEventListener('pointerlockerror',()=>pending=false)
 function dismiss(){
  local.life.close();stage.focus({preventScroll:true});start()
  if(!free)capture()
 }
 function worldView(){
  if(local.life.talking)local.life.close()
  stopTravel();overviewReturn=true;leave()
 }
 function sheet(name){
  if(!box.open||!local||dir)return
  const life=local.life
  if(name==='guide'&&(life.mode==='region'||$('#guide').open))return
  if(life.talking){
   if(life.mode===name)return dismiss()
   life.close()
  }
  stopTravel();unlock();start()
  if(name==='journal'){life.bag();return}
  if(name==='guide'){
   guide.open({onClose(){life.close();stage.focus({preventScroll:true});start();if(!free)capture()}})
   return
  }
  const panel=life.screen(name),{button,el}=Trail
  if(name==='ranger'){life.hero.sheet(panel,dismiss);return}
  if(name==='region'){
   atlas.tick(local.map.current,p,yaw,life.people,true)
   atlas.open(panel,dismiss,worldView)
   return
  }
  el(panel,'strong','','操作与显示')
  function control(title,key,min,max,step){
   const row=el(panel,'label','pref')
   el(row,'span','',title)
   const input=el(row,'input','')
   const value=el(row,'output','')
   if(min===undefined){input.type='checkbox';input.checked=prefs[key]}
   else{Object.assign(input,{type:'range',min,max,step,value:prefs[key]});value.value=prefs[key]}
   input.oninput=()=>{
    prefs[key]=min===undefined?input.checked:Number(input.value)
    if(min!==undefined)value.value=input.value
    save();start()
   }
  }
  control('点击地面移动','click')
  control('鼠标灵敏度','sense',.25,2.5,.05)
  control('垂直反转','invert')
  control('第一人称视野','fov',55,95,1)
  control('显示准星','mark')
  control('显示小地图','mini')
  el(panel,'p','','默认移动鼠标环视，单击画面可锁定指针。启用点击移动后，左键选目的地，拖动转向。')
  el(panel,'small','','WASD 移动　Shift 奔跑　V 人称　L 鼠标　E 或右键 互动　1–9 选物　F 使用　B 行囊　M 地图　空格 俯视　G 世界地图　C 角色　Q 攻击　Z 格挡　X 闪避　R 霜火　H 饮水　? 手册')
  button(panel,'打开疆域手册',()=>sheet('guide'))
  button(panel,'返回旅途',()=>{free=false;dismiss()})
  button(panel,'世界地图',worldView)
 }
 $('#dodgeKey').onclick=dodge
 $('#guardKey').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);keys.add('KeyZ')}
 $('#guardKey').onlostpointercapture=()=>keys.delete('KeyZ')
 $('#swingKey').onclick=()=>local.life.hero.strike(false,camera)
 $('#spellKey').onclick=()=>local.life.hero.strike(true,camera)
 $('#heroKey').onclick=()=>sheet('ranger')
 $('#packKey').onclick=()=>sheet('journal')
 $('#mapKey').onclick=()=>sheet('region')
 $('#controlKey').onclick=()=>sheet('settings')
 $('#guideKey').onclick=()=>sheet('guide')
 function hud(){
  const life=local.life
  box.classList.toggle('distant',goal>=.38)
  box.classList.toggle('clickTravel',prefs.click)
  $('#aim').hidden=!prefs.mark||(prefs.click&&!locked())||zoom>.38
  $('#aim').classList.toggle('focus',!$('#interact').hidden)
  $('#mapKey').hidden=!prefs.mini
  $('#mouseHint').hidden=locked()||touch()
  $('#mouseHint').textContent=prefs.click?'点击移动　·　拖动环视':free?'单击继续环视':'单击锁定鼠标　·　V 人称'
  $('#stamina').textContent=life.stamina+' / 100'
  $('#purse').textContent='◈ '+life.gold
  $('#energyBar').style.width=life.stamina+'%'
  const heading=((Math.round(-yaw*180/pi)%360)+360)%360
  const dirs=['北','东北','东','东南','南','西南','西','西北']
  $('#bearing span').textContent=dirs[Math.round(heading/45)%8]+'　'+String(heading).padStart(3,'0')+'°'
  life.hero.draw()
  life.pack.draw()
  if(zoom<.38)atlas.tick(local.map.current,p,yaw,life.people)
 }
 const viewButton=$('#perspective'),lookButton=$('#look')
 const locked=()=>document.pointerLockElement===stage
 function unlock(){if(locked())document.exitPointerLock()}
 function toggleLook(){
  if(!walkView())return
  free=locked()
  if(locked())return unlock()
  capture(true)
 }
 function perspective(){
  if(!local||dir||local.life.talking)return
  first=!first;prefs.first=first;save();goal=outward=0
  pitch=first?.04:.21
  viewButton.textContent=first?'第一人称':'第三人称'
  start()
 }
 viewButton.onclick=perspective
 lookButton.onclick=toggleLook
 document.addEventListener('pointerlockchange',()=>{
  pending=false
  if(locked()&&(!box.open||local?.life.talking||goal>=.38)){unlock();return}
  if(!locked()&&walkView())free=true
  box.classList.toggle('looking',locked())
  lookButton.textContent=locked()?'L 释放鼠标':'鼠标环视'
  if(!locked()&&box.open)stopTravel()
 })
 function rotate(dx,dy){
  yaw-=dx*.0029*prefs.sense
  pitch=clamp(pitch+dy*.0029*prefs.sense*(prefs.invert?-1:1),first?-1.42:-.92,1.42)
  start()
 }
 document.addEventListener('mousemove',e=>{
  if(walkView()&&(locked()||!free&&!prefs.click&&!touch()&&e.target===stage))rotate(e.movementX,e.movementY)
 })
 let route=[],destination
 let lastVisit,lastTap,overviewReturn=false
 let civil=true,returnReady=false
 const smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t))
 const mix=(a,b,t)=>a+(b-a)*t
 const speed=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?12:1
 const hidden=()=>!box.open
 function dimensions(){
  screenW=box.clientWidth;screenH=box.clientHeight
  if(engine){
   engine.setPixelRatio(Math.min(document.body.classList.contains("phone")?1.25:1.6,devicePixelRatio||1));engine.setSize(screenW,screenH,false)
  }else{
   const d=Math.min(1,1280/screenW)
   canvas.width=Math.round(screenW*d);canvas.height=Math.round(screenH*d)
  }
  camera.aspect=screenW/screenH
  camera.updateProjectionMatrix()
 }
 function spawnBlocked(x,y){
  const {extent,footing,roofs,obstacles}=local.terrain
  if(extent(x,y)>.958)return true
  const floor=footing(x,y)
  if((roofs.sample(x,y)?.z??-Infinity)>floor.z+.051)return true
  return obstacles.some(t=>(x-t.x)**2+(y-t.y)**2<t.r**2)
 }
 function spawn(){
  const {block,span,ports,joints,along,footing}=local.terrain
  p.set(0,0,0);yaw=0;pitch=.28
  if(local.terrain.town&&local.terrain.places){
   const place=local.terrain.places[0]
   p.copy(place.point);yaw=place.heading;pitch=.21
  }else if(local.terrain.town){
   const h=local.terrain.town.plots[0]
   if(h.front)p.copy(h.front).setZ(0)
   else p.set(Math.cos(h.a)*.425,Math.sin(h.a)*.425,0)
   yaw=h.a+pi/2;pitch=.17
  }else if(local.terrain.places?.length&&!span){
   const place=local.terrain.places[0]
   p.copy(place.point);yaw=place.heading;pitch=.18
  }else if(block){
   const indices=[...(ports?.keys()||[])].map(n=>joints.indexOf(n)).filter(j=>j>=0)
   const options=[...indices,...joints.keys()]
   for(const j of options){
    const a=along(j,.5,.89)
    if(!spawnBlocked(a.x,a.y)){p.copy(a);break}
   }
   yaw=Math.atan2(p.x,-p.y);pitch=.16
  }else if(span){
   const sites=society().byId
   const towardsCity=rankOf(sites.get(span.a))>rankOf(sites.get(span.z))
   const start=towardsCity?span.to:span.from,end=towardsCity?span.from:span.to
   const bank=id=>along(joints.indexOf(id),crossingAt(id===span.from?span.first:span.last,local.map.current.id),1)
   const a=bank(start),b=bank(end)
   p.copy(a).lerp(b,.38)
   yaw=Math.atan2(a.x-b.x,b.y-a.y)
  }else{
   const water=local.terrain.b.type===RIVER
   let best=-Infinity
   for(let k=0;k<400;k++){
    const a=k*2.4,d=.82*Math.sqrt(k/400),x=Math.cos(a)*d,y=Math.sin(a)*d
    if(spawnBlocked(x,y))continue
    const here=footing(x,y)
    const f=local.terrain.built?Math.atan2(x,-y):0
    const dx=-Math.sin(f),dy=Math.cos(f)
    let score=-Math.abs(y+.28)-Math.abs(x)*.46
    if(here.hot||water&&here.wet)score-=1.5
    for(const u of [-.25,-.16,.08,.17]){
     if(spawnBlocked(x+dx*u,y+dy*u))score-=.8
     score-=Math.abs(footing(x+dx*u,y+dy*u).z-here.z)*1.7
    }
    if(score>best){p.set(x,y,0);yaw=f;best=score}
   }
  }
  const frame=local.map.current.frame
  const direction=frame.toWorld(p.x-Math.sin(yaw)*.05,p.y+Math.cos(yaw)*.05)
  frame.toWorld(p.x,p.y,0,p)
  yaw=Math.atan2(p.x-direction.x,direction.y-p.y)
  facing=yaw;go=null;keys.clear()
  local.map.advance(p)
 }
 function load(keep=false){
  const q=keep&&local.map.current.frame.toLocal(p.x,p.y)
  if(q)q.add(local.map.current.frame.anchor)
  local?.dispose()
  local=surveyScene({i:selected,renderer:engine},civil)
  bindLife()
  if(q)q.sub(local.map.current.frame.anchor)
  if(q)local.map.current.frame.toWorld(q.x,q.y,0,p)
  const resume=!keep&&lastVisit?.world===world&&lastVisit.id===selected
  if(resume){
   const {x,y}=lastVisit.q
   local.map.current.frame.toWorld(x,y,0,p)
   yaw=lastVisit.yaw;pitch=lastVisit.pitch;facing=lastVisit.facing
  }
  if(q||resume)local.refreshDetail(p)
  if((!q&&!resume)||local.map.blocked(p.x,p.y))spawn()
  else{go=null;local.map.advance(p)}
  showInfo()
 }
 const stick=$('#stick'),runButton=$('#sprint')
 let finger=null,sx=0,sy=0
 function releaseStick(){
  finger=null;sx=sy=0
  stick.firstChild.style.transform=''
 }
 function steer(e){
  if(e.pointerId!==finger)return
  const b=stick.getBoundingClientRect()
  const x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2
  const length=Math.hypot(x,y),scale=Math.max(length,b.width*.32)
  sx=length<6?0:x/scale;sy=length<6?0:-y/scale
  stick.firstChild.style.transform='translate('+sx*b.width*.32+'px,'+(-sy*b.height*.32)+'px)'
  start()
 }
 stick.onpointerdown=e=>{
  if(finger!==null||dir||!local||local.life.talking)return
  stopTravel();finger=e.pointerId;stick.setPointerCapture(finger);steer(e)
 }
 stick.onpointermove=steer
 stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
  if(e.pointerId===finger)releaseStick()
 }
 runButton.onclick=()=>runButton.setAttribute('aria-pressed',runButton.getAttribute('aria-pressed')!=='true')
 function stopTravel(){
  releaseStick()
  go=null;route=[];destination=null;keys.clear()
  if(local){local.life.target=null;local.life.hero.block(false)}
 }
 function bindLife(){
  stopTravel()
  const life=local.life
  life.resume=()=>{stage.focus({preventScroll:true});if(!life.talking&&!free)capture();start()}
  life.roomChanged=h=>{
   box.classList.toggle('indoors',!!h)
   if(h)$('#surveyName').textContent=h.name
   else showInfo()
  }
  life.use=()=>{stage.focus({preventScroll:true});stopTravel();life.interact();start()}
  life.walk=f=>{
   stopTravel()
   go=local.map.current.frame.toWorld(f.x,f.y).setZ(0);goal=0;start()
  }
  life.visit=place=>{
   if(dir||life.inside||life.talking)return
   const patch=local.map.current,frame=patch.frame,q=place.point
   const target=frame.toWorld(q.x,q.y)
   if(local.map.blocked(target.x,target.y))return
   stage.focus({preventScroll:true});stopTravel()
   p.copy(target);local.map.advance(p)
   const aim=frame.toWorld(q.x-.05*Math.sin(place.heading),q.y+.05*Math.cos(place.heading))
   yaw=facing=Math.atan2(p.x-aim.x,aim.y-p.y);pitch=.125
   goal=outward=0;lastTap=null;start()
  }
  life.choose=item=>{
   stage.focus({preventScroll:true})
   stopTravel()
   const patch=local.map.current,town=patch.terrain.town,frame=patch.frame
   const q=frame.toLocal(p.x,p.y),end=frame.toLocal(item.pos.x,item.pos.y)
   if(!end)return
   const path=town.network.path(q,end)
   if(!path.length)return
   route=path.slice(1).map(v=>frame.toWorld(v.x,v.y).setZ(0))
   go=route.shift();destination=life.target=item;start()
  }
 }
 function showInfo(){
  const src=local.map.current.source
  selected=src.i
  const b=local.terrain.b
  const title=civil&&src.plan.spans.has(selected)?'跨河桥':civil&&rankOf(src.site)?src.site.name:b.name
  $('#surveyName').textContent=title
  $('#surveyMeta').textContent='地块 #'+String(selected+1).padStart(4,'0')+(src.scale>1?' · 100 km² · ':'　/　'+terrains[b.type]+'　/　')+altitude(world.tiles[selected][2])
  $('#surveyLocation').textContent=fmt(geo(src.c.axis))
  $('#surveyLayer').textContent=civil?'查看自然地形':'显示文明'
  $('#surveyLayer').hidden=false
 }
 function open(id){
  if(id<0||!world.tiles[id]||!hidden()||dialog.open)return
  spin.pause();selected=id
  if(flat&&!activeGrid()[id].shown)focusPoint({tileId:id})
  src=globe.survey(id);engine=src.renderer;canvas=src.canvas
  origin=canvas.parentNode
  civil=true;returnReady=false;lastTap=null;overviewReturn=false
  overview=src.camera.clone()
  stage.prepend(canvas)
  box.showModal();stage.focus({preventScroll:true});dimensions()
  outward=0;zoom=goal=0;timeline=0;dir=1;moving=false
  pointer=null;go=null
  box.classList.add('flying')
  $('#surveyMode').textContent='正在接近地表'
  try{load()}catch(e){finish();throw e}
  free=false;viewButton.textContent=first?'第一人称':'第三人称';capture()
  last=performance.now();animate(last)
 }
 function locate(){
  const index=world.sites.findIndex(s=>s.tileId===selected)
  if(!tab&&index>=0)sel[0]=index
  else if(tab&&tab!==CIV)tab=1
  if(tab===1)op=5
  if(tab&&document.body.classList.contains('panorama'))setPanels(true)
  turning=false;placing='';civBrush='';hoverId=-1
  adjustId=selected
  if(overviewReturn){
   if(flat)plane.zoom=1.6
   else{mag=1;r=Math.min(cw*.36,ch*.401)}
  }
  focusPoint({tileId:selected})
  returnReady=true
 }
 function reverseFlight(){
  locate()
  // Refresh the far side of the cloud transition at the destination,
  // including projected maps where it may have been outside the viewport.
  globe.render(true)
  src=globe.survey(selected)
  overview=src.camera.clone()
  dimensions()
 }
 function finish(){
  unlock();atlas.reset();pointer=null
  cancelAnimationFrame(tid);tid=0;dir=0
  if(!returnReady)locate()
  const q=local?.map.current.frame.toLocal(p.x,p.y)
  lastVisit=q&&!local.life.inside&&civil?{world,id:selected,q,yaw,pitch,facing}:null
  box.classList.remove('wide','country')
  $('#longRoads').removeAttribute('d')
  stopTravel();box.classList.remove("indoors");local?.dispose();local=null
  if(engine){engine.shadowMap.enabled=false;engine.setClearColor(0,0)}
  origin.prepend(canvas)
  src.restore();box.close();src=null
  keys.clear();pointer=null;go=null;spin.pause(5500)
  box.style.clipPath='none'
  const url=new URL(location.href)
  if(url.protocol.startsWith('http')){
   url.searchParams.set('tile',selected+1);history.replaceState(history.state,'',url)
  }
  show();inspectParcel(selected)
 }
 function leave(){
  unlock()
  if(!box.open||dir<0)return
  if(local.life.talking){dismiss();return}

  if(dir===1||speed()>1)return finish()
  dir=-1;go=null;keys.clear()
  box.classList.add('flying')
  $('#surveyMode').textContent='返回大地图'
  last=performance.now();start()
 }
 function edit(which){
  const id=selected
  finish()
  if(which==='note')return editCell(id,world.sites.findIndex(s=>s.tileId===id))
  if(document.body.classList.contains("phone"))return window.phoneUI.edit(id)
  switchTo(which);adjustId=id;turning=false
  if(which===1)op=5
  show()
 }
 function render(scene,cam,parts){
  cam.updateMatrixWorld()
  if(engine)engine.render(scene,cam)
  else{
   if(!parts){
    scene.updateMatrixWorld()
    parts=[];scene.traverseVisible(o=>{if(o.isMesh)parts.push(o)})
   }
   rasterize(canvas,parts,cam,true)
  }
 }
 // Fly the original 3D atlas camera to the selected face. At the cloud
 // layer we switch from planetary coordinates to the local perspective.
 function approach(v){
  const u=smooth(v),{c,rect,focus}=src
  const front=flat?new T.Quaternion():new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(c.east,c.north,c.axis))
  fly.quaternion.copy(overview.quaternion).slerp(front,u)
  const drift=V(screenW/2-rect.left-rect.width/2,rect.top+rect.height/2-screenH/2,0).divideScalar(r).applyQuaternion(overview.quaternion)
  const target=drift.lerp(focus,smooth(v*1.52))
  fly.position.copy(V(0,0,6).applyQuaternion(fly.quaternion)).add(target)
  const scale=r*Math.pow(Math.min(screenH,screenW)*.345/(r*src.s),u)
  const w=screenW/(2*scale),h=screenH/(2*scale)
  Object.assign(fly,{left:-w,right:w,top:h,bottom:-h})
  fly.updateProjectionMatrix()
  const a=1-smooth(v*3)
  box.style.clipPath='inset('+[rect.top,screenW-rect.right,screenH-rect.bottom,rect.left].map(x=>Math.max(0,x*a)+'px').join(' ')+')'
  if(engine)engine.shadowMap.enabled=false
  render(src.scene,fly,src.visibleParts)
 }
 const evadeDir=V()
 function dodge(){
  if(!walkView()||!local.life.hero.dodge())return
  const x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+sx
  const y=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+sy
  evadeDir.set(x,y||(!x?-1:0),0).normalize().applyAxisAngle(V(0,0,1),yaw)
  route=[];go=destination=local.life.target=null
 }
 function move(dt){
  const dx=sx+(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)
  const dy=sy+(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)
  const angle=yaw*(1-smooth((zoom-.62)/.38))
  const delta=V(dx*Math.cos(angle)-dy*Math.sin(angle),dx*Math.sin(angle)+dy*Math.cos(angle))
  const hero=local.life.hero
  hero.block(keys.has('KeyZ'))
  if(hero.dodging)delta.copy(evadeDir)
  if(dx||dy){route=[];go=destination=local.life.target=null}
  if(go){
   delta.copy(go).sub(p).setZ(0)
   if(delta.length()<.013){
    go=route.shift();delta.set(0,0,0)
    if(!go&&destination){
     const item=destination;stopTravel();goal=0;if(item.kind==='npc')local.life.interact(item);else{const aim=local.map.current.frame.toWorld(item.center.x,item.center.y);yaw=facing=Math.atan2(p.x-aim.x,aim.y-p.y);pitch=.15}
    }
   }
  }
  moving=false
  if(delta.lengthSq()>0){
   const running=destination||local.life.rested&&(keys.has('ShiftLeft')||keys.has('ShiftRight')||finger!==null&&runButton.getAttribute('aria-pressed')==='true')
   const stride=Math.min(go?delta.length():Infinity,dt*(hero.dodging?.56:hero.pace*(hero.defending?.46:1)*(local.life.inside?.17:running?.89:.32)))
   delta.normalize().multiplyScalar(stride)
   facing=Math.atan2(-delta.x,delta.y)
   const alternatives=[[delta.x,delta.y],[delta.x,0],[0,delta.y]]
   if(!go)for(const a of [.61,-.61,1.05,-1.05]){
    alternatives.push([delta.x*Math.cos(a)-delta.y*Math.sin(a),delta.x*Math.sin(a)+delta.y*Math.cos(a)])
   }
   for(const [x,y] of alternatives){
    const X=p.x+x,Y=p.y+y
    if(Math.hypot(x,y)<stride*.1)continue
    const parts=Math.max(1,Math.ceil(Math.hypot(x,y)/.018))
    let obstruction=local.life.obstructs(p.x,p.y,X,Y)
    for(let k=1;k<=parts;k++)if(local.map.blocked(p.x+x*k/parts,p.y+y*k/parts)){obstruction=true;break}
    if(obstruction)continue
    if(!hero.dodging&&running&&!destination&&!local.life.inside)local.life.exert(Math.hypot(x,y))
    p.x+=x;p.y+=y;step+=Math.hypot(x,y)*64;moving=true;break
   }
   if(!moving){go=destination=local.life.target=null;route=[]}
   else if(local.map.advance(p,go))showInfo()
  }
 }
 function locator(wide,az){
  const opacity=smooth((wide-.58)/.42)
  $('#surveyLocator').style.opacity=opacity
  if(!opacity)return
  const {terrain,frame,source}=local.map.current
  const points=terrain.ring.map((a,j)=>{
   const q=frame.toWorld(a.x,a.y,source.seams[j](0)).project(camera)
   return [(q.x+1)*screenW/2,(1-q.y)*screenH/2].join(',')
  })
  $('#surveyOutline').setAttribute('points',points.join(' '))
  if(terrain.routes){
   // Retain thin routes at a readable width at kilometre viewing distances.
   let path=''
   if(wide>.82)for(const patch of local.map.patches.values()){
    for(const line of patch.terrain.routes){
     line.forEach((v,j)=>{
      const q=patch.frame.toWorld(v.x,v.y,v.z+patch.source.baseZ).project(camera)
      path+=(j?'L':'M')+((1+q.x)*screenW/2).toFixed(1)+' '+((1-q.y)*screenH/2).toFixed(1)
     })
    }
   }
   $('#longRoads').setAttribute('d',path)
  }
  const marker=local.actor.position.clone().project(camera)
  $('#surveyWalker').setAttribute('transform','translate('+((1+marker.x)*screenW/2)+' '+((1-marker.y)*screenH/2)+') rotate('+((az-facing)/deg)+')')
 }
 function localFrame(v){
  const {map}=local
  const lift=1-.55*smooth((v-.055)/.54)-.45*smooth((v-.52)/.48)
  const z=zoom+(1-zoom)*lift,wide=smooth((z-.46)/.54)
  const close=1-smooth(z*2.9)
  const az=yaw*(1-smooth((z-.62)/.38)),height=map.at(p.x,p.y).z
  const target=V(p.x,p.y,height+.084)
  const scale=map.current.source.scale
  const full=Math.min(5.32,5.32/camera.aspect,Math.max(3.11,2.48/camera.aspect))*walkScale
  let dist=.526*Math.pow(full/.526,z),elev=mix(pitch,pi/2,smooth(z))
  if(z>.63)dist=Math.max(dist,mix(1.36,full,smooth((z-.63)/.37)))
  // Give streets room in the middle of the gesture. The final part
  // pulls back over the entire countryside without changing scenes.
  if(scale>1)dist*=Math.pow(scale,smooth((z-.69)/.31))
  // Frame the entire town at street-map zoom, even when the traveler
  // entered through a gate. The character never leaves their actual spot.
  if(scale>1&&map.current.terrain.town){
   const center=map.current.frame.origin
   const range=Math.hypot(p.x-center.x,p.y-center.y)/walkScale
   const frame=smooth((z-.64)/.11)*(1-smooth((range-1.1)/.55))
   const focus=frame*(1-smooth((z-.75)/.09))
   const fit=walkScale*Math.max(2.78,2.35/camera.aspect)
   dist=Math.max(dist,fit*frame)
   target.x=mix(target.x,center.x,focus)
   target.y=mix(target.y,center.y,focus)
  }
  if(scale>1&&z>.84){
   const c=map.current.frame.centroid,t=smooth((z-.84)/.16)
   target.x=mix(target.x,c.x,t);target.y=mix(target.y,c.y,t)
  }
  if(lift>.001)dist*=1+.08*lift
  camera.fov=48-45*wide+(scale>1?clamp(1-camera.aspect,0,.65)*36*close:0)
  dist*=Math.tan(24*deg)/Math.tan(camera.fov*deg/2)
  // A near plane sized for shoulder view loses depth precision when the
  // camera rises to the near-orthographic overhead view.
  camera.near=Math.max(.004,dist*.035)
  camera.far=dist+Math.max(32,walkScale*(maxLevel*100/parcelRadiusM+3*scale))
  camera.updateProjectionMatrix()
  const a=Math.sin(az),d=-Math.cos(az)
  // Raise the boom before it enters a slope or a roof immediately behind
  // the character. The atlas camera and its magnification remain untouched.
  const localPos=map.current.frame.toLocal(p.x,p.y)
  const underground=localPos&&map.current.terrain.tunnels?.some(t=>Math.abs(localPos.x-t.x)<.055&&localPos.y-t.y>t.from-.018&&localPos.y-t.y<t.to)
  const eye=first||underground?1-smooth(z/.23):0
  target.z+=.029*(1-eye)*close-.009*eye
  dist*=1-eye
  if(z<.65&&eye<1){
   const town=map.current.terrain.town
   if(town){
    const home=local.life.inside
    if(home){
     const q=map.current.frame.toLocal(p.x,p.y)
     const depth=smooth((home.b-home.coords(q.x,q.y).y)/.028)
     dist=mix(dist,Math.min(dist,.28),depth)
     elev=mix(elev,clamp(elev,.31,.46),depth)
    }
    for(let k=1;k<=30;k++){
     const t=dist*k/30,range=t*Math.cos(elev)
     const q=map.current.frame.toLocal(p.x+a*range,p.y+d*range)
     if(q&&town.walls(q.x,q.y,.001)){dist=Math.max(.034,t-.015);break}
    }
   }
   for(let k=1;k<=12;k++){
    const t=k/12,range=t*dist*Math.cos(elev)
    const x=p.x+a*range,y=p.y+d*range
    const ground=map.at(x,y)
    if(!ground)break
    const top=Math.max(ground.z,ground.roof)
    if(top+.018>target.z+Math.sin(elev)*dist*t){
     dist*=Math.max(0,t-1/12);break
    }
   }
  }
  if(eye>0){
   camera.fov+=(prefs.fov-48)*eye;camera.near=.003;camera.updateProjectionMatrix()
  }
  camera.position.copy(target).addScaledVector(V(a*Math.cos(elev),d*Math.cos(elev),Math.sin(elev)),dist)
  camera.rotation.set(pi/2-elev,0,az,'ZXY')
  local.pose(p,facing,step,moving,close)
  local.actor.visible=dist>.082
  local.hands(camera,eye>.95,step,moving)
  local.clearView(camera,z<.56)
  box.style.setProperty('--sky',close)
  if(engine){
   engine.shadowMap.enabled=!document.body.classList.contains("phone");engine.shadowMap.type=T.PCFSoftShadowMap
  }
  render(local.scene,camera)
  locator(wide,az)
  local.life.draw(camera,wide,z)
 }
 function start(){if(!tid){last=performance.now();tid=requestAnimationFrame(animate)}}
 function animate(now){
  tid=0
  if(hidden())return
  // A queued frame may predate the input that started the return flight.
  // Keep motion steps bounded, but let camera transitions follow elapsed time.
  const elapsed=Math.max(0,(now-last)/1000),dt=Math.min(elapsed,.078)
  last=Math.max(last,now)
  if(dir){
   timeline=clamp(timeline+elapsed*speed()*(dir>0?.65:-.85),0,1)
   if(timeline<=0&&dir<0)return finish()
   if(dir>0&&timeline===1){
    dir=0;box.classList.remove('flying')
   }
  }
  if(dir>=0)local.map.pump()
  if(!dir&&!local.life.talking)move(dt)
  if(locked()&&(goal>=.38||local.life.talking))unlock()
  local.life.tick(p,dt,!dir&&zoom<.38&&(!prefs.click||locked())&&!touch()?camera:null,!dir&&zoom<.38)
  if(dir<0&&timeline<.32&&!returnReady)reverseFlight()
  const blend=1-Math.exp(-dt*9)
  zoom+=blend*(goal-zoom)
  if(Math.abs(zoom-goal)<.0008)zoom=goal
  if(timeline<.32)approach(timeline/.32)
  else{
   box.style.clipPath='none'
   localFrame((timeline-.32)/.68)
  }
  cloud.style.opacity=smooth(1-Math.abs(timeline-.32)/.095)
  if(!dir){
   hud()
   const quarter=local.terrain.places&&local.terrain.town&&Math.hypot(p.x-local.map.current.frame.origin.x,p.y-local.map.current.frame.origin.y)<1.1*walkScale
   const framed=quarter&&zoom>=.73&&zoom<=.805
   $('#surveyQuarter').hidden=!quarter||framed
   box.classList.toggle('quarter',!!framed)
   box.classList.toggle('wide',zoom>.88||!!framed)
   box.classList.toggle('country',!!local.terrain.places&&zoom>.84)
   $('#surveyMode').textContent=local.life.inside?(local.life.inside.floors>1?(local.life.inside.level+1)+' 层 · '+local.life.inside.rooms[local.life.inside.level].name:'室内'):framed?'街区俯视':zoom>.85&&local.terrain.places?'点地标前往':zoom>.94?'周边全景':zoom>.38?'斜视地形':local.actor.children.some(o=>o.visible&&o.name==='raft')?'水面视角':first?'第一人称':'第三人称'
   const source=local.map.current.source
   const hit=local.map.at(p.x,p.y),currentHeight=hit.z/walkScale-source.baseZ
   const climate=local.map.current.terrain.climateAt(hit.local.x,hit.local.y,currentHeight)
   $('#surveyLocation').textContent=local.life.inside?.loft?local.life.inside.zone+'　/　'+(local.life.inside.level===0?'右侧上楼':local.life.inside.level===local.life.inside.floors-1?(local.life.inside.level%2?'右侧下楼':'左侧下楼'):local.life.inside.level%2?'左上 · 右下':'右上 · 左下'):Math.round(climate.altitude)+' 米 · '+Math.round(climate.temperature)+' °C · '+climate.belt+'　/　'+fmt(geo(source.c.axis))
   if(local.terrain.places&&!local.life.inside){
    const {x,y}=hit.local
    const near=local.terrain.places.find(p=>Math.hypot(p.point.x-x,p.point.y-y)<.65)
    const name=near?.name||local.terrain.town&&source.site.name||local.terrain.b.name
    if($('#surveyName').textContent!==name)$('#surveyName').textContent=name
   }
   $('#surveyView').textContent=framed?'地块全景':goal>.52?'回到人物':local.terrain.places?'地块全景':'俯视全图'
  }
  if(dir||local.life.busy||local.map.pending||go||moving||sx||sy||keys.size||zoom!==goal)tid=requestAnimationFrame(animate)
 }
 // Retain the excess past the overview in the target, independently
 // of the animation speed. One continuous gesture can cross both levels.
 let outward=0
 function zoomSurface(amount){
  if(dir||!local||local.life.talking||local.life.inside)return
  const next=goal+amount+(amount>0?outward:0)
  outward=Math.max(0,next-1)
  if(outward>=.06){
   outward=0;overviewReturn=true;leave();return
  }
  goal=clamp(next,0,1);start()
 }
 function toggleView(){outward=0;goal=box.classList.contains('quarter')?1:goal>.52?0:1;start()}
 function reset(){outward=0;stopTravel();spawn();goal=0;start()}
 back.onclick=leave
 $('#surveyView').onclick=toggleView
 $('#surveyQuarter').onclick=()=>{outward=0;goal=.75;start()}
 $('#surveyReset').onclick=reset
 $('#surveyLayer').onclick=()=>{civil=!civil;load(true);start()}
 $('#journalButton').onclick=()=>sheet('journal')
 $('#surveyNote').onclick=()=>edit('note')
 $('#surveyIn').onclick=()=>zoomSurface(-.15)
 $('#surveyOut').onclick=()=>zoomSurface(.15)
 stage.oncontextmenu=e=>e.preventDefault()
 stage.onmousedown=e=>{
  if(walkView()&&locked()&&e.button===0)local.life.hero.strike(false,camera)
  if(walkView()&&locked()&&e.button===2){e.preventDefault();local.life.use()}
 }
 stage.onpointerdown=e=>{
  if(dir||pointer||local.life.talking||locked())return
  if(e.pointerType==='mouse'&&goal<.38){
   if(e.button===2){e.preventDefault();local.life.use();return}
   if(!prefs.click){capture();return}
  }
  stage.setPointerCapture(e.pointerId)
  pointer={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false}
 }
 stage.onpointermove=e=>{
  if(!pointer||pointer.id!==e.pointerId||dir)return
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
  if(!pointer.moved&&Math.hypot(dx,dy)<3)return
  pointer={id:pointer.id,x:e.clientX,y:e.clientY,moved:true}
  outward=0
  if(goal>.93)goal=.61
  rotate(dx*2,dy*1.7)
  start()
 }
 stage.onpointerup=e=>{
  if(pointer?.id!==e.pointerId)return
  if(!pointer.moved&&!dir&&!local.life.inside){
   const now=e.timeStamp
   if(lastTap&&now-lastTap.time<380&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<26){
    pointer=null;lastTap=null;stopTravel();overviewReturn=false;leave();return
   }
   lastTap={time:now,x:e.clientX,y:e.clientY}
   stopTravel()
   ray.setFromCamera({x:e.clientX/screenW*2-1,y:1-e.clientY/screenH*2},camera)
   const hit=ray.intersectObjects(local.landscape,false)[0]
   if(hit){go=hit.point.clone().setZ(0);start()}
  }
  pointer=null
 }
 stage.onlostpointercapture=()=>{pointer=null}
 box.onwheel=e=>{
  if(local?.life.talking)return
  e.preventDefault()
  const delta=e.deltaY*(e.deltaMode===1?20:e.deltaMode===2?screenH:1)
  if(locked()&&goal<.38&&!e.ctrlKey)local.life.pack.scroll(Math.sign(delta))
  else zoomSurface(clamp(delta*.002,-.4,.4))
 }
 box.oncancel=e=>e.preventDefault()
 document.addEventListener("keydown",e=>{
  if(!box.open)return
  if($('#guide').open)return
  e.stopPropagation()
  if(dir)return
  if(e.code==='Escape'){
   e.preventDefault()
   if(local.life.talking)dismiss()
   else if(locked()){free=true;unlock()}
   else if(goal>=.38){goal=outward=0;capture();start()}
   else sheet('settings')
   return
  }
  if(e.target.matches('input,select,textarea'))return
  if(e.repeat&&!['KeyW','KeyA','KeyS','KeyD'].includes(e.code))return
  if(e.key==='?'){e.preventDefault();if(!e.repeat)sheet('guide');return}
  if(e.code==='KeyC'){sheet('ranger');return}
  if(e.code==='KeyP'||e.code==='KeyM'||e.code==='KeyB'||e.code==='KeyI'){
   e.preventDefault()
   sheet(e.code==='KeyP'?'settings':e.code==='KeyM'?'region':'journal')
   return
  }
  if(local.life.talking)return
  if(walkView()&&e.code==='KeyX'){dodge();return}
  if(walkView()&&e.code==='KeyZ'){keys.add('KeyZ');return}
  if(walkView()&&['KeyQ','KeyR'].includes(e.code)){local.life.hero.strike(e.code==='KeyR',camera);return}
  if(walkView()&&e.code==='KeyH'){local.life.hero.drink();return}
  if(e.code==='KeyG'){worldView();return}
  if(/^Digit[1-9]$/.test(e.code)){local.life.pack.select(+e.code[5]-1);return}
  if(e.code==='KeyF'){local.life.pack.use();return}
  if(e.code==='KeyV'||e.code==='KeyL'){
   e.preventDefault()
   if(!e.repeat)(e.code==='KeyV'?perspective:toggleLook)()
   return
  }
  if(e.code==='KeyE'){e.preventDefault();if(!e.repeat)local.life.use();return}
  if(!local.life.inside&&e.code==='Space'&&!e.repeat){e.preventDefault();toggleView();if(goal===0)capture()}
  if(!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowRight','ArrowLeft','ShiftLeft','ShiftRight'].includes(e.code))return
  e.preventDefault();keys.add(e.code);start()
 },true)
 document.addEventListener("keyup",e=>keys.delete(e.code),true)
 window.addEventListener('blur',stopTravel)
 window.addEventListener('resize',()=>{if(box.open){dimensions();start()}})
 function pinch(a,b){
  pointer=null
  if(dir||!local||local.life.inside||local.life.talking)return
  zoomSurface(Math.log(a[2]/b[2])*1.25)
 }
 return {open,pinch}
})()

