// Owner-only local tool. Deploy only share-site, never the parent folder.
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { randomBytes,createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname,join } from 'node:path'
const root=dirname(fileURLToPath(import.meta.url))
const file=join(root,'交付','饭搭账本.html'),secret=join(root,'交付','发布密钥.txt')
const before=readFileSync(file,'utf8')
if(!existsSync(secret)){
 if(!before.includes("const publisherHash='' // FANDA_SHARE_HASH"))throw Error('请找回原发布密钥，避免失去原站点管理权限。')
 writeFileSync(secret,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'})
}
const token=readFileSync(secret,'utf8').trim()
if(!/^[a-f0-9]{64}$/.test(token))throw Error('密钥文件格式有误。')
const hash=createHash('sha256').update(token).digest('hex')
console.log('PUBLISH_HASH='+hash)
if(process.argv[2]){
 const url=new URL(process.argv[2])
 if(url.protocol!=='https:'||url.href!==url.origin+'/'||!/^[a-z0-9.-]+(:[0-9]+)?$/.test(url.host))throw Error('请输入独立站点 HTTPS 根地址。')
 if(!before.includes("const endpoint='' // FANDA_SHARE_ORIGIN"))throw Error('原站点已绑定，请先核实原链接与密钥。')
 const after=before.replace("connect-src 'none'","connect-src "+url.origin)
 .replace("const endpoint='' // FANDA_SHARE_ORIGIN","const endpoint='"+url.origin+"' // FANDA_SHARE_ORIGIN")
 .replace("const publisherHash='' // FANDA_SHARE_HASH","const publisherHash='"+hash+"' // FANDA_SHARE_HASH")
 if(!after.includes("connect-src "+url.origin+";")||!after.includes("const publisherHash='"+hash+"'"))throw Error('无法定位分享配置。')
 writeFileSync(file+'.tmp',after,{flag:'wx'})
 renameSync(file+'.tmp',file)
 console.log('已绑定 '+url.origin+'。请重新打开原账本，首次发布选择交付目录的发布密钥.txt。')
}

