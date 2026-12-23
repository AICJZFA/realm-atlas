'use strict'

// 疆域手册：静态章节在 index.html 中，当前世界的档案在这里按真实数据刷新。
const guide=(()=>{
 const box=document.getElementById('guide')
 const tabs=[...box.querySelectorAll('[data-guide-tab]')]
 const pages=[...box.querySelectorAll('[data-guide-page]')]
 const pane=box.querySelector('.guide-pages')
 const byId=id=>document.getElementById(id)
 let after=null,code='',copyTimer=0,released=true

 function setTab(name,focus=false){
  if(!pages.some(p=>p.dataset.guidePage===name))return
  tabs.forEach(b=>{
   const on=b.dataset.guideTab===name
   b.setAttribute('aria-selected',String(on))
   b.tabIndex=on?0:-1
   if(on&&focus)b.focus()
  })
  pages.forEach(p=>{p.hidden=p.dataset.guidePage!==name})
  if(pane)pane.scrollTop=0
 }
 tabs.forEach((b,i)=>{
  b.onclick=()=>setTab(b.dataset.guideTab)
  b.onkeydown=e=>{
   if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Home','End'].includes(e.key))return
   e.preventDefault()
   let n=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1)+tabs.length)%tabs.length
   setTab(tabs[n].dataset.guideTab,true)
  }
 })

 function currentSite(){
  try{
   if(typeof tab!=='undefined'&&tab===0&&typeof current==='function'){
    const p=current()
    if(p&&Number.isInteger(p.tileId))return p
   }
  }catch{}
  return (world.sites||[]).find(s=>s&&Number.isInteger(s.tileId))||null
 }

 function codeOf(){
  try{return seedCode(world.frequency,world.terrainSeed,world.generator??0)}catch{return ''}
 }

 function refreshWorld(){
  const sites=world.sites||[],countries=world.countries||[],groups=world.groups||[]
  const count=cells.length
  const area=planetAreaKm2(count,world.expanded)
  const population=sites.reduce((n,s)=>n+(Number(s.population)||0),0)
  const expansion=world.expanded||world.frequency===40
  code=codeOf()||'—'
  byId('guideWorldName').textContent=world.name||'未命名世界'
  byId('guideWorldCode').textContent=code
  byId('guideCopy').hidden=code==='—'
  byId('guideCells').textContent=count.toLocaleString('zh-CN')
  byId('guideArea').textContent=area.toLocaleString('zh-CN',{maximumFractionDigits:1})+' km²'
  byId('guideSites').textContent=sites.length.toLocaleString('zh-CN')
  byId('guidePeople').textContent=population?population.toLocaleString('zh-CN'):'—'
  byId('guideStates').textContent=countries.length.toLocaleString('zh-CN')
  byId('guideGroups').textContent=groups.length.toLocaleString('zh-CN')
  byId('guideWorldSummary').textContent=
   '此刻你正看着 '+world.name+'：'+count.toLocaleString('zh-CN')+' 块土地、'+sites.length+' 处聚落、'+countries.length+' 个国家。'+
   (expansion
    ?'这是使用 100 km² 大地块的标准世界，山系、海岸和商路可以按完整比例展开。'
    :'这是轻量的小地块世界；在「星球 → 地图」里可以备份并扩大为标准冒险星球。')

  const list=byId('guideCountries')
  list.replaceChildren()
  if(!countries.length){
   const empty=document.createElement('div')
   empty.className='guide-country-empty'
   empty.textContent='这片世界还没有国家。切到「国家」或「文明区域」，可以在陆地上画出第一道疆界。'
   list.append(empty)
  }else{
   countries.forEach((country,i)=>{
    const seats=sites.filter(s=>world.tiles[s.tileId]?.[1]===i)
    const capital=seats.find(s=>s.model==='capital'||s.type==='首府')||seats[0]
    const item=document.createElement('div')
    item.className='guide-country'
    const swatch=document.createElement('i')
    swatch.style.backgroundColor=country.color||'#9b917d'
    const name=document.createElement('b')
    name.textContent=country.name||('国家 '+(i+1))
    const meta=document.createElement('small')
    const group=groups[country.group]?.name||'未加入阵营'
    meta.textContent=group+'　·　'+(seats.length
     ?'首府 '+(capital?.name||'尚未命名')+'　·　'+seats.length+' 处聚落'
     :'尚未建立聚落')
    item.append(swatch,name,meta)
    list.append(item)
   })
  }

  const inSurvey=!!byId('survey')?.open
  const site=inSurvey?null:currentSite()
  const enter=byId('guideEnter')
  enter.hidden=inSurvey||!site
  enter.textContent=site?'进入探索 · '+site.name:'进入探索'
  enter.onclick=()=>{
   const target=currentSite()
   if(!target)return
   box.close()
   if(typeof survey!=='undefined'&&survey)survey.open(target.tileId)
  }
 }

 function refresh(){
  try{refreshWorld()}catch(err){console.warn('手册资料刷新失败',err)}
 }

 async function copyCode(){
  if(!code||code==='—')return
  const button=byId('guideCopy')
  let ok=false
  try{await navigator.clipboard.writeText(code);ok=true}catch{}
  if(!ok){
   const field=document.createElement('textarea')
   field.value=code;field.style.cssText='position:fixed;left:-999px;top:0'
   box.append(field);field.select()
   try{ok=document.execCommand('copy')}catch{}
   field.remove()
  }
  button.textContent=ok?'已复制 ✓':'请手动选择上方世界码'
  clearTimeout(copyTimer)
  copyTimer=setTimeout(()=>{button.textContent='复制世界码'},1800)
 }

 function release(){
  if(released)return
  released=true
  if(box.open)box.close()
  document.body.classList.remove('guideOpen')
  const callback=after
  after=null
  if(callback)callback()
 }
 function open({onClose}={}){
  refresh()
  if(box.open)return
  released=false
  after=typeof onClose==='function'?onClose:null
  box.showModal()
  document.body.classList.add('guideOpen')
 }
 function close(){release()}

 byId('guideClose').onclick=release
 byId('guideCopy').onclick=copyCode
 box.addEventListener('cancel',e=>{e.preventDefault();release()})
 box.addEventListener('close',()=>{if(!box.open)release()})
 box.addEventListener('click',e=>{
  if(e.target!==box)return
  const r=box.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
 })
 setTab('start')
 return {open,close,refresh,setTab,isOpen:()=>box.open}
})()
