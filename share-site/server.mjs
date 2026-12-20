// Optional standalone deployment. Run behind an HTTPS reverse proxy on the same host.
import { createServer } from 'node:http'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import worker from './worker/index.js'

const hash=process.env.PUBLISH_HASH
if(!/^[a-f0-9]{64}$/.test(hash||''))throw Error('Set PUBLISH_HASH to the SHA-256 digest of the local publishing key')
const folder=resolve(process.env.DATA_DIR||'data')
mkdirSync(folder,{recursive:true,mode:0o700})
const db=new DatabaseSync(resolve(folder,'boards.sqlite'))
db.exec('CREATE TABLE IF NOT EXISTS snapshots (id TEXT PRIMARY KEY, proof TEXT NOT NULL, cipher BLOB NOT NULL)')
const get=db.prepare('SELECT proof,cipher FROM snapshots WHERE id=?')
const replace=db.prepare('INSERT OR REPLACE INTO snapshots(id,proof,cipher) VALUES (?,?,?)')
const remove=db.prepare('DELETE FROM snapshots WHERE id=?')
const bucket={
 get(id,options){
  const row=get.get(id)
  if(!row)return null
  const [check,indexSize]=row.proof.split(':')
  const range=options?.range
  return {customMetadata:{check,indexSize},etag:check,body:new Response(range?row.cipher.slice(range.offset,range.offset+range.length):row.cipher).body}
 },
 async put(id,bytes,{customMetadata}){replace.run(id,customMetadata.check+':'+(customMetadata.indexSize||0),new Uint8Array(await new Response(bytes).arrayBuffer()))},
 delete(id){remove.run(id)}
}
const server=createServer(async(req,res)=>{
 try{
  const len=Number(req.headers['content-length']||0)
  if(req.headers['transfer-encoding']||len>88*1024*1024){res.writeHead(413);res.end();return}
  const body=['GET','HEAD'].includes(req.method)?{}:{body:req,duplex:'half'}
  const request=new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers,...body})
  const resp=await worker.fetch(request,{PUBLISH_HASH:hash,BUCKET:bucket})
  res.writeHead(resp.status,Object.fromEntries(resp.headers))
  res.end(Buffer.from(await resp.arrayBuffer()))
 }catch{if(!res.headersSent)res.writeHead(500);res.end()}
})
server.requestTimeout=60000
server.listen(Number(process.env.PORT||8787),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))

