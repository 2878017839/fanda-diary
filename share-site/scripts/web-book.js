// This entry only seeds an empty browser from the owner's existing published board.
// The access link itself is supplied by the owner, never bundled with the site.
async function openWebBook(){
 const match=/^#([a-f0-9]{32})-([A-Z2-9]{20})$/.exec(location.hash)
 if(!match)return
 mode='all'
 if(book.rev||book.meals.length)return
 const [,id,code]=match, secret=id+'.'+code
 const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('')
 if(hex(await digest('verify.'+secret))!==WORK_LINK_CHECK)return
 setText('#webState','正在载入已分享的同事聚餐…')
 const proof=hex(await digest('access.'+secret))
 async function fetchBoard(part){
  const headers={'x-proof':proof}
  if(part)headers['x-photo']=part
  const res=await fetch('/api/open/'+id,{method:'POST',headers,credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(part?60000:12000)})
  if(!res.ok)throw Error('无法读取分享')
  return new Uint8Array(await res.arrayBuffer())
 }
 const key=await crypto.subtle.importKey('raw',await digest('data.'+secret),'AES-GCM',false,['decrypt'])
 const unseal=bytes=>crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.subarray(12))
 const bytes=await fetchBoard()
 const source=JSON.parse(new TextDecoder().decode(await unseal(bytes)))
 if(!Array.isArray(source.meals)||!source.meals.length||!source.title.includes('同事'))throw Error('未找到同事记录')
 const b=fresh(), images=new Map(), people=new Map([[OWNER,0]])
 function identify(name){
  if(!people.has(name)){
   const id=b.people.length
   people.set(name,id)
   b.people.push({id,name,space:'work'})
  }
  return people.get(name)
 }
 for(const name of source.order||[])identify(name)
 for(const m of source.meals){
  if(!Array.isArray(m.shares)||m.shares.length!==m.count)throw Error('缺少分摊明细')
  const ids=m.shares.map(([name])=>identify(name))
  const split=allocate(m.total,ids)
  if(split.error)throw Error(split.error)
  const fixed=split.shares.every((s,i)=>s.fee===m.shares[i][1])?{}:Object.fromEntries(m.shares.map(([,fee],i)=>[ids[i],fee]))
  const memory={text:m.story||'',photos:[]}
  for(const ref of m.originals||[]){
   const sealed=await fetchBoard((bytes.length+ref.offset)+':'+ref.length)
   const raw=await unseal(sealed)
   if(sealed.length!==ref.length||hex(await crypto.subtle.digest('SHA-256',raw))!==ref.sha)throw Error('照片校验失败')
   const blob=new Blob([raw],{type:ref.type})
   await validateImage(blob)
   const photo='p-'+crypto.randomUUID()
   images.set(photo,blob)
   memory.photos.push(photo)
  }
  if(memory.photos[m.cover])memory.cover=memory.photos[m.cover]
  b.meals.push({id:b.meals.length+1,space:'work',date:m.date,shop:m.shop,total:m.total,ids,fixed,paid:{},note:'',pics:[],memory})
 }
 b.meals.sort((a,b)=>b.date.localeCompare(a.date))
 b.fromWorkShare=true
 await store(check(b),images)
 scope='work'
}
