'use strict'
// The action bar holds references, not copies of the player's stacks.
const Trail=(()=>{
 const ids=Object.keys(Seasons.names)
 const hints={ore:'冶铁工坊收购的原矿。可在旧银矿道找到。',iron:'锻造用的精炼金属。要塞需要这种补给。',fish:'沿海捕获的鲜鱼，旅店会收购。',bread:'恢复 40 饱腹和 35 体力，也可以赠给居民。',herbs:'炼金与委托材料，在林地采集。',seed:'春、夏、秋季可种植，三天成熟。',wheat:'两份可烤制面包，也可喂羊。',root:'调配回春露的原料。',bulb:'适合秋冬种植，两天成熟。',wood:'制作工具的木材，矿场和码头需要它。',wool:'可以制作镰刀和月纹符。',tonic:'恢复全部生命与体力。',sickle:'装备后提高收获量。',rune:'装备后降低奔跑消耗。'}
 const art={
 bread:'<path fill="#db8e3e" d="M5 25Q0 15 19 5Q30 0 36 10T20 34Q8 39 5 25Z"/><path stroke="#ffda84" stroke-width="4" d="m11 13 6 5m0-10 7 6m1-9 6 5"/>',
 herbs:'<path fill="#67ad78" d="M17 31Q2 27 4 13Q20 14 17 31M18 29Q16 6 33 4Q33 23 18 29M20 32Q24 18 37 21Q35 33 20 32"/><path stroke="#f3db87" d="m11 37 16-24"/>',
 seed:'<path fill="#ae7041" d="m13 5 14 1-3 7q24 23-4 23T15 13Z"/><path stroke="#ffdc75" stroke-width="3" d="M12 13h15m-8 8 3 7m4-6-1 5"/>',
 bulb:'<path fill="#85b476" d="M20 18 7 6l11 2 1-6 4 8 11-4-11 13Z"/><path fill="#c492c1" d="M19 38Q-4 13 20 14T19 38"/>',
 root:'<path fill="#f0d7b0" d="M19 38Q-6 9 20 12T19 38Z"/><path stroke="#97cb6b" stroke-width="5" d="M20 14 13 4m8 9 7-10"/>',
 wheat:'<path stroke="#e8af47" stroke-width="3" d="M8 37 31 6M14 28 12 17m8 5L18 11m8 4-1-9m-9 21 11 1m-5-8 11 1m-6-8h9"/>',
 wood:'<path fill="#9d5a36" d="M5 21 24 4Q36 3 37 16L17 35Z"/><circle fill="#e7b377" cx="12" cy="27" r="9"/><circle fill="#a06138" cx="12" cy="27" r="4"/><path stroke="#ebaf65" d="M17 20 31 8"/>',
 wool:'<path fill="#f0e3ce" d="M9 30Q0 29 5 18Q2 10 13 10Q21 0 29 11Q40 10 35 22Q40 32 28 31Q19 40 9 30Z"/><path d="M12 17q10-10 15 2t-10 6q-6-8 4-6"/>',
 fish:'<path fill="#70b6bf" d="m4 31 1-12 8 4Q14 4 36 6Q37 26 16 29L16 37Z"/><circle cx="29" cy="12" r="2" fill="#22393c"/>',
 ore:'<path fill="#8094a7" d="m3 27 7-16 14-6 12 12-4 15-18 3Z"/><path fill="#bfdade" d="m10 11 14-6-4 13-15 6M20 18l16-1-4 15Z"/>',
 iron:'<path fill="#afbac3" d="m3 23 22-15 10 3 3 10-21 13-14-3Z"/><path fill="#eef4ee" d="m3 23 22-15 10 3-20 14Z"/><path d="m15 25 2 9"/>',
 tonic:'<path fill="#cceae4" d="M15 5h10v10a12 12 0 1 1-10 0Z"/><path fill="#dc4f58" d="M10 22h20q-2 17-16 10Z"/><path stroke="#c4864a" stroke-width="5" d="M14 6h12"/>',
 sickle:'<path stroke="#c68c55" stroke-width="6" d="M8 36 21 21"/><path fill="#d1e3e6" d="M18 25Q-4 3 32 4Q8 11 24 20L18 25"/>',
 rune:'<path fill="#735da6" d="m20 2 15 18-15 18L5 20Z"/><path fill="#e0e4ff" d="M22 8Q5 24 22 31L30 19Q18 29 22 8Z"/>'}
 const icon=id=>'<svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="#382b22" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true">'+(art[id]||'')+'</svg>'
 function el(parent,tag,cls,label){
  const a=document.createElement(tag);a.className=cls
  if(label!=null)a.textContent=label
  parent.append(a);return a
 }
 function button(parent,label,fn,cls=''){
  const a=el(parent,'button',cls,label);a.onclick=fn;return a
 }
 function tile(parent,id,count,fn,index){
  const a=button(parent,'',fn,'itemTile')
  a.title=id?Seasons.names[id]+' × '+count:'空栏位'
  a.setAttribute('aria-label',a.title)
  if(index!==undefined)el(a,'i','',index+1)
  if(id){
   a.insertAdjacentHTML('beforeend',icon(id))
   el(a,'b','',count)
   if(!count)a.classList.add('spent')
  }
  return a
 }
 function inventory(sim,story,persist){
  const s=sim.s
  s.belt??=['bread','seed','bulb',null,null,null,null,null,null]
  if(!Number.isInteger(s.hand))s.hand=0
  let last='',notice=0
  function draw(){
   const list=s.belt.map(k=>k&&sim.count(k)),sig=JSON.stringify([list,s.belt,s.hand,s.equipped])
   if(last===sig)return
   last=sig
   const row=$('#belt');row.replaceChildren()
   s.belt.forEach((id,i)=>{
    const a=tile(row,id,list[i],()=>i===s.hand?use():select(i),i)
    a.classList.toggle('chosen',i===s.hand)
    if(id&&id===s.equipped)a.classList.add('worn')
   })
  }
  function hint(str){
   const a=$('#handName')
   a.textContent=str;a.hidden=false;clearTimeout(notice);notice=setTimeout(()=>a.hidden=true,1650)
  }
  function select(i){s.hand=(i+9)%9;draw();hint(Seasons.names[s.belt[s.hand]]||'空栏位');persist()}
  const usable=id=>['bread','tonic','sickle','rune'].includes(id)
  function use(id=s.belt[s.hand]){
   let msg
   if(!id||!sim.count(id))msg='栏位为空'
   else if(!usable(id))msg=hints[id]
   else if(id==='sickle'||id==='rune'){
    s.equipped=s.equipped===id?null:id;msg=(s.equipped?'已装备 ':'已卸下 ')+Seasons.names[id]
   }else if(story.energy>=100&&(id==='bread'?s.ranger.food:s.ranger.hp)>=100)msg='无需补充'
   else if(sim.change({[id]:1})){
    if(id==='bread')s.ranger.food=Math.min(100,s.ranger.food+40)
    else s.ranger.hp=100
    story.energy=Math.min(100,story.energy+(id==='tonic'?100:35));msg='体力 '+Math.floor(story.energy)+' / 100'
   }
   draw();persist();hint(msg);return msg
  }
  function bag(panel){
   const layout=el(panel,'div','packLayout'),grid=el(layout,'div','packGrid'),detail=el(layout,'div','packInfo')
   let focus=ids.find(id=>sim.count(id))
   function render(){
    grid.replaceChildren();detail.replaceChildren()
    const list=ids.filter(id=>sim.count(id))
    for(let i=0;i<20;i++){
     const id=list[i],a=tile(grid,id,id&&sim.count(id),()=>{focus=id;render()})
     if(!id)a.disabled=true
     else if(id===focus)a.classList.add('chosen')
    }
    if(!focus){el(detail,'p','','行囊空空');return}
    const id=focus
    detail.insertAdjacentHTML('beforeend',icon(id))
    el(detail,'h3','',Seasons.names[id]+' × '+sim.count(id))
    el(detail,'p','',hints[id])
    if(usable(id))button(detail,s.equipped===id?'卸下':id==='bread'||id==='tonic'?'使用':'装备',()=>{
     const result=use(id)
     if(!sim.count(id))focus=ids.find(k=>sim.count(k))
     render();el(detail,'small','',result)
    })
    el(detail,'small','','选择快捷栏位置')
    const slots=el(detail,'div','bindSlots')
    s.belt.forEach((key,i)=>{
     const a=button(slots,i+1,()=>{
      const prev=s.belt.indexOf(id)
      if(prev>=0)s.belt[prev]=null
      s.belt[i]=prev===i?null:id;s.hand=i
      draw();persist();render()
     })
     a.title=Seasons.names[key]||'空栏位'
     if(id===key)a.classList.add('chosen')
    })
   }
   render()
  }
  function chest(panel,key){
   const pair=el(panel,'div','chestPair')
   function render(){
    pair.replaceChildren()
    const bank=story.chests.get(key)||{bread:1,herbs:1}
    for(const sign of [1,-1]){
     const col=el(pair,'div',''),amount=id=>sign===1?(bank[id]||0):sim.count(id)
     el(col,'h3','',sign===1?'木箱 · 取出':'行囊 · 存入')
     const grid=el(col,'div','packGrid')
     const list=ids.filter(amount)
     for(let i=0;i<Math.max(12,list.length);i++){
      const id=list[i]
      const a=tile(grid,id,id&&amount(id),e=>{
       const n=e.shiftKey?amount(id):1
       for(let j=0;j<n;j++)if(!sim.store(key,id,sign))break
       persist();draw();render()
      })
      if(!id)a.disabled=true
     }
    }
   }
   render();el(panel,'small','','点击转移一件　·　Shift + 点击转移整组')
  }
  return {draw,select,use,bag,chest,scroll:d=>select(s.hand+d)}
 }
 return {el,button,inventory,icon}
})()


// Both maps draw the active tile in its current tangent frame. The terrain
// raster is cached; players, roads and waypoints use the same coordinates.
function travelAtlas(records){
 let prev,chart,waypoint,stamp=-1
 const mini=$('#radar'),{el,button}=Trail
 function prepare(patch){
  if(prev===patch.frame)return
  prev=patch.frame;const pin=records().markedPins?.[patch.id]
  const {terrain:t,source,frame}=patch
  const radius=source.scale*1.1,center=frame.centroid
  const xy=v=>{
   const p=frame.toWorld(v.x,v.y)
   return [(p.x-center.x)/walkScale,(center.y-p.y)/walkScale]
  }
  waypoint=pin?xy(pin):null
  const bg=document.createElement('canvas')
  bg.width=bg.height=1100
  const c=bg.getContext('2d')
  c.translate(550,550);c.scale(550/radius,550/radius)
  c.lineWidth=radius/320;c.lineJoin='round'
  const pos=t.batches[0].pos
  for(let i=0;i<pos.length;i+=9){
   c.beginPath()
   let x=0,y=0
   for(let j=i;j<i+9;j+=3){
    x+=pos[j];y+=pos[j+1]
    c.lineTo(...xy({x:pos[j],y:pos[j+1]}))
   }
   c.closePath()
   c.fillStyle=c.strokeStyle=t.floor.sample(x/3,y/3)?.color||t.b.color||'#9eaa71'
   c.fill();c.stroke()
  }
  const paths=[]
  for(const line of t.routes||[])paths.push(line.map(xy))
  if(t.campTrail)paths.push(t.campTrail.map(xy))
  const graph=t.town?.network
  graph?.edges.forEach((links,i)=>{for(const [j] of links)if(i<j)paths.push([xy(graph.nodes[i]),xy(graph.nodes[j])])})
  const lots=(t.town?.plots||[]).map(h=>({name:h.name,keep:h.keep,shop:h.shop,pt:xy(h.center),
   corners:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>xy(h.p(a*h.w,b*h.b,0)))}))
  chart={project:xy,bg,radius,center,paths,lots,places:(t.places||[]).map(v=>({name:v.name,pt:xy(v.point)})),patch}
 }
 function draw(canvas,origin,r,heading,dots,big){
  const {bg,radius,paths,lots,places}=chart
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,k=Math.min(w,h)/2/r
  const xy=([x,y])=>[w/2+(x-origin[0])*k,h/2+(y-origin[1])*k]
  const show=([x,y])=>x>0&&x<w&&y>0&&y<h
  c.fillStyle='#273939';c.fillRect(0,0,w,h)
  c.drawImage(bg,...xy([-radius,-radius]),radius*2*k,radius*2*k)
  c.fillStyle='#352a1c40';c.fillRect(0,0,w,h)
  c.lineJoin='round';c.lineCap='round'
  c.beginPath()
  for(const path of paths)path.forEach((a,i)=>i?c.lineTo(...xy(a)):c.moveTo(...xy(a)))
  c.strokeStyle='#655137';c.lineWidth=Math.max(4,k*.026);c.stroke()
  c.strokeStyle='#f0ce88';c.lineWidth=Math.max(2,k*.02);c.stroke()
  const label=(str,x,y)=>{
   c.textAlign='center';c.font='bold 17px Microsoft YaHei, sans-serif';c.lineWidth=5
   c.strokeStyle='#23291e';c.strokeText(str,x,y);c.fillStyle='#ffefc4';c.fillText(str,x,y)
  }
  const visible=pt=>{
   if(!records().fog)return true
   const q=chart.patch.frame.toLocal(chart.center.x+pt[0]*walkScale,chart.center.y-pt[1]*walkScale)
   return q&&records().seen[chart.patch.id]?.[[Math.round(q.x*2),Math.round(q.y*2)]]
  }
  for(const lot of lots){
   if(!visible(lot.pt))continue
   if(k<36||!show(xy(lot.pt)))continue
   c.beginPath();lot.corners.forEach(pt=>c.lineTo(...xy(pt)));c.closePath()
   c.fillStyle=lot.keep?'#eab65d':lot.shop?'#a7533d':'#75533d';c.fill()
   c.lineWidth=1.6;c.strokeStyle='#372d22';c.stroke()
   if(big&&k>1500)label(lot.name,...xy(lot.pt))
  }
  for(const point of dots){
   if(!visible(point))continue
   const [x,y]=xy(point);c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fillStyle='#bafff0';c.fill()
   c.strokeStyle='#193c36';c.lineWidth=1.3;c.stroke()
  }
  const used=[]
  for(const {pt,name} of places){
   if(!visible(pt))continue
   const [x,y]=xy(pt)
   if(!show([x,y]))continue
   c.fillStyle='#ffeea5';c.fillRect(x-4,y-4,8,8)
   if(big&&!used.some(([X,Y])=>Math.abs(x-X)<116&&Math.abs(y-Y)<28)){label(name,x,y-11);used.push([x,y])}
  }
  if(records().fog){
   const seen=records().seen[chart.patch.id]||{}
   c.save()
   c.beginPath();c.rect(0,0,w,h)
   for(const key of Object.keys(seen)){
    const [i,j]=key.split(',').map(Number)
    const [x,y]=xy(chart.project({x:i*.5,y:j*.5}))
    c.rect(x-.25*k,y+.25*k,k*.5,-k*.5)
   }
   c.fillStyle='#172b2fd6';c.fill();c.restore()
  }
  if(waypoint){
   let [x,y]=xy(waypoint)
   const scale=big?1:Math.max(1,Math.hypot(x-w/2,y-h/2)/(w*.43))
   x=w/2+(x-w/2)/scale;y=h/2+(y-h/2)/scale
   c.fillStyle='#ffb249';c.strokeStyle='#fff5b1';c.lineWidth=3
   c.beginPath();c.moveTo(x,y-12);c.lineTo(x+8,y);c.lineTo(x,y+12);c.lineTo(x-8,y);c.closePath();c.fill();c.stroke()
  }
  c.save();c.translate(...xy(chart.player));c.rotate(-heading)
  c.beginPath();c.moveTo(0,-18);c.lineTo(12,13);c.lineTo(0,7);c.lineTo(-12,13);c.closePath()
  c.strokeStyle='#153336';c.lineWidth=5;c.stroke();c.fillStyle='#fff';c.fill();c.restore()
 }
 function tick(patch,p,yaw,people,force=false){
  if(!force&&performance.now()-stamp<150)return
  stamp=performance.now();prepare(patch)
  const xy=q=>[(q.x-chart.center.x)/walkScale,(chart.center.y-q.y)/walkScale]
  chart.player=xy(p);chart.heading=yaw
  const seen=records().seen[patch.id]??={}
  const at=patch.frame.toLocal(p.x,p.y)
  if(!at)return
  const i=Math.round(at.x*2),j=Math.round(at.y*2)
  for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++)if(x*x+y*y<=5)seen[[i+x,j+y]]=1
  chart.dots=people.filter(a=>a.kind==='npc'&&!a.house).map(a=>xy(a.pos))
  draw(mini,chart.player,.37,yaw,chart.dots,false)
  $('#pinRange').textContent=waypoint?'◆ '+Math.round(Math.hypot(chart.player[0]-waypoint[0],chart.player[1]-waypoint[1])*parcelRadiusM)+' m':''
 }
 function open(panel,back,global){
  const bar=el(panel,'div','mapBar')
  el(bar,'h3','',$('#surveyName').textContent+' · 地区地图')
  const canvas=el(panel,'canvas','mapSheet');canvas.width=1200;canvas.height=720
  const footer=el(panel,'div','mapBar')
  let r=chart.radius,center=[0,0],drag
  const desc=el(footer,'small')
  function render(){
   draw(canvas,center,r,chart.heading,chart.dots,true)
   desc.textContent='◇ 标记地点　·　蓝点 居民　·　视野高度 '+Math.round(2*r*parcelRadiusM)+' m'
  }
  function scale(ratio){r=clamp(r*ratio,.11,chart.radius*1.2);render()}
  button(bar,'−',()=>scale(1.6));button(bar,'＋',()=>scale(.625))
  button(bar,'我的位置',()=>{center=chart.player.slice();r=.42;render()})
  button(bar,'全区',()=>{center=[0,0];r=chart.radius;render()})
  button(bar,'世界地图',global);button(bar,'关闭 ×',back)
  const rec=records(),pins=rec.markedPins??={}
  const fog=button(footer,rec.fog?'关闭迷雾':'开启迷雾',()=>{rec.fog=!rec.fog;fog.textContent=rec.fog?'关闭迷雾':'开启迷雾';render()})
  button(footer,'清除标记',()=>{waypoint=null;delete pins[chart.patch.id];render()})
  canvas.onwheel=e=>{e.preventDefault();e.stopPropagation();scale(Math.exp(e.deltaY*.0014))}
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,...center];canvas.setPointerCapture(e.pointerId)}
  const delta=e=>[(e.clientX-drag[0])*2*r*1200/720/canvas.clientWidth,(e.clientY-drag[1])*2*r/canvas.clientHeight]
  canvas.onpointermove=e=>{if(drag){const [x,y]=delta(e);center=[drag[2]-x,drag[3]-y];render()}}
  canvas.onpointerup=e=>{
   if(!drag)return
   if(Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5){
    const b=canvas.getBoundingClientRect()
    const x=center[0]+((e.clientX-b.left)/b.width-.5)*2*r*1200/720,y=center[1]+((e.clientY-b.top)/b.height-.5)*2*r
    const pt=chart.patch.frame.toLocal(chart.center.x+x*walkScale,chart.center.y-y*walkScale)
    if(pt){pins[chart.patch.id]={x:pt.x,y:pt.y};waypoint=[x,y]}
   }
   drag=null;render()
  }
  canvas.onpointercancel=()=>drag=null
  render()
 }
 return {tick,open,reset(){chart=prev=waypoint=null;stamp=-1000}}
}
