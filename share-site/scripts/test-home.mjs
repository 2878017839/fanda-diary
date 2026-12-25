import assert from 'node:assert/strict'
import vm from 'node:vm'
import worker from '../dist/server/index.js'
const get=async path=>(await worker.fetch(new Request('https://example.test/'+path),{})).text()
const guest=await get('guest.js')
const editor=await get('editor.js')
new vm.Script(guest)
new vm.Script(editor)
const source=guest.slice(guest.lastIndexOf('(async function pairedBrowser'),-1)
const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
const valid={auth:'a'.repeat(64),key}
async function visit(device,hash='',search='',unavailable=false){
 let result,reads=0
 const indexedDB={
  async databases(){
   if(unavailable)throw Error('storage unavailable')
   return device?[{name:'fanda-desktop-202612-v1'}]:[]
  },
  open(){
   const req={result:{transaction(store,mode){
    assert.equal(mode,'readonly');assert.equal(store,'books')
    return {objectStore:()=>({get(id){
     reads++;assert.equal(id,'personal-device-v1')
     const r={result:device};queueMicrotask(()=>r.onsuccess());return r
    }})}
   },close(){}}}
   queueMicrotask(()=>req.onsuccess());return req
  }
 }
 const location={hash,search,replace:r=>{result=r}}
 const [paired,open]=vm.runInNewContext('['+source.slice(1)+']',{location,indexedDB,CryptoKey:key.constructor,URLSearchParams})
 await open(paired,p=>{result=p?'preview':'guest'})
 if(hash)assert.equal(reads,0)
 return result
}
assert.equal(await visit(valid),'/edit')
assert.equal(await visit(null),'guest')
assert.equal(await visit({auth:valid.auth}),'guest')
assert.equal(await visit(valid,'','',true),'guest')
assert.equal(await visit(valid,'#legacy'),'guest')
assert.equal(await visit(valid,'','?view=team'),'preview')
const guard=editor.slice(editor.indexOf(' if(!personal.paired()){\n  const linking'),editor.lastIndexOf(" book=check((await read('books','main'))??fresh())"))
assert.ok(guard.includes('location.replace'))
async function direct(paired,hash='',search='',opener=null){
 let path='/edit'
 const location={hash,search,replace:p=>{path=p}}
 await vm.runInNewContext('(async()=>{'+guard+'})()', {location,window:{opener},personal:{paired:()=>paired},read:()=>null,URLSearchParams})
 return path
}
assert.equal(await direct(true),'/edit')
assert.equal(await direct(false),'/?view=team')
assert.equal(await direct(false,'','?local=1'),'/?view=team')
assert.equal(await direct(false,'#connect','',{}),'/edit')
console.log('PASS paired browser, guest, missing key, blocked storage, explicit preview, legacy share, direct edit guard, device handoff')
