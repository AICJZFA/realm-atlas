'use strict'
// Journey data lives in sim so legacy journeys acquire defaults lazily.
function ranger(sim,story,persist){
 const s=sim.s
 const r=s.ranger??={hp:100,mp:100,food:100,water:100,flask:3,kills:0,blade:true,armor:false,rest:0,marked:{},seen:{}}
 let guard=false,evade=0,recover=0,casting=false
 let cooldown=0,bite=0,enemy=null,flash=0,notice=0
 const weight=()=>Object.keys(Seasons.names).reduce((v,id)=>v+sim.count(id)*({wood:2,ore:3,iron:2,wool:.5,bread:.4,seed:.05,bulb:.1}[id]||.3),r.armor?6:0)
 function note(msg){
  const el=$('#battleNote')
  el.textContent=msg;notice=2
 }
 function drink(){
  if(!r.flask)return note('水囊已空，去游侠营火补水')
  if(r.water>=99)return note('暂时不渴')
  r.flask--;r.water=Math.min(100,r.water+45);persist();note('饮用清水 · 剩余 '+r.flask+' 份')
 }
 function tick(dt){
  enemy=null
  evade=Math.max(0,evade-dt);recover=Math.max(0,recover-dt)
  cooldown=Math.max(0,cooldown-dt);bite=Math.max(0,bite-dt)
  flash=Math.max(0,flash-dt);notice=Math.max(0,notice-dt)
  if(!dt)return
  r.food=Math.max(0,r.food-dt*.08)
  r.water=Math.max(0,r.water-dt*.13)
  r.mp=Math.min(100,r.mp+dt*(s.equipped==='rune'?6:3))
  if(r.food>55&&r.water>55&&!bite)r.hp=Math.min(100,r.hp+dt*.45)
  else if(!r.food||!r.water)r.hp=Math.max(Math.min(10,r.hp),r.hp-dt*.18)
 }
 function engage(wolf,id,d,dt){
  if(d>62)return
  enemy={wolf,id,d}
  if(dt&&d<2.4&&!bite&&!evade){
   if(guard&&story.energy>=6){
    story.energy-=6;bite=1.4;note('格挡 · 体力 −6');return
   }
   bite=1.6;flash=.35
   r.hp=Math.max(0,r.hp-(r.armor?7:14))
   if(!r.hp){
    r.hp=50;r.water=Math.max(25,r.water);r.food=Math.max(25,r.food)
    const loss=Math.min(5,story.gold)
    story.gold-=loss;r.rest=s.minutes+360
    wolf.root.visible=false;enemy=null
    note('负伤撤退 · 遗失 '+loss+' 金铢，狼已离开');persist()
   }
  }
 }
 function strike(spell,camera){
  if(cooldown||evade||guard)return
  casting=spell
  if(spell?r.mp<25:story.energy<4)return note(spell?'魔力不足':'体力不足')
  if(spell)r.mp-=25
  else story.energy-=4
  cooldown=spell?.85:.46
  const fx=$('#slash')
  fx.className=''
  void fx.offsetWidth
  fx.className=spell?'spell':'cut'

  if(!enemy||enemy.d>(spell?38:3.3))return note('未命中')
  const {wolf,id}=enemy
  const screen=wolf.root.position.clone()
  screen.z+=.048;screen.project(camera)
  if(screen.z>1||screen.z< -1||Math.abs(screen.x)>.39||Math.abs(screen.y)>(enemy.d<3.3?1.3:.66))return note('瞄准夜狼再出手')
  const damage=spell?38:r.blade?26:9
  wolf.hp=Math.max(0,wolf.hp-damage)
  note('夜狼　−'+damage)
  if(!wolf.hp){
   r.marked[id]=sim.calendar().day;wolf.root.visible=false;enemy=null
   r.kills++;story.gold+=6;note('驱退夜狼 · 获得 6 金铢')
  }
  persist()
 }
 function draw(){
  $('#battleNote').hidden=notice<=0
  $('#danger').style.opacity=flash*2
  $('#wolfLife').hidden=!enemy
  if(enemy)$('#wolfLife').textContent='夜狼　'+enemy.wolf.hp+' / 75'
  $('#blood').style.width=r.hp+'%'
  $('#mana').style.width=r.mp+'%'
  $('#needs').textContent='生命 '+Math.ceil(r.hp)+'　魔力 '+Math.floor(r.mp)
  $('#trailTask').textContent=story.task?'◇ '+story.task.name+' · 月草 '+Math.min(1,story.herbs)+'/1　#'+(Number(story.task.key.split('/')[0])+1):r.food<25?'需要进食':r.water<25?'按 H 饮水':''
 }
 function sheet(panel,close){
  const {el,button}=Trail
  const render=msg=>{
   panel.replaceChildren()
   el(panel,'strong','','旅人手记')
   const grid=el(panel,'div','rangerGrid')
   const left=el(grid,'div','effigy')
   left.innerHTML=portrait(0,true,r.blade,r.armor)
   el(left,'h3','','苍林旅者')
   el(left,'small','','负重 '+weight().toFixed(1)+' / 35 kg'+(weight()>35?' · 行走减速':''))
   const body=el(grid,'div','')
   for(const [key,name,color] of [['hp','生命','#d36950'],['mp','魔力','#6fbbdd'],['food','饱腹','#dda956'],['water','水分','#5fc4a7']]){
    const row=el(body,'div','stat',name)
    el(el(row,'div','track'),'i','').style.cssText='width:'+r[key]+'%;background:'+color
    el(row,'b','',Math.ceil(r[key]))
   }
   const action=(title,fn)=>button(body,title,()=>{const result=fn();persist();render(result)})
   action(r.blade?'卸下铁剑':'装备铁剑',()=>{r.blade=!r.blade})
   if(!r.forged)action('锻造锁甲',()=>{
    if(!sim.change({iron:2,wool:1}))return '还需备齐熟铁 × 2、羊毛 × 1。'
    r.forged=r.armor=true
   })
   else action(r.armor?'卸下锁甲':'穿上锁甲',()=>{r.armor=!r.armor})
   action('饮水 · '+r.flask+'/3',()=>{drink();return $('#battleNote').textContent})
   el(body,'p','',msg||'左键或 Q 挥剑，R 施放霜火，按住 Z 格挡，X 闪避。锁甲抵挡一半伤害。靠近营火按 E 补满水囊。')
   el(body,'small','','饰物与工具　'+(Seasons.names[s.equipped]||'未装备')+'　·　驱狼 '+r.kills+' 次')
   el(panel,'h3','','委托记录')
   el(panel,'p','',story.task?'交给 '+story.task.name+' 一束月草　·　地块 #'+(Number(story.task.key.split('/')[0])+1)+'　·　赏金 8 金铢':'暂无委托。向营地商旅打听消息。')
   el(panel,'small','','完成委托 '+story.cleared.size+' 件')
   button(panel,'返回旅途',close)
  }
  render()
 }
 function dodge(){
  if(recover||cooldown||story.energy<10)return false
  guard=false;story.energy-=10;evade=.24;recover=1.1
  return true
 }
 return {dodge,block(on){guard=on&&r.blade&&!cooldown&&!evade&&story.energy>=6},
  get defending(){return guard},get dodging(){return evade>0},
  get recoil(){return Math.sin(flash/.35*Math.PI)},
  get cast(){return casting?Math.sin(cooldown/.85*Math.PI):0},
  get swing(){return casting?0:Math.sin(cooldown/.46*Math.PI)},r,drink,tick,engage,strike,sheet,draw,get pace(){return (weight()>35?.68:1)*(r.food&&r.water?1:.75)}}
}
function portrait(seed,hero=false,blade=false,armor=false){
 const cloak=hero?'#23545a':['#813f35','#4a6864','#505476','#6f4a32'][seed%4]
 return `<svg viewBox="0 0 160 200" aria-hidden="true">
 <circle cx="80" cy="91" r="72" fill="#101d21" stroke="#ad8954"/>
 <path fill="none" stroke="#a58d5966" d="M80 6 146 124 14 124Z M80 176 146 58 14 58Z"/>
 <path fill="${cloak}" d="M35 92 80 72 124 93 142 182 81 166 19 182Z"/>
 <path fill="#442e24" d="M55 139H105L112 191H87L80 154 74 191H47Z"/>
 <path fill="${armor?'#839aa1':'#825438'}" d="M41 97 80 80 119 97 104 149 55 149Z"/>
 <path fill="#392927" d="M49 134H111V144H49Z"/>
 <path fill="#deb76a" d="M72 133H88V145H72Z"/>
 <path fill="#edb67e" d="M50 47H110L104 79 80 92 55 79Z"/>
 <path fill="${cloak}" d="M42 74 40 41 80 16 119 40 119 74 101 49 61 49Z"/>
 <path fill="#e9c57c" d="M41 45 80 34 119 45 80 40Z"/>
 <path fill="#302628" d="M63 59H69V67H63Z M91 59H97V67H91Z M72 77H88V79H72Z"/>
 <path fill="${cloak}" d="M43 85 80 94 116 85 103 102 75 114Z"/>
 ${blade?'<path fill="#c4e2e2" d="M24 44 33 59 30 137H18L15 59Z"/><path fill="#eaca79" d="M6 132H42V139H28V161H20V139H6Z"/>':''}
 </svg>`
}
