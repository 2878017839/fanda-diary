import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFile} from 'node:fs/promises'
import worker from '../dist/server/index.js'

const source=await readFile(new URL('../worker/graph.js',import.meta.url),'utf8')
const piece=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b))
const functions=piece('function model(records)','const {all,links}=model')+piece('function arrange','function spaceScene')
const {model,arrange,rotate,swivel,relationships,sharedView,arrangePair}=vm.runInNewContext(functions+';({model,arrange,rotate,swivel,relationships,sharedView,arrangePair})',{colors:{},paths:{},Path2D:class{}})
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
const related=relationships(multi.links)
const p3=multi.all.get('person:3'),p4=multi.all.get('person:4'),p5=multi.all.get('person:5')
const pair=sharedView(p3,p4,related,[...multi.all.values()])
assert.equal(pair.shared.length,2)
assert.deepEqual(Array.from(pair.shared,n=>n.key),['meal:1','meal:2'])
assert.equal(sharedView(p3,p3,related,[]),null)
assert.equal(sharedView(p3,p5,related,[...multi.all.values()]).shared.length,0)
assert.equal(sharedView(p3,undefined,related,[]),null)
assert.equal(multi.links.filter(([a,b])=>pair.lit.has(a)&&pair.lit.has(b)).length,4)
assert.equal(arrangePair(pair).size,multi.all.size)
const many=model(Array.from({length:51},(_,i)=>({id:i,shop:'同一家',date:'2026-01-01',members:[member(1),member(2),member(3)]})))
const large=sharedView(many.all.get('person:2'),many.all.get('person:1'),relationships(many.links),[...many.all.values()])
assert.equal(large.shared.length,51)
assert.equal(large.lit.size,53)
assert.ok(large.shared.every(n=>large.visible.includes(n)))
assert.ok([...arrangePair(large).values()].every(v=>v.every(Number.isFinite)))
console.log('PASS pair intersection, duplicate names, no overlap, both selected edges and 51 matched meals')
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
assert.equal(sharedView(other,start,connect,[...all.values()]).shared.length,1)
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
 const adapter=js.slice(js.indexOf('launchOrbit.onclick'),js.indexOf('launchOrbit.onclick')+800)
 assert.doesNotMatch(adapter,/\.note\b|\.paid\b|\.fixed\b/)
 if(path==='editor.js')assert.match(adapter,/!m.pics.includes\(key\)/)
 else assert.doesNotMatch(adapter,/readPhoto|\.pics\b|book\.meals/)
}
console.log('PASS repeated visits, same-day instances, identity separation, anonymous meals, 3D projection, transition endpoints and both data adapters')
