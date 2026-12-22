'use strict'

let civBrush=''
function enterCivilization(id){
 adjustId=id;civBrush='';switchTo(CIV)
}
function centerSettlement(){
 const city=[...society().byId.values()].filter(p=>rankOf(p)).sort((a,b)=>rankOf(b)-rankOf(a))[0]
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
const regionTools={area:'划定区域',5:'5 级 · 王都',4:'4 级 · 城市',3:'3 级 · 城镇',2:'2 级 · 村落',1:'1 级 · 营地',clear:'移出区域'}
function civicList(list){
 for(const key of ['area','5','4','3','2','1','clear']){
  const b=action(regionTools[key],()=>{civBrush=civBrush===key?'':key;turning=false;show()},civBrush===key)
  if(+key)b.prepend(structureIcon(typical[+key]))
  list.append(b)
 }
}
function paintRegion(i,tool,owner=sel[2]){
 if(tool==='clear'){
  if(world.regions)delete world.regions[i]
  setVacant(i,true);return
 }
 if(!world.countries[owner]||!habitable(world.tiles[i][0]))return
 const areas=world.regions??={}
 const level=+tool||0
 const add=(id,value)=>{world.tiles[id][1]=owner;areas[id]=value;setVacant(id,false)}
 add(i,level)
 // A placed centre starts its own catchment without annexing foreign land.
 let front=[i]
 for(let ring=1;ring<level;ring++){
  const next=[]
  for(const id of front)for(const {i:n} of cells[id].near){
   const [t,k]=world.tiles[n]
   if(!habitable(t)||k>=0&&k!==owner||areas[n]!=null||world.vacant?.includes(n))continue
   add(n,0);next.push(n)
  }
  front=next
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
 const title=el('h2',civBrush?regionTools[civBrush]:i<0?'文明区域':rank?structures[p.model]:'未建聚落')
 if(!civBrush&&rank)title.prepend(structureIcon(p.model))
 civSelect('所属国家','regionOwner',world.countries.map((c,i)=>[i,c.name]),sel[2],v=>{sel[2]=+v;show()})
 el('p','拖动划区自动选址。选择等级可指定中心，向外每圈降低一级。自动扩展不越国界。')
 el('small',i<0?'聚落　//　'+[...society().byId.values()].filter(p=>rankOf(p)).length+' 块':
  '地块 #'+(i+1)+'　//　'+terrains[world.tiles[i][0]]+'　·　'+altitude(world.tiles[i][2]))
 const controls=el('div','');controls.className='actions'
 controls.append(action('单块编辑',()=>{civBrush='';turning=false;show()},!civBrush))
 if(i>=0)controls.append(action('地块详图',()=>survey.open(i),true))
 if(society().byId.size)controls.append(action('定位中心',centerSettlement))
 if(i<0){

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
 const info=el('div',p?.regional?p.belt+' · '+rankLabel(rank):p?.auto?'自动 · '+society().byId.get(p.sourceId).name+' 辖区':rank?p.name+' · '+(p.districts||0)+' 块附属聚落':'选择模型建立聚落，或直接设置领土。')
 info.className='civ-note'
 el('div','',info).id='cityInfo'
 const dl=el('dl','')
 row(dl,'国家',c?.name||'无归属')
 row(dl,'阵营',world.groups[c?.group]?.name||'中立')
 if(rank)row(dl,'布局',p.layout==='ribbon'?'沿街长镇':p.layout==='grid'?'街坊路网':p.layout==='ring'?'环城放射':'自动')
 detail.append(action('编辑地块',()=>editCell(i),true))
 if(p?.auto)detail.append(action('独立管理',()=>{const old=snapshot();pinSettlement(i,p.model);changed(old)}))
 if(world.vacant?.includes(i)&&!p)detail.append(action('恢复自动发展',()=>{const old=snapshot();setVacant(i,false);changed(old)}))
}

