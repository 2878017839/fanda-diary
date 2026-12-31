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
 assert.match(code,/function syncSelection/)
 assert.match(code,/<th class="billCell" scope="col">付款凭证/)
 assert.match(code,/function observeBills/)
 assert.match(html,/\.billArt img/)
}
const source=await readFile(new URL('../worker/editor.js',import.meta.url),'utf8')
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)))
for(const path of ['/','/edit']){
 const html=await get(path)
 assert.doesNotMatch(html,/id="(?:watch|memories|lock|revisit)"/)
 assert.ok(html.indexOf('id="pickGroup"')>html.indexOf('id="issueButton"')&&html.indexOf('id="pickGroup"')<html.indexOf('id="orbStage"'))
 assert.match(html,/aria-label="关闭月刊"/)
 assert.match(html,/id="sheetFold" inert/)
 const js=await get(path==='/'?'/guest.js':'/editor.js')
 assert.doesNotMatch(js,/播放回忆|开始回放|时光回放|#memories|#watch/)
 assert.match(js,/options:\{mount:stage,highlight,onGroup/)
}
assert.doesNotMatch(await get('/'),/id="(?:save|resetEntry|cloudRun|backupFile|quickLine)"/)
assert.match(source,/if\(!open&&changes.size\)/)
assert.match(part('function graphMeal','function diaryRows'),/filter\(k=>k&&!m.pics.includes\(k\)\)/)
assert.doesNotMatch(part('function graphMeal','function diaryRows'),/\.note|\.paid|\.total/)
const row=(id,space,ids,pics)=>({m:{id,space,ids,pics,shop:'测试店',date:'2026-12-30',total:8800},shares:new Map([[0,4400],[1,4400]])})
const board={rows:[row(1,'work',[0,1],['a','b']),row(2,'work',[1],['c']),row(3,'love',[0,1],['d']),row(4,'work',[0,1],[])],columns:[{id:0,name:'甲'},{id:1,name:'乙'}]}
const draw=together=>vm.runInNewContext(part('function iconButton','function paintLedger')+';sheetHTML()',{
 report:board,together,scope:'work',locked:()=>true,esc:s=>s,icon:s=>s,cash:n=>String(n/100),dateText:s=>s,mode:'month'
})
const sheet=draw(false)
assert.ok(sheet.includes('<th>总额</th><th class="billCell" scope="col">付款凭证</th><th class="who"'))
assert.equal(sheet.match(/class="billTag"/g).length,3)
assert.equal(sheet.match(/class="billEmpty"/g).length,1)
assert.equal(draw(true).match(/class="billTag"/g).length,1)
assert.match(sheet,/查看付款凭证，共 2 张/)
console.log('PASS receipts after amount, multiple receipts, empty state, colleague scope')
const parse=vm.runInNewContext(part('function parseQuick','function applyQuick')+';parseQuick',{cents:v=>Number(v)*100,validDay:d=>!isNaN(Date.parse(d))&&new Date(d).toISOString().startsWith(d)})
const quick=s=>parse(s,[{name:'本人',id:0},{name:'小陈',id:1},{name:'小马',id:2}],'2026-12-30')
assert.deepEqual([...quick('昨天 冒菜 121 全员').ids],[0,1,2])
assert.equal(quick('昨天 冒菜 121 全员').date,'2026-12-29')
assert.deepEqual([...quick('小 面馆 35.50 小马 小马').ids],[0,2])
assert.equal(quick('面馆 35').ids,null)
assert.throws(()=>quick('2026-02-30 面 12'))
assert.throws(()=>quick('冒菜 121 陌生人'))
console.log('PASS quick entry, manual selection, poster close and removal of playback')
const {billFields,issueStats}=vm.runInNewContext(
 part('function billFields','async function readScreen')+part('function issueStats','const recall=')+';({billFields,issueStats})',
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
