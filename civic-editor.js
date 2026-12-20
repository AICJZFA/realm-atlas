'use strict'

let civBrush=''
function enterCivilization(id){
 adjustId=id;civBrush='';switchTo(CIV)
}
function centerSettlement(){
 const city=world.sites.filter(p=>rankOf(p)).sort((a,b)=>rankOf(b)-rankOf(a))[0]
 if(!city)return
 turning=false;civBrush='';adjustId=city.tileId
 if(flat){
  const {width,height,size}=activeGrid(),padding=surface==='projection'?size*3.2:size*.42
  const scale=Math.min((cw-12)/(width+padding),(ch-12)/(height+padding))
  plane.zoom=clamp(Math.min(cw/11.7,ch/8.6)/(scale*size),1.6,24)
  plane.pitch=38;plane.yaw=0
 }else mag=clamp(.27/cells[city.tileId].size,2,8)
 focusPoint(city);show()
}
function cityInfo(){
 const line=$('#cityInfo'),i=adjustId,plan=globe.city
 if(!line)return
 const g=plan?.blocks.get(i)?.group,span=plan?.spans.get(i)
 const text=g?(g.royal?'王城':'城区')+'共 '+g.ids.length+' 块　城门 '+g.gates+' 座　桥梁 '+g.bridges.size+' 座':
  span?'跨河桥　连接 #'+(span.a+1)+' 与 #'+(span.z+1)+(rankOf(society().byId.get(i))?' · 桥面优先显示':''):
  plan?.landings.has(i)?'桥头 · 对岸道路延伸至此':''
 if(line.textContent!==text)line.textContent=text
}
function civicList(list){
 const models=Object.keys(grade).filter(m=>m!=='none').sort((a,b)=>grade[b]-grade[a])
 for(const model of models){
  const b=action(structures[model],()=>{
   civBrush=civBrush===model?'':model;turning=false;show()
  },civBrush===model)
  b.prepend(structureIcon(model))
  el('small',grade[model]+' 级',b)
  b.title=structures[model]+' · '+grade[model]+' 级，选中后点击地块放置'
  list.append(b)
 }
}
function civSelect(text,id,options,value,fn){
 const label=el('label',text),input=el('select','',label)
 input.id=id;input.setAttribute('aria-label',text)
 for(const [key,name] of options)input.add(new Option(name,key))
 input.value=value
 input.onchange=()=>{turning=false;fn(input.value)}
 return input
}
// Freeze a satellite only when it is actually edited. Automatic neighbors
// are never added to the persistent list by hovering or selecting them.
function pinSettlement(i,model){
 const existing=world.sites.find(p=>p.tileId===i)
 if(existing)return existing
 const p=society().byId.get(i)
 const site={tileId:i,name:p?.name||structures[model]+' '+(i+1),model:p?.model||model,
  type:p?.type||structures[model],level:0,weather:p?.weather||'晴',note:'',
  civLevel:rankOf(p)||grade[model],expand:!p,civOnly:true}
 world.sites.push(site)
 setVacant(i,false)
 return site
}
function changeBuilding(i,model,rank=grade[model]){
 const old=snapshot(),p=pinSettlement(i,model),was=p.model
 if(!p.type||p.type===structures[was]||p.type==='地点')p.type=structures[model]
 if(p.civOnly&&was!==model)p.name=structures[model]+' '+(i+1)
 if(was!==model)p.expand=true
 p.model=model;p.civLevel=rank
 changed(old)
}
function removeBuilding(i){
 const old=snapshot(),index=world.sites.findIndex(p=>p.tileId===i)
 if(index>=0){
  const p=world.sites[index]
  if(p.civOnly)world.sites.splice(index,1)
  else{
   if(p.type===structures[p.model])p.type='地点'
   p.model='none';delete p.civLevel;delete p.expand
  }
 }
 setVacant(i,true);changed(old)
}
function civicPick(i){
 adjustId=i
 if(i>=0&&civBrush&&world.tiles[i][0]!==SEA)changeBuilding(i,civBrush)
 else show()
}
function civicPanel(detail){
 const i=adjustId,p=i<0?null:society().byId.get(i),rank=rankOf(p)
 const title=el('h2',civBrush?'放置'+structures[civBrush]:i<0?'文明地块':rank?structures[p.model]:'未建聚落')
 if(civBrush||rank)title.prepend(structureIcon(civBrush||p.model))
 el('small',i<0?'聚落　//　'+[...society().byId.values()].filter(p=>rankOf(p)).length+' 块':
  '地块 #'+(i+1)+'　//　'+terrains[world.tiles[i][0]]+'　·　'+altitude(world.tiles[i][2]))
 const controls=el('div','');controls.className='actions'
 controls.append(action('单块编辑',()=>{civBrush='';turning=false;show()},!civBrush))
 if(i>=0)controls.append(action('地块详图',()=>survey.open(i),true))
 if(world.sites.some(p=>rankOf(p)))controls.append(action(world.sites.some(p=>p.model==='capital')?'定位王都':'定位中心',centerSettlement))
 if(i<0){
  el('p',civBrush?'点击陆地放置，选择「单块编辑」可停止放置。':'点选地图上的地块即可编辑。也可以先从左侧选择聚落模型，再点击陆地放置。')
  const dl=el('dl','')
  for(let n=5;n>=1;n--){
   const count=Array.from(society().byId.values()).filter(p=>rankOf(p)===n).length
   row(dl,rankLabel(n),count+' 块')
  }
  return
 }
 settlementFields(i,p,rank)
}
function settlementFields(i,p,rank){
 const [type,k]=world.tiles[i]
 if(type===SEA&&!rank){el('p','海洋不划分领土。选择临海陆地可建立港口。');return}
 const c=world.countries[k]
 const info=el('div',p?.auto?'自动 · '+society().byId.get(p.sourceId).name+' 辖区':rank?p.name+' · '+(p.districts||0)+' 块附属聚落':'选择模型建立聚落，或直接设置领土。')
 info.className='civ-note'
 el('div','',info).id='cityInfo'
 const models=Object.keys(grade).filter(m=>grade[m]).sort((a,b)=>grade[b]-grade[a]).map(m=>[m,structures[m]])
 if(!rank)models.unshift(['none','请选择'])
 civSelect('建筑模型','civModel',models,p?.model||'none',model=>{
  if(model!=='none'){civBrush='';changeBuilding(i,model)}
 })
 if(rank){
  civSelect('文明等级','civLevel',[1,2,3,4,5].map(n=>[n,rankLabel(n)]),rank,v=>{
   civBrush='';changeBuilding(i,typical[+v],+v)
  })
 }
 const country=civSelect('所属国家','civCountry',[[-1,'无归属'],...world.countries.map((v,j)=>[j,v.name])],k,value=>{
  const old=snapshot()
  if(p?.auto)pinSettlement(i,p.model)
  world.tiles[i][1]=+value;changed(old)
 })
 country.disabled=type===SEA
 const group=civSelect('国家阵营','civGroup',[[-1,'中立'],...world.groups.map((v,j)=>[j,v.name])],c?.group??-1,value=>{
  const old=snapshot();c.group=+value;changed(old)
 })
 group.disabled=!c
 group.title='阵营变更适用于该国家的所有领土'
 if(rank>=3){
  const label=el('label','自动发展周边聚落'),input=el('input','',label)
  input.type='checkbox';input.checked=p.expand!==false
  input.onchange=()=>{const old=snapshot();pinSettlement(i,p.model).expand=input.checked;changed(old)}
 }
 const buttons=el('div','');buttons.className='actions'
 if(rank)buttons.append(action('编辑资料',()=>editCell(i,world.sites.findIndex(s=>s.tileId===i)),true),
   action('移除建筑',()=>{civBrush='';removeBuilding(i)}))
 if(p?.auto)buttons.append(action('独立管理',()=>{const old=snapshot();pinSettlement(i,p.model);changed(old)}))
 if(world.vacant?.includes(i)&&!p)buttons.append(action('恢复自动发展',()=>{const old=snapshot();setVacant(i,false);changed(old)}))
}

