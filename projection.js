'use strict'

// Projection selects the footprint and the target of each original cell.
// A regular honeycomb quantizes those targets, never the shape of a module.
const layouts=new WeakMap(),orientation=new T.Quaternion(),travel=V()
let orientationVersion=0,originVersion=0
function faceLocation(){
 orientation.setFromEuler(new T.Euler(-tilt*deg,angle*deg,0,'YXZ')).invert()
 travel.set(0,0,0)
 originVersion++;orientationVersion++
}
function turnProjection(delta){
 const axis=V(-delta.y,delta.x,0).normalize()
 const rotation=new T.Quaternion().setFromAxisAngle(axis,delta.length())
 orientation.premultiply(rotation).normalize()
 travel.add(delta)
 const center=geo(V(0,0,1).applyQuaternion(orientation.clone().invert()))
 angle=center.lon;tilt=center.lat
 orientationVersion++
}
function makeLayout(grid){
 const size=Math.sqrt(4*pi/(grid.length*1.5*Math.sqrt(3)))
 // Planar picking, highlighting and terrain use the same full hexagon.
 const half=Math.sqrt(3)*size/2
 const hex=[[0,1],[-1,.5],[-1,-.5],[0,-1],[1,-.5],[1,.5]].map(([x,y])=>V(x*half,y*size,0))
 const layout=grid.map(c=>({
  i:c.i,axis:V(),corners:hex.map(()=>V()),near:c.near,
  edges:[],shown:false,target:V()
 }))
 return Object.assign(layout,{size,hex,version:-1,shift:V()})
}
const rowHeight=Math.sqrt(3)/2
// Finite disk for the visible hemisphere, ellipse for the full world.
// Use whole slots only. The first and last rows are never joined.
function footprint(count,aspect,dx,dy){
 const slots=[],radius=Math.sqrt(count*rowHeight/(pi*aspect))+2
 const x0=dx-Math.round(dx),y0=dy-2*rowHeight*Math.round(dy/(2*rowHeight))
 for(let row=-Math.ceil(radius/rowHeight);row<=radius/rowHeight;row++){
  const y=row*rowHeight+y0
  const bound=aspect*Math.sqrt(Math.max(0,radius*radius-y*y))
  for(let col=-Math.ceil(bound)-1;col<=bound+1;col++){
   const x=col+.5*(row&1)+x0
   slots.push({x,y,row,d:x*x/(aspect*aspect)+y*y,price:0,id:-1})
  }
 }
 slots.sort((a,b)=>a.d-b.d)
 slots.length=count
 return slots
}
// Assign each visible ID to one distinct slot close to its projected center.
// Prefer retaining a moving tile's slot to avoid flicker during small drags.
// Search rows outward, skipping those whose lower bound cannot win.
function placeTiles(visible,slots){
 const rows=new Map()
 for(const s of slots){
  if(!rows.has(s.row))rows.set(s.row,[])
  rows.get(s.row).push(s)
 }
 for(const row of rows.values())row.sort((a,b)=>a.x-b.x)
 const queue=visible.slice()
 while(queue.length){
  const t=queue.pop(),{x,y}=t.target
  let best=Infinity,second=Infinity,pick
  const mid=Math.round(y/rowHeight)
  for(let d=0;d<=rows.size+2;d++){
   if(d>2&&((d-1.5)*rowHeight)**2>second)break
   for(let k=mid-d;k<=mid+d;k+=2*d||1){
    const row=rows.get(k)
    if(!row)continue
    const dy=(y-row[0].y)**2
    if(dy>second)continue
    const start=clamp(Math.round(x-row[0].x),0,row.length-1)
    for(let dir=-1;dir<=1;dir+=2){
     for(let j=start+(dir===1?1:0);j>=0&&j<row.length;j+=dir){
      const s=row[j],dist=(x-s.x)**2+dy
      if(dist>second)break
      const keep=Math.abs(t.lastX-s.x)<.001&&Math.abs(t.lastY-s.y)<.001
      const cost=dist+s.price+(keep?0:t.inertia)
      if(cost<best){second=best;best=cost;pick=s}
      else if(cost<second)second=cost
     }
    }
   }
  }
  pick.price+=second-best+(t.inertia ? .32 : .085)
  if(pick.id>=0)queue.push(pick.tile)
  pick.tile=t;pick.id=t.i
 }
 return rows
}
function projectLayout(grid,layout,whole){
 const aspect=whole?2:1,step=Math.sqrt(3)*layout.size,visible=[]
 const delta=travel.clone().sub(layout.shift)
 const continuous=!whole&&layout.origin===originVersion
 for(const c of grid){
  const t=layout[c.i],p=t.target.copy(c.axis)
  const moving=continuous&&t.shown
  if(!whole)p.applyQuaternion(orientation)
  // Break exact horizon ties on one side only, including at the poles.
  t.shown=whole||(Math.abs(p.z)<1e-9 ? (Math.abs(p.x)<1e-9 ? p.y>0 : p.x>0) : p.z>0)
  if(!t.shown)continue
  if(whole){
   // Hammer equal-area target. No corner is stretched across the date line.
   const half=Math.atan2(p.x,p.z)/2,u=Math.hypot(p.x,p.z)
   const k=Math.sqrt(2/(1+u*Math.cos(half)))
   p.set(2*k*u*Math.sin(half),k*p.y,0)
  }else{
   // Lambert equal-area target on the current hemisphere.
   const k=Math.sqrt(2/(1+p.z))
   p.set(p.x*k,p.y*k,0)
  }
  t.lastX=(t.axis.x+delta.x)/step;t.lastY=(t.axis.y+delta.y)/step
  t.inertia=moving ? .42+1.6*Math.max(0,1-p.lengthSq()/2)**2 : 0
  p.divideScalar(step)
  visible.push(t)
 }
 // On opening or targeting a location, anchor the actual front cell to
 // the central slot. During a drag the lattice moves continuously instead.
 if(!whole&&!continuous){
  const center=visible.reduce((a,b)=>a.target.lengthSq()<b.target.lengthSq()?a:b)
  center.lastX=center.lastY=0;center.inertia=4
 }
 const dx=whole ? .5 : travel.x/step,dy=whole?0:travel.y/step
 const slots=footprint(visible.length,aspect,dx,dy)
 const rows=placeTiles(visible,slots)
 let width=0,height=0
 for(const s of slots){
  const t=s.tile
  t.axis.set(s.x*step,s.y*step,0)
  t.corners.forEach((v,j)=>v.copy(layout.hex[j]).add(t.axis))
  // Edge colors follow the two visible faces. Editing still uses the
  // original spherical adjacency, even across the global cut.
  for(let j=0;j<6;j++){
   const a=layout.hex[j],b=layout.hex[(j+1)%6]
   const row=rows.get(s.row+Math.round((a.y+b.y)/(rowHeight*step)))
   const index=row?Math.round(s.x+(a.x+b.x)/step-row[0].x):-1
   t.edges[j]=row?.[index]?.id??-1
  }
  width=Math.max(width,Math.abs(t.axis.x)+step/2)
  height=Math.max(height,Math.abs(t.axis.y)+layout.size)
 }
 layout.width=whole?2*width:2*Math.SQRT2
 layout.height=whole?2*height:2*Math.SQRT2
 layout.version=whole?0:orientationVersion
 layout.shift.copy(travel);layout.origin=originVersion
}
function flatLayout(grid){
 if(!layouts.has(grid))layouts.set(grid,{})
 const cache=layouts.get(grid)
 if(!cache[surface])cache[surface]=makeLayout(grid)
 const layout=cache[surface]
 if(surface==='projection'&&layout.version!==orientationVersion)projectLayout(grid,layout,false)
 if(surface==='world'&&layout.version<0)projectLayout(grid,layout,true)
 return layout
}
function activeGrid(){return flat?flatLayout(cells):cells}
