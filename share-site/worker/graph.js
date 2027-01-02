function orbitGraph({meals,scope,visit,options={}}){
 if(!meals.length)return
 const inline=!!options.mount
 const host=document.createElement(inline?'div':'dialog')
 host.id='mealOrbit'
 host.setAttribute('aria-label','饭搭关系图谱')
 host.style.cssText='margin:auto;padding:0;width:100vw;height:100dvh;max-height:none;max-width:none;border:none;border-radius:0;background:#050c18;color:white;overflow:hidden;animation:none'
 if(inline){
  host.id='embeddedOrbit'
  host.style.cssText='height:100%;width:100%;overflow:hidden'
  host.open=true;options.mount.replaceChildren(host)
 }else document.body.append(host)
 const root=document.createElement('div')
 host.append(root)
 const ui=root.attachShadow({mode:'open'})
 const paths={
  graph:'M6 16 11 7m3 0 4 9M8 18h8 M15 5a3 3 0 1 1-6 0a3 3 0 0 1 6 0 M8 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0M22 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0',
  meal:'M2 11h20a10 9 0 0 1-20 0ZM8 21h8M7 8Q5 6 7 4m5 4q-2-2 0-4m4 5 5-6',
  person:'M16 7a4 4 0 1 1-8 0a4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  back:'M20 12H4m6-6-6 6 6 6', close:'m6 6 12 12M6 18 18 6',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16',play:'M7 4l12 8-12 8Z',pause:'M8 5v14M16 5v14',
  reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',right:'m9 6 6 6-6 6',search:'M17 10a7 7 0 1 1-14 0a7 7 0 0 1 14 0m-2 5 6 6'
 }
 const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
 const el=s=>ui.querySelector(s)
 const types={person:'饭搭子',meal:'聚餐'}
 const colors={person:'#61ffe0',meal:'#ffcb77'}
 function model(records){
  const all=new Map(),links=[]
  function make(key,type,label){
   if(!all.has(key))all.set(key,{key,type,label,title:label,color:colors[type],rows:[],symbol:type==='person'?null:new Path2D(paths[type])})
   return all.get(key)
  }
  const duplicates=new Map()
  const showYear=new Set(records.map(m=>m.date.slice(0,4))).size>1
  for(const m of records){
   const date=m.date.slice(showYear?0:5).replaceAll('-','.')
   const label=date+'：'+m.shop
   const occurrence=(duplicates.get(label)||0)+1
   duplicates.set(label,occurrence)
   const suffix=occurrence===1?'':' · '+occurrence
   const dinner=make('meal:'+m.id,'meal',label+suffix)
   dinner.title=m.date+'：'+m.shop+suffix
   dinner.rows.push(m);m.node=dinner
   m.people=m.members.map(({id,name})=>{
    const p=make('person:'+id,'person',name)
    p.rows.push(m);links.push([p,dinner]);return p
   })
  }
  return {all,links}
 }
 // The visit history is separate from the path supported by the current diary.
 function relationships(edges){
  const adj=new Map()
  function add(a,b){
   if(!adj.has(a))adj.set(a,new Set())
   adj.get(a).add(b)
  }
  for(const [a,b] of edges){add(a,b);add(b,a)}
  return (start,end)=>{
   if(!start||start===end)return {path:[end],options:[]}
   const options=[...adj.get(start)||[]].filter(v=>v.type==='meal'&&adj.get(end)?.has(v))
   if(options.length)return {path:[start,options[0],end],options}
   const seen=new Map([[start,null]]),queue=[start]
   for(const node of queue){
    for(const next of adj.get(node)||[]){
     if(seen.has(next))continue
     seen.set(next,node)
     if(next===end){
      const path=[]
      for(let v=end;v;v=seen.get(v))path.push(v)
      return {path:path.reverse(),options}
     }
     queue.push(next)
    }
   }
   return {path:[],options}
  }
 }
 function relation(a){return a.type==='person'?'参加':'参与者'}
 const {all,links}=model(meals),list=Array.from(all.values()),connect=relationships(links)
 const home=list.filter(n=>n.type==='person').sort((a,b)=>b.rows.length-a.rows.length)[0]||meals[0].node


// Layout is expressed in world space. Keep the selected node at the origin.
function arrange(nodes, links, focus, route=[]) {
 const near = new Set()
 for (const [a,b] of links) {
  if (a===focus) near.add(b)
  if (b===focus) near.add(a)
 }
 const close=nodes.filter(n=>near.has(n)),far=nodes.filter(n=>!near.has(n)&&n!==focus)
 const places=new Map([[focus,[0,0,0]]])
 function ring(group,radius,phase){
  group.forEach((n,i)=>{
   const angle=i*2*Math.PI/group.length+phase
   const z=.22*Math.sin(2*angle+.37)+.08*Math.cos(3*angle)
   places.set(n,[Math.cos(angle)*radius,Math.sin(angle)*radius,z*radius])
  })
 }
 // A single turn reads left to right: origin, shared meal, destination.
 const preferred=route.slice(0,-1).reverse()
 const rank=n=>preferred.includes(n)?preferred.indexOf(n):Infinity
 if(preferred.length){
  close.sort((a,b)=>rank(a)-rank(b));far.sort((a,b)=>rank(a)-rank(b))
 }
 ring(close,far.length?(focus.type==='person'&&far.length<=5?.68:.57):.82,preferred.length?Math.PI+.22:-Math.PI/2+.18)
 ring(far,1,preferred.length>1?Math.PI-.14:-Math.PI/2-.2)
 return places
}
// Attendance is keyed by person identity and meal identity, never by names or dates.
function sharedView(selection,list,exclusive=false){
 const members=[...new Set(selection.filter(n=>n?.type==='person'))]
 if(!members.length)return null
 const attendance=members.map(p=>new Set(p.rows))
 const shared=members[0].rows.filter(m=>attendance.every(set=>set.has(m))&&
  (!exclusive||(m.count??m.people.length)===members.length)).map(m=>m.node)
 const lit=new Set([...members,...shared])
 const visible=[...lit]
 for(const n of list){
  if(visible.length>=Math.max(44,lit.size+4))break
  if(!lit.has(n))visible.push(n)
 }
 return {members,shared,lit,visible}
}
function arrangeGroup({members,shared,lit,visible}){
 const positions=new Map(),size=members.length
 members.forEach((node,i)=>{
  if(size===1)positions.set(node,[0,0,0])
  else if(size===2)positions.set(node,[i?.36:-.36,0,0])
  else if(size<=4){
   const x=size===3&&i===2?0:i%2?.245:-.245
   positions.set(node,[x,i<2?-.28:.28,0])
  }else{
   const angle=2*Math.PI*i/size-Math.PI/2
   positions.set(node,[.42*Math.cos(angle),.46*Math.sin(angle),.12*Math.cos(2*angle)])
  }
 })
 const count=shared.length
 // Leave the space between the outer meals clear for the selected people.
 shared.forEach((node,i)=>{
  if(size>=3&&count<=8){
   const left=i%2===0,rows=left?Math.ceil(count/2):Math.floor(count/2)
   const y=rows===1?0:(Math.floor(i/2)/(rows-1)-.5)*(rows===2?1.12:1.58)
   positions.set(node,[(left?-1:1)*(.9-.24*y*y),y,.05*Math.cos(i)])
   return
  }
  const upper=Math.ceil(count/2)
  const angle=i<upper?Math.PI*(1+(i+.5)/upper):Math.PI*(i-upper+.5)/(count-upper)
  const radius=count>12?.72+.16*Math.cos(i*2.4):.81
  const depth=count>12?.35*Math.sin(i*2.4):.09*Math.sin(2*angle)
  positions.set(node,[Math.cos(angle)*radius,Math.sin(angle)*radius,depth])
 })
 const rest=visible.filter(n=>!lit.has(n))
 rest.forEach((n,i)=>{
  const angle=(i+.3)*2*Math.PI/rest.length
  positions.set(n,[1.12*Math.cos(angle),1.1*Math.sin(angle),-.49])
 })
 return positions
}
function swivel(start,end,p){
 const q=1-(1-p)**4*(4*p+1),a=(1-q)*1.17,b=-q*1.17
 const x=(1-q)*(start[0]*Math.cos(b)-start[1]*Math.sin(b))+q*(end[0]*Math.cos(a)-end[1]*Math.sin(a))
 const y=(1-q)*(start[1]*Math.cos(b)+start[0]*Math.sin(b))+q*(end[1]*Math.cos(a)+end[0]*Math.sin(a))
 return [x,y,start[2]+(end[2]-start[2])*q+Math.sin(q*Math.PI)*.34*(start[0]-end[0])]
}
function rotate([x,y,z],yaw,pitch){
 const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch)
 const depth=z*a-x*b
 return [x*a+z*b,y*c-depth*d,y*d+depth*c]
}


// Reserve the middle for the full photograph. Attendees flank it, other meals stay accessible.
function portraitSlots(nodes,meal){
 const diners=nodes.filter(n=>n.type==='person'&&meal.rows[0].people.includes(n))
 const rest=nodes.filter(n=>n!==meal&&!diners.includes(n))
 const slots=new Map([[meal,[.5,.5]]])
 diners.forEach((n,i)=>{
  const rows=i%2?Math.floor(diners.length/2):Math.ceil(diners.length/2)
  const y=rows===1?.5:.28+.44*Math.floor(i/2)/(rows-1)
  slots.set(n,[i%2?.863:.137,y])
 })
 rest.forEach((n,i)=>{
  const count=i%2?Math.floor(rest.length/2):Math.ceil(rest.length/2)
  const u=.06+.88*(Math.floor(i/2)+.5)/count
  slots.set(n,[i%2?u<.5?u*.72:1-(1-u)*.72:u,i%2?.92:.075])
 })
 return slots
}
function spaceScene(canvas,nodes,links,onPick){
 const ctx=canvas.getContext('2d'),tau=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 let width,height,ratio,frame=0,elapsed=0,last=0,yaw=0,pitch=0,zoom=1,goal=1,spin=false
 let vx=0,vy=0,drag,hover,selected,targets,from,transition=-1,disposed=false
 const stars=Array.from({length:420},(_,i)=>[Math.sin(i*824.8)*.57,Math.sin(i*16.612)*.56,i%7])
 let asleep=false
 const redraw=()=>{if(!frame&&!disposed&&!asleep)frame=requestAnimationFrame(draw)}
 function resize(){
  width=canvas.clientWidth;height=canvas.clientHeight;ratio=Math.min(2,devicePixelRatio||1)
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
  ctx.setTransform(ratio,0,0,ratio,0,0);redraw()
 }
 const observer=new ResizeObserver(resize)
 observer.observe(canvas);resize()
 let route=[],lit=new Set(),diners=new Set(),pulse=0
 let portrait=null,slots,retreat=null,started=0
 function framePhoto(node){
  if(portrait===node)return
  retreat=node||reduced.matches?null:new Map(nodes.filter(n=>Number.isFinite(n.x)).map(n=>[n,[n.x,n.y,n.r]]))
  portrait=node
  slots=node?portraitSlots(nodes,node):null
  started=performance.now()
  hover=null;redraw()
 }
 let group=null,replayIndex=-1
 const primary=n=>n===selected||!!group?.members.includes(n)
 function focus(node,visibleNodes,edges,path,comparison=null,index=-1){
  replayIndex=index
  group=comparison
  route=path;lit=group?.lit||new Set(path);pulse=elapsed
  diners=new Set(node.type==='meal'?node.rows[0].people:[])
  nodes=visibleNodes;links=edges
  from=new Map(nodes.map(n=>[n,n.world?rotate(n.world,yaw,pitch):[0,0,0]]))
  selected=node;targets=group?arrangeGroup(group):arrange(nodes,links,node,path);transition=performance.now()
  // Bring a new meal in along the orbit instead of stacking it on the previous one.
  if(replayIndex>0&&!reduced.matches)from.set(node,[.83,-.32,-.24])
  const weight=new Map()
  for(const [p,m] of edges)if(node.type==='person'&&m.rows[0].people.includes(node))weight.set(p,(weight.get(p)||0)+1)
  for(const n of nodes){n.trail=[];n.affinity=Math.min(1,(weight.get(n)||0)/6)}
  vx=vy=yaw=pitch=0;goal=1;hover=null;redraw()
 }
 function circle(x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,tau)}
 function halo(x,y,r,color,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color+alpha);g.addColorStop(1,color+'00')
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
 }
 function bead(n){
  const {x,y,r,color}=n
  const active=primary(n),hot=n===hover
  ctx.save();ctx.translate(x,y)
  halo(0,0,r*(active?2.45:2),color,active?'65':hot?'82':'35')
  if(active||hot){
   ctx.save()
   ctx.rotate(elapsed*.00034)
   circle(0,0,r+9);ctx.strokeStyle=color+'94';ctx.lineWidth=1
   ctx.setLineDash([16,5,3,5,3,10,34,5]);ctx.stroke()
   ctx.setLineDash([]);circle(0,0,r+15);ctx.strokeStyle=color+'3a';ctx.stroke()
   circle(r+15,0,2.5);ctx.fillStyle='#ffffff';ctx.fill()
   ctx.restore()
  }
  const grad=ctx.createRadialGradient(-r*.3,-r*.4,r*.04,0,0,r)
  grad.addColorStop(0,color+'85');grad.addColorStop(.62,color+'2b');grad.addColorStop(.82,color+'20');grad.addColorStop(1,color+'66')
  circle(0,0,r);ctx.fillStyle='#081524';ctx.fill();ctx.fillStyle=grad;ctx.fill()
  ctx.lineWidth=active?2:1.3;ctx.strokeStyle=color;ctx.stroke()
  if(n.image?.naturalWidth){
   ctx.save();circle(0,0,r-2.5);ctx.clip()
   const s=Math.min(n.image.naturalWidth,n.image.naturalHeight)
   ctx.drawImage(n.image,(n.image.naturalWidth-s)/2,(n.image.naturalHeight-s)/2,s,s,-r,-r,2*r,2*r);ctx.restore()
  }else if(n.symbol){
   ctx.save();ctx.scale(r/19,r/19);ctx.translate(-12,-12);ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=1.7;ctx.strokeStyle='#f3fffc';ctx.stroke(n.symbol);ctx.restore()
  }else{
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 '+Math.round(r*.95)+'px "Microsoft YaHei",sans-serif'
   ctx.fillStyle='#f6ffff';ctx.fillText(n.label.slice(0,1),0,0)
  }
  ctx.restore()
 }
 function thread(a,b,i){
  const direct=a===selected||b===selected,hot=hover&&(a===hover||b===hover)
  const shared=group&&lit.has(a)&&lit.has(b)
  const dx=b.x-a.x,dy=b.y-a.y,k=(i%2?1:-1)*(direct?.15:.09)
  const x=shared?a.x+dx*.39:(a.x+b.x)/2-dy*k
  const y=shared?a.y+dy*.88:(a.y+b.y)/2+dx*k
  const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y)
  g.addColorStop(0,a.color);g.addColorStop(1,b.color)
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(x,y,b.x,b.y)
  const atTable=direct&&selected.type==='meal'
  ctx.strokeStyle=g
  if(portrait){
   const belongs=b===portrait
   ctx.globalAlpha=belongs?.95:hot?.6:.085
   ctx.lineWidth=belongs?1.9:.9;ctx.stroke()
  }else if(!group){
   ctx.globalAlpha=hot?.99:atTable?.8:route.length>1?(direct?.28:.12):direct?.72:hover?.09:.19+.36*a.affinity
   ctx.lineWidth=hot?2:atTable?1.9:direct?1.35:.75+a.affinity*1.05;ctx.stroke()
  }
  if(group&&!portrait){
   ctx.globalAlpha=shared?(hot?1:.8):.065
   ctx.lineWidth=shared?2:1
   if(shared){ctx.globalAlpha=.12;ctx.lineWidth=7;ctx.stroke();ctx.globalAlpha=hot?1:.82;ctx.lineWidth=2}
   ctx.stroke()
  }
  if((portrait?b===portrait:group?shared:(direct&&route.length<2||hot))&&!reduced.matches){
   const t=(elapsed*.00023+i*.382)%1,u=1-t
   const px=a.x*u*u+2*x*t*u+b.x*t*t,py=a.y*u*u+2*y*t*u+b.y*t*t
   halo(px,py,9,a.color,'cc');circle(px,py,1.9);ctx.fillStyle='#ffffff';ctx.fill()
  }
  ctx.globalAlpha=1
 }
 function trace(a,b,i){
  const dx=b.x-a.x,dy=b.y-a.y
  const bend=i%2?-.13:.13,x=(a.x+b.x)/2-dy*bend,y=(a.y+b.y)/2+dx*bend
  const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y)
  g.addColorStop(0,a.color);g.addColorStop(.53,'#edfffa');g.addColorStop(1,b.color)
  ctx.save();ctx.strokeStyle=g
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(x,y,b.x,b.y)
  ctx.globalAlpha=.16;ctx.lineWidth=8;ctx.stroke()
  ctx.globalAlpha=.96;ctx.lineWidth=2.3;ctx.stroke()
  const point=t=>[(1-t)**2*a.x+2*(1-t)*t*x+t*t*b.x,(1-t)**2*a.y+2*(1-t)*t*y+t*t*b.y]
  const progress=(Math.max(0,elapsed-pulse-540)/740)%(route.length-.55)-i
  if(!reduced.matches&&progress>=0&&progress<=1){
   const [px,py]=point(progress)
   halo(px,py,17,'#adfff1','dd');circle(px,py,3.2);ctx.fillStyle='#fff';ctx.fill()
  }
  if(Math.hypot(dx,dy)>a.r+b.r+32){
   const [mx,my]=point(.5)
   ctx.translate(mx,my);ctx.rotate(Math.atan2(dy,dx))
   ctx.beginPath();ctx.moveTo(-5,-5);ctx.lineTo(2,0);ctx.lineTo(-5,5)
   ctx.strokeStyle='#082837';ctx.lineWidth=5;ctx.stroke()
   ctx.strokeStyle='#ecffff';ctx.lineWidth=2.4;ctx.stroke()
  }
  ctx.restore()
 }
 function draw(time){
  frame=0
  if(!width||!height||!selected)return
  const dt=Math.min(42,time-(last||time));last=time
  if(!reduced.matches)elapsed+=dt
  const t=reduced.matches||transition<0?1:clamp((time-transition)/820,0,1)
  if(!drag){
   if(!portrait){yaw+=dt*(vx+(spin?.00026:0));pitch=clamp(pitch+dt*vy,-1.34,1.34)}
   vx*=Math.exp(-dt/240);vy*=Math.exp(-dt/240)
  }
  zoom=reduced.matches?goal:zoom+(goal-zoom)*(1-Math.exp(-dt/82))
  const cx=width/2,cy=height*.478
  const rx=Math.max(46,(width*.44-20)*zoom),ry=Math.max(46,(height*.43-19)*zoom)
  const unit=clamp(Math.min(width/690,height/570),.6,1.18)*Math.sqrt(zoom)
  ctx.clearRect(0,0,width,height)
  for(const [sx,sy,s] of stars){
   ctx.fillStyle='rgba(180,219,255,'+(.11+s*.056+.09*Math.sin(elapsed*.001+sx*68))+')'
   ctx.fillRect(cx+sx*width+Math.sin(yaw+sy)*s,cy+sy*height+pitch*s,.65+s*.15,.65+s*.15)
  }
  ctx.save();ctx.translate(cx,cy)
  if(canvas.dataset?.inline||replayIndex>=0||portrait){
   // Two fine bands twist around the same axis as the meal nodes.
   const phase=elapsed*.00032
   for(let j=0;j<17;j++){
    const band=(j-8)/8
    ctx.beginPath()
    for(let k=0;k<=112;k++){
     const a=k*tau/112,v=band*.052*Math.sin(a+phase)
     const [x,y,z]=rotate([Math.cos(a)*(1.065+v),Math.sin(a)*(.88+v)+.14*Math.sin(2*a+phase),.18*Math.cos(2*a)+band*.1],yaw,pitch)
     ctx.lineTo(x*rx/(1-z*.27),y*ry/(1-z*.27))
    }
    ctx.lineWidth=.75;ctx.strokeStyle=j===8?'#96ffe448':j<8?'#6bffdc17':'#ecce8316';ctx.stroke()
   }
   ctx.lineWidth=1
  }
  for(const factor of [.57,1,1.08]){
   ctx.beginPath()
   for(let j=0;j<=96;j++){
    const a=tau*j/96
    const [x,y,z]=rotate([Math.cos(a)*factor,Math.sin(a)*factor,factor*(.22*Math.sin(2*a+.37)+.08*Math.cos(3*a))],yaw,pitch)
    ctx.lineTo(x*rx/(1-z*.3),y*ry/(1-z*.3))
   }
   ctx.setLineDash(factor===1.08?[1,8]:[3,6]);ctx.strokeStyle='#8acce330';ctx.stroke()
  }
  ctx.restore()
  const photoProgress=reduced.matches?1:1-Math.pow(1-clamp((time-started)/440,0,1),3)
  if(photoProgress>=1)retreat=null
  for(const n of nodes){
   n.world=t===1?targets.get(n):swivel(from.get(n),targets.get(n),t)
   const [x,y,z]=rotate(n.world,yaw,pitch),s=1/(1-z*.3)
   n.x=cx+x*s*rx;n.y=cy+y*s*ry;n.z=z
   n.r=(primary(n)?(group?Math.max(15,Math.min(34,56/Math.sqrt(group.members.length))):40):n===hover?29:group&&!lit.has(n)?14:n.image?25:19)*unit*s
   if(portrait){
    const [u,v]=slots.get(n)
    n.x+=(width*u-n.x)*photoProgress;n.y+=(height*v-n.y)*photoProgress
    if(n!==portrait){
     const attendee=portrait.rows[0].people.includes(n)
     const r=attendee?clamp(width/34,14,24):clamp(height*.045,8,18)
     n.r+=(r-n.r)*photoProgress
    }
   }
   if(retreat?.has(n)){
    const [a,b,r]=retreat.get(n),mix=1-photoProgress
    n.x+=(a-n.x)*mix;n.y+=(b-n.y)*mix;n.r+=(r-n.r)*mix
   }
   if(t<1||drag||Math.abs(vx)+Math.abs(vy)>.00025)n.trail.push([n.x,n.y,time])
   while(n.trail.length&&time-n.trail[0][2]>145)n.trail.shift()
   if(n.trail.length>1){
    const [a,b]=n.trail[0],g=ctx.createLinearGradient(a,b,n.x,n.y)
    g.addColorStop(0,n.color+'00');g.addColorStop(1,n.color+'b5')
    ctx.beginPath()
    for(const [tx,ty] of n.trail)ctx.lineTo(tx,ty)
    ctx.strokeStyle=g;ctx.lineWidth=n===selected?4:2;ctx.stroke();ctx.lineWidth=1
   }
  }
  const order=nodes.slice().sort((a,b)=>a.z-b.z)
  const tracing=route.length>1
  for(let i=0;i<links.length;i++){
   const [a,b]=links[i]
   if(tracing&&lit.has(a)&&lit.has(b))continue
   thread(a,b,i)
  }
  for(const n of order)if(n!==selected&&!lit.has(n)){
   ctx.globalAlpha=portrait&&portrait.rows[0].people.includes(n)?1:group&&n!==hover?.28:tracing&&n!==hover&&!diners.has(n)?.56:1;bead(n);ctx.globalAlpha=1
  }
  for(let i=1;i<route.length;i++)trace(route[i-1],route[i],i-1)
  for(const n of group?group.shared:route)if(n!==selected){
   bead(n);circle(n.x,n.y,n.r+5);ctx.strokeStyle=n.color;ctx.lineWidth=1.4;ctx.stroke()
  }
  ctx.lineWidth=1
  if(group)for(const person of group.members)if(person!==selected)bead(person)
  bead(selected)
  const boxes=[]
  ctx.textAlign='center';ctx.textBaseline='middle'
  const sequence=[...new Set([selected,...(group?.members||[]),hover,...(group?group.shared:route),...diners,...order.reverse()].filter(Boolean))]
  for(const n of sequence){
   n.box=null
   if(portrait&&(n===portrait||(!portrait.rows[0].people.includes(n)&&n!==hover)))continue
   const active=primary(n),hot=n===hover,size=active?16:hot?14:width<500?12:14
   if(group&&!lit.has(n)&&!hot&&n.type==='meal')continue
   ctx.font=(active||hot?'bold ':'500 ')+size+'px "Microsoft YaHei",sans-serif'
   const limit=active||hot?width-24:Math.min(width*.38,205)
   let label=n.label
   if(ctx.measureText(label).width>limit){
    const letters=Array.from(label)
    while(letters.length>1&&ctx.measureText(letters.join('')+'…').width>limit)letters.pop()
    label=letters.join('')+'…'
   }
   const half=ctx.measureText(label).width/2+5,h=size/2+3
   const center=clamp(n.x,half+3,width-half-3)
   if(Math.abs(center-n.x)>half)continue
   const gap=(n.r+(active?30:16))*(active&&group?.members.length>=3&&n.y<cy?-1:1)
   const positions=[[center,n.y+gap],[center,n.y-gap],[center,n.y+Math.sign(gap)*(n.r+14)]]
   if(!active){
    const dx=n.r+half+8
    positions.push([n.x+dx,n.y],[n.x-dx,n.y])
   }
   for(const [x,y] of positions){
    if(x<half||x>width-half)continue
    if(y<h||y>height-h)continue
    if(!hot&&(boxes.some(b=>Math.abs(x-b.x)<half+b.half&&Math.abs(y-b.y)<h+b.h)||
     nodes.some(o=>o!==n&&(!group||lit.has(o))&&Math.abs(o.x-x)<o.r+half&&Math.abs(o.y-y)<o.r+h)))continue
    boxes.push(n.box={x,y,half,h})
    if(n.type==='meal'){
     ctx.fillStyle='#071220e6';ctx.beginPath();ctx.roundRect(x-half,y-h,half*2,h*2,6);ctx.fill()
    }
    ctx.lineWidth=4;ctx.lineJoin='round';ctx.strokeStyle='#07101fe6';ctx.strokeText(label,x,y)
    ctx.fillStyle=active||hot?'#ffffff':lit.has(n)||diners.has(n)?n.color:group?'#728599':tracing?'#98aabc':'#deebf9';ctx.fillText(label,x,y);break
   }
  }
  if(!reduced.matches||spin||Math.abs(vx)+Math.abs(vy)>.0001)redraw()
 }
 function hit(e){
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
  return nodes.filter(n=>Math.hypot(x-n.x,y-n.y)<Math.max(n.r+4,18)||(n.box&&Math.abs(n.box.x-x)<n.box.half&&Math.abs(n.box.y-y)<n.box.h))
   .sort((a,b)=>a===selected?-1:b===selected?1:b.z-a.z)[0]
 }
 canvas.onpointerdown=e=>{
  if(e.button||drag)return
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,dist:0}
  vx=vy=0;canvas.style.cursor='grabbing'
 }
 canvas.onpointermove=e=>{
  if(!drag){
   hover=hit(e);canvas.style.cursor=hover?'pointer':'grab';canvas.title=hover?.title||'';redraw();return
  }
  if(e.pointerId!==drag.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,dt=Math.max(9,e.timeStamp-drag.time)
  const f=3.8/Math.max(300,Math.min(width,height))
  if(portrait&&drag.dist+Math.hypot(dx,dy)>=5)foldPhoto()
  drag.dist+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY;drag.time=e.timeStamp
  yaw+=dx*f;pitch=clamp(pitch-dy*f,-1.34,1.34)
  vx=clamp(dx*f/dt,-.005,.005);vy=clamp(-dy*f/dt,-.004,.004);hover=null;redraw()
 }
 canvas.onpointerup=canvas.onpointercancel=e=>{
  if(!drag||e.pointerId!==drag.id)return
  if(reduced.matches||e.timeStamp-drag.time>75||drag.dist<5)vx=vy=0
  const n=drag.dist<5&&e.type==='pointerup'&&hit(e)
  drag=null;canvas.style.cursor='grab'
  if(n)onPick(n)
  else if(portrait&&e.type==='pointerup')foldPhoto()
  redraw()
 }
 canvas.onpointerleave=()=>{hover=null;redraw()}
 function scale(d){if(portrait)foldPhoto();goal=clamp(goal*d,.56,2.6);redraw()}
 canvas.onwheel=e=>{if(canvas.dataset?.inline&&!e.ctrlKey)return;e.preventDefault();scale(Math.exp(-clamp(e.deltaY,-100,100)*.0018))}
 return {focus,framePhoto,scale,redraw,sleep(value){asleep=value;if(!value)redraw()},spin(v){spin=v;redraw()},turn(x,y){if(portrait)foldPhoto();yaw+=x;pitch=clamp(pitch+y,-1.34,1.34);redraw()},
  stop(){disposed=true;observer.disconnect();cancelAnimationFrame(frame)}}
}

 ui.innerHTML=`<style>
 *{box-sizing:border-box}
 :host{color:#eaf4ff;font:16px/1.5 "Microsoft YaHei",system-ui,sans-serif;--dim:#a0b4cb;--edge:#91bad328;--mint:#75ffe1}
 main{height:100dvh;display:flex;flex-direction:column;background:radial-gradient(ellipse at 34% 48%,#10303b87,transparent 47%),radial-gradient(ellipse at 65% 85%,#201a4669,transparent 58%),#060d19;color:#f1f8ff}
 button,input{font:inherit;outline-offset:3px;color:inherit}
 button{cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;background:transparent;border:0;padding:0;min-height:38px;min-width:38px;border-radius:10px;transition:background .18s,color .18s}
 button:not(:disabled):hover,button[aria-pressed=true]{background:#94ffe915;color:var(--mint)}
 :focus-visible{outline:2px solid var(--mint)}
 [hidden]{display:none!important}
 button:disabled{opacity:.32;cursor:default}
 svg{height:18px;width:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex:none}
 header,footer,.stats,.tools,.line,.bar{display:flex;align-items:center}
 header{gap:14px;min-height:74px;padding:12px 26px;border-bottom:1px solid var(--edge)}
 .brand{height:39px;width:39px;display:grid;place-items:center;background:linear-gradient(140deg,#95ffe9,#28bfb4);border-radius:13px;color:#09332e;box-shadow:0 0 26px #54fad82b}
 .brand svg{width:24px;height:24px}
 h1,h2,p{margin:0}
 h1{font-size:19px;letter-spacing:.05em}
 #scope{border-left:1px solid #a8c9e24a;padding-left:16px;color:var(--dim);font-size:13px}
 .find{position:relative;width:min(26vw,300px);margin-left:auto}
 .find>svg{position:absolute;left:13px;top:11px;color:var(--dim)}
 input{width:100%;padding:0 14px 0 39px;border:1px solid var(--edge);border-radius:12px;height:40px;background:#101e30;font-size:13px}
 input::placeholder{color:#9bb1cb}
 #matches{position:absolute;background:#101d2f;left:0;top:45px;z-index:5;padding:8px;box-shadow:0 8px 30px #0007;border:1px solid var(--edge);border-radius:12px;width:100%;max-height:43vh;overflow:auto}
 .body{display:grid;min-height:0;flex:1;grid-template-columns:minmax(0,1fr) clamp(280px,25vw,360px);padding:0 24px 0 0}
 .left{min-width:0;min-height:0;display:flex;flex-direction:column}
 canvas{touch-action:none;cursor:grab;flex:1;width:100%;min-height:0;height:0}
 .bar{gap:20px;color:var(--dim);font-size:13px;margin:20px 0 0 30px}
 .bar span{display:flex;align-items:center;gap:7px}
 i{display:inline-block;width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 12px currentColor}
 .bar .relation{margin-left:auto;margin-right:24px;font-size:12px;letter-spacing:.04em}
 footer{padding:0 16px 22px;gap:16px;flex-direction:column-reverse;font-size:12px;color:var(--dim)}
 .tools{padding:4px;gap:3px;color:#dbe8fb;background:#112034d9;border:1px solid var(--edge);border-radius:16px;box-shadow:0 12px 26px #0003}
 #spin{font-size:13px;padding:0 12px;color:var(--mint)}
 aside{min-height:0;display:flex;flex-direction:column;margin:22px 0 24px;padding:20px;border:1px solid var(--edge);border-radius:22px;background:linear-gradient(150deg,#15293bc4,#0c1628e3 73%);overflow:auto;scrollbar-width:thin;scrollbar-color:#314966 transparent}
 .eyebrow{font-size:12px;color:var(--dim);display:flex;align-items:center;gap:8px;letter-spacing:.1em;margin:1px 0 9px}
 h2{font-size:25px;overflow-wrap:anywhere;font-weight:600}
 #sub{color:var(--dim);margin:5px 0 15px;font-size:13px}
 #photo{height:clamp(100px,20vh,213px);width:100%;object-fit:cover;border-radius:13px;display:block;flex:none}
 #visit{min-height:40px;margin-top:12px;background:#93ffe6;color:#092923;font-weight:bold}
 h3{color:var(--dim);font-size:12px;font-weight:500;letter-spacing:.1em;border-top:1px solid var(--edge);padding-top:15px;margin:16px 0 8px}
 #tags{display:flex;flex-wrap:wrap;gap:7px}
 #tags button{background:#a4ddff0b;border:1px solid var(--edge);font-size:14px;min-height:34px;padding:4px 10px;overflow-wrap:anywhere}
 .line{gap:10px;justify-content:flex-start;width:100%;text-align:left;font-size:14px;padding:6px}
 .line img,.tile{width:36px;height:36px;border-radius:10px;object-fit:cover;flex:none}
 .tile{display:grid;place-items:center;background:#ffffff09}
 .line b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .line small{display:block;color:var(--dim);font-size:12px;margin-top:2px}
 .line>svg{margin-left:auto;color:#98afc5;width:15px}
 #items{padding-bottom:4px}
 #compare{flex:none;min-height:33px;border:1px solid #58feda73;color:#95ffe4;background:#123d40;padding:0 12px;font-size:14px;font-weight:600}
 #compare[aria-pressed=true]{color:#072922;background:#93ffe6}
 #compare:hover{box-shadow:0 0 15px #68eec72b}
 #groupBar{flex:none;display:grid;gap:6px;margin:9px 22px 0 28px;color:var(--dim);font-size:13px}
 #roster,.groupTools{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
 #roster{max-height:86px;overflow:auto;padding:2px;scrollbar-width:thin}
 #groupBar label{display:inline-flex;align-items:center;gap:7px;cursor:pointer;padding:6px 10px;border:1px solid #9fbbd944;border-radius:10px;background:#102035;color:#cedbec;min-height:34px}
 #groupBar label:has(input:checked){color:#98ffe7;border-color:#66edcbac;background:#123b3d;box-shadow:inset 0 0 14px #3affce0c}
 #groupBar label:hover{border-color:var(--mint)}
 #groupBar input{width:16px;height:16px;flex:none;margin:0;padding:0;accent-color:#72f4cd;cursor:pointer;color-scheme:dark}
 #groupBar .exact{background:none;border:0;box-shadow:none;min-height:30px;padding:4px;font-size:13px}
 #groupCount{color:#ffde99;white-space:nowrap;margin-right:auto;font-weight:600}
 .groupTools button{min-height:30px;font-size:13px;padding:0 5px;color:#cfdfef}
 .groupTools button:disabled{cursor:default}
 .eyebrow{overflow-wrap:anywhere}
 #items button[aria-current]{background:#ffcf7817;color:#ffd888}
 @media(max-width:800px){
  #compare{font-size:13px;min-height:32px;padding:0 9px}
  #groupBar{margin:6px 10px 0;gap:4px}
  #groupBar label{padding:5px 8px;gap:5px}
  #roster,.groupTools{gap:4px}
  #roster{max-height:78px}
  .groupTools button{padding:0 3px}
 }
 @media(max-width:550px){#scope,#compare svg{display:none}#groupBar{font-size:12px}}
 #route,#trail{display:flex;flex:none;align-items:center;gap:8px;max-width:100%;font-size:13px;min-width:0}
 #route{padding:8px 0 0;margin:0 24px 0 30px;color:var(--dim)}
 #steps,#trail{display:flex;align-items:center;overflow:auto;scrollbar-width:thin;scrollbar-color:#35516b transparent;white-space:nowrap}
 #steps{gap:7px;min-width:0}
 #steps>* ,#trail>*,#switch{flex:none}
 #steps button,#steps b,#trail button,#trail b{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9px;min-height:32px;background:#152739;border:1px solid #8bc1d933;font-weight:500;max-width:215px}
 #steps b{background:#142d34;border-color:#7affe277}
 #steps span,#trail span{overflow:hidden;text-overflow:ellipsis}
 #steps em{font-size:12px;font-style:normal;color:#b0c6d7}
 #steps em:after{content:' ›';font-size:17px;color:#88ffde}
 #steps button:hover,#trail button:hover{background:#224057}
 #switch{margin-left:auto;padding:0 10px;min-height:32px;border:1px solid #ffcb773e;color:#ffda97;background:#ffcb7709;font-size:12px}
 #trail{color:var(--dim);font-size:12px;gap:5px;max-width:calc(100% - 20px)}
 #trail button,#trail b{min-height:26px;border:0;background:none;padding:1px 5px;color:#c4d8e9}
 #trail b{color:var(--mint)}
 footer{gap:10px;padding-bottom:14px}
 .bar{margin-top:12px}
 @media(max-width:800px){
  #route{margin:0 10px;gap:6px;font-size:12px}
  #steps button,#steps b{padding:3px 6px;max-width:145px}
  #steps{gap:4px}
  #steps svg{display:none}
  #switch{padding:0 6px}
  #trail{max-width:100%;min-height:28px}
  #trail button,#trail b{min-height:28px}
  #trail button{background:#102339}
 }
 @media(max-height:480px){#trail{display:none}#route{padding-top:2px}}
 @media(max-width:800px){
  header{gap:8px;padding:9px 12px;min-height:60px}
  h1{font-size:16px;white-space:nowrap}.brand{width:30px;height:30px;border-radius:9px;flex:none}.brand svg{width:20px;height:20px}
  #scope,.bar .relation,footer p{display:none}
  .find{width:auto;min-width:0;max-width:220px}#matches{width:228px;right:0;left:auto}
  .body{grid-template-columns:1fr;grid-template-rows:1fr min(31dvh,255px);padding:0}
  .bar{margin:10px 0 0;justify-content:center;font-size:12px}
  footer{padding:0 5px 9px}
  aside{display:block;margin:0 10px 10px;padding:13px 16px;border-radius:16px}
  #photo{float:right;width:34%;height:83px;margin:0 0 8px 10px}h2{font-size:19px}
  .eyebrow{margin-bottom:3px}#sub{margin:3px 0 6px}
  h3{margin-top:8px;padding-top:8px;clear:both}#visit{min-height:32px;padding:0 15px;font-size:13px}
 }
 @media(max-height:480px){.body{grid-template-columns:1fr 230px;grid-template-rows:1fr}.bar,footer p{display:none}header{min-height:48px;padding:4px 10px}footer{padding:0 0 5px}aside{margin:5px;padding:10px}}

 #toolsPair,#presets,#namePair{display:flex;gap:8px;align-items:center;font-size:13px}
 #toolsPair,#presets{flex-wrap:wrap}
 #toolsPair button,#presets button,#namePair button{background:#18423f;border:1px solid #68fcd82d;color:var(--mint);padding:0 11px;min-height:34px}
 #presets{margin:0 0 6px}
 #presets button{font-size:12px;background:#1e3042;min-height:28px}
 #namePair{margin-top:8px}#groupName{padding-left:10px;min-width:0}
 #savedLabel{color:var(--mint);font-size:12px}
 #toolsPair #postPair{background:#ffda99;color:#332710}
 #photo{margin-bottom:10px}
 @media(min-width:801px){footer{gap:7px;padding-bottom:12px}}
 @media(max-width:800px){#film{width:95%;margin-bottom:6px;padding:0 5px;gap:4px;font-size:12px}#replay{gap:3px}#photo{margin-bottom:5px}.body{grid-template-rows:1fr min(28dvh,230px)}}
 @media(max-height:650px){footer p,.bar{display:none}footer{gap:3px;padding-bottom:4px}#film{margin:0}}
 #exit.start{background:#7df6d9;color:#072c27;padding:0 15px;font-weight:700;font-size:14px;white-space:nowrap;box-shadow:0 0 22px #62ffcf20}
 #exit.start:hover{background:#afffe7;color:#072c27}
 header:has(#exit.start) #compare{color:#b4ede6;background:#113032;border-color:#65e6d946}
 header:has(#exit.start) #compare[aria-pressed=true]{background:#225056;color:white}
 @media(max-width:620px){
  header:has(#exit.start){display:grid;grid-template-columns:30px 1fr auto auto;gap:7px 8px}
  header:has(#exit.start) .find{grid-row:2;grid-column:1/-1;max-width:none;width:100%}
  header:has(#exit.start) #matches{width:100%}
  #exit.start{padding:0 10px;min-height:35px;font-size:13px}
  #exit.start svg{display:none}
 }
 @media(max-height:560px) and (max-width:620px){header:has(#exit.start){display:flex}header:has(#exit.start) h1,header:has(#exit.start) .brand{display:none}}

 main.preview{height:100%;background:none;color:#e0fff9}
 .preview header,.preview aside,.preview .bar,.preview #film,.preview footer,.preview #route{display:none!important}
 .preview .body{display:flex;padding:0;min-height:0}
 .preview .left{width:100%;height:100%}
 .preview canvas{touch-action:pan-y}
 .preview .body,.preview .left{flex:none;height:auto}
 .preview #sky{flex:none;width:100%;height:var(--map-height,320px)}
 .preview #groupBar{order:-1;display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;margin:0 16px;padding:9px 0;border-top:1px solid #bcfff321}
 .preview #roster{gap:5px;flex:1 1 auto;max-height:82px;min-width:0}
 .preview #groupBar label{font-size:13px;min-height:32px;padding:4px 9px;gap:5px;cursor:pointer;background:#102735;max-width:100%;overflow-wrap:anywhere}
 .preview #groupBar label:has(:checked){color:#a8ffe8;background:#103e40;border-color:#71efcc88}
 .preview #groupBar input{height:15px;width:15px}
 .preview #groupBar .exact{border-color:transparent;background:transparent}
 .preview .groupTools{gap:5px;font-size:13px}
 .preview #groupCount{display:none}
 @media(max-width:550px){.preview #groupBar{margin:0 9px}.preview #groupBar label{font-size:12px;padding-inline:7px}.preview #roster{gap:4px}}
 @media(prefers-reduced-motion:no-preference){.preview #groupBar:not([hidden]){animation:revealRoster .24s ease-out}@keyframes revealRoster{from{opacity:0;transform:translateY(6px)}}}
 .preview #storyControls{display:none}
 #photoSteps{display:flex;align-items:center;gap:5px;overflow:auto;margin-top:6px}
 #photoSteps button{flex:none;padding:2px;width:48px;min-height:42px;overflow:hidden;border:1px solid transparent}
 #photoSteps button[aria-pressed=true]{border-color:var(--mint)}
 #photoSteps img{width:100%;height:35px;object-fit:cover;border-radius:7px}
 #missing{font-size:12px;color:#9cb5c2;margin-bottom:14px}
 dialog{margin:auto;padding:24px 26px;border:1px solid #8eb7cd44;color:#edf9ff;background:linear-gradient(150deg,#173342,#0a1829 68%);box-shadow:0 24px 100px #0007;border-radius:22px;max-height:90dvh;overflow:auto;max-width:94vw;width:520px}
 dialog::backdrop{background:#020c19ac;backdrop-filter:blur(7px)}
 dialog h2{font-size:23px}
 dialog p{color:#bad0df;font-size:14px}
 dialog h3{color:#e6fffa;letter-spacing:.04em;font-size:14px}
 .dialogTitle,.dialogFoot,.again,.dates,.checks{display:flex;align-items:center;gap:8px}
 .dialogTitle{justify-content:space-between;margin-bottom:6px}
 .dialogFoot{position:sticky;bottom:-24px;background:#0b1b2c;padding:12px 0;margin:18px 0 -12px;border-top:1px solid var(--edge)}
 .dialogFoot span{margin-left:auto;font-size:13px;color:#ffe4b3}
 #applyFilter,#postActions button{background:#94ffe1;color:#0b382f;padding:8px 17px;font-weight:700}
 #applyFilter:hover,#postActions button:hover{background:#c3ffeb;color:#08241b}
 .checks{flex-wrap:wrap;gap:7px}
 .checks label,#exclusive{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:9px;border:1px solid #8cbac832;background:#162c3e;cursor:pointer;font-size:14px;overflow-wrap:anywhere}
 .checks label:has(:checked){color:#a4ffe8;border-color:#76efce80;background:#155147}
 #exclusive{background:none;border:none;padding:9px 2px 0;font-size:13px}
 dialog input[type=checkbox]{width:16px;height:16px;padding:0;margin:0;accent-color:#83ffdd;cursor:pointer;flex:none}
 .dates input{min-width:0;padding:6px 9px;color-scheme:dark}
 #finale{text-align:center;padding:30px 20px 19px;overflow-x:hidden;background:radial-gradient(ellipse at 50% 5%,#205456,#112739 57%,#0c1729)}
 #closeFinal{position:absolute;right:9px;top:9px;z-index:10}
 #fan{height:156px;display:flex;justify-content:center;align-items:center;margin:6px 0 20px}
 #fan img{width:33%;max-width:144px;height:130px;object-fit:cover;border:5px solid #f7f4e9;border-bottom-width:14px;box-shadow:0 8px 20px #00122180;border-radius:4px;transform:rotate(-9deg)}
 #fan img:nth-child(2){transform:rotate(4deg) translateY(-6px);margin:0 -7%;z-index:2}
 #fan img:nth-child(3){transform:rotate(12deg)}
 #fan svg{color:#ffda91;width:88px;height:88px;stroke-width:1;filter:drop-shadow(0 0 22px #fee7a569)}
 #spanDates{color:#8ce4d7;letter-spacing:.11em;font-size:12px}
 #sumTitle{font-size:clamp(21px,4vw,31px);margin:8px 0;color:#fff8de}
 #sumInfo{line-height:1.75}
 #postActions{margin:20px auto 6px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
 #postActions button{min-height:44px;max-width:100%;overflow-wrap:anywhere}
 .again{justify-content:center;gap:8px}
 .again button{font-size:13px;padding:4px 10px;color:#bdd6de}
 @media(max-width:800px){
 }
 @media(max-width:480px){dialog{padding:18px 15px}.dialogFoot{bottom:-18px}#applyFilter{padding-inline:10px}.dates input{padding-inline:5px;font-size:12px}}

 /* The focus card sits over the graph, without cropping the edges of a group photo. */
 #sky{flex:1;position:relative;min-height:0;isolation:isolate}
 #sky:has(#lens:not([hidden])) canvas:focus{outline:none}
 #sky canvas{display:block;height:100%;width:100%;position:absolute;inset:0}
 #lens{position:absolute;left:50%;top:47%;translate:-50% -50%;max-width:58%;color:#ffedc9;filter:drop-shadow(0 12px 20px #010916aa)}
 #lensImage{position:relative;margin:auto;min-width:0;min-height:0;padding:3px;background:linear-gradient(132deg,#ffedbc,#b49761 45%,#7edccd 95%);border-radius:14px;box-shadow:0 0 0 4px #fcd98715,0 0 34px #ffd2782e;cursor:zoom-in}
 #lensImage img{min-width:0;display:block;width:100%;height:100%;object-fit:contain;border-radius:11px;background:#0b1824}
 .photoTool{border:1px solid #ffffff45;min-height:30px;min-width:30px;background:#081727d9;border-radius:50%;color:white;box-shadow:0 1px 7px #02081150}
 .photoTool:not(:disabled):hover{background:#143f4a;color:#adffec}
 #foldPhoto{position:absolute;right:-12px;top:-11px}
 #lensImage span{position:absolute;right:8px;bottom:8px;display:grid;place-items:center;pointer-events:none}
 #lensLabel{max-width:100%;position:absolute;left:50%;translate:-50% 0;top:calc(100% + 7px);width:max-content;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:23px;padding:0 9px;font-size:13px;font-weight:600;letter-spacing:.03em;border-radius:8px;background:#091623e8}
 #lensSwitch{position:absolute;top:50%;left:-38px;right:-38px;translate:0 -50%;display:flex;justify-content:space-between;pointer-events:none}
 #lensSwitch button{pointer-events:auto}
 .prevShot svg{rotate:180deg}
 #photo{cursor:zoom-in;object-fit:contain}
 main:has(#lens:not([hidden])) aside:not(.recalling) #photo{display:none}
 #cinema{padding:0;overflow:hidden;background:#06111df7;width:fit-content;max-width:96vw;max-height:96dvh;border:1px solid #97cbcb4f;border-radius:16px;box-shadow:0 25px 90px #000a}
 #cinema::backdrop{background:#010711dd;backdrop-filter:blur(10px)}
 #cinema[open]{display:flex;flex-direction:column}
 #bigPhoto{display:block;max-width:94vw;max-height:calc(94dvh - 64px);width:auto;height:auto;object-fit:contain;margin:auto}
 #cinema nav{display:flex;align-items:center;gap:8px;padding:9px 12px;max-width:94vw;min-height:54px;justify-content:center}
 #cinema nav span{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-size:14px}
 #cinema button{min-height:34px;min-width:34px}
 #cinema .closeShot{position:absolute;right:10px;top:10px}
 #cinema #filmCount{font-size:12px;color:#9bf2db;flex:none}
 #shotStatus{position:absolute;background:#061522de;font-size:13px;border-radius:8px;top:50%;left:50%;translate:-50% -50%;padding:6px 10px;width:max-content;pointer-events:none}
 @media(max-width:500px){#lens{max-width:63%}#lensLabel{font-size:12px}#cinema nav{gap:5px;padding:6px}}
 .preview #groupBar{border:1px solid #8af2d52b;background:#102f3c;border-radius:15px;margin:5px 16px;padding:9px 11px;position:relative;z-index:2}
 .preview #groupBar label,.preview #groupBar button,#groupBar label,#groupBar button,#compare,#exit{min-height:44px;cursor:pointer}
 .preview #roster{gap:8px;max-height:145px;overflow:auto;flex-wrap:wrap}
 .preview #groupBar label:has(:checked){background:#155244;color:#dcfff4;border-color:#8cf5d0}
 #groupBar label:focus-within,button:focus-visible{outline:2px solid #ffda99;outline-offset:2px}
 #compare{background:#92f6d7;color:#062e2b;padding-inline:14px;font-weight:650}
 #compare[aria-pressed=true]{color:#fff;background:#17655d}
 @media(max-width:550px){.preview #groupBar{margin-inline:8px}.preview #roster{flex-basis:100%}}
 #sharedTrail{display:flex;align-items:center;gap:8px;min-width:0;margin:0 16px 8px}
 #stops{display:flex;flex:1;min-width:0;overflow:auto;scrollbar-width:thin;scrollbar-color:#45857b transparent;scroll-snap-type:x proximity;gap:8px;padding:4px}
 #stops button{flex:none;scroll-snap-align:start;background:#b1fff909;border:1px solid #a5e5e127;padding:6px 11px 6px 6px;text-align:left;color:#e6faf7;min-height:54px}
 #stops img,#stops i{width:40px;height:40px;border-radius:7px;object-fit:cover;display:grid;place-items:center;background:#1c4048;color:#fbd599;font:italic 20px Georgia}
 #stops span{display:grid;gap:2px;max-width:9em;font-size:14px}
 #stops b{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:550}
 #stops time{font-size:12px;color:#add2d1;font-variant-numeric:tabular-nums}
 #stops button:hover,#stops button[aria-current=true]{background:#254247;border-color:#ffda94;color:#ffdf99}
 #sharedTrail>button{min-width:36px;min-height:44px;color:#b9dfde;font:24px/1 Georgia,serif}
 #sharedTrail>button:disabled{visibility:hidden}
 @media(max-width:550px){#sharedTrail{margin-inline:4px;gap:0}#stops span{max-width:7em}}
 </style>
 <main>
  <header><div class="brand">${icon('graph')}</div><h1>饭搭图谱</h1><span id="scope"></span>
   <div class="find">${icon('search')}<input id="search" type="search" placeholder="搜人、饭店或日期" aria-label="搜人、饭店或日期" autocomplete="off"><div id="matches" hidden></div></div>
   <button id="compare" aria-pressed="false" title="自由勾选饭搭子，高亮所有人都参加的聚餐">多人高亮</button>
   <button id="exit" title="关闭图谱" aria-label="关闭图谱">${icon('close')}</button>
  </header>
  <div class="body"><section class="left">
   <div class="bar"></div>
   <div id="groupBar" hidden>
    <div id="presets" hidden></div>
    <div id="roster" role="group" aria-label="选择饭搭子"></div>
    <div class="groupTools">
     <strong id="groupCount" aria-live="polite"></strong>
     <button id="groupAll">全选</button><button id="groupClear">清空</button>
     <label class="exact" title="仅显示没有其他人参加的聚餐"><input id="exact" type="checkbox">仅这几人</label>
    </div>
   </div>
   <nav id="route" aria-label="本次跳转关系" aria-live="polite"><div id="steps"></div><button id="switch" hidden></button></nav>
       <div id="sky">
    <canvas tabindex="0" aria-label="关系图，方向键旋转，搜索可定位节点"></canvas>
    <div id="lens" hidden>
     <button id="lensImage" aria-label="放大这顿的聚餐照" title="查看大图"><img alt=""><span class="photoTool"><svg viewBox="0 0 24 24"><path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/></svg></span></button>
     <div id="lensSwitch"><button class="photoTool prevShot" aria-label="上一张聚餐照">${icon('right')}</button><button class="photoTool nextShot" aria-label="下一张聚餐照">${icon('right')}</button></div>
     <button id="foldPhoto" class="photoTool" title="收起照片" aria-label="收起照片">${icon('close')}</button>
     <div id="lensLabel" aria-live="polite"></div>
    </div>
   </div>
   <nav id="sharedTrail" aria-label="同桌足迹" hidden>
    <button id="pastStops" aria-label="较早的饭局">‹</button>
    <div id="stops"></div>
    <button id="laterStops" aria-label="较晚的饭局">›</button>
   </nav>
   <footer><nav id="trail" aria-label="浏览足迹" hidden></nav><p>拖动旋转　·　滚轮缩放　·　点击节点查看跳转关系</p><div class="tools">
   <button id="back" title="回到上一节点" aria-label="回到上一节点">${icon('back')}</button>
   <button id="minus" title="缩小" aria-label="缩小">${icon('minus')}</button>
   <button id="plus" title="放大" aria-label="放大">${icon('plus')}</button>
   <button id="reset" title="回到初始视角" aria-label="回到初始视角">${icon('reset')}</button>
   <button id="spin" aria-pressed="false">${icon('play')}自动旋转</button></div></footer>
  </section>
  <aside><div id="summary" aria-live="polite"><img id="photo" alt="聚餐封面" tabindex="0" title="点击查看大图" hidden><div id="missing" hidden></div><div class="eyebrow"></div><h2></h2><p id="sub"></p></div>
   <div id="photoSteps" hidden></div><button id="visit">回到这顿饭</button>
   <div id="toolsPair" hidden><button id="keepPair">收藏组合</button><button id="postPair">专属小票</button></div><form id="namePair" hidden><input id="groupName" placeholder="给组合取个名字" aria-label="组合名称" maxlength="14" required><button>保存</button></form><span role="status" id="savedLabel"></span>
   <h3 id="kin"></h3><div id="tags"></div><h3 id="rows"></h3><div id="items"></div>
  </aside></div>
 </main>
<dialog id="cinema" aria-label="聚餐照大图">
 <img id="bigPhoto" alt="">
 <button class="photoTool closeShot" aria-label="关闭大图">${icon('close')}</button>
 <nav><button class="photoTool prevShot" aria-label="上一张聚餐照">${icon('right')}</button><span id="shotTitle"></span><span id="filmCount" aria-live="polite"></span><button class="photoTool nextShot" aria-label="下一张聚餐照">${icon('right')}</button></nav>
 <span id="shotStatus" role="status" hidden></span>
</dialog>
`

 // The selected meal owns its own images, even if several meals have the same date.
 const lens=el('#lens'),small=el('#lensImage img'),cinema=el('#cinema'),big=el('#bigPhoto')
 const shotList=m=>m.gallery?.length?m.gallery:m.photo?[m.photo]:[]
 let shotNode=null,shotIndex=0,shotToken=0,shotURL='',direct=false
 function forgetShot(){
  ++shotToken
  if(shotURL)URL.revokeObjectURL(shotURL)
  shotURL=''
  big.removeAttribute('src');small.removeAttribute('src')
  el('#shotStatus').hidden=true
 }
 function foldPhoto(){
  if(cinema.open)cinema.close()
  forgetShot();shotNode=null;direct=false
  lens.hidden=true;scene?.framePhoto(null)
 }
 function sizeLens(source){
  const image=source instanceof Image?source:small
  if(lens.hidden||!image.naturalWidth)return
  const w=el('#sky').clientWidth,h=el('#sky').clientHeight
  const film=false
  const factor=Math.min(w*(w<500?.56:.55)/image.naturalWidth,h*(film?.64:.61)/image.naturalHeight,(film?680:490)/image.naturalWidth)
  const b=el('#lensImage')
  b.style.width=Math.round(image.naturalWidth*factor+6)+'px'
  b.style.height=Math.round(image.naturalHeight*factor+6)+'px'
  lens.style.width=Math.max(Math.min(154,w*.52),Math.round(image.naturalWidth*factor+6))+'px'
 }
 const photoObserver=new ResizeObserver(sizeLens)
 photoObserver.observe(el('#sky'))
 small.onload=sizeLens
 function labelShot(){
  const n=shotNode,total=shotList(n.rows[0]).length
  const count=total>1?(shotIndex+1)+' / '+total:''
  el('#lensLabel').textContent=n.label+(count?'  ·  '+count:'')
  el('#shotTitle').textContent=n.title
  el('#filmCount').textContent=count
  small.alt=big.alt=n.title+' · 聚餐照 '+(shotIndex+1)
  el('#lensSwitch').hidden=total<2
  el('#cinema .nextShot').hidden=el('#cinema .prevShot').hidden=total<2
 }
 function flourish(target,from){
  if(quiet)return
  target.getAnimations().forEach(a=>a.cancel())
  target.animate([{opacity:.1,transform:from},{opacity:1,transform:'none'}],
   {duration:400,easing:'cubic-bezier(.2,.8,.2,1.07)'})
 }
 function revealLens(n,src){
  small.src=src;lens.hidden=false;labelShot()
  scene.framePhoto(n)
  const sky=el('#sky'),dx=(n.x??sky.clientWidth/2)-sky.clientWidth/2,dy=(n.y??sky.clientHeight*.47)-sky.clientHeight*.47
  flourish(lens,'translate('+dx+'px,'+dy+'px) perspective(700px) rotateY(-28deg) rotate(-6deg) scale(.16)')
 }
 async function loadShot(index,step=0){
  const token=++shotToken,n=shotNode,load=shotList(n.rows[0])[index]
  let local=''
  const status=el('#shotStatus')
  status.hidden=true
  try{
   const src=await load()
   if(token!==shotToken||!host.open)return
   const image=new Image()
   image.src=src instanceof Blob?(local=URL.createObjectURL(src)):src
   await image.decode()
   if(token!==shotToken||!host.open)return
   if(shotURL)URL.revokeObjectURL(shotURL)
   shotURL=local;local=''
   shotIndex=index
   if(!direct&&lens.hidden)revealLens(n,image.src)
   else small.src=image.src
   if(cinema.open)big.src=image.src
   labelShot()
   if(step)flourish(cinema.open?big:small,'perspective(700px) translateX('+step*18+'px) rotateY('+step*18+'deg) scale(.96)')
  }catch{
   if(token!==shotToken)return
   if(cinema.open){status.textContent='这张照片暂时无法读取';status.hidden=false}
   else if(!lens.hidden)el('#lensLabel').textContent='这张照片暂时无法读取'
   else if(!direct&&n.image?.naturalWidth)revealLens(n,n.image.src)
  }finally{if(local)URL.revokeObjectURL(local)}
 }
 function spotlight(n){
  foldPhoto()
  if(!n||n.type!=='meal'||!shotList(n.rows[0]).length)return
  shotNode=n;shotIndex=0
  el('canvas').focus({preventScroll:true})
  if(n.image?.naturalWidth)revealLens(n,n.image.src)
  loadShot(0)
 }
 function viewPhoto(n,index=0){
  if(!n||n.type!=='meal'||!shotList(n.rows[0]).length)return
  if(shotNode!==n||lens.hidden){
   foldPhoto();direct=true;shotNode=n;shotIndex=index
   const preview=n.image?.src
   if(preview)big.src=preview
   loadShot(index)
  }else big.src=small.src
  labelShot();cinema.showModal()
  flourish(cinema,'perspective(900px) rotateX(7deg) scale(.79)')
 }
 function turnShot(step){
  if(!shotNode)return
  const total=shotList(shotNode.rows[0]).length
  if(total>1)loadShot((shotIndex+step+total)%total,step)
 }
 el('#foldPhoto').onclick=foldPhoto
 el('#lensImage').onclick=()=>viewPhoto(shotNode)
 el('#photo').onclick=()=>viewPhoto(comparing?inspected:active,0)
 el('#photo').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el('#photo').click()}}
 el('#cinema .closeShot').onclick=()=>cinema.close()
 cinema.onclick=e=>{if(e.target===cinema||e.target===big)cinema.close()}
 cinema.onclose=()=>{if(direct&&!cinema.open)foldPhoto()}
 for(const box of [cinema,lens]){
  box.querySelector('.prevShot').onclick=()=>turnShot(-1)
  box.querySelector('.nextShot').onclick=()=>turnShot(1)
  box.onkeydown=e=>{
   if(box===cinema)e.stopPropagation()
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.stopPropagation();e.preventDefault();turnShot(e.key==='ArrowLeft'?-1:1)
   }
  }
 }
 const urls=[],history=[]
 let active,scene,spinning=false,comparing=false,comparison=null,inspected=null
 const people=list.filter(n=>n.type==='person')
 const picks=new Set(),fields=new Map()
 el('#compare').disabled=!people.length
 if(!people.length)el('#compare').title='当前范围没有可选的饭搭子'
 el('#scope').textContent=scope
 const counts=Object.keys(types).map(k=>'<span><i style="color:'+colors[k]+'"></i>'+types[k]+' <span id="total-'+k+'"></span></span>')
 function totals(person,meal){
  el('#total-person').textContent=person
  el('#total-meal').textContent=meal
 }
 el('.bar').innerHTML=counts.join('')+'<span class="relation">'+links.length+' 条关系</span>'
 function button(n,caption,info){
  const b=document.createElement('button')
  b.textContent=caption;b.title=n.title;b.mealNode=n
  if(info){
   b.className='line';b.innerHTML='<span class="tile">'+icon(n.type)+'</span><b></b>'
   b.firstChild.style.color=n.color
   if(n.image){
    const img=document.createElement('img');img.alt='';img.src=n.image.src;b.firstChild.replaceWith(img)
   }
   const detail=document.createElement('small');detail.textContent=info
   b.children[1].textContent=caption;b.children[1].append(detail)
  }
  b.onclick=()=>{el('#search').value='';el('#matches').hidden=true;choose(n)}
  return b
 }
 function side(){
  const n=active,m=n.rows[0],single=n.type==='meal'
  const friends=new Map()
  for(const r of n.rows)for(const p of r.people)if(p!==n)friends.set(p,(friends.get(p)||0)+1)
  const by=[...friends].sort((a,b)=>b[1]-a[1])
  const places=new Set(n.rows.map(r=>r.shop))
  const title=el('.eyebrow')
  title.style.color=n.color;title.innerHTML=icon(n.type)+types[n.type]
  el('h2').textContent=n.label
  el('#sub').textContent=single?m.count+' 人同桌':
   n.rows.length+' 顿饭  ·  '+places.size+' 家饭店  ·  '+friends.size+' 位饭搭子'
  const pic=el('#photo')
  pic.hidden=!single||!n.image
  if(!pic.hidden)pic.src=n.image.src
  el('#visit').hidden=!single
  el('#kin').hidden=!by.length
  el('#kin').textContent=single?'同桌的人':'一起吃过'
  el('#tags').replaceChildren(...by.map(([p,v])=>button(p,p.label+(single?'':' · '+v+' 次'))))
  const related=single?meals.filter(r=>r!==m&&r.shop===m.shop):n.rows
  el('#rows').hidden=el('#items').hidden=!related.length
  el('#rows').textContent=(single?'同店的其他聚餐':'聚餐记录')+' · '+related.length
  el('#items').replaceChildren(...related.map(r=>button(r.node,r.node.label,r.count+' 人同桌')))
  el('#back').disabled=!history.length
 }
// Keep playback separate from visit history and never change the ledger.
 let frames=[]
 // The inline strip mirrors the graph intersection. Reuse its thumbnails and photo viewer.
 const stops=el('#stops'),tiles=new Map()
 function updateArrows(){
  const remaining=stops.scrollWidth-stops.clientWidth
  const prev=el('#pastStops'),next=el('#laterStops')
  prev.disabled=stops.scrollLeft<2
  next.disabled=remaining-stops.scrollLeft<2
 }
 stops.onscroll=updateArrows
 for(const [id,direction] of [['#pastStops',-1],['#laterStops',1]])el(id).onclick=()=>{
  stops.scrollBy({left:direction*stops.clientWidth*.85,behavior:quiet?'instant':'smooth'})
 }
 function markStop(){
  for(const [n,tile] of tiles){
   if(n!==inspected){tile.removeAttribute('aria-current');continue}
   tile.setAttribute('aria-current','true')
   const a=tile.getBoundingClientRect(),b=stops.getBoundingClientRect()
   const shift=a.left<b.left?a.left-b.left:a.right>b.right?a.right-b.right:0
   if(shift)stops.scrollBy({left:shift,behavior:quiet?'instant':'smooth'})
  }
 }
 function fillTrail(){
  const nav=el('#sharedTrail')
  tiles.clear();stops.replaceChildren()
  nav.hidden=!comparing||!frames.length
  if(nav.hidden)return
  const sorted=frames.slice().sort((a,b)=>a.date.localeCompare(b.date)||Number(a.id)-Number(b.id))
  const multiYear=sorted[0].date.slice(0,4)!==sorted.at(-1).date.slice(0,4)
  for(const [index,m] of sorted.entries()){
   const n=m.node,tile=document.createElement('button')
   tile.type='button';tile.title=n.title;tile.setAttribute('aria-label',n.title+' · '+m.count+' 人同桌')
   tile.innerHTML='<i aria-hidden="true"></i><span><time></time><b></b></span>'
   tile.firstChild.textContent=String(index+1).padStart(2,'0')
   tile.querySelector('time').textContent=m.date.slice(multiYear?0:5).replaceAll('-','.')+' · '+m.count+' 人'
   tile.querySelector('b').textContent=m.shop
   tile.onclick=()=>{
    if(inspected===n&&lens.hidden)spotlight(n)
    else choose(n)
    tile.focus({preventScroll:true})
   }
   tiles.set(n,tile);stops.append(tile)
   if(n.image)fillStopPhoto(n)
  }
  stops.scrollLeft=0;updateArrows()
 }
 function fillStopPhoto(n){
  const tile=tiles.get(n)
  if(tile){const img=n.image.cloneNode();img.alt='';tile.firstChild.replaceWith(img)}
 }
 const idsOf=()=>[...picks].map(p=>Number(p.key.slice(7)))
 function graphSelection(){
  return {pick:active.key,ids:comparing?idsOf():null,exact:comparing&&el('#exact').checked}
 }
 function syncSelection(){
  foldPhoto();el('#route').hidden=comparing;totals(people.length,meals.length)
  frames=comparing?(comparison?.shared||[]).map(n=>n.rows[0]):meals
  if(inline)fillTrail()
  el('#toolsPair').hidden=!comparing||picks.size<2
  el('#postPair').hidden=!options.post||!frames.length||!options.sameBook?.(frames)
  el('#keepPair').hidden=!options.keep||!options.canSave?.(idsOf())
  el('#namePair').hidden=true
  el('#savedLabel').textContent=''
  if(options.remember)options.remember(graphSelection())
  if(inline)options.onGroup?.(comparing,picks.size,comparison?.shared.length||0,spinning)
 }
 el('#postPair').onclick=()=>options.post(frames.map(m=>m.id))
 el('#keepPair').onclick=()=>{
  el('#namePair').hidden=false
  el('#groupName').value=''
  el('#groupName').focus()
 }
 el('#namePair').onsubmit=e=>{
  e.preventDefault()
  const name=el('#groupName').value.trim()
  if(!name)return el('#groupName').focus()
  if(!options.keep(name,idsOf())){el('#savedLabel').textContent='无法收藏，请换个名称或检查浏览器存储';return}
  el('#namePair').hidden=true
  el('#savedLabel').textContent='已收藏到本机，记账时可直接选用'
  presetButtons()
 }
 function presetButtons(){
  const tray=el('#presets')
  tray.replaceChildren()
  for(const group of options.groups?.()||[]){
   const members=group.ids.map(id=>all.get('person:'+id))
   if(!members.every(Boolean))continue
   const b=document.createElement('button')
   b.textContent=group.name;b.title=members.map(n=>n.label).join('、')
   b.onclick=()=>{picks.clear();members.forEach(n=>picks.add(n));drawGroup()}
   tray.append(b)
  }
  tray.hidden=!tray.childElementCount
 }
 const quiet=matchMedia('(prefers-reduced-motion:reduce)').matches
 presetButtons()
 let via=0
 function choose(n){
  if(inline&&!comparing){
   if(n!==active)pick(n,false)
   else spotlight(n)
   options.highlight(n)
   return
  }
  if(!comparing)return pick(n)
  if(n.type==='person'){
   if(picks.has(n))picks.delete(n)
   else picks.add(n)
   return drawGroup()
  }
  if(!comparison?.lit.has(n))return
  inspected=inspected===n?null:n
  spotlight(inspected)
  if(inline)markStop()
  if(inline&&inspected)options.highlight(inspected,true)
  groupDetails()
 }
 function groupDetails(){
  const rows=comparison?.shared||[]
  const title=el('.eyebrow'),pic=el('#photo')
  title.textContent=comparison?comparison.members.map(p=>p.label).join('、'):'多人高亮'
  title.style.color=colors.person
  el('h2').textContent=inspected?.label||(comparison?(picks.size>1?'一起吃了 ':'参加了 ')+rows.length+' 顿饭':'勾选饭搭子')
  el('#sub').textContent=inspected?inspected.rows[0].people.map(p=>p.label).join('、'):
   !comparison?'勾选姓名或点击图上的人，可自由组合。':
   rows.length?new Set(rows.map(n=>n.rows[0].shop)).size+' 家饭店 · '+(el('#exact').checked?'仅所选人员参加':'所选人员都在场'):
   el('#exact').checked?'没有仅这几人参加的聚餐，可取消「仅这几人」。':'当前范围内没有共同聚餐，可取消部分勾选。'
  if(!inspected&&rows.length&&picks.size>1&&!el('#exact').checked){
   const only=rows.filter(n=>n.rows[0].count===picks.size).length
   if(only)el('#sub').textContent+='，其中 '+only+' 顿只有你们 '+picks.size+' 人。'
  }
  pic.hidden=!inspected?.image
  if(!pic.hidden)pic.src=inspected.image.src
  el('#visit').hidden=!inspected
  el('#kin').hidden=el('#tags').hidden=true
  el('#rows').hidden=el('#items').hidden=!rows.length
  el('#rows').textContent=picks.size>1?'共同聚餐':'聚餐记录'
  el('#items').replaceChildren(...rows.map(n=>{
   const item=button(n,n.label,n.rows[0].count+' 人同桌')
   if(n===inspected)item.setAttribute('aria-current','true')
   return item
  }))
  el('aside').scrollTop=0
 }
 function drawGroup(){
  inspected=null
  for(const [person,field] of fields)field.checked=picks.has(person)
  const chosen=people.filter(p=>picks.has(p))
  comparison=sharedView(chosen,list,el('#exact').checked)
  el('#groupCount').textContent='已选 '+chosen.length+' 人'+(comparison?' · '+(chosen.length>1?'共同 ':'')+comparison.shared.length+' 顿':'')
  el('#groupClear').disabled=!picks.size
  el('#groupAll').disabled=picks.size===people.length
  el('#trail').hidden=true
  el('footer p').hidden=false
  el('footer p').textContent=comparison?'金色高亮共同饭局　·　点击聚餐看照片':'点击人物选择或取消　·　也可使用上方名单'
  el('#back').disabled=false
  const anchor=chosen[0]||active
  const visible=comparison?.visible||[...new Set([anchor,...people,...list])].slice(0,44)
  const set=new Set(visible)
  const edges=links.filter(([a,b])=>set.has(a)&&set.has(b))
  el('.relation').textContent=comparison?'':edges.length+' 条关系'
  scene.focus(anchor,visible,edges,comparison?[]:[anchor],comparison)
  groupDetails();syncSelection()
  loadThumbs(visible)
 }
 function compare(on){
  comparing=on
  el('#compare').setAttribute('aria-pressed',String(on))
  el('#compare').textContent=on?'退出多选':'多人高亮'
  el('#route').hidden=on;el('#groupBar').hidden=!on
  if(inline)el('canvas').setAttribute('aria-label',on?'多人高亮，点击人物选择或取消，点击高亮饭局查看照片':'饭搭关系图，拖动旋转，点击饭局联动相册')
  el('#search').value='';el('#matches').hidden=true
  el('#search').placeholder=on?'搜索饭搭子':'搜人、饭店或日期'
  if(on){
   picks.clear();el('#exact').checked=false
   play(false);drawGroup()
  }else{
   inspected=comparison=null
   el('#tags').hidden=false
   el('footer p').textContent='拖动旋转　·　滚轮缩放　·　点击节点查看跳转关系'
   pick(active,false,via)
  }
 }
 for(const person of people){
  const label=document.createElement('label'),field=document.createElement('input')
  field.type='checkbox'
  field.onchange=()=>{
   if(field.checked)picks.add(person)
   else picks.delete(person)
   drawGroup()
  }
  fields.set(person,field)
  label.append(field,person.label)
  el('#roster').append(label)
 }
 el('#groupAll').onclick=()=>{people.forEach(p=>picks.add(p));drawGroup()}
 el('#groupClear').onclick=()=>{picks.clear();el('#exact').checked=false;drawGroup()}
 el('#exact').onchange=drawGroup
 el('#compare').onclick=()=>compare(!comparing)
 function rewind(index){
  const {node,choice}=history[index]
  history.length=index
  pick(node,false,choice)
 }
 function pathsUI(path,options){
  const steps=el('#steps'),trail=el('#trail'),switcher=el('#switch')
  steps.replaceChildren();trail.replaceChildren()
  const start=history.at(-1)?.node
  function label(n,current,action,compact=false){
   const item=document.createElement(current?'b':'button')
   if(!compact)item.innerHTML=icon(n.type)
   const text=document.createElement('span')
   text.textContent=n.label
   item.append(text);item.title=n.title
   if(!compact)item.style.color=n.color
   if(!current)item.onclick=action
   else item.setAttribute('aria-current','step')
   return item
  }
  const chain=path.length?path:[start,active]
  for(const [i,n] of chain.entries()){
   if(i){
    const verb=document.createElement(path.length?'em':'span')
    verb.textContent=path.length?relation(chain[i-1]):'当前范围内无关联'
    steps.append(verb)
   }
   steps.append(label(n,n===active,()=>i===0?rewind(history.length-1):pick(n)))
  }
  if(!start)steps.append('点饭搭子或聚餐，查看关联')
  switcher.hidden=options.length<2
  if(!switcher.hidden){
   switcher.textContent='换一顿 '+(via+1)+'/'+options.length
   switcher.onclick=()=>pick(active,false,(via+1)%options.length)
  }
  el('footer p').hidden=!!start;trail.hidden=!start
  if(start){
   trail.append('足迹')
   history.forEach(({node},i)=>{trail.append(label(node,false,()=>rewind(i),true),'›')})
   trail.append(label(active,true,null,true))
   trail.scrollLeft=trail.scrollWidth
  }
  steps.scrollLeft=steps.scrollWidth
 }
 function pick(n,save=true,choice=0){
  if(save&&active===n)return spotlight(n)
  if(active&&save)history.push({node:active,choice:via})
  active=n;syncSelection();el("#tags").hidden=false
  const {path,options}=connect(history.at(-1)?.node,n)
  via=options.length?choice%options.length:0
  if(options.length)path[1]=options[via]
  pathsUI(path,options)
  // Keep all records searchable while limiting the number of live trajectories.
  const visible=new Set([n,...path.slice(-44)])
  const add=m=>{for(const p of [m.node,...m.people])if(visible.size<44)visible.add(p)}
  for(const m of n.rows)add(m)
  for(const m of meals)add(m)
  const drawLinks=links.filter(([a,b])=>visible.has(a)&&visible.has(b))
  el('.relation').textContent=(visible.size<list.length?'显示 '+visible.size+' / '+list.length+' 个节点 · ':'')+drawLinks.length+' 条关系'
  scene??=spaceScene(el('canvas'),[...visible],drawLinks,choose)
  scene.spin(spinning);scene.focus(n,[...visible],drawLinks,path.slice(-44));side()
  if(n.type==='meal')spotlight(n)
  el('aside').scrollTop=0
  if(!inline&&!matchMedia('(prefers-reduced-motion:reduce)').matches)el('aside').animate([{opacity:.55,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:280})
  loadThumbs([n,...visible])
 }
 const seen=new Set(),queue=[]
 let running=0
 function loadThumbs(group){
  for(const node of group)if(node.type==='meal'&&node.rows[0].photo&&!seen.has(node)){
   seen.add(node);queue.push(node)
  }
  while(host.open&&running<3&&queue.length){
   const node=queue.shift()
   running++
   Promise.resolve().then(()=>node.rows[0].photo()).then(async src=>{
    if(!src||!host.open)return
    const tmp=src instanceof Blob?URL.createObjectURL(src):src
    const image=new Image()
    try{
     image.src=tmp;await image.decode()
     if(!host.open)return
     const scale=Math.min(1,680/Math.max(image.naturalWidth,image.naturalHeight))
     const c=document.createElement('canvas')
     c.width=Math.max(1,Math.round(image.naturalWidth*scale));c.height=Math.max(1,Math.round(image.naturalHeight*scale))
     c.getContext('2d').drawImage(image,0,0,c.width,c.height)
     const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.89))
     if(!blob||!host.open)return
     const thumb=new Image();thumb.src=URL.createObjectURL(blob);urls.push(thumb.src)
     await thumb.decode()
     if(!host.open)return
     node.image=thumb;scene.redraw();
     if(inline)fillStopPhoto(node)
     if((comparing?inspected:active)===node){el('#photo').src=thumb.src;el('#photo').hidden=false}
     for(const row of el('#items').children)if(row.mealNode===node&&row.firstChild.tagName==='SPAN'){
      const pic=thumb.cloneNode();pic.alt='';row.firstChild.replaceWith(pic)
     }
    }finally{if(src instanceof Blob)URL.revokeObjectURL(tmp)}
   }).catch(()=>{}).finally(()=>{running--;loadThumbs([])})
  }
 }
 function play(value){
  if(value)foldPhoto()
  spinning=value;scene.spin(value)
  if(inline)options.onGroup?.(comparing,picks.size,comparison?.shared.length||0,spinning)
  el('#spin').setAttribute('aria-pressed',String(value))
  el('#spin').innerHTML=value?icon('pause')+'暂停旋转':icon('play')+'自动旋转'
 }
 function search(){
  const value=el('#search').value.trim().toLowerCase()
  const choices=(comparing?people:list).filter(n=>(n.title+' '+n.label).toLowerCase().includes(value))
  const box=el('#matches')
  box.hidden=false
  box.replaceChildren(...choices.map(n=>button(n,n.label,comparing?(picks.has(n)?'已勾选 · 点击取消':'点击勾选'):types[n.type])))
  if(!choices.length)box.textContent='没有找到相关记录'
 }
 el('#search').onfocus=el('#search').oninput=search
 ui.addEventListener('focusin',e=>{if(!e.target.closest('.find'))el('#matches').hidden=true})
 ui.addEventListener('pointerdown',e=>{if(!e.target.closest('.find'))el('#matches').hidden=true})
 el('#search').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing)el('#matches button')?.click()
  if(e.key==='ArrowDown'){e.preventDefault();el('#matches button')?.focus()}
 }
 el('#back').onclick=()=>{if(comparing)compare(false);else if(history.length)rewind(history.length-1)}
 el('#reset').onclick=()=>{play(false);if(comparing)return drawGroup();history.length=0;pick(home,false)}
 el('#spin').onclick=()=>{play(!spinning)}
 el('#plus').onclick=()=>scene.scale(1.2)
 el('#minus').onclick=()=>scene.scale(1/1.2)
 el('#visit').onclick=()=>{host.close();visit((inspected||active).rows[0].id)}
 const exit=el('#exit')
 if(options.landing){
  const title=options.landing==='editor'?'去记账':'看日记'
  exit.classList.add('start')
  exit.title=title;exit.setAttribute('aria-label',title)
  exit.innerHTML=title+icon('right')
 }
 exit.onclick=()=>{
  if(options.onEntry)host.addEventListener('close',options.onEntry,{once:true})
  host.close()
 }
 host.onkeydown=e=>{
  e.stopPropagation()
  if(e.key==='Escape'&&!el('#matches').hidden){e.preventDefault();el('#matches').hidden=true;el('canvas').focus();return}
  if(ui.activeElement?.tagName==='INPUT'&&ui.activeElement.type!=='checkbox')return
  if(stops.contains(ui.activeElement)&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
   e.preventDefault()
   const neighbor=e.key==='ArrowLeft'?ui.activeElement.previousElementSibling:ui.activeElement.nextElementSibling
   neighbor?.focus()
   return
  }
  if(!lens.hidden&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
   e.preventDefault();turnShot(e.key==='ArrowLeft'?-1:1);return
  }
  if(e.key==='Escape'&&!lens.hidden){e.preventDefault();foldPhoto();return}
  if(e.key==='Escape'&&comparing){e.preventDefault();compare(false);return}
  const delta={ArrowLeft:[-.22,0],ArrowRight:[.22,0],ArrowUp:[0,.18],ArrowDown:[0,-.18]}[e.key]
  if(delta){scene.turn(...delta);e.preventDefault()}
 }
 host.onclick=e=>e.stopPropagation()
 if(inline){
  el('main').classList.add('preview')
  host.style.height=root.style.height='auto'
  const cv=el('canvas');cv.dataset.inline='true'
  cv.setAttribute('aria-label','饭搭关系图，拖动旋转，点击饭局联动相册')
  pick(home)
  const observer=new IntersectionObserver(entries=>scene.sleep(!entries[0].isIntersecting))
  const resizer=new ResizeObserver(updateArrows)
  resizer.observe(stops)
  observer.observe(host)
  return {rotate(){foldPhoto();play(!spinning);return spinning},
   reset(){play(false);if(comparing)compare(false);pick(home,false);options.highlight(home)},
   toggleGroup(){compare(!comparing);if(comparing)el('#roster input')?.focus({preventScroll:true})},
   selection(){return comparing?graphSelection():null},
   open(){options.expand(graphSelection())},
   stop(){foldPhoto();resizer.disconnect();photoObserver.disconnect();host.open=false;observer.disconnect();scene.stop();for(const u of urls)URL.revokeObjectURL(u);host.remove()}}
 }
 const old=document.documentElement.style.overflow
 document.documentElement.style.overflow='hidden'
 host.onclose=()=>{
  foldPhoto();photoObserver.disconnect();document.documentElement.style.overflow=old;scene?.stop()
  for(const u of urls)URL.revokeObjectURL(u)
  host.remove()
 }
 host.showModal();el('#exit').focus({preventScroll:true});el('#matches').hidden=true
 const initial=options.initial
 pick(all.get(initial?.pick)||home)
 if(Array.isArray(initial?.ids)&&initial.ids.every(id=>all.has('person:'+id))){
  compare(true);picks.clear();initial.ids.forEach(id=>picks.add(all.get('person:'+id)))
  el('#exact').checked=!!initial.exact;drawGroup()
 }
 if(!quiet)el('main').animate([{opacity:.18,transform:'perspective(1300px) rotateY(-11deg) scale(.89)'},{opacity:1,transform:'none'}],{duration:540,easing:'cubic-bezier(.22,1,.36,1)'})
}
