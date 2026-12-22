'use strict'
// Render adapters. Only this backend knows how batched door vertices are stored.
function timberHouse({industry,p,w,b,h,keep,d,role,profile,band,loft,entrance:{half:gap,height}},{props,roads,quad,post,color,form,estateRoof,estate,banner,culture,token=0,farm}){
  const desert=profile==='adobe',ice=profile==='nordic',academy=industry==='academy',fort=industry==='fort'
  const timber=desert?'#ad7044':ice?'#443833':profile==='harbor'?'#364452':['#423746','#3d3943','#6a3827','#324f46','#7f4d38'][culture]||'#52362b'
  const shop=form==='market'
  const gable=form==='gable'||form==='spire'||form==='townhouse'
  const hip=form==='hip'||form==='cottage'
  const cream=fort?'#8f908a':academy?'#dbd5eb':keep?'#c3b7a2':profile==='adobe'?'#e2ae76':profile==='nordic'?'#bb9064':band==='work'?'#b8ab98':['#f0d7a5','#e6c194','#f0e0b2','#d4baa0'][token%4]
  // Estate details use the local facade frame and leave the door gap free.
  if(estate==='port'||estate==='farm'||estate==='mine'||estate==='works'){
   const cloth=estate==='port'?'#288688':estate==='farm'?'#bc6039':'#6b5147'
   for(let i=0;i<8;i++){
    const x=w*(i/4-1),X=x+w/4
    quad(p(x,b,h-.002),p(X,b,h-.002),p(X,b+.013,h-.008),p(x,b+.013,h-.008),i%2?cloth:'#f3d598')
   }
   for(const s of [-1,1])post(p(s*(w-.004),b+.012,0),.0013,0,h-.008,timber,.0013,5)
  }
  const rise=profile==='nordic'?.042:profile==='adobe'?.012:gable?.035:hip?.023:.026
  const cap=academy?'#57468c':ice?'#ebf5f7':estateRoof?estateRoof:profile==='harbor'?'#397379':keep?'#294968':form==='cottage'?['#ba8544','#987443'][(token>>>1)%2]:color
  // The door always faces +Y. Rotate just the roof frame for street gables.
  const W=(gable?b:w)+.005,B=(gable?w:b)+.005
  const ridge=hip?W*.42:W
  const roof=(x,y,t)=>gable?p(y,x,t):p(x,y,t)
  function brace(x,y,X,Y,depth){
   const d=.0013
   quad(p(x-d,depth,y),p(x+d,depth,y),p(X+d,depth,Y),p(X-d,depth,Y),timber)
  }
  const panel=(x,y,l,t,col,depth=b+.001)=>quad(p(x,depth,l),p(y,depth,l),p(y,depth,t),p(x,depth,t),col)
  for(const s of [-1,1]){
   if(s<0)panel(-w,w,-.014,h,cream,-b)
   else{
    panel(-w,-gap,-.014,h,cream,b)
    panel(gap,w,-.014,h,cream,b)
    panel(-gap,gap,height,h,cream,b)
   }
   quad(p(s*w,-b,-.014),p(s*w,b,-.014),p(s*w,b,h),p(s*w,-b,h),cream)
   const flank=(y,Y,l,L,col,offset=.0007)=>{
    const x=s*(w+offset)
    quad(p(x,y,l),p(x,Y,l),p(x,Y,L),p(x,y,L),col)
   }
   for(const y of [-b,0,b-.002])flank(y,y+.002,0,h,timber)
   for(let l=.002;l<h-.01;l+=.024){
    flank(-b,b,l,l+.002,timber)
    for(const y of [-.015,.015]){
     flank(y-.007,y+.007,l+.005,l+.017,timber)
     flank(y-.005,y+.005,l+.006,l+.016,'#e8ae57',.0011)
     flank(y-.0006,y+.0006,l+.006,l+.016,timber,.0015)
    }
   }
   if(desert||fort){
    if(s===1)quad(p(-w,-b,h),p(w,-b,h),p(w,b,h),p(-w,b,h),cream)
    const ledge=fort?'#736f64':'#cd9353'
    panel(-w,w,h-.002,h+.005,ledge,s*b)
    flank(-b,b,h-.002,h+.005,ledge)
    for(let i=-3;i<=3;i++){
     const x=w*i/3.5
     panel(x-.003,x+.003,h+.005,h+.013,cream,s*b)
     flank(b*i/3.5-.003,b*i/3.5+.003,h+.005,h+.013,cream)
    }
   }else{
   const left=roof(-W,s*B,h-.002),right=roof(W,s*B,h-.002)
   const end=roof(s*ridge,0,h+rise)
   quad(left,right,roof(ridge,0,h+rise),roof(-ridge,0,h+rise),cap)
   quad(left,right,roof(W,s*B,h-.005),roof(-W,s*B,h-.005),timber)
   if(hip)props.emit(roof(s*W,-B,h-.002),roof(s*W,B,h-.002),end,cap,.83)
   else{
    const side=s*(W-.005)
    props.emit(roof(side,-B+.005,h-.003),roof(side,B-.005,h-.003),roof(side,0,h+rise),cream)
    // Exposed bargeboards, tie beam and central king post.
    const beam=s*(W-.0044)
    quad(roof(beam,-B+.005,h-.004),roof(beam,B-.005,h-.004),roof(beam,B-.005,h),roof(beam,-B+.005,h),timber)
    for(const dir of [-1,1]){
     const x=s*(W-.004)
     quad(roof(x,dir*B,h-.004),roof(x,dir*B,h-.001),roof(x,0,h+rise+.001),roof(x,0,h+rise-.003),timber)
    }
    const x=s*(W-.0038)
    quad(roof(x,-.001,h-.003),roof(x,.001,h-.003),roof(x,.001,h+rise),roof(x,-.001,h+rise),timber)
   }
   }
   const x=s*(w-.002)
   panel(x-.002,x+.002,0,h,timber)
   if(!keep){
    panel(Math.min(s*w,s*.012),Math.max(s*w,s*.012),0,.004,'#857263',b+.0012)
    if(!shop&&h>.04)brace(s*.003,.026,s*.012,h-.003,b+.0013)
   }
   for(let l=.01;l<h-.011;l+=.024){
    const c=s*w*.61
    panel(c-.007,c+.007,l,l+.012,timber)
    panel(c-.005,c+.005,l+.001,l+.011,'#ffcc73',b+.0015)
    panel(c-.0007,c+.0007,l,l+.012,timber,b+.002)
    panel(c-.008,c+.008,l-.001,l+.0008,timber,b+.002)
    if(!shop&&l<.024)for(const side of [-1,1]){
     const x=c+side*.008
     panel(x-.0015,x+.0015,l,l+.012,profile==='harbor'?'#467979':'#775037',b+.0016)
    }
   }
  }
  // A clear strip on either side of the hinge separates door traffic
  // from window boxes, hanging lanterns and merchants' colours.
  if(!keep&&!fort&&!academy){
   const accent=banner||['#9d3640','#257879','#4f5493','#db8e34','#4e8148'][token%5]
   const x=w-.005
   const lamp=p(x,b+.006,0)
   quad(p(x,b,.021),p(x,b+.009,.021),p(x,b+.009,.023),p(x,b,.023),timber)
   post(lamp,.003,.013,.007,'#ffca59',.0025,5)
   post(lamp,.0036,.02,.002,timber,.001,5)
   post(lamp,.002,.012,.001,timber,.003,5)
   if(!shop){
    for(const sign of [-1,1]){
     const c=sign*w*.61
     panel(c-.009,c+.009,.004,.009,timber,b+.005)
     quad(p(c-.009,b,.009),p(c+.009,b,.009),p(c+.009,b+.005,.009),p(c-.009,b+.005,.009),'#4d7739')
     for(let i=-1;i<=1;i++)post(p(c+i*.005,b+.004,0),.0026,.009,.002+i*.0004,
      ice?'#dbe8eb':i===0?accent:'#e9b955',.0013,4)
    }
   }
   if(h>.041){
    const side=sign=>p(-x,b+.012+sign*.008,h-.009)
    const tip=p(-x,b+.012,h-.034)
    quad(p(-x,b,h-.011),p(-x,b+.022,h-.011),p(-x,b+.022,h-.009),p(-x,b,h-.009),timber)
    props.emit(side(-1),side(1),tip,accent)
    for(const s of [-1,1]){
     const gem=(d,z)=>p(-x+s*.0003,b+.012+d,h+z)
     quad(gem(0,-.012),gem(.003,-.017),gem(0,-.023),gem(-.003,-.017),'#ffdc87')
    }
   }
  }
  for(let l=.024;l<h;l+=.024)panel(-w,w,l,l+.003,timber)
  for(const x of [-.012,.012])panel(x-.001,x+.001,0,.024,timber,b+.001)
  panel(-.013,.013,height,.025,timber,b+.001)
  quad(p(-w,-b,.001),p(w,-b,.001),p(w,b,.001),p(-w,b,.001),'#906446',roads)
  const start=props.pos.length
  panel(-gap,gap,0,height,timber,b)
  panel(-.009,.009,.001,.021,'#905135',b+.0005)
  for(const l of [.005,.016])panel(-gap,gap,l,l+.001,'#422e24',b+.0007)
  panel(.006,.008,.009,.011,'#f4ca65',b+.001)
  const end=props.pos.length
  if(academy||desert&&token%3===0){
   const base=p(0,0,h),r=Math.min(w,b)*.77
   for(let i=0;i<6;i++)post(base,r*Math.cos(i*pi/12),i*.004,.004,academy?'#51448f':'#248d88',r*Math.cos((i+1)*pi/12),12)
   post(base,.003,.024,.026,'#e0aa45',0)
  }
  if(academy||fort){
   for(const s of [-1,1]){
    const base=p(s*(w-.007),b-.006,0)
    post(base,.012,0,h+.025,fort?'#837f78':'#eee2cc',.012,8)
    post(base,.014,h+.025,.006,'#c48f40')
    post(base,.016,h+.031,.05,academy?'#483774':'#414c59',.001,8)
    post(base,.003,h+.081,.018,'#edc46c',0)
    const x=s*.019
    panel(x-.005,x+.005,.021,h-.01,academy?'#62429b':'#a33135',b+.003)
    panel(x-.001,x+.001,.026,h-.015,'#ffcf6b',b+.0034)
   }
  }
  if(!desert&&!fort){
  post(p(-w*.68,-.01,0),.006,h,.039,'#82685b',.006,4)
  post(p(-w*.68,-.01,0),.008,h+.036,.005,'#544639',.008,4)
  }
  if(banner&&culture===4&&!ice&&!academy&&!fort&&h>.04){
   for(const sign of [-1,1])post(p(w*sign,b,h),.004,0,.016,'#d6ac66',.001,5)
  }
  if(banner&&keep){
   const base=p(0,0,h+rise-.004)
   post(base,.0018,0,.073,timber,.0015,5)
   const edge=(a,d)=>base.clone().add(V(a,.005*Math.sin(a*130),d))
   for(let i=0;i<6;i++){
    const a=i*.009
    quad(edge(a,.041),edge(a+.009,.041),edge(a+.009,.072),edge(a,.072),banner)
   }
   post(base,.003,.073,.007,'#ffd36d',0,5)
  }
  if(form==='townhouse'&&h>.04){
   // A shallow projecting gallery leaves the street and the hinge clear.
   quad(p(-w,b,.025),p(w,b,.025),p(w,b+.011,.025),p(-w,b+.011,.025),timber)
   for(let j=-3;j<=3;j++)panel(j*w/3-.001,j*w/3+.001,.025,.035,timber,b+.011)
   panel(-w,w,.034,.036,timber,b+.011)
  }
  if(shop){
   for(let j=0;j<7;j++){
    const x=(j-3.5)*.008,y=x+.008
    const col=j%2?'#ffe3b3':cap
    quad(p(x,b,.029),p(y,b,.029),p(y,b+.015,.024),p(x,b+.015,.024),col)
    quad(p(x,b+.015,.024),p(y,b+.015,.024),p(y,b+.015,.021),p(x,b+.015,.021),col)
   }
   for(const s of [-1,1]){
    post(p(s*.027,b+.014,0),.001,0,.024,timber)
    post(p(s*.022,b+.009,0),.005,0,.007,'#935334')
    post(p(s*.022,b+.009,0),.006,.007,.007,'#578041',.002)
   }
  }
  if((keep||role==='academy')&&!farm&&!academy&&!desert){
   for(const sign of [-1,1])for(let k=0;k<8;k++){
    const q=(j,t,R=.021)=>p(sign*w+Math.cos(j*pi/4)*R,-b+Math.sin(j*pi/4)*R,t)
    quad(q(k,0),q(k+1,0),q(k+1,h+.04),q(k,h+.04),'#d5c7ac')
    props.emit(q(k,h+.04,.026),q(k+1,h+.04,.026),q(k,h+.114,0),'#314d66')
    props.emit(q(k,h+.114,.004),q(k+1,h+.114,.004),q(k,h+.132,0),'#f3b73c')
   }
  }
  function applyPose(patch,h){
  if(h.leaf)return h.leaf(h.angle)
  const attr=patch.meshes[1].geometry.attributes.position,raw=patch.terrain.props.pos
  for(let j=start;j<end;j+=3){
   const l=h.coords(raw[j],raw[j+1]),x=l.x+h.entrance.half,y=l.y-h.b
   const c=Math.cos(h.angle),s=Math.sin(h.angle)
   const q=h.p(x*c-y*s-h.entrance.half,x*s+y*c+h.b,0)
   patch.frame.toWorld(q.x,q.y,raw[j+2]+patch.source.baseZ).toArray(attr.array,j)
  }
  attr.needsUpdate=true
 }
 applyPose.doorRange=[start,end]
 return applyPose
}
function realmActors(model,room){
 function person(n,group){
  const actor=new T.Group()
  group.add(actor)
  const craft=n.duty?.work.industry
  const dye=({port:'#245675',mine:'#7a5040',farm:'#567047',fort:'#48485c',academy:'#543587',works:'#8b4133'})[craft]||['#416483','#843548','#357062','#7c507b','#aa6637','#434979'][n.id%6]
  model(actor,(s,box)=>{
   const b=(x,y,z,w,d,h,col)=>box(x,y,w,d,z,h,col)
   s(0,0,.022,.015,.022,.034,dye,7,.69)
   s(0,0,.017,.013,.037,.004,'#52372c')
   s(0,0,.011,.01,.056,.018,'#e7b285')
   s(0,0,.014,.014,.07,.009,'#563832')
   if(n.banner){
    b(0,.017,.047,.027,.006,.009,n.banner)
    b(.008,.021,.048,.006,.002,.006,'#ffe096')
   }
   const farmer=craft==='farm'||craft==='pasture',metal=craft==='mine'||craft==='works'||craft==='fort'
   const hat=farmer?'#deb05c':metal?'#66717a':dye
   s(0,0,farmer?.026:.019,farmer?.025:.018,.075,.004,hat)
   if(metal){
    b(0,.015,.078,.008,.005,.008,'#ffcc68')
    b(0,.016,.044,.019,.005,.017,'#463323')
   }
   if(craft){
    s(0,0,.015,.014,.05,.005,farmer?'#b44035':'#eac370',7,.82)
    b(0,-.018,.028,.023,.012,.022,'#784029')
    b(0,-.018,.047,.027,.014,.005,'#bc9053')
   }
   s(0,0,.014,.013,.078,n.job.includes('师')?.028:.009,hat,7,metal?.63:.1)
   for(const sign of [-1,1]){
    b(sign*.005,.01,.065,.002,.002,.002,'#322425')
    b(sign*.017,0,.027,.007,.011,.026,dye)
    b(sign*.017,0,.025,.007,.011,.006,'#e6ae78')
   }
  })
  const legs=[-1,1].map(sign=>model(actor,(_,box)=>box(sign*.007,0,.01,.014,-.024,.025,'#372f28')))
  legs.forEach(l=>l.position.z=.024)
  return {...n,actor,pos:actor.position,face:a=>actor.rotation.z=a,animate:(walk,time)=>legs.forEach((l,j)=>l.rotation.x=walk?Math.sin(time*9+j*pi)*.42:0)}
 }
 function furnish(h){
  const [chest,work,shelf,desk]=h.rooms[h.level].fixtures
  const shop=work.action==='alchemy'
  const rise=h.loft?.top*walkScale/.6||0
  const surface=(box,z)=>{
   const l=h.loft
   if(!l)return
   const width=l.x0/(h.w*1.92)
   for(let i=Math.max(0,h.level-1);i<=Math.min(h.level,h.floors-2);i++){
    if(h.level!==i&&h.level!==i+1)continue
    const base=(i-h.level)*rise,sign=i%2?-1:1
    const a=-l.y0/(1.94*h.b),b=-l.y1/(1.94*h.b)
    const x=sign*(width+.5)/2,w=.5-width
    for(let k=0;k<16;k++){
     const y=a+(b-a)*(k+.5)/16
     box(x,y,w,(b-a)/16+.001,base+rise*(k+1)/16-.014,.014,k%2?'#a37851':'#805331')
     box(sign*width,y,.008,.009,base+rise*(k+1)/16,.068,'#603d27')
    }
    box(x,b+(.5-b)/2,w,.5-b,base+rise,.005,'#b7895b')
   }
  }
  let lid
  lid=model(room,(_,box)=>{
   box(0,-.05,.156,.106,0,.015,'#a46e38')
   for(const x of [-.057,.057])box(x,-.05,.012,.11,0,.018,'#4b4340')
   box(0,-.105,.025,.006,-.012,.022,'#f2be5e')
  })
  lid.position.set(chest.x,chest.y+.05,.078)
  model(room,(s,box)=>{
   const b=(x,y,z,w,d,h,col)=>box(x,y,w,d,z,h,col)
   for(let i=0;i<20;i++){
    const y=i*.05-.475
    const cut=h.level&&y>-.29&&y<.18
    const left=cut&&h.level%2===0?-.27:-.5,right=cut&&h.level%2===1?.27:.5
    b((left+right)/2,y,-.015,right-left,.049,.016,i%2?'#895a40':'#996749')
   }
   surface(box)
   if(h.level){
    b(0,-.49,0,1,.014,.34,'#e6ceac')
    for(const x of [-.31,0,.31])b(x,-.475,.08,.15,.01,.17,'#6c98ad')
   }
   b(0,0,.001,.4,.67,.002,'#963e35')
   b(chest.x,chest.y,.001,.15,.1,.007,'#4f301e')
   for(const sign of [-1,1]){
    b(chest.x,chest.y+.047*sign,.002,.15,.009,.074,'#895633')
    b(chest.x+.07*sign,chest.y,.002,.01,.1,.074,'#6c4225')
    b(chest.x+.057*sign,chest.y-.053,.002,.012,.007,.074,'#403d34')
   }
   for(const x of [-.186,.186])b(x,0,.003,.008,.67,.001,'#ecbd62')
   for(const x of [-.51,.51])b(x,0,0,.025,1,.37,'#dcc392')
   b(0,.49,0,1,.024,.4,'#e2cd9d')
   for(let i=-2;i<=2;i++)b(i*.23,.467,0,.023,.025,.39,'#58382e')
   b(0,.46,.25,1,.024,.022,'#704332')
   if(!h.loft)for(const x of [-.32,.32]){
    b(x,.451,.108,.126,.018,.134,'#476881')
    for(const a of [-1,0,1])b(x+a*.061,.437,.106,.006,.01,.138,'#704332')
    b(x,.434,.173,.13,.01,.006,'#704332')
    b(x,.348,0,.185,.12,.074,shop?'#633e2c':'#efe0b8')
    for(let k=0;k<4;k++)s(x-.06+k*.04,.34,.012,.012,.074,.034,['#5e9764','#c27345','#717cc0','#b65545'][k])
   }
   if(desk){
   b(desk.x,desk.y,0,.35,.075,.039,'#683e29')
   b(desk.x,desk.y,.039,.37,.09,.006,'#b17c48')
   b(.086,.28,.045,.077,.05,.004,'#f4da9a')
   for(const x of [-.13,.13]){
    s(x,.28,.009,.009,.045,.032,'#fde8a8')
    s(x,.28,.006,.006,.077,.015,'#ff982f',6,.01)
   }
   }
   b(0,.439,.138,.099,.012,.109,h.keep?'#993848':'#355a68')
   s(0,.426,.022,.006,.176,.045,'#ffcd62',6,.1)
   if(shop){
    b(work.x,work.y,0,.138,.25,.072,'#644631')
    for(const y of [work.y-.07,work.y,work.y+.07])s(work.x+.006,y,.024,.024,.072,.043,'#458b79',6,.38)
   }else{
    b(work.x,work.y,0,.138,.25,.036,'#573528')
    b(work.x,work.y,.036,.13,.243,.012,'#ece0b5')
    b(work.x,work.y-.04,.048,.13,.163,.008,'#576886')
   }
   if(!h.loft)for(let k=0;k<4;k++)b(shelf.x,shelf.y,k*.063,.115,.36,.01,'#664633')
   if(!h.loft)for(let k=0;k<33;k++)b(shelf.x-.02,shelf.y-.15+k%11*.029,Math.floor(k/11)*.063+.01,.064,.023,.046,['#875441','#466765','#b48549'][k%3])
  })
  if(h.loft)model(room,(_,box)=>{
   const level=h.level?0:rise
   box(shelf.x,shelf.y,.07,.08,level,.1,'#805234')
   for(let i=0;i<5;i++)box(shelf.x-.027+i*.013,shelf.y,.011,.078,level+.1,.04,i%2?'#775156':'#526f71')
  })
  const host=person(h.host,room)
  host.actor.visible=!h.level
  host.pos.set(h.host.x,h.host.y,0);host.actor.rotation.z=pi;host.actor.scale.setScalar(1.55)
  return {host,lid(open,dt){lid.rotation.x+=clamp((open?-1.72:0)-lid.rotation.x,-dt*6,dt*6)}}
 }
 return {person,furnish}
}
const realmViews={house:timberHouse,actors:realmActors}



