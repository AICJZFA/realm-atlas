'use strict'
const cv=$('#overlay'),ctx=cv.getContext('2d'),ink='#4e4b42',paper='#dad4bb'
const tabs=['地图','地形','国家','阵营','文明区域'],dialog=$('dialog'),form=$('form')
let angle=-22,tilt=25,mag=1,cw,ch,r,drag=null,placing='',brush=1,erase=false
let paintStyle='',lastPaint=-1,op=0,placeLevel=1,hoverId=-1,turning=false
let inspected=-1
const card=document.createElement('section')
card.id='parcel';card.hidden=true;document.body.append(card)
function dismissParcel(){card.hidden=true;inspected=-1}
let surface='globe',flat=false,adjustId=-1
const plane={x:0,y:0,pitch:0,yaw:0,zoom:1,focusZ:0}
function resetPlane(){
 Object.assign(plane,{x:0,y:0,pitch:0,yaw:0,zoom:1,focusZ:0})
 faceLocation()
}
// Convert pointer coordinates to the plane without changing its scale.
function planePoint(x,y){
 const a=plane.yaw*deg,u=x/r,v=-y/(r*Math.cos(plane.pitch*deg))
 return V(u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a),0)
}
function scrollWorld(x,y){
 const {width,height}=activeGrid()
 const k=Math.max(1,Math.hypot(x*2/width,y*2/height))
 plane.x=x/k;plane.y=y/k
}
// A drag transports the tangent frame along the sphere. The modules travel
// by the pointer distance in board units at every latitude.
function panPlane(x0,y0,x1,y1){
 const delta=planePoint(x1,y1).sub(planePoint(x0,y0))
 if(surface==='world')return scrollWorld(plane.x+delta.x,plane.y+delta.y)
 if(delta.lengthSq()>1e-15)turnProjection(delta)
}
function zoomPlane(factor,x=0,y=0){
 const next=clamp(plane.zoom*factor,.55,24),ratio=plane.zoom/next
 if(surface==='world')panPlane(x,y,x*ratio,y*ratio)
 plane.zoom=next;hover(-1);draw()
}
function altitude(h){return Math.round(h*100)+' 米'}
let layers=[true,true,true,false,false],sel=[world.name==='晨曦群岛'&&world.sites.length>1?1:0,0,0,0]
const wrap=n=>((n+540)%360+360)%360-180
const data=()=>[world.sites,terrains,world.countries,world.groups,[]][tab],current=()=>data()[sel[tab]]
function project(lat,lon){
 let x=(lon-angle)*deg,y=lat*deg,t=tilt*deg,z=Math.cos(x)*Math.cos(y)
 return [r*Math.cos(y)*Math.sin(x),r*(Math.sin(t)*z-Math.cos(t)*Math.sin(y)),Math.sin(t)*Math.sin(y)+Math.cos(t)*z]
}
function unproject(x,y){
 x/=r;y/=r
 if(x*x+y*y>1)return
 let z=Math.sqrt(1-x*x-y*y),t=tilt*deg
 return {lon:wrap(angle+Math.atan2(x,z*Math.cos(t)+y*Math.sin(t))/deg),lat:Math.asin(z*Math.sin(t)-y*Math.cos(t))/deg}
}
function arc(radius,alpha,dash=[]){
 ctx.strokeStyle=ink;ctx.globalAlpha=alpha;ctx.setLineDash(dash);ctx.beginPath();ctx.arc(0,0,radius,0,2*pi);ctx.stroke();ctx.setLineDash([])
}
function line(points,a,color=ink){
 ctx.strokeStyle=color;ctx.globalAlpha=a;ctx.beginPath()
 for(let p of points)ctx.lineTo(p[0],p[1])
 ctx.stroke()
}
function grid(fn,colored){
 let prev=fn(-180)
 for(let n=-178;n<=180;n+=2){
 let p=fn(n)
 if(!colored)line([prev,p],p[2]<0?.1:.59)
 else if(p[2]>=0)line([prev,p],.41,'#f0fbff')
 prev=p
 }
}
function square(x,y,size,solid=false){
 ctx.globalAlpha=.9;ctx.strokeStyle=ink;ctx.fillStyle=ink
 if(!solid)ctx.strokeRect(x-size/2,y-size/2,size,size)
 ctx.fillRect(x-1.5,y-1.5,3,3)
}
const selecting=()=>tab===CIV||tab===1&&(op===4||op===5)
function hover(index){
 hoverId=index
 const info=$('#block')
 if(!info)return
 if(selecting()&&adjustId>=0)index=adjustId
 if(index<0&&op===0&&world.tiles[lastPaint]?.[0]===sel[1])index=lastPaint
 const result=$('#formation')
 result.hidden=true
 if(index<0){info.textContent=op===5?'点击地图选择一个地块':op===4?'选中单块，上下拖动调整海拔':'指向地块查看属性';return}
 const [type,k,h]=world.tiles[index]
 const form=landform(index)
 result.textContent=form.summary;result.hidden=form.count===1&&form.summary===terrains[type]
 if(selecting()&&adjustId>=0&&$('#detail h2').textContent!==terrains[type])$('#detail h2').textContent=terrains[type]
 const b=biomeFor(index)
 if(selecting()&&adjustId>=0&&!b.manual&&$('#biomeStyle'))$('#biomeStyle').options[0].textContent='自动适配 · '+b.name
 info.textContent='#'+(index+1)+' · '+(activeGrid()[index].corners.length===5?'五':'六')+'边形 · '+terrains[type]+' / '+b.name+(b.manual?'（固定）':'')+' · '+b.latitude.toFixed(1)+'°'+(cells[index].axis.y<0?'S':'N')+' · '+altitude(h)+' · '+(world.countries[k]?.name||'无归属')
}
function highlight(){
 if(inspected<0&&(!tab||turning))return
 const pulling=selecting()&&inspected<0
 const center=inspected>=0?inspected:pulling&&adjustId>=0?adjustId:hoverId
 if(center<0)return
 let ids=areaOf(center,inspected>=0||tab===CIV||tab===3||tab===1&&op>=3?1:brush)
 ctx.save();ctx.lineJoin='round'
 for(let i of ids){
  let c=flat?flatLayout(cells)[i]:cells[i],h=globe.radius(i)
  if(!flat&&c.axis.dot(direction({lat:tilt,lon:angle}))<0)continue
  if(flat&&!c.shown)continue
  ctx.beginPath()
  const block=globe.city?.blocks.get(i)
  for(let j=0;j<c.corners.length;j++)ctx.lineTo(...globe.screen(c.corners[j],block?.corners[j].level??h))
  ctx.closePath();ctx.globalAlpha=tab===CIV?.05:.18;ctx.fillStyle='#fff2a7';ctx.fill()
  ctx.strokeStyle='#293031';ctx.globalAlpha=.84;ctx.lineWidth=3;ctx.stroke()
  ctx.strokeStyle='#ffe89a';ctx.lineWidth=1.7;ctx.globalAlpha=1;ctx.stroke()
  if(pulling&&tab!==CIV&&adjustId>=0){
   const [x,y]=globe.screen(c.axis,h),value=op===5?biomeFor(i).name:altitude(world.tiles[i][2])
   if(Math.abs(x)>cw/2||Math.abs(y)>ch/2)continue
   ctx.font='13px "Microsoft YaHei", sans-serif'
   const w=ctx.measureText(value).width+20
   const u=clamp(x,-cw/2+w/2,cw/2-w/2),v=clamp(y-46,-ch/2+2,ch/2-26)
   line([[u,v+23],[x,y]],1,'#ffe39b')
   ctx.fillStyle='#413e34';ctx.fillRect(u-w/2,v,w,23)
   ctx.fillStyle='#fff2bd';ctx.textAlign='center';ctx.fillText(value,u,v+16)
  }
 }
 ctx.restore()
}
function drawNumbers(){
 const layout=activeGrid(),size=layout.size*r
 const min=Math.max(11,String(cells.length).length*4)
 ctx.save()
 ctx.font='bold '+Math.min(14,Math.max(9,Math.floor(size*.56)))+'px monospace'
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.strokeStyle='#17242ec9';ctx.lineWidth=2.6;ctx.lineJoin='round'
 ctx.fillStyle='#fff6d6';ctx.globalAlpha=1
 for(const t of layout){
  if(!t.shown||size<min&&t.i!==hoverId&&t.i!==adjustId)continue
  const [x,y]=globe.screen(t.axis,globe.radius(t.i))
  ctx.strokeText(String(t.i+1),x,y);ctx.fillText(String(t.i+1),x,y)
 }
 ctx.restore()
}
function draw(refreshGlobe=true){
 if($('#survey').open)return
 let d=Math.min(document.body.classList.contains('phone')?2:Infinity,devicePixelRatio||1)
 cw=cv.clientWidth;ch=cv.clientHeight
 if(cv.width!==Math.round(cw*d)||cv.height!==Math.round(ch*d)){cv.width=Math.round(cw*d);cv.height=Math.round(ch*d)}
 ctx.setTransform(d,0,0,d,cw*d/2,ch*d/2);ctx.clearRect(-cw/2,-ch/2,cw,ch)
 if(flat){
  const {width,height,size}=flatLayout(cells)
  const padding=surface==='projection'?size*3.2:size*.42
  r=Math.max(1,Math.min((cw-12)/(width+padding),(ch-12)/(height+padding)))*plane.zoom
  $('#overhead').setAttribute('aria-pressed',plane.pitch===0)
  $('#oblique').setAttribute('aria-pressed',plane.pitch!==0)
 }else r=Math.min(cw*.36,ch*.401)*mag
 ctx.lineWidth=Math.max(.66,r/390)
 if(!flat){
 arc(r*1.4,.65);arc(r*1.1,.38,[r/56,r/42])
 let u=.6
 square(r*1.4*Math.cos(u),-r*1.4*Math.sin(u),r*.028)
 }
 const colored=flat||tab!==0||layers[1]
 if(refreshGlobe)globe.render(colored)
 if(tab===CIV){
  cityInfo()
  const layout=activeGrid(),face=direction({lat:tilt,lon:angle})
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px sans-serif'
  for(const [i,p] of society().byId){
   const tile=layout[i]
   if(!p.regional||!tile||(flat?!tile.shown:tile.axis.dot(face)<.12))continue
   if((flat?layout.size:tile.size)*r<11&&p.civLevel<4)continue
   const [x,y]=globe.screen(tile.axis,globe.radius(i))
   const n=rankOf(p)
   ctx.fillStyle=['','#6c7753','#4d735e','#36637b','#855541','#823639'][n]
   ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fill()
   ctx.fillStyle='#fff8e5';ctx.fillText(String(n),x,y)
  }
  ctx.restore()
 }
 if(layers[0]&&!tab&&!flat){
 for(let a=-60;a<=60;a+=30)grid(n=>project(a,n),colored)
 for(let a=0;a<180;a+=30)grid(n=>project(n,a),colored)
 }
 if(!colored)arc(r,.9)
 if(flat&&layers[4])drawNumbers()
 highlight()
 if(!colored)for(let j=0;j<28;j++){
 let [x,y,z]=project(Math.asin(rand(j*7)*2-1)/deg,rand(j+53)*360)
 if(z>0)square(x,y,3,true)
 }
 // Outline the actual annotated cell rather than drawing screen-space pins.
 if(!tab||layers[3]){
  const layout=activeGrid(),facing=direction({lat:tilt,lon:angle})
  ctx.save();ctx.lineJoin='round'
  for(const [index,site] of world.sites.entries()){
   const tile=layout[site.tileId],active=!tab&&index===sel[0]
   if(!tile||(flat?!tile.shown:tile.axis.dot(facing)<=0))continue
   if(site.model!=='none'&&colored)continue
   const z=colored?globe.radius(tile.i):1
   ctx.beginPath()
   for(const v of tile.corners)ctx.lineTo(...globe.screen(v,z))
   ctx.closePath()
   ctx.globalAlpha=active?.98:.86
   ctx.strokeStyle='#503f2e';ctx.lineWidth=active?3.4:2;ctx.stroke()
   ctx.strokeStyle=active?'#ffdf76':'#fff8d4';ctx.lineWidth=active?2:1;ctx.stroke()
  }
  ctx.restore()
 }
 ctx.globalAlpha=1
}
new ResizeObserver(draw).observe(cv)
function focusPoint(p){
 spin.pause(4500)
 const loc=geo(cells[p.tileId].axis)
 angle=loc.lon;tilt=loc.lat
 if(flat){
  plane.zoom=Math.max(1.6,plane.zoom)
  plane.focusZ=globe.city?.blocks.get(p.tileId)?.level??globe.radius(p.tileId)
  if(surface==='projection')faceLocation()
  else{
   const id=p.tileId,point=activeGrid()[id].axis
   scrollWorld(-point.x,-point.y)
  }
 }
 draw()
}
function action(text,fn,primary=false){
 let b=document.createElement('button');b.textContent=text;b.type='button';b.onclick=fn
 if(primary)b.className='primary'
 return b
}
function el(tag,text,parent=$('#detail')){
 let n=document.createElement(tag);n.textContent=text;parent.append(n);return n
}
function status(t){$('#status').textContent=t}
function fmt(p){return Math.abs(p.lat).toFixed(2)+(p.lat>=0?' N':' S')+' // '+Math.abs(p.lon).toFixed(2)+(p.lon>=0?' E':' W')}
function row(dl,key,value){el('dt',key,dl);return el('dd',value,dl)}
function show(){
 dismissParcel()
 const detail=$('#detail'),list=$('#list'),p=current()
 let scroll=list.scrollTop,left=list.scrollLeft;detail.replaceChildren();list.replaceChildren()
 $('#title').textContent=world.name
 $('h1').textContent=tabs[tab]
 $('#mapInfo').textContent='全球总图　//　'+cells.length+' 块 · '+planetAreaKm2(cells.length,world.expanded).toFixed(1)+' km²'
 $('#subtitle').textContent=[flat?(surface==='world'?'全球展开':'半球投影')+'　//　共 '+cells.length+' 块':'轨道总览　//　侦察',(world.expanded||world.frequency===40?'平均每块 100 km²':'每块 10 公顷')+'　//　'+cells.length+' 块 · '+planetAreaKm2(cells.length,world.expanded).toFixed(1)+' km²','领土归属　//　分配','成员归属　//　分配','区域发展　//　等级 1 – 5'][tab]
 document.querySelectorAll('[data-tab]').forEach((b,i)=>b.classList.toggle('active',i===(tab?1:0)))
 $('#domain').hidden=!tab;$('#civTabs').hidden=tab<2
 for(const b of document.querySelectorAll('[data-sub]')){
  const target=b.parentElement.id==='domain'&&tab>=2?CIV:tab
  b.classList.toggle('primary',+b.dataset.sub===target)
 }
 detail.classList.toggle('civic',tab===CIV)
 list.classList.toggle('civ-list',tab===CIV)
 $('#undo').disabled=!back.length;$('#redo').disabled=!forward.length
 list.classList.toggle('models',tab===1||tab===CIV)
 if(tab===CIV)civicList(list)
 else data().forEach((item,i)=>{
 let b=action(item.name||item,()=>{
 sel[tab]=i;erase=false;placing='';turning=false
 if(tab===1){lastPaint=-1;paintStyle='';op=0;placeLevel=defaultLevels[i]}
 if(!tab)focusPoint(item)
 show()
 },!erase&&i===sel[tab]&&!selecting())
 if(tab===1){b.title=terrainKinds[i][4];b.prepend(moduleIcon(i))}
 else {let dot=document.createElement('i');if(tab)dot.style.background=item.color;b.prepend(dot)}
 list.append(b)
 })
 if(political())list.append(action('＋　新增'+tabs[tab],()=>edit(true)))
 if(!tab)list.append(action(placing==='add'?'取消标注':'＋　标注地块',addSite,placing==='add'))
 if(political())list.append(action('－　'+(tab===2?'清除归属':'设为中立'),()=>{erase=true;show()},erase))
 list.scrollTop=scroll;list.scrollLeft=left
 if(tab===CIV)civicPanel(detail)
 else if(tab===1)moduleEditor(detail)
 else if(p){
 const heading=el('h2',erase?'擦除':p.name||p)
 if(!tab&&p.model!=='none'){
  const icon=structureIcon(p.model)
  heading.prepend(icon)
 }
 el('small',tab?String(sel[tab]+1).padStart(2,'0')+' 区　//　'+tabs[tab]+'编辑':'地块 #'+(p.tileId+1)+'　//　'+p.type)
 let dl=el('dl','')
 if(!tab){
 let [t,k]=world.tiles[at(p)],c=world.countries[k]
 row(dl,'地块中心',fmt(geo(cells[p.tileId].axis)));row(dl,'模型',structures[p.model]);if(rankOf(p))row(dl,'文明等级',rankLabel(rankOf(p)));if(p.population!==undefined)row(dl,'人口',p.population.toLocaleString('zh-CN'));row(dl,'地形',landform(at(p)).name+' · '+altitude(world.tiles[at(p)][2]));row(dl,'地貌样式',biomeFor(p.tileId).name);row(dl,'国家',c?.name||'无归属')
 row(dl,'阵营',world.groups[c?.group]?.name||'中立');row(dl,'环境',p.weather)
 let level=row(dl,'威胁等级','')
 for(let i=0;i<5;i++){let box=el('b','',level);if(i<p.level)box.style.background=ink}
 el('p',p.note)
 }else{
 let count=world.tiles.filter(([t,k])=>[false,t===sel[1],k===sel[2],world.countries[k]?.group===sel[3]][tab]).length
 row(dl,'覆盖范围',count+' 格')
 if(tab===2)row(dl,'所属阵营',world.groups[p.group]?.name||'中立')
 if(tab===3)row(dl,'成员国',world.countries.filter(c=>c.group===sel[3]).map(c=>c.name).join('、')||'暂无')
 if(tab===2)brushSize(detail)
 }
 let buttons=el('div','');buttons.className='actions'
 if(tab!==1)buttons.append(action('编辑'+(tab?tabs[tab]:'地块'),()=>tab?edit(false):editCell(p.tileId,sel[0]),tab!==0))
 if(!tab)buttons.prepend(action('进入探索',()=>survey.open(p.tileId),true))
 if(!tab)buttons.append(action('聚焦地块',()=>{
   if(flat)plane.zoom=Math.max(4.3,plane.zoom);else mag=Math.max(mag,3.7)
   focusPoint(p)
  }),action(placing==='move'?'取消迁移':'迁移资料',()=>{placing=placing==='move'?'':'move';show()}))
 if(tab)buttons.append(action('返回总览',()=>switchTo(0)))
 }else{
 el('h2','暂无'+(tab?tabs[tab]:'地点'))
 detail.append(action(tab?'＋ 新增':'标注地块',tab?()=>edit(true):addSite,true))
 }
 let hint=placing?'点击目标地块，编辑资料并选择建筑模型。':['单击看属性，右键编辑，双击进入探索。',['选择模块后拖动放置，海洋会清除领土。','每次操作升高一层，海洋升为平原。','每次操作降低一层，降至海平面会清除领土。','拖过地块复制其模块和高度。','点选地块可单独更换样式。上下拖动调海拔，海面上拉生成平原。','右键编辑地块。选择自动适配可恢复区域变化。'][op],'在陆地上绘制国家边界。','拖过国家，为该国设置阵营。',civBrush?'拖动 · '+regionTools[civBrush]+'，选择单块编辑可切换为查看。':'同国相邻城区合并，城墙沿外缘生成。道路跨河自动架桥。三级及以上可发展周边。'][tab]
 if(tab===1&&op===0)hint=terrainKinds[sel[1]][4]+(paintStyle?'　固定样式会保留。选回自动适配后重新涂刷即可解除。':'　样式随纬度、海拔和周边地形自动变化。')
 if(turning)hint=flat?'拖动地图，右键调整角度，点击“继续编辑”完成。':'拖动星球旋转，点击“继续编辑”或选择模块结束旋转。'
 if(tab)detail.append(action(turning?'继续编辑':flat?'平移地图':'旋转星球',()=>{turning=!turning;show()},turning))
 el('div',flat?(tab?'Shift + 拖动地图':'拖动地图')+'　//　右键旋转倾斜　//　滚轮缩放':tab?'右键拖动旋转　//　滚轮缩放':'甩动旋转　//　按下停止　//　滚轮缩放').id='bottom'
 $('#hint').textContent=!tab&&p&&!placing?p.note:hint
 if(document.body.classList.contains('panorama'))hint=tab?hint:'拖动平移　//　右键旋转倾斜　//　滚轮缩放　//　点击地块查看资料'
 window.phoneUI?.sync();status(hint);hover(-1);draw()
}
function brushSize(parent){
 let label=el('label','范围',parent),input=el('input','',label),out=el('output','',label)
 input.type='range';input.min=1;input.max=world.frequency===0?2:5;input.value=brush
 input.oninput=()=>{brush=+input.value;out.textContent=brush===1?'单块':'周围 '+(brush-1)+' 圈'}
 input.oninput()
}
function fillStyles(select,type,value){
 select.replaceChildren(new Option('自动适配',''))
 for(const b of styles[type])select.add(new Option(b.name,b.key))
 select.value=value||''
}
function stylePicker(type,id=-1){
 const label=el('label','样式'),select=el('select','',label)
 select.id='biomeStyle';select.setAttribute('aria-label','地形样式')
 fillStyles(select,type,id<0?paintStyle:world.tiles[id][3])
 select.onchange=()=>{
  turning=false
  if(id<0){paintStyle=select.value;show();return}
  const old=snapshot(),tile=world.tiles[id]
  tile.length=3
  if(select.value)tile.push(select.value)
  globe.update([id]);changed(old,true)
 }
}
function editTerrain(id){
 const [t,,level]=world.tiles[id],b=biomeFor(id)
 const label=el('label','地形'),select=el('select','',label)
 select.id='tileTerrain';select.setAttribute('aria-label','地块地形')
 terrains.forEach((name,i)=>select.add(new Option(name,i)))
 select.value=t
 select.onchange=()=>{
  const old=snapshot(),tile=world.tiles[id],next=+select.value
  tile[0]=next;tile.length=3
  if(next===SEA){tile[1]=-1;tile[2]=0}
  else if(t===SEA)tile[2]=defaultLevels[next]
  globe.update([id]);changed(old,true)
 }
 stylePicker(t,id)
 const dl=el('dl','');dl.className='tile-facts'
 row(dl,'海拔',altitude(level))
 row(dl,'坐标',fmt(geo(cells[id].axis)))
 row(dl,'地块面积',world.expanded||world.frequency===40?'100 km²':'10 公顷')
 if(t===FOREST)row(dl,'林木',forestDescription(b))
 const settlement=society().byId.get(id)
 if(rankOf(settlement))row(dl,'文明',structures[settlement.model]+' · '+rankOf(settlement)+' 级')
}
// Find a real transition on the current globe, including imported maps.
function findMixedForest(){
 let best=-1,score=-Infinity
 for(const c of cells){
  if(world.tiles[c.i][0]!==FOREST||biomeFor(c.i).key!=='mixed')continue
  const neighbors=c.near.map(a=>biomeFor(a.i).key)
  const value=Number(neighbors.includes('oak'))*8+Number(neighbors.includes('pine'))*8+
   neighbors.filter(k=>['oak','pine','mixed','birch'].includes(k)).length+
   Number(c.near.some(n=>world.tiles[n.i][0]===MOUNTAIN))
  if(value>score){score=value;best=c.i}
 }
 return best
}
function moduleEditor(detail){
 const t=sel[1]
 if(selecting()){
  el('h2',adjustId<0?'选择地块':terrains[world.tiles[adjustId][0]])
  const actionName=op===5?'单块编辑':'单块调海拔'
  el('small',adjustId<0?actionName+'　//　等待选择':'地块 '+String(adjustId+1).padStart(4,'0')+'　//　'+actionName)
 }else{
  el('h2',terrains[t])
  el('small','地形模块　//　'+world.tiles.filter(a=>a[0]===t).length+' 块')
 }
 const tools=el('div','');tools.className='actions module-tools'
 ;['放置','升高','降低','取样'].forEach((s,i)=>tools.append(action(s,()=>{op=i;turning=false;show()},op===i)))
 const pull=action('↕　单块调海拔',()=>{op=4;turning=false;show()},op===4)
 const choose=action('单块编辑',()=>{op=5;turning=false;show()},op===5)
 tools.prepend(choose,pull)
 if(op===5&&adjustId>=0){
  const id=adjustId,site=society().byId.get(id)
  editTerrain(id)
  altitudeControls(detail)
  el('h3','聚落与归属')
  settlementFields(id,site,rankOf(site))
  if($('#civGroup'))el('small','更改阵营将影响该国所有领土。')
  if(!rankOf(site))detail.append(action('地块资料',()=>editCell(id,world.sites.findIndex(s=>s.tileId===id))))
 }
 if(op===5&&adjustId<0){
  const id=findMixedForest()
  if(id>=0)detail.append(action('定位混交林',()=>{
   adjustId=id;turning=false
   if(flat){plane.zoom=surface==='world'?7:4.6;plane.pitch=38;plane.yaw=0}
   else mag=3.6
   focusPoint({tileId:id});show()
  }))
 }
 if(op===4){
  if(adjustId>=0)stylePicker(world.tiles[adjustId][0],adjustId)
  altitudeControls(detail)
 }
 if(op===0)stylePicker(t)
 if(op===0&&t!==5){
  let label=el('label','海拔'),input=el('input','',label),out=el('output',altitude(placeLevel),label)
  input.type='range';input.min=0;input.step=.1;input.max=maxLevel;input.value=placeLevel
  input.oninput=()=>{placeLevel=+input.value;out.textContent=altitude(placeLevel)}
 }
 if(op<3)brushSize(detail)
 el('div','').id='formation'
 el('p','').id='block'
 let buttons=el('div','');buttons.className='actions'
 if(selecting()&&adjustId>=0)buttons.append(action('地块详图',()=>survey.open(adjustId),true))
 buttons.append(action('返回总览',()=>switchTo(0)))
}
function switchTo(i){
 spin.pause();setPanels(true)
 if(i===1&&tab!==1){op=5;if(tab!==CIV)adjustId=-1}
 if(i===CIV)civBrush=''
 if(tab===0&&i===1)adjustId=-1
 tab=i;placing='';erase=false;turning=false;hoverId=-1;show()
}
for(const b of document.querySelectorAll('[data-sub]'))b.onclick=()=>switchTo(+b.dataset.sub)
document.querySelectorAll('[data-tab]').forEach((b,i)=>{if(i<4)b.onclick=()=>switchTo(i)})
$('#guideButton').onclick=()=>guide.open()
function changed(old,updated=false){
 if(old!==snapshot()){back.push(old);if(back.length>50)back.shift();forward=[];save()}
 refresh(updated)
}
function refresh(updated=false){
 if(tab===CIV||tab===1&&op===5||layers[3])updated=false
 const grid=gridFor(world.frequency)
 if(cells!==grid){adjustId=-1;resetPlane()}
 cells=grid;if(!updated)globe.invalidate()
 for(let i of [0,2,3])sel[i]=clamp(sel[i],0,Math.max(0,[world.sites,[],world.countries,world.groups][i].length-1))
 placing='';show()
}
function step(from,to){if(!from.length)return;to.push(snapshot());world=JSON.parse(from.pop());save();refresh()}
$('#undo').onclick=()=>step(back,forward)
$('#redo').onclick=()=>step(forward,back)
function modal(title,callback){
 form.className='';form.replaceChildren();el('h2',title,form)
 form.onsubmit=e=>{e.preventDefault();callback();dialog.close()}
 dialog.showModal()
}
function field(title,value,type='text',limit=16){
 let label=el('label',title,form),input=el(type==='textarea'||type==='select'?type:'input','',label)
 if(input.tagName==='INPUT')input.type=type
 if(type==='number'){input.min=-limit;input.max=limit;input.step='any'}
 if(type==='text'||type==='textarea')input.maxLength=type==='textarea'?500:limit
 input.value=value;input.required=type!=='textarea'
 if(type==='text')input.pattern='.*\\S.*'
 return input
}
function controls(remove){
 let box=el('div','',form);box.className='actions'
 if(remove)box.append(action('删除',remove))
 box.append(action('取消',()=>dialog.close()))
 let b=el('button','保存',box);b.type='submit';b.className='primary'
}
function inspectParcel(i){
 if(!world.tiles[i])return
 if(selecting()&&adjustId!==i){adjustId=i;show()}
 inspected=i;card.hidden=false;card.replaceChildren()
 const [type,k,h]=world.tiles[i],p=society().byId.get(i),c=world.countries[k]
 const head=el('div','',card)
 head.append(action('×',()=>{dismissParcel();draw(false)}))
 el('small','地块 #'+(i+1)+'　/　'+fmt(geo(cells[i].axis)),head)
 el('h2',p?.name||landform(i).name,card)
 const dl=el('dl','',card)
 row(dl,'地形',terrains[type]+' · '+biomeFor(i).name)
 row(dl,'海拔',altitude(h))
 row(dl,'文明',rankOf(p)?structures[p.model]+' · '+rankLabel(rankOf(p)):'无聚落')
 row(dl,'归属',(c?.name||'无归属')+' · '+(world.groups[c?.group]?.name||'中立'))
 if(p?.uses&&Object.keys(p.uses).length)row(dl,'产业',Object.values(p.uses).map(k=>estates[k][0]).join(' · '))
 if(p){row(dl,'环境',(p.weather||'未知')+' · 威胁 '+p.level);if(p.population!=null)row(dl,'人口',p.population);if(p.note)el('p',p.note,card)}
 const buttons=el('div','',card);buttons.className='actions'
 if(tab===CIV&&civBrush&&habitable(type))buttons.append(action('应用 · '+regionTools[civBrush],()=>{
  const old=snapshot();paintRegion(i,civBrush);changed(old);inspectParcel(i)
 }))
 buttons.append(action('编辑地块',()=>editCell(i),true),action('进入地块',()=>{dismissParcel();survey.open(i)}))
 draw(false)
}
function editCell(tileId,index=world.sites.findIndex(p=>p.tileId===tileId),markNew=false){
 dismissParcel();spin.pause()

 const p=world.sites[index]||society().byId.get(tileId)||{},old=snapshot()
 const [material,owner,height]=world.tiles[tileId]
 let model=p.model||'none'
 const where=geo(cells[tileId].axis)
 modal('编辑地块　#'+(tileId+1),()=>{
  const t=+terrain.value,k=t===SEA?-1:+country.value
  world.tiles[tileId]=[t,k,t===SEA?0:+meters.value/100]
  if(style.value)world.tiles[tileId].push(style.value)
  if(k>=0)world.countries[k].group=+group.value
  if(t===SEA)model='none'
  if(region.value!=='manual'&&k>=0&&habitable(t)){
   paintRegion(tileId,region.value,k)
   setVacant(tileId,false)
  }else if(world.regions)delete world.regions[tileId]
  const info={tileId,model,name:name.value.trim()||'地块 '+(tileId+1),
   type:category.value.trim()|| (model==='none'?'地点':structures[model]),
   weather:weather.value.trim(),level:+level.value,note:notes.value.trim()}
  if(pop.value!=='')info.population=Number(pop.value)
  if(model!=='none'){
   info.civLevel=+rank.value
   info.expand=expand.value==='yes'
   info.layout=layout.value
   if(storeys.value)info.storeys=+storeys.value
   setVacant(tileId,false)
  }
  if(world.regions?.[tileId]==null&&rankOf(p)&&model==='none')setVacant(tileId,true)
  const annotated=markNew||name.value.trim()||notes.value.trim()||category.value.trim()||pop.value!==''||weather.value!=='晴'||+level.value!==1
  const derived=!p.regional&&p.auto&&model===p.model&&+rank.value===rankOf(p)&&!storeys.value&&layout.value==='auto'&&expand.value==='no'&&name.value===p.name&&category.value===p.type&&weather.value===p.weather&&+level.value===p.level&&!notes.value&&!pop.value&&k===owner
  const regionOnly=world.regions?.[tileId]!=null&&index<0&&weather.value===(p.weather??'晴')&&+level.value===(p.level??1)&&category.value===(p.type||'')&&name.value===(p.name||'')&&notes.value===(p.note||'')&&!pop.value&&!storeys.value&&layout.value==='auto'&&model===(p.model||'none')
  if(!regionOnly&&!derived&&(index>=0||model!=='none'||annotated)){
   sel[0]=index<0?world.sites.length:index
   world.sites[sel[0]]=info
  }
  adjustId=tileId;clearCivilization();changed(old);inspectParcel(tileId)
 })
 form.className='cellEditor unified'
 el('small',terrains[material]+' / '+biomeFor(tileId).name+'　·　'+altitude(height)+'　　 '+fmt(where),form)
 const choose=(title,entries,value)=>{
  const input=field(title,'','select')
  for(const [id,text] of entries)input.add(new Option(text,id))
  input.value=value
  return input
 }
 const terrain=choose('自然地形',terrains.map((v,i)=>[i,v]),material)
 const style=field('区域样式','','select');style.required=false
 fillStyles(style,material,world.tiles[tileId][3])
 const meters=field('海拔（米）',Math.round(height*100),'number',100*maxLevel);meters.min=0;meters.step=10
 const country=choose('所属国家',[[-1,'无归属'],...world.countries.map((c,k)=>[k,c.name])],owner)
 const group=choose('国家阵营（全境）',[[-1,'中立'],...world.groups.map((c,k)=>[k,c.name])],world.countries[owner]?.group??-1)
 const region=choose('区域发展',[['manual','独立设置'],[0,'自动辐射'],...[1,2,3,4,5].map(n=>[n,rankLabel(n)])],world.regions?.[tileId]??'manual')
 const rank=choose('文明等级',[1,2,3,4,5].map(n=>[n,rankLabel(n)]),rankOf(p)||1)
 const layout=choose('城市规划',[['auto','按当地条件'],['grid','街坊路网'],['ribbon','沿街长镇'],...(world.expanded||world.frequency===40?[]:[['ring','环城放射']])],p.layout==='ring'&&(world.expanded||world.frequency===40)?'auto':p.layout||'auto')
 const storeys=field('主楼层数',p.storeys??'','number',128);storeys.min=1;storeys.step=1;storeys.required=false;storeys.placeholder='按建筑等级生成'
 const expand=choose('周围聚落',[['yes','自动发展'],['no','独立地块']],p.expand===false?'no':'yes')
 let name=field('名称',p.name||'','text',Math.max(24,p.name?.length||0))
 name.required=false;name.placeholder='地块 '+(tileId+1)
 const choices=el('div','',form);choices.className='structures'
 const category=field('类别',p.type||'','text',Math.max(20,p.type?.length||0));category.required=false
 category.placeholder=model==='none'?'地点':structures[model]
 for(const [key,label] of Object.entries(structures)){
  const b=action(label,()=>{
   if(category.value===structures[model]||category.value==='地点')category.value=''
   region.value='manual';model=key;rank.value=grade[key]||1;sync();category.placeholder=model==='none'?'地点':label
   for(const child of choices.children)child.setAttribute('aria-pressed',child===b)
  })
  b.setAttribute('aria-pressed',key===model);b.prepend(structureIcon(key));choices.append(b)
 }
 function sync(){
  const sea=+terrain.value===SEA
  region.disabled=!habitable(+terrain.value)||+country.value<0
  country.disabled=meters.disabled=sea
  group.disabled=sea||+country.value<0
  for(const b of choices.children)b.disabled=sea
  rank.disabled=expand.disabled=layout.disabled=storeys.disabled=sea||model==='none'
 }
 region.onchange=sync
 rank.onchange=()=>{if(region.value!=='manual')region.value=rank.value}
 country.onchange=()=>{group.value=world.countries[+country.value]?.group??-1;sync()}
 terrain.onchange=()=>{
  const t=+terrain.value
  fillStyles(style,t,t===material?world.tiles[tileId][3]:null)
  meters.value=Math.round((t===material?height:defaultLevels[t])*100)
  sync()
 }
 sync()
 el('small','海洋会清除归属和建筑。平原、森林、沙漠、雪原支持步行城镇。阵营变更影响整个国家。',form)
 const pop=field('人口',p.population??'','number',9007199254740991)
 pop.min=0;pop.step=1;pop.required=false;pop.placeholder='未统计'
 const weather=field('环境',p.weather??'晴','text',Math.max(24,p.weather?.length||0));weather.required=false
 const level=field('威胁等级',p.level??1,'number',5);level.min=0;level.step=1
 const notes=field('描述',p.note||'','textarea')
 controls(index<0?null:()=>{
  if(!confirm('删除这块地的标注和建筑？地形与领土会保留。'))return
  world.sites.splice(index,1);setVacant(p.tileId,true);dialog.close();changed(old)
 })
 name.focus()
}
function addSite(){
 placing=placing==='add'?'':'add'
 show()
}
function selectCell(i){
 const index=world.sites.findIndex(p=>p.tileId===i)
 const move=placing==='move',add=placing==='add'
 placing=''
 if(move&&index>=0&&index!==sel[0]){
  placing='move';status('此地块已有资料，请选择空白地块或取消迁移。');return
 }
 if(move){editCell(i,sel[0]);return}
 if(add){editCell(i,index,true);return}
 inspectParcel(i)
}
function edit(add){
 let arr=data(),id=add?arr.length:sel[tab],p=arr[id]||{},old=snapshot()
 if(add&&id>=100)return status('已达到数量上限')
 let fields={}
 modal((add?'新增':'编辑')+tabs[tab],()=>{
 let next={}
 for(let [k,v] of Object.entries(fields))next[k]=k==='group'?+v.value:v.value.trim()
 arr[id]=next;sel[tab]=id;erase=false
 changed(old)
 })
 fields.name=field('名称',p.name||'','text',10)
 fields.color=field('颜色',p.color||'#98775a','color')
 if(tab===2){
 let g=fields.group=field('阵营','','select');g.add(new Option('中立',-1));world.groups.forEach((a,i)=>g.add(new Option(a.name,i)));g.value=p.group??-1
 }
 controls(add?null:()=>{
 if(!confirm('确定删除此项并清除关联？'))return
 arr.splice(id,1)
 let shift=n=>n===id?-1:n>id?n-1:n
 if(tab===2)world.tiles.forEach(t=>t[1]=shift(t[1]))
 if(tab===3)world.countries.forEach(c=>c.group=shift(c.group))
 dialog.close();changed(old)
 })
 fields.name.focus()
}

const backupKey='atlas-planet-backup-v1'
$('#project').onclick=()=>{
 let old=snapshot(),backup=null
 try{
  const previous=localStorage.getItem(backupKey)
  if(previous)backup=validate(JSON.parse(previous))
 }catch{}
 modal('星球管理',()=>{
  const {seed:number,version,f}=parseSeed(seed.value,+density.value)
  if(source.value==='same'&&(f===40)!==(world.frequency===40)){
   status('跨尺度请新建星球，原地图将保留为备份。');return
  }
  if(source.value==='same'&&world.sites.length>cellCount(f)){
   status('当前已有 '+world.sites.length+' 条地块资料，请选择能容纳全部资料的地块数量。')
   return
  }
  if(source.value==='same'&&f===world.frequency){
   world.name=name.value.trim();world.terrainSeed=number
   changed(old);return
  }
  if(source.value==='same')world=remap(world,f)
  else {
   const reset=source.value==='natural',restore=source.value==='restore'
   const next=source.value==='expand'?{...JSON.parse(old),expanded:true}:restore?backup:reset?naturalPlanet(f,number,version):sample(source.value==='empty',f)
   try{localStorage.setItem(backupKey,old)}
   catch{status('无法备份原地图，已保留原星球。请先导出地图备份并检查浏览器存储空间。');return}
   world=next;sel=[0,0,0,0];tab=source.value==='empty'?1:0
  }
  if(source.value!=='restore'){world.name=name.value.trim();world.terrainSeed=number}
  paintStyle='';lastPaint=-1;placeLevel=defaultLevels[sel[1]];mag=1;angle=-22;tilt=25;resetPlane();adjustId=-1;brush=1;op=0;erase=false;layers[1]=true;turning=false
  changed(old)
  if(source.value==='expand')status('已扩大至每块 100 km²，地块编号不变，可在「星球」恢复备份。')
  if(source.value==='natural')status('已重建自然星球，原地图可在「星球」中恢复。')
  if(source.value==='restore')status('已恢复备份，替换前的地图已另存为备份。')
 })
 let name=field('名称',world.name)
 let source=field('地图','','select')
 source.add(new Option('保留当前地图','same'));source.add(new Option('新建空白星球','empty'));source.add(new Option('恢复示例群岛','demo'))
 source.add(new Option('生成 / 导入种子世界','natural'))
 if(world.frequency!==40&&!world.expanded)source.add(new Option('扩大当前地图 · 每块 100 km²','expand'))
 if(backup)source.add(new Option('恢复备份 · '+backup.name,'restore'))
 let density=field('地块数量','','select')
 sizes.forEach(f=>density.add(new Option(cellCount(f)+' 块　'+(f===0?'足球':f===6?'大块':f===10?'中等':f===14?'精细':f===40?'标准冒险 · 100 km² / 块':'超精细'),f)))
 density.value=world.frequency
 const seed=field('世界种子',world.terrainSeed,'text',80)
 seed.id='terrainSeed';seed.autocomplete='off'
 const row=el('div','',form);row.className='seedTools'
 const code=el('output','',row)
 function preview(){
  const natural=source.value==='natural',restore=source.value==='restore'
  copy.textContent='复制码'
  seed.setCustomValidity('')
  try{
   const parsed=parseSeed(seed.value,+density.value)
   if(natural&&/^RA[012]-/i.test(seed.value.trim()))density.value=parsed.f
   const v=natural?parsed.version:restore?backup.generator:world.generator
   code.textContent=seedCode(+density.value,parsed.seed,v??0)
   copy.disabled=false
  }catch(e){seed.setCustomValidity(e.message);code.textContent=e.message;copy.disabled=true}
 }
 const copy=action('复制码',async()=>{
  try{await navigator.clipboard.writeText(code.textContent);copy.textContent='已复制'}
  catch{const range=document.createRange();range.selectNodeContents(code);getSelection().removeAllRanges();getSelection().addRange(range);copy.textContent='按 Ctrl+C'}
 })
 const randomize=action('随机',()=>{
  if(source.value!=='natural'){source.value='natural';source.onchange()}
  seed.value=crypto.getRandomValues(new Uint32Array(1))[0];preview()
 })
 row.append(copy,randomize)
 seed.oninput=()=>{
  copy.textContent='复制码'
  if(source.value!=='natural'){
   const input=seed.value
   source.value='natural';source.onchange();seed.value=input
  }
  preview()
 }
 density.onchange=()=>{
  if(/^RA[012]-/i.test(seed.value.trim())){
   try{const p=parseSeed(seed.value,+density.value);seed.value=seedCode(+density.value,p.seed,p.version===2?seedVersion(+density.value):p.version)}catch{}
  }
  preview()
 }
 const instructions=el('small','',form),note=el('p','',form)
 source.onchange=()=>{
  const mode=source.value,restore=mode==='restore'
  const expand=mode==='expand'
  name.disabled=density.disabled=seed.disabled=randomize.disabled=restore||expand
  name.value=restore?backup.name:mode==='natural'?'岚海星':mode==='same'||expand?world.name:mode==='empty'?'未命名星球':'晨曦群岛'
  seed.value=restore?backup.terrainSeed:mode==='same'||expand?world.terrainSeed:defaultTerrainSeed
  if(mode==='natural'&&world.generator>=1)seed.value=world.terrainSeed
  for(const option of density.options)option.disabled=mode==='same'&&(+option.value===40)!==(world.frequency===40)
  density.value=restore?backup.frequency:mode==='natural'||mode==='empty'?40:mode==='demo'?14:world.frequency
  source.dataset.last=mode;preview()
  const submit=form.querySelector('button[type=submit]')
  if(submit)submit.textContent=expand?'备份并扩大':mode==='natural'?'生成世界':'保存'
  instructions.textContent=expand?'保留地块数量、编号和标注，重新生成更大的步行地表。旅程从本机原记录复制，之后独立保存。扩大后的地图请用 JSON 导出。':restore?'将备份与当前地图互换。':mode==='natural'?'支持文字、数字或 RA 世界码，完整码会自动选择地块数量。':'输入新种子将切换到生成模式。世界码只重建自然初始地图，不含手工编辑或旅程。'
  note.textContent=mode==='natural'||restore||expand?'当前地图将保留为本机备份，之后可从本菜单恢复。只保留最近一次备份。':'改变地块数量会重新分配地形、领土与标注。标注优先匹配最近的空闲地块。可撤销。'
 }
 source.onchange()
 controls()
}
$('#layers').onclick=()=>{
 let old=snapshot()
 modal('图层与地图',()=>{
 world.name=name.value.trim();layers=inputs.map(n=>n.checked);changed(old)
 })
 let name=field('地图名称',world.name)
 let inputs=['总览显示经纬网','总览显示彩色星球','显示边界','编辑时显示地点','平面地块编号（放大查看）'].map((n,i)=>{
 let label=el('label',n,form),input=el('input','',label);input.type='checkbox';input.checked=layers[i];return input
 })
 form.append(action('重置视角',()=>{angle=-22;tilt=25;mag=1;resetPlane();draw();dialog.close()}))
 controls()
}
$('#export').onclick=()=>{
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([snapshot()],{type:'application/json'}));a.download=world.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
let file=$('input[type=file]')
$('#load').onclick=()=>file.click()
file.onchange=async()=>{
 let f=file.files[0];file.value='';if(!f)return
 try{if(f.size>12000000)throw Error()
 let w=validate(JSON.parse(await f.text())),old=snapshot();world=w;paintStyle='';op=0;lastPaint=-1;placeLevel=defaultLevels[0];adjustId=-1;sel=[0,0,0,0];tab=0;changed(old);status('地图已导入')
 }catch{status('导入失败，请选择本网站导出的 JSON 地图。')}
}
// Altitude editing locks the first ray hit for the entire gesture.
function setAltitude(id,base,value){
 const level=clamp(Math.round(value*10)/10,0,maxLevel)
 const tile=world.tiles[id]
 const type=base[0]===5&&level>0?0:base[0]
 if(tile[2]===level&&tile[0]===type)return
 const changedType=tile[0]!==type
 tile[0]=type;tile[2]=level;tile.length=3
 if(type===base[0]&&base[3])tile.push(base[3])
 globe.update([id])
 if(changedType&&$('#biomeStyle'))fillStyles($('#biomeStyle'),type,tile[3])
 const range=$('#altitude')
 if(range){range.value=level;$('#meter').textContent=altitude(level)}
 hover(id);draw()
}
function altitudeControls(parent){
 const label=el('label','海拔',parent)
 const input=el('input','',label),out=el('output','',label)
 input.id='altitude';out.id='meter';input.type='range'
 input.min=0;input.max=maxLevel;input.step=.1
 input.disabled=adjustId<0
 let base,old
 if(adjustId<0){input.value=0;out.textContent='未选中';return}
 input.value=world.tiles[adjustId][2];out.textContent=altitude(+input.value)
 input.oninput=()=>{
  if(!old){old=snapshot();base=world.tiles[adjustId].slice()}
  setAltitude(adjustId,base,+input.value)
 }
 input.onchange=()=>{if(old){changed(old,true);old=null}}
}
function setPanels(visible){
 document.body.classList.toggle('panorama',surface==='world'&&!visible)
 $('#panels').textContent=visible?'收起面板':'显示面板'
 $('#panels').setAttribute('aria-expanded',visible)
}
function selectView(){
 spin.pause()
 const target=location.hash.slice(1)
 // Keep the center module when changing from the discrete projection
 // back to an exact globe direction.
 if(surface==='projection'&&target!==surface){
  const center=activeGrid().reduce((a,t)=>t.shown&&(!a||t.axis.lengthSq()<a.axis.lengthSq())?t:a,null)
  if(center&&center.i!==at({lon:angle,lat:tilt})){
   const focus=geo(cells[center.i].axis)
   angle=focus.lon;tilt=focus.lat
  }
 }
 surface=['projection','world'].includes(target)?target:'globe'
 flat=surface!=='globe';turning=false
 document.body.dataset.view=surface
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===surface))
 $('#planeBar').hidden=!flat
 $('#mapInfo').hidden=surface!=='world'
 $('#fit').textContent=surface==='world'?'全图':'复位'
 setPanels(surface!=='world'||tab!==0||!!placing)
 if(selecting()&&adjustId>=0&&surface!=='world'){
  const point=geo(cells[adjustId].axis)
  if(cells[adjustId].axis.dot(direction({lat:tilt,lon:angle}))<.25||(!flat&&mag>1)){
   angle=point.lon;tilt=point.lat
  }
 }
 resetPlane()
 $('#rotate').hidden=flat
 show();spin.pointer()
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
 if(drag)return
 if(surface!==b.dataset.view)history.pushState(null,'','#'+b.dataset.view)
 selectView()
})
window.addEventListener('hashchange',selectView)
$('#panels').onclick=()=>{setPanels(document.body.classList.contains('panorama'));show()}
$('#fit').onclick=()=>{resetPlane();show()}
$('#overhead').onclick=()=>{plane.pitch=0;plane.yaw=0;draw()}
$('#oblique').onclick=()=>{plane.pitch=50;plane.yaw=14;draw()}
$('#in').onclick=()=>zoomMap(1.3,0,0)
$('#out').onclick=()=>zoomPlane(1/1.3)
function stroke(i){
 if(i<0)return
 if(tab===CIV){
  if(civBrush&&!drag.visited.has(i)){
   drag.visited.add(i);paintRegion(i,civBrush);globe.invalidate()
  }
  return
 }
 if(!current())return
 const [type,k,level]=world.tiles[i]
 if(tab===1&&op===3){
  lastPaint=i;sel[1]=type;paintStyle=world.tiles[i][3]||'';placeLevel=level;op=0;drag.paint=false;show();return
 }
 if(tab===3){
  if(k<0)return status('此处没有国家，请先划分领土。')
  world.countries[k].group=erase?-1:sel[3]
  globe.invalidate()
  return
 }
 for(let id of areaOf(i,brush)){
  if(drag.visited.has(id)||flat&&!activeGrid()[id].shown)continue
  drag.visited.add(id)
  let a=world.tiles[id]
  if(tab===1){
   const before=a[0]
   if(op===0){
    lastPaint=i;a[0]=sel[1];a[2]=placeLevel;a.length=3
    if(paintStyle)a.push(paintStyle)
   }
   if(op===1){if(a[0]===5)a[0]=0;a[2]=Math.min(maxLevel,Math.round((a[2]+1)*10)/10)}
   if(op===2){a[2]=Math.max(0,Math.round((a[2]-1)*10)/10);if(!a[2])a[0]=5}
   if(op!==0&&before!==a[0])a.length=3
   if(a[0]===5){a[1]=-1;if(world.regions)delete world.regions[id]}
  }else if(a[0]!==5)a[1]=erase?-1:sel[2]
  drag.edited.add(id)
 }
}
function paintAt(x,y){
 let id=globe.pick(x,y)?.i??-1
 if(id>=0&&drag.paint)stroke(id)
 hover(id)
}
function flushStroke(){
 if(drag.edited.size){globe.update(drag.edited);drag.edited.clear()}
 draw()
}
function pos(e){let b=cv.getBoundingClientRect();return [e.clientX-b.left-cw/2,e.clientY-b.top-ch/2]}
cv.oncontextmenu=e=>e.preventDefault()
cv.onpointerdown=e=>{
 if(drag)return
 cv.setPointerCapture(e.pointerId)
 let [x,y]=pos(e)
 drag={x,y,id:e.pointerId,paint:tab&&!window.phoneUI?.selectMode()&&e.button===0&&!e.shiftKey&&!turning,moved:false,old:snapshot(),visited:new Set(),edited:new Set()}
 spin.start(e,drag)
 if(e.altKey&&e.button===0){
  const id=globe.pick(x,y)?.i
  drag=null;cv.releasePointerCapture(e.pointerId)
  if(id!==undefined)survey.open(id)
  return
 }
 drag.orbit=e.button===2
 if(!flat&&drag.wasSpinning){drag.paint=false;return}
 drag.tile=globe.pick(x,y)?.i
 if(tab===CIV&&!civBrush||tab===1&&op===5)drag.paint=false
 if(drag.paint&&tab===1&&op===4&&drag.tile!=null){
  drag.lift={id:drag.tile,base:world.tiles[drag.tile].slice(),y}
 }
}
cv.onpointermove=e=>{
 let [x,y]=pos(e)
 if(!drag){
  const hit=tab?null:globe.pick(x,y)
  const mark=!!hit
  const site=hit&&society().byId.get(hit.i)
  cv.title=site?site.name+' · 地块 #'+(hit.i+1)+' · '+structures[site.model]:''
  cv.style.cursor=tab===1&&op===5&&!turning?'pointer':tab===1&&op===4&&!turning?'ns-resize':tab&&!turning||placing?'crosshair':mark?'pointer':'grab'
  if(tab&&!turning){
   let i=globe.pick(x,y)?.i??-1
   if(i!==hoverId){hover(i);draw(false)}
  }
  return
 }
 if(drag.id!==e.pointerId)return
 let dx=x-drag.x,dy=y-drag.y
 if(!drag.moved&&Math.hypot(dx,dy)<3)return
 if(!drag.moved){dismissParcel();if(drag.lift)adjustId=drag.tile;if(drag.paint&&!drag.lift&&drag.tile!=null)stroke(drag.tile)}
 drag.moved=true
 if(drag.lift){
  const a=drag.lift
  setAltitude(a.id,a.base,a.base[2]+(a.y-y)/18)
  return
 }
 if(drag.paint){
  const steps=Math.ceil(Math.hypot(dx,dy)/Math.max(3,r/Math.sqrt(cells.length)))
  for(let i=1;i<=steps;i++)paintAt(drag.x+dx*i/steps,drag.y+dy*i/steps)
  flushStroke()
 }else if(flat){
  if(drag.orbit){plane.yaw=wrap(plane.yaw+dx*.4);plane.pitch=clamp(plane.pitch+dy*.32,0,76)}
  else panPlane(drag.x,drag.y,x,y)
  draw()
 }else{spin.move(drag,e,dx,dy);angle=wrap(angle-dx*65/r);tilt=clamp(tilt+dy*65/r,-90,90);draw()}
 drag.x=x;drag.y=y
}
cv.onpointerleave=()=>{if(!drag&&hoverId!==-1){hover(-1);draw(false)}}
cv.ondblclick=e=>{
 if(document.body.classList.contains('phone'))return
 if(placing||dialog.open||$('#survey').open||e.button!==0)return
 dismissParcel()
 const id=globe.pick(...pos(e))?.i
 if(id!==undefined)survey.open(id)
}
cv.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return
 let d=drag;drag=null
 spin.release(d,e)
 if(d.moved){if(d.paint||d.lift)changed(d.old,true);return}
 if(e.button===2){if(d.tile!=null)editCell(d.tile);return}
 if(e.button!==0)return
 if(window.phoneUI?.pick(globe.pick(...pos(e))?.i))return
 let [x,y]=pos(e),hit=globe.pick(x,y)
 const point=!hit&&!flat&&!layers[1]?unproject(x,y):null
 if(hit||point){card.style.right=e.clientX>innerWidth*.59?'auto':'4vw';card.style.left=e.clientX>innerWidth*.59?'4vw':'auto';selectCell(hit?.i??at(point))}
}
cv.onlostpointercapture=e=>{if(drag?.id===e.pointerId){let d=drag;drag=null;if(d.paint||d.lift)changed(d.old,true)}}
// Browsing and selecting a single tile allow travel. A live brush or
// placement tool keeps the camera on the map, even at maximum zoom.
function zoomMap(factor,x,y,u=x,v=y){
 if($('#survey').open||dialog.open)return
 spin.pause()
 const travel=!placing&&(!tab||tab===1&&op===5||tab===CIV&&!civBrush)
 if(travel&&factor>1&&(flat?plane.zoom:mag)*factor>=(flat?4:2.7)){
  const point=flat?null:unproject(x,y)
  const id=globe.pick(x,y)?.i??(point?at(point):undefined)
  if(id!==undefined){
   window.phoneUI?.closePanel()
   survey.open(id)
   return
  }
 }
 if(flat){panPlane(x,y,u,v);zoomPlane(factor,u,v);return}
 const before=unproject(x,y)
 hover(-1);mag=clamp(mag*factor,.65,12)
 r=Math.min(cw*.36,ch*.401)*mag
 const after=unproject(u,v)
 angle=wrap(angle+(before&&after?before.lon-after.lon:(x-u)*65/r))
 tilt=clamp(tilt+(before&&after?before.lat-after.lat:(v-y)*65/r),-90,90)
 draw()
}
cv.onwheel=e=>{
 e.preventDefault()
 if(drag||$('#survey').open)return
 const delta=e.deltaY*(e.deltaMode===1?20:e.deltaMode===2?ch:1)
 zoomMap(Math.exp(-clamp(delta,-440,440)*.002),...pos(e))
 spin.pointer(e)
}
onkeydown=e=>{
 if(dialog.open||$('#survey').open||$('#guide').open||drag)return
 if(e.key==='?'){e.preventDefault();if(!e.repeat)guide.open();return}
 if(e.key==='Escape')switchTo(0)
 if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key)){e.preventDefault();$(e.key==='y'||e.shiftKey?'#redo':'#undo').click()}
}
function tick(){$('time').textContent=new Date().toTimeString().slice(0,5)}
tick();setInterval(tick,10000);selectView();save();spin.init()
const viewParams=new URLSearchParams(location.search)
const initialFocus=viewParams.get('focus'),initialTile=Number(viewParams.get('tile'))-1
if(Number.isInteger(initialTile)&&cells[initialTile]){
 switchTo(1);adjustId=initialTile;focusPoint({tileId:adjustId});show()
}else if(initialFocus==='capital'){
 switchTo(CIV)
 centerSettlement()
}else if(initialFocus==='forest'){
 const forest=findMixedForest()
 const id=forest>=0?forest:world.tiles.findIndex(t=>t[0]===FOREST)
 if(id>=0){switchTo(1);adjustId=id;focusPoint({tileId:id});show()}
}
