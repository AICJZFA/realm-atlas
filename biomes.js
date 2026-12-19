'use strict'

// These are render styles, not new terrain IDs. An optional fourth tile
// field pins one style. With three fields the choice always remains automatic.
const defaultTerrainSeed=73129
const styles=[
 [['meadow','温带草甸','#94bd61'],['prairie','干草原','#c9bd66'],['savanna','稀树草原','#aab951'],['tundra','高寒草甸','#9daa80']],
 [['oak','橡树林','#70a654'],['pine','针叶林','#448866'],['cedar','雪松林','#86ab95'],['rainforest','热带雨林','#3f9161'],['birch','白桦林','#92ae59'],['mixed','针阔混交林','#59995b']],
 [['granite','花岗岩峰','#898278'],['redrock','丹霞山地','#b67251'],['slate','青岩山地','#647c76'],['alpine','积雪山峰','#89969f']],
 [['dunes','金色沙海','#eab565'],['ochre','赤沙丘','#d58a50'],['gravel','砾石荒漠','#c1a07a'],['pale','白沙丘','#e6d197']],
 [['drift','风积雪原','#e1edf1'],['ice','蓝冰原','#b3ddea'],['serac','冰塔林','#d2edf5'],['moraine','冰碛雪原','#c8d9db']],
 [['blue','远洋','#227fac'],['reef','热带浅海','#30acb6'],['polar','浮冰海','#498caf'],['shelf','近岸浅海','#399dbb'],['kelp','海藻浅滩','#3d998e']],
 [['karst','石灰岩坑','#c6ae86'],['canyon','红岩谷地','#d78a55'],['cirque','冰蚀谷','#bcd3db'],['basalt','玄武岩谷','#776f6c']],
 [['brook','清溪','#299ac6'],['silt','泥沙河','#a4aa78'],['rapids','山涧急流','#428abb'],['glacial','冰川河','#6cbacf']],
 [['lagoon','碧湖','#298eb3'],['salt','盐湖','#61c6c3'],['glacierLake','冰湖','#9cd5e2'],['reedLake','芦苇湖','#3ca497']],
 [['reed','芦苇湿地','#4e9e97'],['mangrove','红树林沼泽','#438b76'],['bog','高地泥炭沼','#678a82'],['lily','睡莲湿地','#439996']],
 [['ash','灰岩火山','#5e5051'],['cinder','红渣火山','#874836'],['snowCone','雪顶火山','#777885']],
 [['molten','炽热岩浆','#ff8323'],['crust','结壳熔岩','#e86426'],['obsidian','冷凝黑曜岩','#bc4a27']]
].map(group=>group.map(([key,name,color])=>({key,name,color})))

function hash32(x){
 x=Math.imul(x^(x>>>16),0x7feb352d)
 x=Math.imul(x^(x>>>15),0x846ca68b)
 return (x^(x>>>16))>>>0
}
// Continuous fields in XYZ keep weather and bedrock consistent at the seam
// and poles. Cache only immutable regional data, never an edited tile.
function noise3(axis,frequency,seed){
 const x=axis.x*frequency,y=axis.y*frequency,z=axis.z*frequency
 const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
 const ease=t=>t*t*(3-2*t),s=ease(x-a),t=ease(y-b),u=ease(z-c)
 const node=(i,j,k)=>hash32(seed^Math.imul(i,15485863)^Math.imul(j,32452843)^Math.imul(k,49979687))/2147483648-1
 const row=(j,k)=>node(a,j,k)*(1-s)+node(a+1,j,k)*s
 const layer=k=>row(b,k)*(1-t)+row(b+1,k)*t
 return layer(c)*(1-u)+layer(c+1)*u
}
const regionalCache=new WeakMap()
function regionAt(cell,seed){
 const cached=regionalCache.get(cell)
 if(cached?.seed===seed)return cached
 const p=cell.axis,latitude=Math.asin(Math.min(1,Math.abs(p.y)))/deg
 const field=(f,s)=>noise3(p,f,hash32(seed+s))
 const band=(center,width)=>Math.exp(-(((latitude-center)/width)**2))
 const region={
  seed,latitude,
  temperature:latitude/90+.061*field(2.3,20)+.024*field(5.3,21),
  moisture:.72*field(2.9,23)+.38*field(6.2,25)+.38*band(0,15)-.46*band(28,10)+.25*band(51,13),
  geology:.91*field(3.6,31)+.29*field(7.2,37),
  growth:.78*field(5,41)+.42*field(9.7,42),
  exposure:.76*field(4,55)+.29*field(11,56)
 }
 regionalCache.set(cell,region)
 return region
}
function biomeFor(i){
 const cell=cells[i],[type,,level,fixed]=world.tiles[i]
 const seed=world.terrainSeed??defaultTerrainSeed
 const key=hash32(seed^Math.imul(i+1,0x9e3779b1))
 const random=n=>hash32(key^Math.imul(n+1,0x85ebca6b))/4294967296
 const region=regionAt(cell,seed)
 const {latitude,growth,exposure}=region
 let sum=0,land=0,broad=0,needle=0
 let water=0,coast=0,snow=0,dry=0,trees=0,peaks=0,hot=0
 // Use the real globe neighbors even while looking at a moving projection.
 for(const n of cell.near){
  const [u,,height,style]=world.tiles[n.i]
  if(u!==SEA){land++;sum+=height}
  if(type===FOREST&&u===FOREST){
   const temp=regionAt(n,seed).temperature+height*.046
   if(style?['pine','cedar'].includes(style):temp>.61)needle++
   if(style?['oak','birch'].includes(style):temp<.49)broad++
  }
  if(isWater(u))water++
  if(u!==SEA&&u!==LAKE)coast++
  if(u===SNOW)snow++
  if(u===SAND)dry++
  if(u===FOREST)trees++
  if(u===MOUNTAIN)peaks++
  if(isHot(u))hot++
 }
 const local=land?sum/land:level
 // Preserve the local altitude signal while softening the foot of a slope.
 const cold=region.temperature+(type===SEA?0:(.84*level+.16*local)*.046)
   +Math.min(.095,snow*.028)+(random(0)-.5)*.031
 const wet=region.moisture+.135*Math.min(3,water)+.025*trees-.17*Math.min(3,dry)+(random(1)-.5)*.083
 const rock=region.geology+(random(2)-.5)*.077
 const density=clamp(.44+.22*wet+.32*growth+.047*(trees-2)-.13*exposure,.08,.94)
 const scale=clamp(1+.19*exposure+.15*growth+(random(4)-.5)*.34,.65,1.34)
 let choice=0
 switch(type){
  case PLAIN:choice=cold>.72?3:wet<-.28||dry>1?1:cold<.29?2:0;break
  case FOREST:{
   const transition=cold>=.485&&cold<.61||cold>=.38&&cold<.72&&(broad&&needle||needle&&cold<.485)
   choice=cold>.81?2:transition?5:cold>=.61?1:cold<.26&&wet>-.22?3:cold>.32&&rock>.35?4:0
   break
  }
  case MOUNTAIN:choice=cold>.70?3:dry||wet<-.33?1:wet>.30?2:0;break
  case SAND:choice=cold>.68||peaks>1?2:rock>.38?1:rock<-.29?3:0;break
  case SNOW:choice=level>6||peaks>=2?2:water>0||cold>.94?1:rock>.15?3:0;break
  case SEA:choice=cold>.815?2:coast?cold<.34?1:trees&&wet>.18?4:3:0;break
  case PIT:choice=cold>.69?2:hot||rock<-.30?3:dry||wet<-.15?1:0;break
  case RIVER:choice=cold>.77?3:level>3||peaks?2:dry||wet<-.18?1:0;break
  case LAKE:choice=cold>.72?2:dry||region.moisture<-.50?1:trees>0||wet>.95?3:0;break
  case MARSH:choice=cold>.62?2:cold<.26&&wet>-.14?1:wet>.43?3:0;break
  case VOLCANO:choice=cold>.76?2:rock>.10||dry?1:0;break
  case LAVA:choice=water||snow||cold>.82?2:rock<-.12||hot<2?1:0;break
 }
 const options=styles[type],style=options.find(s=>s.key===fixed)||options[choice]
 const blend=clamp(.47+4.6*(cold-.545)+.045*(needle-broad),.16,.84)
 return {...style,type,cold,wet,rock,trees,water,latitude,growth,exposure,scale,density,blend,random,manual:!!fixed}
}


// The inspector and the mesh use the exact same stand, including the
// broadleaf/conifer counts in an ecotone.
function forestStand(b){
 const r=b.random,mixed=b.key==='mixed'
 const count=clamp(Math.round(.7+4.7*b.density+2*(r(10)-.5)),mixed?2:1,b.key==='rainforest'?5:6)
 const pines=mixed?clamp(Math.round(count*b.blend),1,count-1):0
 const first=Math.floor(r(86)*count),rot=r(87)*pi*2
 const vigor=clamp(.98+.12*b.wet+.13*b.growth-.22*Math.max(0,b.cold-.47),.69,1.12)
 const trees=[]
 for(let j=0;j<count;j++){
  const kind=mixed?((j+first)%count<pines?'pine':b.rock>.34?'birch':'oak'):b.key
  const a=rot+j*2*pi/count+(r(30+j)-.5)*.35
  const d=count===1?.14:count===2?.27+r(40+j)*.17:.37+.028*(count-3)+r(40+j)*.074
  const height=(.58+.69*r(50+j))*vigor*(kind==='cedar'?.91:1)*(count>4?.88:1)
  const width=clamp((.56+.44*height)*(.71+.49*r(60+j)),.48,(count>4?.79:1.05)*(kind==='rainforest'?.87:1))
  trees.push({kind,x:d*Math.cos(a),y:d*Math.sin(a),height,width})
 }
 return trees
}
function forestDescription(b){
 const stand=forestStand(b)
 if(b.key!=='mixed')return stand.length+' 株 · '+(stand.length<=2?'疏林':stand.length>=5?'密林':'中等密度')
 const count=stand.filter(t=>t.kind==='pine').length
 return '阔叶 '+(stand.length-count)+' 株 · 针叶 '+count+' 株'
}

// Model coordinates use a cell's tangent frame. All random channels are
// addressable so that adding a detail never moves existing trees.
function details(b,face,stand){
 const {key,type,random:r}=b
 function solid(x,y,bands,palette,n=6,rot=0){
  let prev
  for(let j=0;j<bands.length;j++){
   const [h,radius,offset=0]=bands[j]
   const row=Array.from({length:n},(_,k)=>{
    const a=rot+k*2*pi/n
    return [x+offset+radius*Math.cos(a),y+radius*Math.sin(a),h]
   })
   if(j)for(let k=0;k<n;k++){
    const l=(k+1)%n,color=palette[j-1]
    const light=.95-.18*Math.cos(rot+(k+.5)*2*pi/n+.58)
    if(bands[j-1][1])face(prev[k],prev[l],row[k],color,light)
    if(radius)face(prev[l],row[l],row[k],color,light)
   }
   prev=row
  }
 }
 function rock(x,y,w,h,color,base=0){
  solid(x,y,[[base-.02,w],[base+h*.64,w*.72,w*.08],[base+h,0,-w*.16]],[color,color],5,x*4)
 }
 function grass(x,y,w,h,color,base=0){
  for(let k=-1;k<=1;k++){
   const lean=w*k*.78
   face([x+lean*.5-w*.27,y,-.015+base],[x+lean*.5+w*.27,y,base],[x+lean,y+.053,base+h*(1-.22*Math.abs(k))],color,k===1?1.16:.94)
  }
 }
 function tree(x,y,s,k,kind,spread=s){
  const a=r(20+k)*pi,stem=kind==='birch'?'#e1dec6':'#664c32'
  const pine=kind==='pine'||kind==='cedar',oak=kind==='oak',broad=kind==='savanna'||kind==='rainforest'
  const trunk=(pine?.32:oak?.45:broad?.69:.48)*s
  const w=spread*(pine?.047:.062)
  // A patch of understory at the foot of each trunk grounds the canopy.
  if(kind!=='mangrove'&&!stand){
   const shade=pine?'#39755b':kind==='rainforest'?'#30754a':kind==='birch'?'#809b49':'#628e44'
   solid(x+.035,y-.028,[[.008,spread*.238],[.014,0]],[shade],6,a)
  }
  solid(x,y,[[-.035,w],[trunk+s*.12,w*.61]],[stem],4,a)
  if(pine){
   const snowy=kind==='cedar'
   const base=snowy?'#315e5d':r(k+90)<.45?'#175a43':'#21674e'
   solid(x,y,[[s*.18,0],[s*.24,spread*.32],[s*.83,0]],['#234a40',base],6,a)
   solid(x,y,[[s*.48,0],[s*.49,spread*.257],[s*.78,spread*.16],[s*1.18,0,stand?.02*s:.02]],['#1b493c',base,snowy?'#edf4ee':'#32855d'],6,a+.4)
   return
  }
  const colors=kind==='birch'?['#8b9c42','#b1c44e','#d8d96c']:
   kind==='rainforest'?['#19533c','#247c47','#52a940']:
   kind==='savanna'?['#737036','#8b9a40','#b4ba4c']:
   kind==='mangrove'?['#1b6251','#2b8756','#77a84c']:
   r(k+70)<.5?['#265835','#438b37','#7eb843']:['#2b6032','#5d9736','#97bb49']
  const width=(kind==='birch'?.225:broad?.42:.337)*spread
  const height=(kind==='birch'?.72:broad?.34:.55)*s
  function crown(u,v,z,w,h){
   solid(u,v,[[z-.08*s,0],[z+h*.23,w],[z+h*.76,w*.76,w*.08],[z+h,0,-w*.11]],colors,6,a)
  }
  crown(x,y,trunk,width,height)
  if(oak||kind==='rainforest')crown(x-width*.61,y+width*.23,trunk-.08*s,width*.65,height*.80)
  if(kind==='mangrove')for(const sign of [-1,1]){
   face([x,y,trunk],[x+.21*sign*s,y,0],[x+.12*sign*s,y+.05,0],'#785433',1)
  }
 }
 function floe(x,y,w,h){
  solid(x,y,[[-.02,w],[h*.8,w*.92],[h,w*.72],[h+.008,0]],['#75bbd0','#bbdce7','#e7f7f8'],6,4*x)
 }
 function wave(y,w,color,z=.012){
  face([-w,y,z],[w,y+.035,z],[w*.31,y+.076,z],color,1)
 }
 if(type===FOREST){
  ;(stand||forestStand(b)).forEach(({x,y,height,kind,width},j)=>tree(x,y,height,j,kind,width))
 }else if(type===PLAIN){
  if(key==='savanna'&&r(3)<.28+b.density*.42)tree(-.17,.09,.73*b.scale,0,'savanna')
  if(key==='tundra'&&r(4)<.5)rock(.13,.07,.22*b.scale,.15*b.scale,'#8b9186')
  const tufts=Math.round(b.density*4+r(6)*2-.75)
  for(let j=0;j<tufts;j++){
   const a=r(14)*pi+2*pi*j/tufts,d=.14+.42*r(41+j)
   grass(d*Math.cos(a),d*Math.sin(a),.085+r(31+j)*.08,(.11+r(11+j)*.17)*b.scale,key==='prairie'?'#e4c65c':key==='tundra'?'#889458':'#6da340')
  }
 }else if(type===SNOW){
  if(key==='ice')floe(.04,.06,.28+r(5)*.36,.08)
  if(key==='moraine')for(let j=0;j<3;j++)rock((j-1)*.25,r(7+j)*.4-.2,.15,.14+r(24+j)*.18,'#8794a1')
  if(key==='drift'&&r(12)>.28)rock(-.04,0,.51*b.scale,.20*b.scale,'#f0f7fa')
  if(key==='serac')for(let j=0;j<3;j++){
   const h=(.32+r(16+j)*.59)*b.scale
   solid((j-1)*.31,r(2+j)*.3-.12,[[-.01,.237],[h*.8,.15,.053],[h,0,.09]],['#89bdcf','#e9faff'],5,j)
  }
 }else if(type===SEA){
  if(key==='kelp'){
   for(let j=0;j<1+3*b.density;j++)grass(.21*j-.32,r(38+j)*.63-.31,.13,.15*b.scale*r(18+j)+.04,'#6abc85')
  }
  else if(key==='polar'&&r(4)<clamp(.43+(b.cold-.81)*2.6,.36,.95)){floe(-.2,.09,.28+r(5)*.13,.125);floe(.31,-.19,.18*b.scale,.071)}
  else if(key==='reef'&&r(5)<.37){rock(-.16,.09,.19,.12,'#c6c385');rock(.18,.20,.12,.08,'#78c8b7')}
  else if(r(3)>.81){wave(-.12,.38,'#71bbd1');wave(.09,.28,'#76c9db')}
 }else if(type===PIT){
  for(let j=0;j<Math.round(r(4)*2.2);j++)rock(.18*j-.09,r(31+j)*.15-.075,.085*b.scale,.094*b.scale,key==='cirque'?'#cce0e2':key==='basalt'?'#453d44':'#745447',.012)
 }else if(type===RIVER){
  if(key==='rapids'||r(3)>.72)wave(-.08,.153*b.scale,'#adecfa',.024)
  if(key==='rapids'){rock(-.1,.05,.072,.097,'#798281');wave(.117,.128,'#fafafa',.02)}
  if(key==='glacial'&&r(9)<.25)floe(.06,.015,.10,.033)
 }else if(type===LAKE){
  if(key==='glacierLake'){floe(-.21,.1,.24,.075);floe(.24,-.15,.17,.052)}
  else if(key==='reedLake')grass(-.28,.16,.14,.32*b.scale,'#90aa4a')
  else if(r(4)>.34){wave(-.1,.37,'#bce9ef');wave(.14,.22,'#bce9ef')}
 }else if(type===MARSH){
  if(key==='mangrove'){
   tree(.18,.08,.82*b.scale,1,'mangrove')
   if(r(38)<b.density+.21)tree(-.32,-.21,.49*b.scale,2,'mangrove')
  }else if(key==='lily'){
   for(let j=0;j<3;j++)solid((j-1)*.19,r(7+j)*.42-.2,[[.014,.11],[.029,0]],['#8ab743'],6,j)
   rock(.03,.01,.065,.086,'#ffd8da',.027)
  }else for(const [x,y] of [[-.33,.18],[.32,-.21],[-.19,-.27]]){
   rock(x,y,.15,.105,key==='bog'?'#788443':'#adb855')
   grass(x,y,.21,(key==='bog'?.22:.44)*b.scale,key==='bog'?'#b49a5b':'#839636',.035)
  }
 }
}

// Bottom, inner wall, rim, and bank. Keep boundary positions common to
// connected tiles even when the two banks belong to different regions.
// Adjust only the interior. Two styles meeting at an outlet still share
// the same edge samples, water level and lip width.
const channelShapes={
 karst:[.24,.44,.65,-.73,-.34,.05],basalt:[.22,.39,.57,-.82,-.35,.09],
 cirque:[.41,.63,.82,-.43,-.16,.035],
 rapids:[.80],silt:[1.14],glacial:[.96],
 glacierLake:[.63,.75,.91],salt:[.57,.67,.94],reedLake:[.50,.69,.86],
 mangrove:[.58,.71,.87],bog:[.24,.47,.73],lily:[.54,.68,.79]
}
const channelColors={
 karst:['#37303b','#746557','#b19b7b','#d6c6a3'],
 cirque:['#25455e','#52758e','#9fc1cf','#def0ed'],
 basalt:['#1c1724','#483e49','#675a62','#91817b'],
 silt:['#a4aa78','#bbc17c','#d3b774','#aaad57'],
 rapids:['#428abb','#8dd4dc','#bcb4a1','#7c9a72'],
 glacial:['#6cbacf','#aae3ed','#e6eeee','#9bb3ae'],
 glacierLake:['#9cd5e2','#bce6eb','#e2eae2','#99aba2'],
 salt:['#61c6c3','#86daca','#f4eac8','#d6bd86'],
 reedLake:['#3ca497','#60b9af','#a4bd61','#88a954'],
 mangrove:['#438b76','#55a589','#87aa55','#599450'],
 bog:['#678a82','#878d66','#a69f71','#899357'],
 lily:['#439996','#6fb8a1','#91bc65','#75a963']
}
const mountainColors={
 granite:['#9b916e','#978779','#676679','#887c76'],
 slate:['#809561','#748776','#425965','#65827c'],
 redrock:['#b59965','#ca8255','#884a3b','#bd6e4c'],
 alpine:['#86958a','#88939a','#5a677b','#8d969d']
}
const duneColors={
 dunes:['#ffdb8c','#f4c371','#eab060',1],
 ochre:['#fbb96d','#e79a56','#d78143',1.25],
 gravel:['#d7c195','#c5aa82','#ac9271',.40],
 pale:['#f7e2a3','#ead197','#daba7c',.82]
}
