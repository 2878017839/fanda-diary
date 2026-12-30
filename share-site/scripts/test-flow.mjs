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
const entry=part('function enterDiary(){','async function openWebBook()').split('// This entry')[0]
const ctx={location:{hash:'',search:''},URLSearchParams,dirty:false,busy:false,together:false,draft:{},changes:new Map(),
 document:{querySelector:()=>null},$:()=>({hasAttribute:()=>false,textContent:'本月'}),
 scope:'work',spaces:{work:{name:'同事'}},report:{rows:[]},book:{meals:[]},inScope:m=>m.space==='work'}
const opened=[]
ctx.showOrbit=(...args)=>opened.push(args)
const enter=vm.runInNewContext(entry+';enterDiary',ctx)
enter()
assert.equal(opened.length,0)
ctx.book.meals=[{id:1,space:'work'},{id:2,space:'friends'}]
enter()
assert.equal(opened.length,1)
assert.equal(opened[0][0].length,1)
assert.equal(opened[0][0][0].m.id,1)
assert.equal(opened[0][3],true)
ctx.report.rows=[{m:{id:3,space:'work'}}]
enter()
assert.equal(opened[1][0][0].m.id,3)
ctx.dirty=true;enter()
ctx.dirty=false;ctx.location.hash='#connect';enter()
assert.equal(opened.length,2)
const guest=await get('/guest.js')
assert.match(guest,/if\(!refresh&&!stream.hidden&&rows.length\)launchOrbit.click\(\)/)
assert.match(guest,/landing:'viewer'/)
assert.doesNotMatch(guest,/landing='editor'/)
console.log('PASS graph first on entry, date fallback within board, empty diary, drafts, pairing and viewer refresh')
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
