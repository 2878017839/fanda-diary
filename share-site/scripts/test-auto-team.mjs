// Synthetic records only. Drive the editor save path against the built worker in memory.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import worker from '../dist/server/index.js'
const hash=x=>createHash('sha256').update(x).digest('hex')
const token='a'.repeat(64),auth=hash('fanda-private-access-v1:'+token)
const work='1'.repeat(32),code='TEST'.repeat(5),secret=work+'.'+code,proof=hash('access.'+secret)
const teamProof=hash('test-pin')
const blobs=new Map(),board='diary/'+work
const env={SYNC_HASH:hash(auth),TEAM_LOGIN:JSON.stringify({proof:hash(teamProof),box:JSON.stringify({work,code})}),BUCKET:{
 async get(k,o={}){
  const v=blobs.get(k)
  if(!v||o.onlyIf&&v.etag!==o.onlyIf.etagMatches)return null
  const r=o.range
  return {...v,body:new Response(r?v.data.slice(r.offset,r.offset+r.length):v.data).body}
 },
 async put(k,body,o={}){
  const data=Buffer.from(await new Response(body).arrayBuffer())
  if(o.onlyIf?.etagMatches&&blobs.get(k)?.etag!==o.onlyIf.etagMatches)return null
  if(o.onlyIf?.etagDoesNotMatch==='*'&&blobs.has(k))return null
  const v={data,etag:hash(data),customMetadata:o.customMetadata}
  blobs.set(k,v);return v
 }
}}
await env.BUCKET.put(board,'old',{customMetadata:{check:hash(proof)}})
const base='https://example.test'
let failTeam=false,posted=0,race=null
async function fetch(url,init={}){
 const headers=new Headers(init.headers)
 headers.set('origin','null')
 if(init.body)headers.set('content-length',String(init.body.size||init.body.byteLength))
 if(url.endsWith('/personal/team')&&init.method==='POST'){
  if(failTeam)throw TypeError('offline')
  if(race){const f=race;race=null;await f()}
 }
 const r=await worker.fetch(new Request(url.replace(/^https:\/\/[^/]+/,base),{...init,headers}),env)
 if(url.endsWith('/personal/team')&&init.method==='POST'&&r.status===204)posted++
 return r
}
const url=base+'/api/personal/team'
assert.equal((await fetch(url)).status,403)
assert.equal((await fetch(url,{headers:{'x-sync':teamProof}})).status,403)
const cors=await fetch(url,{method:'OPTIONS'})
assert.equal(cors.headers.get('access-control-allow-origin'),'null')
assert.match(cors.headers.get('access-control-allow-headers'),/x-team-base/)
const editor=process.argv[2]?readFileSync(process.argv[2],'utf8').split('<script>')[1].split('</script>')[0]:readFileSync(new URL('../worker/editor.js',import.meta.url),'utf8')
const src=editor.replaceAll('\r\n','\n')
const cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))
const sharing=cut('const sharing=(()=>','async function act(button)').replaceAll('96d40755672e0ed20ce5582719e9fc33fcba571735c6ed81a0ff01350557a2ac',hash('verify.'+secret)).replace(/const endpoint=.*/,"const endpoint='https://example.test'").replace(/const publisherHash=.*/,"const publisherHash='"+hash(token)+"'")
const personal=cut('const personal=(()=>','async function start(){\n db=await openDB()').replace('return {start,prepare,changed,paired:', 'return {derive,use,sync,start,prepare,changed,paired:')
const state=new Map(),images=new Map(),elements={}
const start=new Function('fetch','token','state','images','elements',`
 const location={protocol:'file:',search:''},scope='all',spaces={work:{name:'同事',theme:'work'}}
 const $=id=>elements[id]??={value:'',toggleAttribute(){}},setText=(id,v)=>$(id).textContent=v
 const copy=structuredClone,check=b=>b,banner=()=>{},mountJournals=()=>{},notify=()=>{}
 const read=async(s,k)=>copy((s==='books'?state:images).get(k)),readPhoto=async k=>images.get(k)
 const db={transaction(){
  const tx={objectStore(s){
   const map=s==='books'?state:images
   return {get(k){const req={result:copy(map.get(k))};queueMicrotask(()=>req.onsuccess());return req},put(v,k){map.set(k,copy(v))},delete(k){map.delete(k)}}
  }}
  queueMicrotask(()=>queueMicrotask(()=>tx.oncomplete()));return tx
 }}
 let book=copy(state.get('main')),busy=false
 const member=id=>book.people.find(p=>p.id===id),displayName=p=>p.name
 const memoryOf=m=>m.memory,coverKey=m=>m.photos.includes(m.cover)?m.cover:m.photos[0],mediaTypes=['image/jpeg']
 const pics=b=>b.meals.flatMap(m=>[...m.memory.photos,...m.pics])
 const allocate=(total,ids,fixed)=>({shares:ids.map((id,i)=>({id,fee:fixed[id]??total/ids.length}))})
 const createImageBitmap=async()=>({width:1,height:1,close(){}})
 const document={createElement:()=>({toDataURL:()=>'thumb',getContext:()=>({fillRect(){},drawImage(){}})})}
 const setTimeout=()=>0,clearTimeout=()=>{}
 ${cut('async function store(next','function fileURL(blob)')}
 ${sharing}
 ${personal}
 return {init:async()=>personal.use(await personal.derive(token)),save:async(f,extra)=>{const b=copy(book);f(b);await store(b,extra)},sync:personal.sync}
`)
state.set('main',{rev:1,journals:[spaces()],people:[{id:0,name:'本人'},{id:1,name:'同事',space:'work'}],meals:[]})
function spaces(){return {name:'同事',key:'work',theme:'work'}}
const boot=async()=>{const app=start(fetch,token,state,images,elements);await app.init();return app}
let app=await boot()
const row={id:1,space:'work',date:'2026-12-21',shop:'示例店',total:600,ids:[0,1],fixed:{},paid:{},note:'私人备注',pics:[],memory:{text:'个人小记',photos:[]}}
const blob=k=>new Blob([k],{type:'image/jpeg'})
const team=async()=>{
 const row=blobs.get(board),n=Number(row.customMetadata.indexSize)
 const key=await crypto.subtle.importKey('raw',Buffer.from(hash('data.'+secret),'hex'),'AES-GCM',false,['decrypt'])
 const unpack=async b=>Buffer.from(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12)},key,b.subarray(12)))
 const result=JSON.parse(await unpack(row.data.subarray(0,n)))
 const files=[]
 for(const ref of result.meals.flatMap(m=>[...(m.originals||[]),...(m.bills||[])])){
  const raw=await unpack(row.data.subarray(n+ref.offset,n+ref.offset+ref.length));assert.equal(hash(raw),ref.sha);files.push(raw.toString())
 }
 return {meals:result.meals,files}
}
await app.save(b=>b.meals.push(structuredClone(row)))
await app.sync()
assert.equal(posted,1,elements['#syncNote']?.textContent||elements['#cloudState'].textContent)
assert.equal((await team()).meals[0].total,600)
const initial=blobs.get(board).etag
await app.save(b=>{b.meals[0].pics=['receipt'];b.meals[0].note='改备注';b.meals.push({...row,id:2,space:'love',shop:'私人店'},{...row,id:3,ids:[0],shop:'个人餐'})},new Map([['receipt',blob('receipt')]]))
await app.sync();assert.equal(posted,2)
assert.deepEqual((await team()).files,['receipt'])
const names=['one','two','three','four','five']
await app.save(b=>{b.meals[0].memory={text:'私人',photos:names,cover:'two'}},new Map(names.map(k=>[k,blob(k)])))
await app.save(b=>b.meals[0].fixed={0:190,1:410})
failTeam=true;await app.sync();assert.equal(posted,2)
app=await boot();failTeam=false;await app.sync()
assert.equal(posted,3,elements['#syncNote'].textContent)
let snap=await team()
assert.deepEqual(snap.files,[...names,'receipt'])
assert.equal(snap.meals.length,1)
assert.equal(snap.meals[0].cover,1)
assert.deepEqual(snap.meals[0].shares.map(x=>x[1]),[190,410])
assert.ok(!/私人|receipt|note|story|pics|paid/.test(JSON.stringify(snap.meals)))
await app.sync();assert.equal(posted,3)
const pass=(await (await fetch(base+'/api/team',{method:'POST',headers:{'x-proof':teamProof}})).json()).pass
const poll=version=>fetch(base+'/api/open/'+work,{method:'POST',headers:{'x-proof':proof,'x-team':pass,'x-team-version':version}})
assert.equal((await poll(initial)).status,205)
assert.equal((await poll(blobs.get(board).etag)).status,204)
await app.save(b=>b.meals[0].memory.cover='one')
race=async()=>{await app.save(b=>b.meals[0].memory.cover='four')}
await app.sync();await app.sync();assert.equal((await team()).meals[0].cover,3)
await app.save(b=>b.meals.shift());await app.sync();assert.equal((await team()).meals.length,0)
await app.save(b=>b.meals.push(row))
race=async()=>blobs.delete(board)
await app.sync();await app.sync();assert.ok(!blobs.has(board))
console.log('PASS auto-save, no-photo meal, encrypted originals, splits, cover changes, private fields, offline reload, poll, concurrent saves, empty board and stop')
