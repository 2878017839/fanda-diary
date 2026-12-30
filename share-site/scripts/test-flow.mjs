import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
import worker from '../dist/server/index.js'
const get=async path=>(await worker.fetch(new Request('https://example.test'+path),{})).text()
for(const [page,script] of [['/edit','editor'],['/','guest']]){
 const html=await get(page)
 const file=html.match(/src="(\/(?:editor|guest)-[a-f0-9]{16}\.js)"/)?.[1]
 assert.ok(file?.startsWith('/'+script+'-'))
 const code=await get(file)
 assert.equal(code,await get('/'+script+'.js'))
 assert.match(code,/function syncTimeline/)
}
const source=await readFile(new URL('../worker/editor.js',import.meta.url),'utf8')
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)))
const {matching}=vm.runInNewContext(part('function matching(records','function filterCount(){')+';({matching})')
// Exercise the actual replay cues with a deterministic clock, including cancellation during exit.
{
 let pending,exits=0,cancelled=0,finales=0,advanced=0
 const lens={hidden:false,animate(){exits++;return {cancel(){cancelled++}}}}
 const scene={framePhoto(n){scene.current=n}}
 const runner=vm.runInNewContext(
  "let frames=[{},{}],frameIndex=0,clock=0,completedFlag=false,playingNode={},shotNode=playingNode,quiet=false;"+
  part(" const timing={arrive:"," function photoRoll(m){")+
  part(" function pauseFilm(){"," function showFrame(index){")+
  "({retract,pauseFilm,finish(){frameIndex=1;retract()},complete(){return completed}})",
  {lens,scene,icon:()=>'',el:()=>({}),tick(){advanced++},finishFilm(){finales++},
   foldPhoto(){lens.hidden=true},setTimeout(fn,ms){pending={fn,ms};return 1},clearTimeout(){pending=null}})
 runner.retract()
 assert.equal(exits,1)
 assert.equal(scene.current,null)
 assert.equal(advanced,0)
 assert.ok(pending.ms>0)
 runner.pauseFilm()
 assert.equal(pending,null)
 assert.equal(cancelled,1)
 assert.ok(scene.current)
 runner.retract();pending.fn()
 assert.equal(advanced,1)
 assert.equal(lens.hidden,true)
 lens.hidden=false
 runner.finish()
 assert.equal(finales,0)
 pending.fn()
 assert.ok(runner.complete())
 assert.equal(finales,1)
 console.log('PASS replay folds, interrupted exit, advance and final receipt order')
}
const visit=(id,shop,date,...ids)=>({id,shop,date,members:ids.map(id=>({id})),count:ids.length})
const dates=['2026-02-05','2026-02-06','2026-02-07']
const history=[visit(1,'甲',dates[0],1,2),visit(2,'甲',dates[1],1,2,3),visit(3,'甲',dates[1],1,2),visit(4,'乙',dates[2],1,2,4)]
const filter=q=>Array.from(matching(history,{ids:[],shops:[],...q}),m=>m.id)
assert.deepEqual(filter({}),[1,2,3,4])
assert.deepEqual(filter({ids:[1,2],from:dates[1],to:dates[1],shops:['甲']}),[2,3])
assert.deepEqual(filter({ids:[1,2],from:dates[1],only:true}),[3])
assert.deepEqual(filter({ids:[1,3],shops:['甲','乙']}),[2])
assert.deepEqual(filter({ids:[4],shops:['甲']}),[])
assert.deepEqual(filter({from:dates[2],to:dates[1]}),[])
assert.match(source,/function renderOrbit\(/)
assert.doesNotMatch(source,/function enterDiary\(/)
assert.match(source,/\$\('#memories'\).onclick=[\s\S]*?showOrbit\(diaryRows\(\),orbitLabel\(\),true,selection\)/)
assert.match(source,/if\(!open&&changes.size\)/)
assert.match(part('function graphMeal','function diaryRows'),/filter\(k=>k&&!m.pics.includes\(k\)\)/)
assert.doesNotMatch(part('function graphMeal','function diaryRows'),/\.note|\.paid|\.total/)
// The inline roster and both replay buttons share the graph selection, independent of the entry form.
{
 const controls={},played=[],messages=[]
 let enabled=false
 const pick=vm.runInNewContext(part('function graphSelection(){','function syncTimeline(){')+';graphSelection',
  {active:{key:'p1'},comparing:true,idsOf:()=>[1,2,3],el:()=>({checked:true})})
 const mapView={toggleGroup(){enabled=!enabled},selection:()=>enabled?pick():null}
 vm.runInNewContext(part("$('#pickGroup').onclick","function showOrbit(rows,label,autoPlay"),{
  $:key=>key==='#mealOrbit'?null:(controls[key]??={}),busy:false,mapView,
  diaryRows:()=>[1],orbitLabel:()=>'本月',showOrbit:(...args)=>played.push(args),
  notify:msg=>messages.push(msg)
 })
 controls['#pickGroup'].onclick()
 controls['#watch'].onclick()
 assert.deepEqual(JSON.parse(JSON.stringify(played[0])),[[1],'本月',true,{pick:'p1',ids:[1,2,3],exact:true}])
 Object.assign(controls['#watch'],{disabled:true,title:'暂无共同饭局'})
 controls['#memories'].onclick()
 assert.equal(played.length,1)
 assert.deepEqual(messages,['暂无共同饭局'])
 controls['#pickGroup'].onclick()
 controls['#watch'].onclick()
 assert.equal(played[1][3],null)
}
const guest=await get('/guest.js')
const viewer=await get('/')
for(const id of ['journey','orbStage','pickGroup','watch','toggleSheet','sheetFold','recall']){
 assert.ok(viewer.includes('id="'+id+'"'),id)
}
assert.doesNotMatch(viewer,/id="(?:save|resetEntry|cloudRun|backupFile|personal-device-v1)"/)
assert.match(viewer,/id="sheetFold" inert/)
assert.match(viewer,/#orbitMeta #watch\{/)
assert.match(viewer,/#right .summary.hasOrbit\{/)
assert.doesNotMatch(guest,/launchOrbit\.click\(|showGraph\(true\)\s*$/m)
assert.match(guest,/options:\{mount:stage,highlight,onGroup/)
assert.match(guest,/showGraph\(true,mapView\?\.selection\(\)\)/)
assert.match(guest,/landing:'viewer'/)
assert.doesNotMatch(guest,/landing='editor'/)
console.log('PASS inline graph, participant and shop selection, date bounds, exact groups, separate visits and receipt exclusion')
const {billFields,issueStats}=vm.runInNewContext(
 part('function billFields','function readScreen')+part('function issueStats','const recall=')+';({billFields,issueStats})',
 {cents:s=>Math.round(Number(s)*100),today:()=>'2026-12-30',validDay:d=>!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().startsWith(d),memoryOf:m=>m.memory})
const fields=billFields('商户名称　小面馆\n合计 ¥128.50\n2026-12-23',['小面馆'])
assert.equal(fields.shop,'小面馆')
assert.equal(fields.amount,'128.50')
assert.equal(fields.date,'2026-12-23')
for(const bad of ['2026-02-30','2027-01-28','2026-02-31','订单号 41123456']){
 const result=billFields(bad,[])
 assert.equal(result.date,'');assert.equal(result.amount,'')
}
const meals=[[0,1],[0,2],[0,1,2]].map((ids,i)=>({shop:i===0?'甲':'乙',ids,pics:['private'],note:'private',memory:{photos:[i]}}))
const facts=issueStats(meals)
assert.equal(facts.photos,3)
assert.equal(facts.togetherCount,1)
assert.equal(facts.summary,'3 顿饭 · 2 家店 · 3 位饭搭子')
assert.ok(facts.line.includes('2 次乙'))
assert.ok(!JSON.stringify(facts).includes('private'))
assert.match(part('function turnIssue','async function drawIssue'),/m.space===key&&m.date.startsWith/)
assert.doesNotMatch(part('async function drawIssue','recall.onkeydown'),/\.note\b|\.paid\b|\.total\b|\.fixed\b|\.pics\b/)
console.log('PASS receipt suggestions, valid dates, monthly attendance, board scope and poster privacy')
