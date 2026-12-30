import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFile} from 'node:fs/promises'
import worker from '../dist/server/index.js'

const source=await readFile(new URL('../worker/graph.js',import.meta.url),'utf8')
const piece=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b))
const functions=piece('function model(records)','const {all,links}=model')+piece('function arrange','function spaceScene')
const {model,arrange,rotate,swivel,relationships,sharedView,arrangeGroup,portraitSlots}=vm.runInNewContext(functions+';({model,arrange,rotate,swivel,relationships,sharedView,arrangeGroup,portraitSlots})',{colors:{},paths:{},Path2D:class{}})
const member=id=>({id,name:'同名'})
const records=[{id:1,date:'2026-04-11',shop:'甲',members:[member(1),member(2)]},
 {id:2,date:'2026-04-11',shop:'甲',members:[member(1)]},{id:3,date:'2026-04-12',shop:'乙',members:[]}]
const {all,links}=model(records)
assert.equal(all.size,5)
assert.equal(links.length,3)
assert.ok(links.every(([a,b])=>a.type==='person'&&b.type==='meal'&&b.rows[0].people.includes(a)))
assert.equal(records[0].node.label,'04.11：甲')
assert.equal(records[1].node.label,'04.11：甲 · 2')
const visits=[{id:1,date:'2025-04-11',shop:'甲',members:[member(3),member(4)]},
 {id:2,date:'2026-04-11',shop:'甲',members:[member(3),member(4)]},
 {id:3,date:'2026-04-11',shop:'乙',members:[member(5)]},
 {id:4,date:'2026-04-12',shop:'甲',members:[member(6)]}]
const multi=model(visits)
assert.equal(visits[0].node.label,'2025.04.11：甲')
assert.equal(visits[1].node.label,'2026.04.11：甲')
assert.equal(visits[2].node.label,'2026.04.11：乙')
const positions=portraitSlots([...multi.all.values()],visits[1].node)
assert.equal(positions.size,multi.all.size)
assert.deepEqual([...positions.get(visits[1].node)],[.5,.5])
assert.notDeepEqual(positions.get(visits[0].node),positions.get(visits[1].node))
for(const p of visits[1].people)assert.ok(Math.abs(positions.get(p)[0]-.5)>.32)
for(const [x,y] of positions.values())assert.ok(x>0&&x<1&&y>0&&y<1)
const related=relationships(multi.links)
const p3=multi.all.get('person:3'),p4=multi.all.get('person:4'),p5=multi.all.get('person:5')
const pair=sharedView([p3,p4],[...multi.all.values()])
assert.equal(pair.shared.length,2)
assert.deepEqual(Array.from(pair.shared,n=>n.key),['meal:1','meal:2'])
assert.equal(sharedView([],[]),null)
assert.equal(sharedView([p3,p5],[...multi.all.values()]).shared.length,0)
assert.equal(sharedView([undefined],[]),null)
assert.equal(multi.links.filter(([a,b])=>pair.lit.has(a)&&pair.lit.has(b)).length,4)
assert.equal(arrangeGroup(pair).size,multi.all.size)
const many=model(Array.from({length:51},(_,i)=>({id:i,shop:'同一家',date:'2026-01-01',members:[member(1),member(2),member(3)]})))
const large=sharedView([many.all.get('person:2'),many.all.get('person:1')],[...many.all.values()])
assert.equal(large.shared.length,51)
assert.equal(large.lit.size,53)
assert.ok(large.shared.every(n=>large.visible.includes(n)))
assert.ok([...arrangeGroup(large).values()].every(v=>v.every(Number.isFinite)))
const group=model([[1,2,3,4],[1,2,3],[1,3,4],[2,3,4],[1,2],[1,2,3,4,5]].map((ids,id)=>({
 id,date:'2026-05-01',shop:'同店',members:ids.map(member),count:ids.length
})))
const anyone=(ids,only=false)=>sharedView(ids.map(id=>group.all.get('person:'+id)),[...group.all.values()],only)
const hits=(ids,only)=>Array.from(anyone(ids,only).shared,n=>n.rows[0].id)
assert.deepEqual(hits([1,2,3]),[0,1,5])
assert.deepEqual(hits([3,2,1,3]),[0,1,5])
assert.deepEqual(hits([2,3,4]),[0,3,5])
assert.deepEqual(hits([1,2,3],true),[1])
assert.deepEqual(hits([1,2,3,4]),[0,5])
assert.deepEqual(hits([1,2,3,4],true),[0])
assert.deepEqual(hits([1,2,3,4,5]),[5])
assert.deepEqual(hits([1,5],true),[])
assert.deepEqual(hits([5]),[5])
for(const ids of [[1],[1,2],[1,2,3],[2,3,4],[1,2,3,4],[1,2,3,4,5]]){
 const result=anyone(ids)
 const coords=arrangeGroup(result)
 assert.equal(coords.size,result.visible.length)
 assert.equal(new Set([...coords.values()].map(v=>v.join(','))).size,coords.size)
 assert.equal(group.links.filter(([a,b])=>result.lit.has(a)&&result.lit.has(b)).length,ids.length*result.shared.length)
}
console.log('PASS custom one to five people, all-present vs exact group, duplicate names, no overlap, and 51 shared meals')
const init=vm.runInNewContext(piece('function arrange',' ui.innerHTML=')+';spaceScene',{
 matchMedia:()=>({matches:true}),ResizeObserver:class{observe(){}disconnect(){}},
 devicePixelRatio:1,performance,requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}
})
const scene=init({clientWidth:800,clientHeight:500,getContext:()=>({setTransform(){}})},[],[],()=>{})
const four=anyone([1,2,3,4]),anchor=four.members[0]
scene.focus(anchor,[...group.all.values()],group.links,[anchor])
scene.focus(anchor,four.visible,group.links,[],four)
scene.focus(anchor,[...group.all.values()],group.links,[anchor])
scene.stop()
assert.equal(related(multi.all.get('person:3'),multi.all.get('person:4')).options.length,2)
assert.equal(related(visits[0].node,visits[3].node).path.length,0)
assert.equal(related(visits[0].node,visits[1].node).path[1].type,'person')
assert.equal(all.get('person:2').rows.length,1)
assert.notEqual(records[0].node.label,records[1].node.label)
const connect=relationships(links)
const start=all.get('person:1'),other=all.get('person:2')
const route=connect(start,other).path
const layout=arrange([...all.values()],links,other,route)
assert.ok(layout.get(start)[0]<layout.get(route[1])[0]&&layout.get(route[1])[0]<0)
assert.equal(connect(start,other).path[1],records[0].node)
assert.equal(connect(other,records[1].node).path.length,4)
assert.equal(sharedView([other,start],[...all.values()]).shared.length,1)
assert.equal(connect(start,records[0].node).path.length,2)
assert.equal(connect(start,records[2].node).path.length,0)
assert.equal(connect(undefined,start).path[0],start)
assert.equal(connect(start,start).path.length,1)
for(const a of all.values())for(const b of all.values()){
 const {path}=connect(a,b)
 for(let i=1;i<path.length;i++)assert.ok(links.some(edge=>edge.includes(path[i-1])&&edge.includes(path[i])))
}
console.log('PASS real paths, alternate shared meals, indirect and disconnected jumps')
for(const focus of all.values()){
 const positions=arrange([...all.values()],links,focus)
 assert.equal(positions.size,all.size)
 assert.equal(Math.hypot(...positions.get(focus)),0)
 for(const v of positions.values()){
  const rotated=rotate(v,1.2,.93)
  assert.ok(Math.abs(Math.hypot(...rotated)-Math.hypot(...v))<1e-6)
  for(const t of [0,.25,.5,.75,1]){
   const a=swivel(v,rotated,t)
   assert.ok(a.every(Number.isFinite))
   if(t===0||t===1)assert.ok(a.every((x,i)=>Math.abs(x-(t?rotated:v)[i])<1e-8))
  }
 }
}
for(const path of ['editor.js','guest.js']){
 const js=await (await worker.fetch(new Request('https://example.test/'+path),{})).text()
 new vm.Script(js)
 assert.ok(js.includes('function orbitGraph(')&&js.includes('launchOrbit.onclick'))
 assert.ok(js.includes('function spotlight(')&&js.includes('聚餐照大图'))
 const startAdapter=js.indexOf(path==='guest.js'?'function guestMeal(m)':'launchOrbit.onclick')
 assert.ok(startAdapter>0&&js.indexOf('  visit(id){',startAdapter)>startAdapter)
 const adapter=js.slice(startAdapter,js.indexOf('  visit(id){',startAdapter))
 assert.doesNotMatch(adapter,/\.note\b|\.paid\b|\.fixed\b/)
 if(path==='editor.js')assert.match(adapter,/!m.pics.includes\(key\)/)
 else {
  assert.doesNotMatch(adapter,/readPhoto|\.pics\b|book\.meals/)
  const adapt=vm.runInNewContext(adapter.slice(0,adapter.indexOf('function scopeLabel'))+';guestMeal',{people:['甲','乙','丙']})
  const meal=adapt({id:1,shop:'甲店',date:'2026-12-30',count:2,images:['first','cover'],cover:1,shares:[['丙',1200],['甲',1100]]})
  assert.deepEqual(Array.from(meal.members,p=>p.id),[2,0])
  assert.equal(meal.photo(),'cover')
  assert.equal(meal.gallery[1](),'first')
 }
}
console.log('PASS repeated visits, same-day instances, identity separation, anonymous meals, 3D projection, transition endpoints and both data adapters')
