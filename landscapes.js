'use strict'

// Connected vents share a cone. Keep their original cell IDs and split
// very long chains into separate catchments instead of stretching one peak.
function buildLandscapes(layout,radius,unit){
 const flat=!!layout.hex
 const span=Math.sqrt(4*pi/(cells.length*1.5*Math.sqrt(3)))
 const map=[],vents=new Set(),type=i=>world.tiles[i]?.[0]
 const axis=i=>layout[i].axis
 let hotCount=0
 for(const c of layout){
  if(flat&&!c.shown)continue
  const i=c.i,t=type(i)
  if(t!==SAND&&!isHot(t))continue
  if(t===VOLCANO)vents.add(i)
  if(isHot(t))hotCount++
  const edges=terrainEdges(i,layout)
  const style=biomeFor(i)
  map[i]={edges,span,style,axis:axis(i),key:style.key+'/'+style.scale+'/'+edges.map(n=>n<0?'-':[n,type(n),world.tiles[n][2]].join(',')).join('/')}
 }
 for(const first of vents){
  const ids=[first];vents.delete(first)
  for(const i of ids){
   for(const n of map[i].edges)if(ids.length<3&&vents.delete(n))ids.push(n)
  }
  const origin=V()
  let base=0
  const shore=new Set()
  for(const i of ids){
   origin.add(axis(i));base+=radius(i)
   for(const n of map[i].edges)if(type(n)===LAVA)shore.add(n)
  }
  origin.divideScalar(ids.length);base/=ids.length
  if(!flat)origin.normalize()
  const size=ids.length
  const cone={origin,base,size,peak:unit*(1.10+.41*(size-1)),crater:.265+.102*(size-1)}
  const shape=map[first].style
  cone.peak*=.86+shape.random(71)*.23+.10*shape.exposure
  cone.crater*=.86+shape.random(72)*.27
  if(size===2)cone.spine=axis(ids[0]).clone().sub(axis(ids[1])).normalize()
  if(shore.size){
   const outlets=[...shore].sort((a,b)=>radius(a)-radius(b)||axis(a).distanceTo(origin)-axis(b).distanceTo(origin)||a-b)
   cone.outlet=axis(outlets[0]).clone().sub(origin).divideScalar(span)
   for(const n of shore)(map[n].flows??=[]).push(cone)
  }
  const stamp=ids.join(',')+'@'+base+':'+cone.crater+'~'+(cone.outlet?.toArray().join(',')||'')
  for(const i of ids){
   map[i].cone=cone;map[i].key+=stamp
  }
 }
 for(const p of map)if(p){
  p.resolution=hotCount>500?4:10
  p.key+=':'+p.resolution
  if(p.flows)for(const source of p.flows)p.key+='/'+source.origin.toArray().join(',')+source.outlet.toArray().join(',')
 }
 return map
}

function duneProfile(u,v){
 const {sin,cos}=Math
 const phase=v*2.28+1.22*sin(u*1.09+v*.58)+.53*cos(u*.73-v*1.14)+.22*sin(u*2.3)
 const wave=phase+.43*sin(phase-.7)
 const dune=1-Math.sqrt(Math.max(0,(1-cos(wave))*.5))
 const wind=.74+.21*sin(u*.64+v*.55)+.1*cos(v*1.32)
 return {height:.05+wind*(.52*dune+.038*sin(wave*2+u)),tone:dune*.66+.18*sin(u*.8-v*.25)}
}

// Sample a common surface in world space. The boundary of every tile is
// subdivided at exactly the same fractions on both sides of a shared edge.
function landscapeMesh(i,field,layout,radius,unit,tri,boundary,resolution){
 const flat=!!layout.hex
 const p=field[i],{edges,span,cone}=p,t=world.tiles[i][0],sand=t===SAND
 const {style}=p
 const corners=flat?layout.hex:cells[i].corners
 const jitter=hash32(world.terrainSeed??defaultTerrainSeed)/4294967296
 const dunes=duneColors[style.key]
 const steps=resolution??(sand?4:p.resolution),N=edges.length,h=radius(i)
 const type=n=>world.tiles[n]?.[0]
 const same=n=>sand?type(n)===SAND:isHot(type(n))
 const up=flat?V(0,0,1):cells[i].axis
 const east=flat?V(1,0,0):cells[i].east,north=flat?V(0,1,0):cells[i].north
 const sun=east.clone().multiplyScalar(-.56).addScaledVector(north,.48).addScaledVector(up,.68)
 function node(ids){
  const peers=ids.filter(same)
  const z=peers.reduce((s,n)=>s+radius(n),h)/(peers.length+1)
  const core=peers.length===ids.length?1:0
  const liquid=([i,...peers].filter(n=>type(n)===LAVA).length)/(peers.length+1)
  const interior=cone&&ids.every(n=>field[n]?.cone===cone)
  return {z,core,liquid,interior:interior?1:0}
 }
 const center=node([]),ends=edges.map((n,j)=>node([n,edges[(j+N-1)%N]]))
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
 const mix=(a,b,k)=>a+(b-a)*k
 const {sin,cos}=Math
 function evaluate(j,a,b,mid){
  const k=(j+1)%N,wm=2*Math.min(a,b),wa=a-wm/2,wb=b-wm/2,w=1-a-b
  const value=name=>center[name]*w+ends[j][name]*wa+ends[k][name]*wb+mid[name]*wm
  const d=corners[j].clone().multiplyScalar(a).addScaledVector(corners[k],b)
  const at=flat?d.clone().add(p.axis):d.addScaledVector(p.axis,w).normalize()
  // The flat grid translates with a drag. Sample dunes in grid coordinates.
  const x=(at.x-(flat&&surface==='projection'?layout.shift.x:0))/span
  const y=(at.y-(flat&&surface==='projection'?layout.shift.y:0))/span,z=at.z/span
  const u=x*.88+y*.37+z*.53+9*jitter,v=y*.93-x*.44+z*.29-13*jitter
  const noise=.56*sin(u*4.2+v*.8)+.3*cos(v*6.1-u*2.4)+.14*sin(u*11+v*13)
  const core=smooth(value('core')*1.55)
  let height=value('z'),heat=-1,tone=0
  if(sand){
   const dune=duneProfile(u,v)
   // Blend the amplitude back to a common profile at each edge.
   const relief=mix(1,dunes[3]*(.40+.60*style.scale),smooth(w*2.7))
   const stones=style.key==='gravel'?w*noise*.10:0
   height+=unit*core*(dune.height*relief+stones)
   tone=dune.tone+noise*(style.key==='gravel'?.28:.065)
  }else{
   const magma=value('liquid')
   const coast=smooth((value('core')-.11)*2.25)
   heat=Math.min((magma-.69)*3,(coast-.52)*1.8)+noise*.12
   height+=unit*(.12*core-.17*smooth(heat*2+.6)+.045*noise*coast)
   if(cone){
    const offset=at.clone().sub(cone.origin).divideScalar(span)
    const distance=offset.length()
    const ridge=cone.spine?Math.sqrt(Math.max(0,distance*distance-offset.dot(cone.spine)**2)):0
    const rr=Math.hypot(distance,ridge*1.27)*(1+.055*noise)
    const foot=1.12+.54*(cone.size-1)
    const rim=cone.crater+.16
    const outer=Math.max(0,1-(rr-rim)/(foot-rim))
    const inside=.72+.28*smooth((rr-cone.crater+.035)/.19)
    const slope=rr<rim?inside:outer**1.38
    const seal=smooth(value('interior')*3.25)
    const summit=cone.base+cone.peak*slope+unit*noise*.058*smooth((rr-cone.crater)*5)
    height=mix(height,summit,seal*smooth(outer*3))
    heat=Math.max(heat,(cone.crater-rr)*5)
    tone=slope
   }
   const flows=cone?.outlet?[cone]:p.flows
   if(flows)for(const source of flows){
    const offset=at.clone().sub(source.origin).divideScalar(span)
    const along=offset.dot(source.outlet)/source.outlet.lengthSq()
    if(along<0||along>1)continue
    const width=.162+.075*along+.029*sin(12*along)
    const side=offset.addScaledVector(source.outlet,-along).length()
    const channel=(width-side)*5+.09*noise
    heat=Math.max(heat,channel)
    height-=unit*.073*smooth(channel+.28)*smooth(along*6)
   }
   if(t===LAVA&&magma>.9&&heat>0){
    const solid=style.key==='obsidian'?.91:style.key==='crust'?.64:.14
    const cooling=smooth(w*3.5)*solid*style.scale
    const cracks=Math.abs(sin(u*6+v*4+2*noise))
    heat+=.20*sin(2.1*u+sin(v*3))+.13*sin(v*5+u)+.14*noise-.23-cooling*cracks
    height+=unit*.085*cooling*cracks
   }
  }
  const pos=flat?d.setZ(height):at.multiplyScalar(height)
  return {pos,heat,tone,noise}
 }
 function face(a,b,c){
  const normal=b.pos.clone().sub(a.pos).cross(c.pos.clone().sub(a.pos)).normalize()
  const light=normal.dot(sun)*(normal.dot(up)<0?-1:1)
  const tone=(a.tone+b.tone+c.tone)/3,noise=(a.noise+b.noise+c.noise)/3
  if(sand){
   const color=dunes[tone>.44?0:tone>.15?1:2]
   tri(a.pos,b.pos,c.pos,color,.82+.27*light+.025*noise)
   return
  }
  let rock=tone>.64?'#473337':noise<-.25?'#57444a':'#665050'
  if(style.key==='snowCone'&&tone>.38+noise*.16&&tone<.93)rock='#dbe4e5'
  if(style.key==='cinder')rock=tone>.67?'#583133':'#924e37'
  if(style.key==='obsidian')rock='#393447'
  const warmth=(a.heat+b.heat+c.heat)/3
  const fire=warmth>.84?'#ffca42':warmth>.5?'#ff8a21':'#f5571b'
  if(a.heat<=0&&b.heat<=0&&c.heat<=0)return tri(a.pos,b.pos,c.pos,rock,.78+.38*light)
  if(a.heat>=0&&b.heat>=0&&c.heat>=0)return tri(a.pos,b.pos,c.pos,fire,1.05+noise*.05)
  const dark=[],bright=[]
  for(const [l,r] of [[a,b],[b,c],[c,a]]){
   (l.heat>0?bright:dark).push(l.pos)
   if((l.heat>0)!==(r.heat>0)){
    const split=l.pos.clone().lerp(r.pos,l.heat/(l.heat-r.heat))
    dark.push(split);bright.push(split)
   }
  }
  for(const list of [dark,bright])for(let k=2;k<list.length;k++)
   tri(list[0],list[k-1],list[k],list===bright?'#ff6b1b':'#883f32',list===bright?1.09:.79+.33*light)
 }
 for(let j=0;j<N;j++){
  const n=edges[j],mid=node([n])
  let prev=[]
  for(let row=0;row<=steps;row++){
   const cur=[]
   for(let col=0;col<=row;col++){
    cur.push(evaluate(j,(row-col)/steps,col/steps,mid))
    if(col>0)face(prev[col-1],cur[col-1],cur[col])
    if(col>0&&col<row)face(prev[col-1],cur[col],prev[col])
   }
   if(row===steps){
    const marked=boundary(n)
    const bottom=n<0?-.09:Math.min(h,radius(n))-unit*.12
    for(let k=0;k<steps;k++){
     const a=cur[k].pos,b=cur[k+1].pos
     if(!same(n)){
      const lower=v=>flat?v.clone().setZ(bottom):v.clone().setLength(bottom)
      const x=lower(a),y=lower(b),color=sand?'#b77f43':'#473638'
      tri(a,x,y,color,.88);tri(a,y,b,color,.88)
     }
     if(marked){
      const x=a.clone().lerp(prev[k].pos,.034*steps).addScaledVector(up,unit*.012)
      const y=b.clone().lerp(prev[k].pos,.034*steps).addScaledVector(up,unit*.012)
      tri(a,b,y,'#fff2b9');tri(a,y,x,'#fff2b9')
     }
    }
   }
   prev=cur
  }
 }
}
