import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import worker from '../dist/server/index.js'
const hash=t=>createHash('sha256').update(t).digest('hex')
const token=randomBytes(32).toString('hex')
const SYNC_HASH=hash(hash('fanda-private-access-v1:'+token))
const rows=new Map()
let uploads=0,offline=false
const env={SYNC_HASH,BUCKET:{
 async get(k){
  if(!rows.has(k))return null
  const {data,etag}=rows.get(k)
  return {body:new Response(data).body,etag}
 },
 async put(k,data,{onlyIf}){
  if(onlyIf.etagMatches&&rows.get(k)?.etag!==onlyIf.etagMatches)return null
  if(onlyIf.etagDoesNotMatch==='*'&&rows.has(k))return null
  const etag=hash(Buffer.from(data))
  rows.set(k,{etag,data});if(k.includes('img-'))uploads++
  return {etag}
 }
}}
const base='https://example.test'
const fetch=async(url,init={})=>{
 if(offline)throw TypeError('offline')
 const headers=new Headers(init.headers)
 headers.set('Origin','null')
 if(init.body)headers.set('Content-Length',String(init.body.byteLength))
 const res=await worker.fetch(new Request(url,{...init,headers}),env)
 if(url.includes('/api/personal/'))assert.equal(res.headers.get('Access-Control-Allow-Origin'),'null')
 return res
}
assert.equal((await fetch(base+'/api/personal/index')).status,403)
assert.equal((await fetch(base+'/api/personal/index',{method:'POST',headers:{'x-sync':'1'.repeat(64)}})).status,403)
assert.equal((await fetch(base+'/api/personal/index',{method:'OPTIONS'})).status,204)
const src=readFileSync(new URL('../worker/editor.js',import.meta.url),'utf8')
const logic=src.slice(src.indexOf('const personal=(()=>'),src.indexOf('async function start(){\n db=await openDB()'))
assert.ok(logic.includes('function pull('))
const fixture={rev:1,meals:[{shop:'示例饭店',total:1800,pics:['p-r'],memory:{photos:['p-a']}}]}
const files=new Map([['p-r',new Blob(['receipt'],{type:'image/png'})],['p-a',new Blob(['photo'],{type:'image/jpeg'})]])
const device=new Function('fetch','desktopFlag','token','publisherHash','files','book',`
 const location={protocol:desktopFlag?'file:':'https:',search:''},sharing={endpoint:'https://example.test',publisherHash}
 const elements={},$=id=>elements[id]??={toggleAttribute(){},value:''}
 const db={transaction(){const tx={objectStore:()=>({put:v=>meta=v})};queueMicrotask(()=>tx.oncomplete());return tx}}
 let meta,dirty=false,busy=false,pendingImages=0,draft={},paused=new Map(),changes=new Map(),together=false,scope='all',selectedMeal,albumKey,lastPage,mode,offset
 const document={querySelector:()=>null},mediaTypes=['image/png','image/jpeg']
 const setText=(id,text)=>$(id).textContent=text,copy=structuredClone,check=b=>b
 const pics=b=>b.meals.flatMap(m=>[...m.pics,...m.memory.photos]),memoryOf=m=>m.memory
 const read=async(s,k)=>s==='photos'?files.get(k):k==='main'?book:meta
 const readPhoto=async k=>files.get(k),validateImage=async blob=>{if(!blob.size)throw Error('empty')}
 const firstJournal=()=>null,resetForm=()=>{},render=()=>{}
 const store=async(next,imgs,state)=>{next.rev=book.rev+1;book=next;meta={...state,rev:book.rev};for(const [k,v] of imgs)files.set(k,v)}
 ${logic.replace('return {start,prepare,changed,paired:', 'return {derive,use,sync,start,prepare,changed,paired:')}
 return {async init(){await personal.use(await personal.derive(token))},sync:personal.sync,book:()=>book,state:()=>$('#cloudState').textContent,files}
`)
const local=device(fetch,true,token,hash(token),files,fixture)
const web=device(fetch,false,token,hash(token),new Map(),{rev:0,meals:[]})
await local.init();await web.init();await web.sync()
assert.equal(rows.size,0)
await local.sync();assert.equal(uploads,2,local.state())
assert.equal(rows.size,3)
assert.ok([...rows.values()].every(o=>!Buffer.from(o.data).includes('示例饭店')&&!Buffer.from(o.data).includes('receipt')))
await web.sync();assert.deepEqual(web.book().meals,fixture.meals,web.state())
assert.equal(await web.files.get('p-a').text(),'photo')
assert.equal(await web.files.get('p-r').text(),'receipt')
fixture.meals[0].total=3600;fixture.rev++;offline=true
await local.sync();assert.ok(local.state().includes('网络'))
offline=false;await local.sync();await web.sync()
assert.equal(web.book().meals[0].total,3600);assert.equal(uploads,2)
web.book().rev++;web.book().meals[0].total=1900;await web.sync();await local.sync()
assert.equal(local.book().meals[0].total,1900)
for(const d of [web,local])d.book().rev++
web.book().meals[0].total=3456
local.book().meals[0].total=4567
await local.sync();await web.sync();assert.ok(web.state().includes('暂停覆盖'),web.state())
assert.equal(web.book().meals[0].total,3456)
assert.equal(local.book().meals[0].total,4567)
assert.equal((await fetch(base+'/api/personal/index',{method:'POST',body:new Uint8Array(30),headers:{'x-sync':hash('fanda-private-access-v1:'+token),'x-base':'stale'}})).status,409)
const merge=new Function('copy','pics','nextId','memoryOf','check',logic.slice(logic.indexOf('function addWebMeals'),logic.indexOf('async function fromBrowser'))+';return addWebMeals')(
 structuredClone,b=>b.meals.flatMap(m=>[...m.pics,...m.memory.photos]),list=>1+Math.max(...list.map(p=>p.id)),m=>m.memory,b=>b)
const first={people:[{id:0,name:'本人'},{id:1,space:'work',name:'甲'}],journals:[{key:'work'}],meals:[{id:1,space:'work',date:'2026-01-01',shop:'甲店',ids:[0,1],total:200,fixed:{},paid:{},pics:['p-r'],memory:{text:'',photos:['p-a']}}]}
const webCopy=structuredClone(first)
webCopy.people[1].id=2
webCopy.meals[0].ids=[0,2]
webCopy.meals[0].memory.photos=[]
webCopy.meals[0].pics=[]
webCopy.meals.push({...webCopy.meals[0],id:2,shop:'乙店',pics:['p-b'],fixed:{2:50}})
const combined=merge(first,webCopy)
assert.equal(combined.meals.length,2)
assert.deepEqual(combined.meals[0].memory.photos,['p-a'])
assert.deepEqual(combined.meals[1].fixed,{1:50})
assert.deepEqual(combined.meals[1].pics,['p-b'])
assert.deepEqual(merge(combined,webCopy),combined)
const account=randomBytes(16).toString('hex'),proof=hash('dummy')
env.OWNER_LOGIN=JSON.stringify({account:hash(account),proof:hash(proof),box:'test-box'})
env.OWNER_LOGIN=JSON.stringify({...JSON.parse(env.OWNER_LOGIN),deviceAccount:account})
assert.equal((await fetch(base+'/api/personal/identity')).status,403)
assert.equal((await fetch(base+'/api/personal/identity',{headers:{'x-sync':proof}})).status,403)
assert.equal(await (await fetch(base+'/api/personal/identity',{headers:{'x-sync':hash('fanda-private-access-v1:'+token)}})).text(),account)
const login=(a,p)=>fetch(base+'/api/personal/login',{method:'POST',body:Buffer.from(JSON.stringify({account:a,proof:p}))})
assert.equal((await login('a'.repeat(32),proof)).status,403)
assert.equal((await login(account,hash('wrong'))).status,403)
assert.equal(await (await login(account,proof)).text(),'test-box')
for(let n=1;n<=5;n++)assert.equal((await login(account,hash('wrong'))).status,n===5?429:403)
assert.equal((await login(account,proof)).status,429)
env.TEAM_LOGIN=JSON.stringify({proof:hash(proof),box:JSON.stringify({work:account})})
const team=p=>fetch(base+'/api/team',{method:'POST',headers:{'x-proof':p}})
assert.equal((await team(hash('wrong'))).status,403)
const ticket=await (await team(proof)).json()
assert.equal(ticket.work,account)
assert.equal(ticket.pass.length,64)
assert.equal((await fetch(base+'/api/open/'+account,{method:'POST',headers:{'x-proof':proof}})).status,401)
assert.equal((await fetch(base+'/api/open/'+account,{method:'POST',headers:{'x-team':ticket.pass,'x-proof':proof}})).status,403)
assert.equal((await fetch(base+'/api/personal/index',{headers:{'x-sync':proof}})).status,403)
assert.equal((await fetch(base+'/api/publish/' + account,{method:'POST',headers:{'x-publish':proof}})).status,403)
assert.equal((await fetch(base+'/api/stop/' + account,{method:'POST',headers:{'x-publish':proof}})).status,403)
console.log('PASS read-only team entry, login throttling, first sync merge, owner isolation, encrypted photo and receipt, bidirectional revisions, offline retry, concurrent writes')
