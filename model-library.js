'use strict'
// GLB files stay in the local browser. Bind visual nodes only, never scripts,
// physics, lights or cameras from user files.
const modelLibrary=(()=>{
 const slots={hero:'冒险者',citizen:'居民',house:'普通房屋外壳',keep:'领主建筑外壳',door:'门扇'}
 const records=new Map(),messages=new Map()
 let db,busy=false,revision=0
 const request=req=>new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
 async function save(key,data){
  if(!db)throw Error('当前浏览器无法保存模型')
  const tx=db.transaction('models','readwrite')
  const done=new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})
  if(data)tx.objectStore('models').put(data,key)
  else tx.objectStore('models').delete(key)
  await done
 }
 async function parse(bytes){
  if(bytes.byteLength>16*1024*1024||bytes.byteLength<24)throw Error('请选择 16 MB 以内的 GLB')
  const view=new DataView(bytes)
  if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==bytes.byteLength)throw Error('需要 glTF 2.0 二进制文件')
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,view.getUint32(12,true))))
  if([...(info.buffers||[]),...(info.images||[])].some(x=>x.uri!=null))throw Error('请将所有图片和缓冲区嵌入 GLB')
  if((info.nodes?.length||0)>512||info.accessors?.some(a=>a.count>600000))throw Error('请精简模型节点或顶点')
  const manager=new T.LoadingManager()
  manager.setURLModifier(url=>{if(!url.startsWith('blob:'))throw Error('不加载外部资源');return url})
  const gltf=await new AtlasGLTF.GLTFLoader(manager).parseAsync(bytes,'')
  const root=gltf.scene
  let triangles=0
  root.traverse(o=>{
   if(o.isLight||o.isCamera||o.isLine||o.isPoints)o.visible=false
   if(o.isMesh){
    triangles+=(o.geometry.index||o.geometry.attributes.position).count*(o.count||1)/3
    o.castShadow=true;o.receiveShadow=true
   }
  })
  const box=new T.Box3().setFromObject(root),size=box.getSize(V()),center=box.getCenter(V())
  if(!triangles||triangles>150000||![size.x,size.y,size.z].every(v=>Number.isFinite(v)&&v>1e-7))throw Error('模型需要完整三维尺寸，最多 15 万个三角面')
  return {root,size,center,triangles,animations:gltf.animations}
 }
 function release(asset){
  asset?.root.traverse(o=>{
   if(!o.isMesh)return
   o.geometry.dispose()
   for(const m of [].concat(o.material)){
    for(const v of Object.values(m))if(v?.isTexture)v.dispose()
    m.dispose()
   }
  })
 }
 async function replace(key,data,restore=false){
  const result=data&&await parse(data.bytes)
  if(!restore)try{await save(key,data)}catch(e){release(result);throw e}
  release(records.get(key))
  if(result)records.set(key,{...result,name:data.name,rules:data.rules||defaults(key)})
  else records.delete(key)
  messages.delete(key);revision++
 }
 const ready=(async()=>{
  try{
   const op=indexedDB.open('realm-atlas-assets',1)
   op.onupgradeneeded=()=>op.result.createObjectStore('models')
   db=await request(op)
   for(const key in slots){
    const data=await request(db.transaction('models').objectStore('models').get(key))
    if(data)try{await replace(key,data,true)}catch(e){messages.set(key,e.message)}
   }
  }catch{}
 })()
 function menu(panel,text,redraw){
  text('small','仅本机使用 · GLB 2.0 · Y 轴向上，正 Z 朝前。外壳请预留正面居中的门洞，门扇由程序单独绑定。')
  text('small','每份 ≤ 16 MB，内嵌材质。居民与建筑会重复绘制，推荐低面数模型。')
  for(const [key,label] of Object.entries(slots)){
   const a=records.get(key),row=document.createElement('div')
   row.className='assetRow'
   const title=document.createElement('span')
   title.textContent=label+'　'+(a?a.name+' · '+Math.round(a.triangles)+' 面':'默认')
   const input=document.createElement('input')
   input.type='file';input.accept='.glb';input.hidden=true;input.name=key
   async function apply(file){
    if(busy)return
    busy=true
    title.textContent=label+'　处理中…'
    try{
     await ready
     if(file?.size>16777216)throw Error('文件超过 16 MB')
     await replace(key,file?{name:file.name,bytes:await file.arrayBuffer()}:null)
    }catch(e){messages.set(key,'未更改 · '+e.message)}
    finally{busy=false;if(row.isConnected)redraw()}
   }
   input.onchange=()=>{if(input.files[0])apply(input.files[0])}
   row.append(title,input)
   for(const caption of a||messages.has(key)?['导入','恢复']:['导入']){
    const b=document.createElement('button');b.textContent=caption
    b.onclick=()=>caption==='导入'?input.click():apply(null)
    row.append(b)
   }
   if(a){
    const edit=document.createElement('button');edit.textContent='碰撞与交互'
    edit.onclick=()=>configure(key,panel,text,redraw);row.append(edit)
   }
   panel.append(row)
   if(messages.has(key))text('small',messages.get(key))
  }
 }
 // Skeleton bindings must reference cloned bones, not those of the template.
 function instance(key){
  const asset=records.get(key),{root,size,center,animations}=asset
  const copy=root.clone(true),nodes=new Map()
  function pair(a,b){nodes.set(a,b);a.children.forEach((child,i)=>pair(child,b.children[i]))}
  pair(root,copy)
  for(const [a,b] of nodes)if(a.isSkinnedMesh){
   b.skeleton=a.skeleton.clone()
   b.skeleton.bones=a.skeleton.bones.map(x=>nodes.get(x))
   b.bind(b.skeleton,a.bindMatrix)
  }
  const holder=new T.Group(),pivot=new T.Group()
  holder.add(pivot);pivot.add(copy)
  pivot.position.set(-center.x,-center.y+size.y/2,-center.z)
  holder.matrixAutoUpdate=false
  const mixer=animations.length?new T.AnimationMixer(copy):null
  let current
  return {holder,size,animate(walk,t){
   if(!mixer)return
   const clip=animations.find(c=>(walk?/walk|run/i:/idle|stand/i).test(c.name))||animations[0]
   if(clip!==current){mixer.stopAllAction();mixer.clipAction(clip).play();current=clip}
   mixer.setTime(t)
  }}
 }
 function character(actor,key,height,walk,time){
  const asset=records.get(key)
  if(actor.skinAsset!==asset){
   if(actor.skin)actor.remove(actor.skin.holder)
   actor.skinAsset=asset;actor.skin=null
   for(const o of actor.children)if(!['raft','shadow'].includes(o.name))o.visible=!asset
   if(asset){
    const skin=actor.skin=instance(key)
    const k=height/skin.size.y
    skin.holder.matrix.makeBasis(V(-k,0,0),V(0,0,k),V(0,k,0))
    actor.add(skin.holder)
   }
  }
  actor.skin?.animate(walk,time)
 }
 function buildings(patch,scene){
  const town=patch.terrain.town
  if(!town||(!revision&&!patch.imports))return
  if(patch.assetRev!==revision||patch.assetFrame!==patch.frame){
   patch.assetFrame=patch.frame;patch.assetRev=revision
   patch.imports?.removeFromParent()
   patch.imports=new T.Group();scene.add(patch.imports)
   const attr=patch.meshes[1].geometry.attributes.position,raw=patch.terrain.props.pos
   for(const h of town.plots){
    const [first,start,end,last]=h.ranges
    const slot=h.keep?'keep':'house'
    const pos=(x,y,z)=>{
     const p=h.p(x,y,z)
     return patch.frame.toWorld(p.x,p.y,p.z+patch.source.baseZ)
    }
    function hide(i,k,on){
     if(on)attr.array.fill(0,i,k)
     else for(let j=i;j<k;j+=3)patch.frame.toWorld(raw[j],raw[j+1],raw[j+2]+patch.source.baseZ).toArray(attr.array,j)
    }
    const shell=records.has(slot),door=records.has('door')
    hide(first,start,shell);hide(end,last,shell);hide(start,end,door)
    h.frame=null;h.shell=null;h.leaf=null
    const place=(key,x,y,w,b,height)=>{
     const {holder,size}=instance(key)
     patch.imports.add(holder)
     const base=pos(x,y,0)
     holder.matrix.makeBasis(pos(x-w,y,0).sub(base).multiplyScalar(2/size.x),
      V(0,0,height*walkScale/size.y),pos(x,y+b,0).sub(base).multiplyScalar(2/size.z))
     holder.matrix.setPosition(base)
     return holder
    }
    if(shell)h.shell=place(slot,0,0,h.w,h.b,h.h+.018)
    if(door){
     const gap=h.entrance.half,model=place('door',0,h.b,gap,.0009,h.entrance.height)
     const hinge=pos(-gap,h.b,0),m=model.matrix.clone()
     h.leaf=angle=>{
      model.matrix.makeTranslation(hinge.x,hinge.y,hinge.z).multiply(new T.Matrix4().makeRotationZ(-angle))
       .multiply(new T.Matrix4().makeTranslation(-hinge.x,-hinge.y,-hinge.z)).multiply(m)
      model.matrixWorldNeedsUpdate=true
     }
     h.leaf(h.angle)
    }
   }
   attr.needsUpdate=true
  }
 }
 function defaults(key){
  return {radius:key==='citizen'?0:.39,reach:key==='hero'?1:9,clear:72,solid:true,
   action:'默认',label:'查看',zones:[]}
 }
 function rules(key){return records.get(key)?.rules}
 function configure(key,panel,text,redraw){
  const asset=records.get(key),draft=structuredClone(asset.rules)
  const building=['keep','house'].includes(key)
  function render(){
   panel.replaceChildren()
   text('strong',slots[key]+'　／　碰撞与交互')
   text('small',asset.name+' · 修改仅应用于本机此模型的实例')
   const grid=document.createElement('div');grid.className='ruleGrid';panel.append(grid)
   function input(obj,k,title,range){
    const l=document.createElement('label'),el=document.createElement(range?.options?'select':'input')
    l.textContent=title
    if(range?.options)for(const name of range.options)el.add(new Option(name,name))
    else if(range){el.type='number';[el.min,el.max,el.step]=range;el.required=true}
    else el.maxLength=30
    el.value=obj[k];el.name=k
    el.oninput=()=>{obj[k]=el.type==='number'?+el.value:el.value;preview()}
    l.append(el);grid.append(l)
   }
   const button=(label,fn,parent=panel)=>{
    const b=document.createElement('button');b.textContent=label;b.onclick=fn;parent.append(b)
   }
   if(key==='hero'){
    input(draft,'radius','身体半径（米）',[.1,.55,.01])
    input(draft,'reach','互动距离倍率',[.4,2,.05])
   }else if(key==='citizen'){
    input(draft,'radius','避让半径（米，0 关闭）',[0,1,.01])
    input(draft,'reach','交谈距离（米）',[1,15,.1])
   }else if(key==='door'){
    input(draft,'clear','通行角度（度）',[10,90,1])
    input(draft,'reach','开门距离（米）',[1,15,.1])
   }
   const actions=['默认','查看','行囊','制作','休息','炼金']
   if(!building){
    input(draft,'action','互动动作',{options:key==='hero'?['默认','制作','行囊']:actions})
    input(draft,'label','互动提示')
   }
   const canvas=document.createElement('canvas')
   function preview(){
    if(!building)return
    const g=canvas.getContext('2d')
    g.fillStyle='#e7dbbd';g.fillRect(0,0,360,180)
    g.strokeStyle='#827654';g.strokeRect(90,0,180,180)
    g.fillStyle='#594b36';g.fillText('门',175,175)
    draft.zones.forEach((v,k)=>{
     g.fillStyle=v.mode==='碰撞'?'#ae5a39a0':'#2475739a'
     g.fillRect(180+.9*(v.x-v.w/2),90+.9*(v.y-v.d/2),.9*v.w,.9*v.d)
     g.fillStyle='#30281f';g.fillText(k+1,180+.9*v.x,90+.9*v.y)
    })
   }
   if(building){
    text('small','俯视图下方是门口。以建筑半宽、半深为 100，中心为 0。红色为附加碰撞，绿色为 E 互动区域。')
    canvas.width=360;canvas.height=180;canvas.className='rulePreview';panel.append(canvas,grid)
    draft.zones.forEach((v,k)=>{
     button('移除区域 '+(k+1),()=>{draft.zones.splice(k,1);render()},grid)
     input(v,'mode','类型',{options:['碰撞','交互']})
     input(v,'floor','楼层（0 全部）',[0,128,1])
     for(const [name,label] of [['x','横向'],['y','朝门'],['w','宽度'],['d','深度']])input(v,name,label,name==='x'||name==='y'?[-100,100,1]:[1,200,1])
     input(v,'action','动作',{options:actions.slice(1)})
     input(v,'label','互动提示')
    })
    button('＋ 添加区域',()=>{draft.zones.push({x:0,y:0,w:25,d:25,floor:1,mode:'交互',action:'查看',label:'铭文'});render()})
    preview()
   }
   button('重设参数',()=>{Object.assign(draft,defaults(key));render()})
   button('取消',redraw)
   button('保存设置',async()=>{
    for(const el of grid.querySelectorAll('input'))if(!el.reportValidity())return
    try{
     const data=await request(db.transaction('models').objectStore('models').get(key))
     if(records.get(key)!==asset||!data)return
     await save(key,{...data,rules:draft})
     asset.rules=draft;redraw()
    }catch{if(panel.isConnected)text('small','保存失败，请检查浏览器存储。')}
   })
  }
  render()
 }
 function zone(h,q,mode,margin=0){
  const cfg=rules(h.keep?'keep':'house')
  return cfg?.zones.find(v=>v.mode===mode&&(!v.floor||v.floor===h.level+1)&&
   Math.abs(q.x-h.w*v.x/100)<=h.w*v.w/200+margin&&Math.abs(q.y-h.b*v.y/100)<=h.b*v.d/200+margin)
 }
 return {menu,character,buildings,ready,records,parse,rules,zone}
})()
