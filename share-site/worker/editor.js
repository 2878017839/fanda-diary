
'use strict';

function period(day,mode,offset=0){
 const d=new Date(day+'T12:00:00Z')
 const iso=()=>d.toISOString().slice(0,10)
 if(mode==='week') d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7+7*offset)
 else d.setUTCMonth(d.getUTCMonth()+offset,1)
 const from=iso()
 if(mode==='week') d.setUTCDate(d.getUTCDate()+6)
 else d.setUTCMonth(d.getUTCMonth()+1,0)
 return [from,iso()]
}
function cents(value){
 const s=String(value).trim()
 if(!/^\d{1,7}(\.\d{0,2})?$/.test(s))return NaN
 return Math.round(Number(s)*100)
}



const cash=n=>(n/100).toFixed(2)
const sum=(rows,key)=>rows.reduce((v,r)=>v+r[key],0)
function split(total,ids){
 // Allocate leftover cents in selection order.
 return ids.map((id,i)=>({id,fee:Math.floor(total/ids.length)+(i<total%ids.length?1:0)}))
}
// A saved override is an amount in cents for this meal only. Old meals have
// no overrides. Split only the remaining cents in original selection order.
function allocate(total,ids,fixed={}){
 if(!ids.length)return {error:'请至少勾选一位参与人'}
 if(!Number.isSafeInteger(total)||total<=0)return {error:'请输入大于零的金额，最多两位小数'}
 if(total<ids.length)return {error:'金额太小，无法按人数分摊'}
 if(!fixed||typeof fixed!=='object'||Array.isArray(fixed))return {error:'指定金额格式有误'}
 let rest=total
 for(const [key,fee] of Object.entries(fixed)){
  if(String(Number(key))!==key||!ids.includes(Number(key)))return {error:'本次参与人已变更'}
  if(!Number.isSafeInteger(fee)||fee<0)return {error:'金额不能为负，最多两位小数'}
  rest-=fee
 }
 if(rest<0)return {error:'超出本餐总额 ¥'+cash(-rest)+'，请调低指定金额'}
 const automatic=ids.filter(id=>fixed[id]===undefined)
 if(!automatic.length&&rest)return {error:'还有 ¥'+cash(rest)+' 未分配，请修改金额或恢复一人平摊'}
 const even=new Map(split(rest,automatic).map(s=>[s.id,s.fee]))
 const shares=ids.map(id=>({
  id,manual:!even.has(id),fee:even.has(id)?even.get(id):fixed[id]
 }))
 return {shares,rest,auto:automatic.length,remainder:automatic.length?rest%automatic.length:0,error:''}
}


const $=selector=>document.querySelector(selector)
const $$=selector=>Array.from(document.querySelectorAll(selector))
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const yuan=c=>'¥'+cash(c)
const dateText=d=>d.replace(/-/g,'.')
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const validDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const copy=o=>JSON.parse(JSON.stringify(o))
const priceFields=entries=>Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,cash(v)]))
const inCents=entries=>Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,cents(v)]))
const asList=s=>s.split(/[、，,;；\s]+/).map(v=>v.trim()).filter(Boolean)
const setText=(sel,v)=>{$(sel).textContent=v}
const icons={
 star:'<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3L7 14.2 2 9.3l6.9-1Z"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',
 more:'<g fill="currentColor" stroke="none"><circle cx="4.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19.5" cy="12" r="2"/></g>',
 top:'<path d="M4 4h16M6 14l6-6 6 6m-6-6v13"/>',
 home:'<path d="m2.5 11 8-7a2.2 2.2 0 0 1 3 0l8 7M5 9v10a2 2 0 0 0 2 2h3v-7h4v7h3a2 2 0 0 0 2-2V9"/>',
 flower:'<path d="M15.6 8.1c6.6-2.7 8.6 6.4 1.4 6.8 4.3 6.1-4.5 9.2-5 2.6-1.6 6.6-9.3 3.3-5.2-2.7-7-.3-5.1-9.6 1.6-6.7-1.1-7.4 8.3-7.4 7.2 0Z"/><circle cx="12" cy="12.3" r="1.9"/>',
 orbit:'<circle cx="12" cy="12" r="7.6"/><path d="M18.5 7.6c6-1.4 4.4 2.1-4.9 6.2S-1.8 18 4.9 12"/><circle cx="19" cy="4" r=".7"/>',
 book:'<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14"/>',
 cup:'<path d="M3 9h14v4a7 7 0 0 1-14 0ZM17 10h1a3 3 0 1 1 0 6h-1M7 6Q5 4 7 2m4 4q-2-2 0-4M2 21h18"/>',
 clink:'<path d="m4 5 5-1 2 8a3.5 3.5 0 0 1-7 1ZM2 21l7-1m-3 .5 1-4M20 5l-5-1-2 8a3.5 3.5 0 0 0 7 1Zm2 16-7-1m3 .5-1-4M4 10l6-1m4 0 6 1"/>',
 heart:'<path d="M12 21 3.5 12.4A5.6 5.6 0 0 1 12 5a5.6 5.6 0 0 1 8.5 7.4Z"/>',
 shuffle:'<path d="M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2c1.7 0 3.3-1.5 4.7-3.4m4.6-5.2C15.7 7.5 17 6 19 6h2m-3-3 3 3-3 3"/>',
 envelope:'<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3 7 8 6q1 1 2 0l8-6M3 18l6-6m6 0 6 6"/>',
 play:'<path d="m8 5 11 7-11 7Z" fill="currentColor"/>',
 camera:'<path d="M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 15h3"/>',
 bowl:'<path d="M3 12h18a9 8 0 0 1-18 0ZM9 21h6M8 9q-2-2 0-4M12 9q-2-2 0-4m3 4 6-6m-3 7 5-4"/>',
 pen:'<path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M17 3l4 4-10 10-5 1 1-5Z"/>',
 people:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2M16 3a4 4 0 0 1 0 8m2 4q4 1 4 6"/>',
 download:'<path d="M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5"/>',
 upload:'<path d="M4 15v5h16v-5M12 15V3M7 8l5-5 5 5"/>',
 picture:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-5 3 3 5-6 5 6"/>',
 prev:'<path d="m15 5-7 7 7 7"/>',next:'<path d="m9 5 7 7-7 7"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
 receipt:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2ZM9 8h6m-6 4h4"/>',
 eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7"/>'
}
const icon=name=>`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${icons[name]}</svg>`
$$('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
let timer
function notify(msg,publicMessage=false){
 if(together&&!publicMessage)return
 const t=$('#toast'),host=accounts.open?accounts:document.body
 host.append(t)
 t.textContent=msg;t.hidden=false;clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,2800)
}
function banner(msg){setText('#banner',msg);$('#banner').hidden=!msg}
function fail(e){
 console.error(e)
 const msg=e.name==='QuotaExceededError'?'浏览器空间不足，本次没有保存，请先备份。':e.message||'操作失败，请重试。'
 if(editor.open)setText('#snapError',msg);else if(modal.open||accounts.open||journalPanel.open)alert(msg);else banner(msg)
}
// Identity 0 is the same payer in every existing meal. No IDs or transactions change.
const OWNER='邵天祥'
// The payer is shared. Every other member belongs to exactly one journal.
// Stable keys tie a meal to its roster. Changing the title or ribbon never re-keys a meal.
const presets=[
 {key:'work',name:'同事',theme:'work'},
 {key:'friends',name:'朋友',theme:'friends'},
 {key:'love',name:'对象',theme:'love'}
]
const themes={
 home:{name:'小屋',icon:'home'},flower:{name:'花朵',icon:'flower'},orbit:{name:'星球',icon:'orbit'},
 work:{name:'咖啡',icon:'cup'},friends:{name:'绳结',icon:'clink'},love:{name:'爱心',icon:'heart'}
}
const overview={name:'全部日记',theme:'all',icon:'book'}
const normalizedName=name=>name.normalize('NFKC').replace(/\s+/gu,'').toLowerCase()
const nameSize=name=>Array.from(name).length
function invalidName(name){
 if(!name||!name.replace(/[\s\u200b-\u200f\ufeff]/gu,''))return '请输入板块名称。'
 if(nameSize(name)>12)return '板块名称最多 12 个字。'
 if(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name))return '名称中含有无法显示的字符，请换个名字。'
 if(normalizedName(name)===normalizedName(overview.name))return '「全部日记」是总览名称，请换一个。'
 return ''
}
function validateJournals(b,bad){
 // Legacy books acquire these defaults in memory, then on their next ordinary save.
 if(b.journals===undefined)b.journals=copy(presets)
 if(!Array.isArray(b.journals))bad()
 const keys=new Set(),names=new Set()
 for(const j of b.journals){
  if(!isMap(j)||typeof j.key!=='string'||keys.has(j.key))bad()
  if(!presets.some(p=>p.key===j.key)&&!/^j-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(j.key))bad()
  if(typeof j.name!=='string'||j.name!==j.name.trim()||invalidName(j.name)||names.has(normalizedName(j.name)))bad()
  if(typeof j.theme!=='string'||!Object.hasOwn(themes,j.theme)||(j.tucked!==undefined&&typeof j.tucked!=='boolean'))bad()
  keys.add(j.key);names.add(normalizedName(j.name))
 }
 if(!presets.every(j=>keys.has(j.key)))bad()
 return keys
}
const paused=new Map()
let scope='all',returnScope=null,spaces={all:overview},journals=[],journalSignature=''
const inScope=(m,key=scope)=>key==='all'||m.space===key
const shareScope=()=>scope==='all'?meal(selectedMeal)?.space||draft.space:scope
const badge=key=>icon(spaces[key].icon)+'<b>'+esc(spaces[key].name)+'</b>'
const optionsFor=key=>journals.map(k=>`<option value="${k}" ${k===key?'selected':''}>${esc(spaces[k].name)}</option>`).join('')
const firstJournal=()=>journals.find(k=>!spaces[k].tucked)||journals[0]
const presetLabel=k=>presets.some(p=>p.key===k&&p.name===spaces[k].name)
function mountJournals(){
 const signature=JSON.stringify(book.journals)
 if(journalSignature===signature)return
 journalSignature=signature
 spaces={all:overview}
 journals=book.journals.map(j=>{
  spaces[j.key]={...j,icon:themes[j.theme].icon}
  return j.key
 })
 $('#journalTabs').innerHTML=['all',...journals].map(k=>`<button data-act="journal" data-journal="${k}" data-tone="${spaces[k].theme}" aria-label="${esc(spaces[k].name)}" aria-pressed="false">${badge(k)}<span></span></button>`).join('')
 $('#draftSpace').innerHTML=optionsFor(draft?.space||firstJournal())
}
function fitJournals(){
 const nav=$('#journals'),more=$('#manageJournals span')
 if(!nav.clientWidth||together||!book)return
 const tabs=$$('#journalTabs button')
 // Reserve the overview and selected tab, then fit the others in their saved order.
 for(const el of tabs)el.hidden=!!spaces[el.dataset.journal].tucked&&el.dataset.journal!==scope
 nav.classList.add('measuring')
 nav.classList.remove('compact')
 more.hidden=!tabs.some(el=>el.hidden)
 if(nav.scrollWidth>nav.clientWidth)nav.classList.add('compact')
 if(nav.scrollWidth>nav.clientWidth)more.hidden=false
 const gap=parseFloat(getComputedStyle(nav).columnGap)
 let free=nav.clientWidth-$('#newJournal').offsetWidth-$('#manageJournals').offsetWidth-2-gap
 const widths=tabs.map(el=>el.getBoundingClientRect().width+gap)
 const keep=k=>k==='all'||k===scope
 tabs.forEach((el,i)=>{if(keep(el.dataset.journal))free-=widths[i]})
 let overflow=false
 tabs.forEach((el,i)=>{
  if(el.hidden||keep(el.dataset.journal))return
  if(widths[i]>free+.5)overflow=true
  if(overflow)el.hidden=true
  else free-=widths[i]
 })
 nav.classList.remove('measuring')
 $('#manageJournals').classList.toggle('has-draft',tabs.some(el=>el.hidden&&paused.has(el.dataset.journal)))
}
new ResizeObserver(fitJournals).observe($('#journals'))
function entryBook(){
 const k=draft.space,sel=$('#draftSpace')
 $('#entryBook').dataset.journal=k
 $('#entryBook').dataset.tone=spaces[k].theme
 $('#entryMark').innerHTML=icon(spaces[k].icon)
 sel.value=k
 sel.disabled=scope!=='all'||!!draft.id
 $('#entryBook').title=spaces[k].name+' · '+(draft.id?'要更换日记，请点表格中的饭店名':sel.disabled?'在上方切换日记':'选择记入哪本日记，各自保留本次未填完的内容')
}
function changeTone(host,panel,key){
 const before=host.dataset.tone
 if(before&&before!==key&&!reduced.matches&&panel.animate){
  const wash=document.createElement('div')
  panel.querySelector('.journal-wash')?.remove()
  wash.className='journal-wash'
  wash.style.backgroundImage=getComputedStyle(panel).backgroundImage
  panel.prepend(wash)
  const fade=wash.animate([{opacity:1},{opacity:0}],{duration:520,easing:'ease-in-out'})
  fade.oncancel=fade.onfinish=()=>wash.remove()
 }
 host.dataset.tone=key
}
function paintSpaces(){
 document.body.dataset.space=scope
 changeTone(document.body,$('.summary'),spaces[scope].theme)
 const counts=Object.fromEntries(Object.keys(spaces).map(key=>[key,0]))
 for(const m of book.meals)if(m.date>=range[0]&&m.date<=range[1]){counts[m.space]++;counts.all++}
 for(const el of $$('#journalTabs button')){
  const key=el.dataset.journal,waiting=paused.has(key)
  el.setAttribute('aria-pressed',key===scope)
  el.querySelector('span').textContent=counts[key]
  el.classList.toggle('has-draft',waiting)
  el.title=spaces[key].name+' · '+$('#range').textContent+' · '+counts[key]+' 顿'+(waiting?' · 有未保存的草稿':'')
 }
 fitJournals()
 $('#presenting').hidden=!together
 $('#presenting').dataset.journal=scope
 $('#presenting').dataset.tone=spaces[scope].theme
 $('#presenting').innerHTML=together?(scope==='love'&&presetLabel(scope)?icon('heart')+'我们的日记':badge(scope)):''
 entryBook()
}
// Keep new entries (including their local File objects) in this tab until saved or reset.
const inputs=['date','shop','amount','note','addName']
function changeEntry(key){
 if(key===draft.space)return
 if(dirty){
  notify('草稿已暂留在「'+spaces[draft.space].name+'」，切回可继续填写。刷新前请保存。')
  paused.set(draft.space,{draft,fields:inputs.map(k=>$('#'+k).value),photos:new Map(draftPhotos),snaps:new Map(draftSnaps)})
  draftPhotos.clear();draftSnaps.clear()
 }
 resetForm(null,key)
 const saved=paused.get(key)
 if(!saved)return
 paused.delete(key)
 draft=saved.draft
 saved.fields.forEach((v,i)=>$('#'+inputs[i]).value=v)
 saved.photos.forEach((v,k)=>draftPhotos.set(k,v))
 saved.snaps.forEach((v,k)=>draftSnaps.set(k,v))
 dirty=true;draftLabel();drawPhotos();renderDiners()
}
$('#draftSpace').onchange=e=>{
 if(busy||draft.id||scope!=='all'||!journals.includes(e.target.value)){entryBook();return}
 changeEntry(e.target.value);paintSpaces()
}
function switchJournal(key){
 if(scope===key||!Object.hasOwn(spaces,key)||!noChanges())return
 if(draft.id&&key!=='all'&&key!==draft.space)return cleanForm()
 const before=Object.keys(spaces).indexOf(scope)
 scope=key
 if(key!=='all')changeEntry(key)
 render()
 twist(Object.keys(spaces).indexOf(key)>before?1:-1)
}
const fresh=()=>({version:1,rev:0,journals:copy(presets),people:[{id:0,name:OWNER}],meals:[]})
const displayName=p=>p.id!==0&&p.name===OWNER?OWNER+'（同名）':p.name
let db,book,draft,dirty=false,mode='month',offset=0,range=[],report,changes=new Map(),busy=false
const member=id=>book.people.find(p=>p.id===id)
const meal=id=>book.meals.find(m=>m.id===id)
const locked=m=>Object.keys(m.paid).length>0
const memoryOf=m=>m?.memory||{text:'',photos:[]}
// The cover points to a memory photo, never an invoice or a transient sharing image.
const coverKey=memo=>memo.photos.includes(memo.cover)?memo.cover:memo.photos[0]
const coverIndex=memo=>Math.max(0,memo.photos.indexOf(memo.cover))
const pics=b=>b.meals.flatMap(m=>[...m.pics,...memoryOf(m).photos])
const nextId=list=>1+list.reduce((max,r)=>Math.max(max,r.id),0)
const validId=n=>Number.isSafeInteger(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER
const isMap=o=>o&&typeof o==='object'&&!Array.isArray(o)
function check(b){
 const bad=()=>{throw Error('账本数据有误，未执行写入。')}
 if(!b||b.version!==1||!Array.isArray(b.people)||!Array.isArray(b.meals)||!validId(b.rev))bad()
 const validJournals=validateJournals(b,bad)
 const ids=new Set(),names=new Set(),byId=new Map(),mids=new Set(),photos=new Set()
 for(const p of b.people){
  if(!isMap(p)||!validId(p.id)||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>20)bad()
  if(p.id===0){
   if(p.hidden||!['我',OWNER].includes(p.name))bad()
   // Normalize in memory only. A later normal save or export carries the new label.
   p.name=OWNER
  }else{
   if(p.space===undefined)p.space='work'
   if(!validJournals.has(p.space))bad()
   const key=p.space+'\0'+p.name
   if(names.has(key))bad()
   names.add(key);byId.set(p.id,p.space)
  }
  ids.add(p.id)
 }
 if(!ids.has(0))bad()
 for(const m of b.meals){
  if(!isMap(m)||!validId(m.id)||!m.id||mids.has(m.id)||!validDay(m.date)||typeof m.shop!=='string'||!m.shop.trim()||m.shop.length>40||typeof m.note!=='string'||m.note.length>180)bad()
  if(!Array.isArray(m.ids)||new Set(m.ids).size!==m.ids.length||!m.ids.every(id=>ids.has(id))||!isMap(m.fixed)||!isMap(m.paid)||m.total>999999999)bad()
  if(m.space===undefined)m.space='work'
  if(!validJournals.has(m.space)||m.ids.some(id=>id!==0&&byId.get(id)!==m.space))bad()
  if(!Array.isArray(m.pics)||m.pics.length>5)bad()
  if(m.memory!==undefined&&(!isMap(m.memory)||typeof m.memory.text!=='string'||m.memory.text.length>240||!Array.isArray(m.memory.photos)||m.memory.photos.length>5))bad()
  if(m.memory?.cover!==undefined&&!m.memory.photos.includes(m.memory.cover))delete m.memory.cover
  for(const key of [...m.pics,...memoryOf(m).photos]){
   if(typeof key!=='string'||!/^p-[a-zA-Z0-9-]+$/.test(key)||photos.has(key))bad()
   photos.add(key)
  }
  const a=allocate(m.total,m.ids,m.fixed)
  if(a.error)bad()
  for(const [id,date] of Object.entries(m.paid)){
   if(!validDay(date)||!a.shares.some(s=>String(s.id)===id&&s.id!==0&&s.fee>0))bad()
  }
  mids.add(m.id)
 }
 return b
}
// Ledger metadata and original photo and receipt blobs are committed in one transaction.
function openDB(name='fanda-desktop-202612-v1'){
 return new Promise((ok,no)=>{
  const req=indexedDB.open(name,1)
  req.onupgradeneeded=()=>{req.result.createObjectStore('books');req.result.createObjectStore('photos')}
  req.onsuccess=()=>ok(req.result)
  req.onblocked=()=>no(Error('请关闭其他账本页面后重试。'))
  req.onerror=()=>no(req.error)
 })
}
function read(store,key){
 return new Promise((ok,no)=>{
  const req=db.transaction(store).objectStore(store).get(key)
  req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
 })
}
async function store(next,extra=new Map(),received=null){
 if(busy)throw Error('正在保存，请稍候。')
 next.rev=book.rev+1
 check(next)
 const oldKeys=new Set(pics(book)),newKeys=new Set(pics(next))
 for(const k of newKeys)if(!oldKeys.has(k)&&!extra.has(k))throw Error('缺少图片，未保存。')
 let teamChanged=false
 busy=true;setText('#status','正在保存…')
 try{
  await new Promise((resolve,reject)=>{
   let cause
   const tx=db.transaction(['books','photos'],'readwrite')
   const books=tx.objectStore('books'),images=tx.objectStore('photos')
   tx.oncomplete=resolve
   tx.onabort=()=>reject(cause||tx.error||Error('保存中断，原账目未变。'))
   const req=books.get('main')
   req.onsuccess=()=>{
    try{
     if((req.result?.rev??0)!==book.rev)throw Error('另一个窗口已更新账本，请刷新后重试。当前操作未保存。')
     for(const k of oldKeys)if(!newKeys.has(k))images.delete(k)
     for(const [k,file] of extra)if(newKeys.has(k))images.put(file,k)
     books.put(next,'main')
     if(!received&&personal.paired())teamChanged=sharing.queueChange(books,book,next)
     if(received)books.put({...received,rev:next.rev},'cloud-state-v1')
    }catch(e){cause=e;tx.abort()}
   }
  })
  book=next;mountJournals();setText('#status','已保存到本机');banner('')
  if(teamChanged)sharing.markPending()
  if(!received)personal.changed()
 }catch(e){setText('#status','保存失败');throw e}
 finally{busy=false}
}
function fileURL(blob){
 return new Promise((ok,no)=>{
  const r=new FileReader()
  r.onerror=()=>no(r.error);r.onload=()=>ok(r.result);r.readAsDataURL(blob)
 })
}
async function readPhoto(key){
 const file=await read('photos',key)
 if(!(file instanceof Blob))throw Error('无法读取图片，请检查备份。')
 return file
}
function download(blob,name){
 const url=URL.createObjectURL(blob)
 const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function backup(){
 const b=book,images={}
 for(const k of pics(b))images[k]=await fileURL(await readPhoto(k))
 if((await read('books','main'))?.rev!==b.rev&&b.rev)throw Error('数据已更新，请重新备份。')
 download(new Blob([JSON.stringify({type:'饭搭账本',book:b,images})],{type:'application/json'}),'饭搭账本备份-'+today()+'-'+Date.now()+'.json')
 notify('已发起下载，包含全部板块、已保存的账目和图片。')
}
const mediaTypes=['image/jpeg','image/png','image/webp']
async function validateImage(file){
 if(!mediaTypes.includes(file.type)||file.size>16*1024*1024||file.size===0)throw Error('请选择不超过 16 MB 的 JPG、PNG 或 WebP 图片。')
 const bitmap=await createImageBitmap(file)
 bitmap.close()
}
async function restore(file){
 if(!file)return
 let payload
 try{payload=JSON.parse(await file.text())}catch{throw Error('无法读取备份，请选择本账本导出的 JSON 文件。')}
 if(payload?.type!=='饭搭账本'||!isMap(payload.images))throw Error('这不是饭搭账本的备份。')
 const b=check(payload.book),images=new Map()
 for(const k of pics(b)){
  const url=payload.images[k]
  if(typeof url!=='string'||!/^data:image\/(png|jpeg|webp);base64,/.test(url))throw Error('备份中缺少可用的图片。')
  const [format,encoded]=url.split(','),bin=atob(encoded)
  const bytes=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)
  const blob=new Blob([bytes],{type:format.slice(5,-7)})
  await validateImage(blob);images.set(k,blob)
 }
 if(!confirm(`备份含 ${b.journals.length} 个板块、${b.meals.length} 顿饭、${b.people.length} 人、${images.size} 张图片。\n恢复会替换所有日记中的 ${book.meals.length} 顿饭和人员名单，建议先备份当前账本。确定恢复？`))return
 await store(b,images);albumKey='';selectedMeal=null;mode='all';offset=0;scope='all';resetForm(null,firstJournal());render();twist();notify('账本已恢复')
}


const modal=$('#modal')
const draftPhotos=new Map(),draftSnaps=new Map()
const editor=$('#storyEditor'),accounts=$('#accounts')
let together=false,exposeShares=false,selectedMeal=null,editingStory=null
function clearPreviews(){
 for(const v of draftPhotos.values())URL.revokeObjectURL(v.url)
 draftPhotos.clear()
}
function formAlert(msg=''){setText('#formError',msg);$('#formError').hidden=!msg}
function resetForm(m=null,space=m?.space||(scope==='all'?draft?.space||firstJournal():scope)){
 $('#billHint').hidden=true;clearPreviews();draftSnaps.clear()
 const last=book.meals.find(item=>item.space===space)
 draft={space,id:m?.id??null,ids:m?m.ids.slice():[0,...(last?.ids||[]).filter(id=>id!==0&&!member(id).hidden)],
  raw:priceFields(m?.fixed||{}),pics:m?m.pics.slice():[],memory:copy(memoryOf(m))}
 entryBook();draftLabel()
 $('#date').max=today();$('#date').value=m?.date||today()
 $('#shop').value=m?.shop||'';$('#amount').value=m?cash(m.total):''
 $('#note').value=m?.note||'';$('#addName').value=''
 $('#entryTitle').innerHTML=icon('pen')+(m?'修改聚餐':'记一顿')
 setText('#save',m?'保存修改':'保存这顿饭');setText('#resetEntry',m?'取消修改':'重置')
 $('#restaurants').innerHTML=[...new Set(book.meals.filter(m=>m.space===space).map(m=>m.shop))].slice(0,60).map(n=>`<option value="${esc(n)}"></option>`).join('')
 dirty=false;formAlert();renderDiners();if(!m)drawPhotos()
}
function noChanges(){
 if(!changes.size)return true
 $('#pending').scrollIntoView({block:'nearest'});notify('请先保存或取消总表中的调整。');return false
}
function cleanForm(){
 if(!dirty&&!draft.id)return true
 notify('请先保存左侧这顿饭，或点重置 / 取消修改。');return false
}
function available(){return book.people.filter(p=>!p.id||p.space===draft.space).filter(p=>!p.hidden||draft.ids.includes(p.id)||(draft.id&&meal(draft.id)?.ids.includes(p.id))).map(p=>({...p,name:displayName(p)}))}
function renderDiners(){
 quickGroups()
 $('#diners').innerHTML=available().map(p=>`<div class="diner" data-id="${p.id}">
  <label title="${esc(p.name)}"><input type="checkbox" value="${p.id}" ${draft.ids.includes(p.id)?'checked':''}><span>${esc(p.name)}</span></label>
  <span class="why"></span>
  <input class="fee-input" inputmode="decimal" maxlength="10" autocomplete="off" aria-label="${esc(p.name)}的分摊金额" value="${esc(draft.raw[p.id]??'')}">
 </div>`).join('')
 refreshDraft()
}
function applyInput(el,fee,manual,enabled=true){
 el.disabled=!enabled;el.classList.toggle('manual',manual)
 el.placeholder=enabled&&fee!==undefined?cash(fee):''
 el.classList.toggle('blank',!manual&&fee===undefined)
 el.title=manual?'已指定金额，清空即可恢复平摊':enabled?'可直接指定此人金额':'请先勾选参与人'
}
function planForForm(){return allocate(cents($('#amount').value.trim()),draft.ids,inCents(draft.raw))}
function refreshDraft(){
 formAlert()
 const a=planForForm(),shares=new Map((a.shares||[]).map(s=>[s.id,s.fee]))
 const count=draft.ids.length
 setText('#selectedCount',count+' 人')
 for(const row of $$('#diners .diner')){
  const id=+row.dataset.id,checked=draft.ids.includes(id),manual=id in draft.raw
  row.querySelector('.why').textContent=manual?'指定':''
  applyInput(row.querySelector('.fee-input'),shares.get(id),manual,checked)
 }
 $('#even').hidden=!Object.keys(draft.raw).length
 const warn=a.error&&($('#amount').value.trim()||!count||!$('#even').hidden)
 $('#splitHelp').hidden=!warn&&$('#even').hidden
 setText('#tip',warn?a.error:'清空指定金额可恢复平摊')
 $('#tip').classList.toggle('error',!!warn)
 return a
}
function choosePeople(ids){
 const prev=planForForm()
 draft.ids=ids
 for(const k of Object.keys(draft.raw))if(!ids.includes(+k))delete draft.raw[k]
 dirty=true;renderDiners()
 if(!reduced.matches&&prev.shares){
  const amounts=new Map(prev.shares.map(s=>[s.id,cash(s.fee)]))
  for(const row of $$('#diners .diner')){
   const field=row.querySelector('.fee-input')
   if(!field.disabled&&!field.value&&field.placeholder&&amounts.get(+row.dataset.id)!==field.placeholder)
    motion(field,[{opacity:.53,transform:'perspective(400px) rotateX(-34deg) translateY(-3px)',backgroundColor:'#fff1bd'},{opacity:1,transform:'none',backgroundColor:'#f1f7f4'}],360)
  }
 }
}
async function addPeople(){
 const names=[...new Set(asList($('#addName').value))]
 if(!names.length){$('#addName').focus();return formAlert('请输入姓名，多个姓名可用逗号分隔。')}
 if(names.some(n=>n.length>20))return formAlert('每个姓名最多 20 个字。')
 const next=copy(book),chosen=new Set(draft.ids)
 for(const name of names){
  let p=next.people.find(q=>name===OWNER||name==='我'?q.id===0:q.space===draft.space&&q.name===name)
  if(!p){p={name,space:draft.space,id:nextId(next.people)};next.people.push(p)}
  p.hidden=false;chosen.add(p.id)
 }
 await store(next)
 $('#addName').value='';choosePeople([...chosen]);$('#diners').scrollTop=$('#diners').scrollHeight
}
$('#addName').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!busy)addPeople().catch(fail)}}
$('#diners').onchange=e=>{
 if(e.target.type!=='checkbox')return
 const id=+e.target.value,scroll=$('#diners').scrollTop
 const keyboard=e.target.matches(':focus-visible')
 choosePeople(e.target.checked?[...draft.ids,id]:draft.ids.filter(v=>v!==id))
 const box=$('#diners input[value="'+id+'"]')
 $('#diners').scrollTop=scroll
 if(box?.checked)box.classList.add('clicked')
 if(keyboard)box?.focus({preventScroll:true})
}
function newRaw(raw,id,value){
 const text=value.trim()
 if(text==='')delete raw[id];else raw[id]=text
}
$('#entry').oninput=e=>{
 if(e.target.id==='draftSpace'||e.target.type==='checkbox'||e.target.type==='file')return
 dirty=true
 if(e.target.classList.contains('fee-input'))newRaw(draft.raw,+e.target.closest('.diner').dataset.id,e.target.value)
 refreshDraft()
}
function drawPhotos(){
 if(!draft.pics.includes($('#billHint').dataset.key))$('#billHint').hidden=true
 $('#thumbs').innerHTML=draft.pics.map((k,i)=>`<div class="thumb"><button data-act="draftpic" data-key="${k}" title="放大查看"><img alt="凭证 ${i+1}" src="${draftPhotos.get(k)?.url||''}"></button><button class="remove" data-act="removePic" data-key="${k}" aria-label="移除凭证 ${i+1}">×</button></div>`).join('')
 $('#drop').hidden=draft.pics.length>=5
}
// Only analyse a small local preview. A receipt is never published based on this guess.
async function imageKind(file){
 let bitmap
 try{
  bitmap=await createImageBitmap(file)
  const c=document.createElement('canvas');c.width=64;c.height=64
  const ctx=c.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='white';ctx.fillRect(0,0,64,64);ctx.drawImage(bitmap,0,0,64,64)
  const p=ctx.getImageData(0,0,64,64).data
  let paper=0,ink=0,color=0
  for(let i=0;i<p.length;i+=4){
   const lo=Math.min(p[i],p[i+1],p[i+2]),hi=Math.max(p[i],p[i+1],p[i+2])
   if(lo>222&&hi-lo<23)paper++
   if(hi<45&&hi-lo<15)ink++
   if(hi-lo>38)color++
  }
  if(paper>2140||ink>2620&&color<350)return 'bill'
  if('FaceDetector' in window)try{
   const faces=await new FaceDetector({fastMode:true,maxDetectedFaces:3}).detect(bitmap)
   if(faces.length)return 'portrait'
  }catch{}
  return color>400&&paper<1450?'scene':'unknown'
 }catch{return 'unknown'}finally{bitmap?.close()}
}
async function classify(files,album,room){
 const rows=await Promise.all(files.map(async file=>{
  const kind=await imageKind(file)
  return {file,kind,photo:kind==='unknown'?album:kind!=='bill'}
 }))
 const valid=()=>rows.filter(x=>x.photo).length<=room.photo&&rows.filter(x=>!x.photo).length<=room.bill
 if(rows.every(x=>x.photo===album)&&valid())return rows
 if(modal.open)return null
 const urls=rows.map(x=>URL.createObjectURL(x.file))
 return new Promise(resolve=>{
  let ok=false
  dialog('照片和凭证',`<p class="notice">聚餐照用于日记、小票和分享。凭证只在个人账本里保存。</p>
   <div class="sort-grid">${rows.map((x,i)=>`<label><img src="${urls[i]}" alt="图片 ${i+1}"><select aria-label="图片 ${i+1} 的用途"><option value="album" ${x.photo?'selected':''}>聚餐照</option><option value="bill" ${x.photo?'':'selected'}>私人凭证</option></select></label>`).join('')}</div>
   <p class="notice" id="classCount" role="status"></p><button id="acceptPics" class="primary">确认添加</button>`,'sort-dialog')
  function display(){
   const count=rows.filter(x=>x.photo).length
   $('#acceptPics').disabled=!valid()
   setText('#classCount',valid()?count+' 张聚餐照 · '+(rows.length-count)+' 张私人凭证':'还可放 '+room.photo+' 张聚餐照、'+room.bill+' 张凭证，请调整。')
  }
  $$('.sort-grid select').forEach((el,i)=>el.onchange=()=>{rows[i].photo=el.value==='album';display()})
  display()
  $('#acceptPics').onclick=()=>{if(valid()){ok=true;modal.close()}}
  modal.addEventListener('close',()=>{urls.forEach(url=>URL.revokeObjectURL(url));resolve(ok?rows:null)},{once:true})
 })
}
function addClassified(rows,data,files,receipts,urls){
 const empty=!data.photos.length
 let portrait
 for(const {file,photo,kind} of rows){
  const key='p-'+crypto.randomUUID()
  if(photo){
   data.photos.push(key);files.set(key,file)
   if(urls)urls.set(key,URL.createObjectURL(file))
   if(kind==='portrait')portrait??=key
  }else receipts.set(key,file)
 }
 if(empty&&portrait)data.cover=portrait
}
// Offline recognition of high-contrast payment screenshots. Suggestions are never committed automatically.
function billFields(raw,shops){
 const text=raw.replace(/[．。]/g,'.').replace(/[,，](?=\d{3}\b)/g,'')
 const amount=(text.match(/(?:实付|实收|付款金额|支付金额|合计|金额|¥|￥)\s*[:：¥￥\-]?\s*(\d{1,7}\.\d{2})(?!\d)/)?.[1]||text.match(/(?:^|[^\d.])(\d{1,7}\.\d{2})(?![\d.])/m)?.[1])
 const day=text.match(/(20\d{2})[年./-](\d\d?)[月./-](\d\d?)(?!\d)/)
 const date=day&&day[1]+'-'+day[2].padStart(2,'0')+'-'+day[3].padStart(2,'0')
 const named=text.match(/(?:商户全称|商户名称|收款方|商家名称|商家)\s*[:：]?\s*([^\n?]{2,40})/)
 const shop=shops.find(name=>text.includes(name))||named?.[1]?.trim()
 return {amount:amount&&cents(amount)>0?amount:'',shop:shop||'',date:date&&validDay(date)&&date<=today()?date:''}
}
function readScreen(bitmap,shops){
 const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height))
 const w=canvas.width=Math.round(bitmap.width*scale),h=canvas.height=Math.round(bitmap.height*scale)
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h)
 const px=ctx.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h),rows=new Uint16Array(h)
 let dark=0
 for(let i=0;i<mask.length;i++)dark+=mask[i]=px[i*4]+px[i*4+1]*2+px[i*4+2]<560?1:0
 for(let i=0;i<mask.length;i++){
  if(dark>mask.length*.6)mask[i]=1-mask[i]
  rows[Math.floor(i/w)]+=mask[i]
 }
 function spans(vec){
  const result=[]
  for(let i=0;i<vec.length;i++)if(vec[i]){
   const start=i
   while(i<vec.length&&vec[i])i++
   result.push([start,i])
  }
  return result
 }
 function glyph(buf,stride,x0,x1,y0,y1){
  let l=x1,r=x0,t=y1,b=y0
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(buf[y*stride+x]){
   l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1)
  }
  if(l>=r||t>=b)return null
  const normalized=new Uint8Array(16*20)
  for(let y=0;y<20;y++)for(let x=0;x<16;x++){
   const sy=t+Math.floor((y+.5)*(b-t)/20),sx=l+Math.floor((x+.5)*(r-l)/16)
   normalized[y*16+x]=buf[sy*stride+sx]
  }
  return {v:normalized,w:r-l,h:b-t,b}
 }
 const chars=Array.from(new Set('0123456789/年月¥￥实付合计支付金额'+shops.join('').slice(0,130)))
 canvas.width=canvas.height=58
 const samples=[]
 for(const char of chars)for(const face of (/\d/.test(char)?['Arial','"Microsoft YaHei"','"Segoe UI"']:['"Microsoft YaHei"'])){
  for(const weight of ['400','700']){
   ctx.clearRect(0,0,58,58);ctx.fillStyle='#000';ctx.font=weight+' 44px '+face
   ctx.fillText(char,3,45)
   const data=ctx.getImageData(0,0,58,58).data,m=new Uint8Array(58*58)
   for(let i=0;i<m.length;i++)m[i]=+(data[i*4+3]>105)
   const g=glyph(m,58,0,58,0,58)
   if(g)samples.push({...g,char})
  }
 }
 function match(g,height,base){
  if(!g)return '?'
  if(g.h<height*.32)return g.w>g.h*1.65?'-':g.b>=base-height*.24?'.':'?'
  let best=.255,answer='?'
  for(const t of samples){
   let d=35*Math.abs(Math.log(g.w*t.h/(g.h*t.w)))
   if(d>24)continue
   for(let j=0;j<320&&d<best*320;j++)d+=Math.abs(t.v[j]-g.v[j])
   if(d<best*320){best=d/320;answer=t.char}
  }
  return answer
 }
 // Match complete shop names too. Chinese characters often span several disconnected strokes.
 function knownShop(y0,y1,start,end){
  const height=y1-y0,width=end-start
  if(width<height*1.28||width>height*24)return ''
  const names=shops.filter(name=>name.length>=2&&Math.abs(name.length-width/height)<Math.max(1,name.length*.22)).slice(0,16)
  if(!names.length)return ''
  const strip=document.createElement('canvas')
  strip.width=width;strip.height=height*2
  const ink=strip.getContext('2d',{willReadFrequently:true})
  let best=.29,answer=''
  for(const name of names){
   const size=Math.round(width/name.length)
   ink.clearRect(0,0,width,height*2)
   ink.font=size+'px "Microsoft YaHei"'
   ink.fillText(name,0,Math.round(height*1.3),width)
   const pixels=ink.getImageData(0,0,width,height*2).data
   const m=new Uint8Array(width*height*2)
   let l=width,r=0,t=height*2,b=0
   for(let i=0;i<m.length;i++)if(pixels[i*4+3]>105){
    m[i]=1;const x=i%width,y=Math.floor(i/width)
    l=Math.min(x,l);r=Math.max(x+1,r);t=Math.min(t,y);b=Math.max(b,y+1)
   }
   if(l>=r||t>=b)continue
   let diff=0,score=0
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const a=mask[(y+y0)*w+x+start],s=m[(t+Math.floor((y+.5)*(b-t)/height))*width+l+Math.floor((x+.5)*(r-l)/width)]
    diff+=Math.abs(a-s);score+=a+s
   }
   if(score&&diff/score<best){best=diff/score;answer=name}
  }
  return answer
 }
 const lines=[]
 for(const [y0,y1] of spans(rows).filter(([a,b])=>b-a>=11&&b-a<200).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])).slice(0,24)){
  const height=y1-y0,col=new Uint16Array(w)
  for(let y=y0;y<y1;y++)for(let x=0;x<w;x++)col[x]+=mask[y*w+x]
  let line='',last=0
  for(const [x0,x1] of spans(col).slice(0,64)){
   if(x0-last>height*.54)line+=' '
   line+=match(glyph(mask,w,x0,x1,y0,y1),height,y1)
   last=x1
  }
  const segments=spans(col)
  if(segments.length&&lines.length<10){
   const name=knownShop(y0,y1,segments[0][0],segments.at(-1)[1])
   if(name)line=name
  }
  lines.push(line)
 }
 return lines.join('\n')
}
async function suggestBill(key,file){
 const target=draft,box=$('#billHint')
 const shops=[...new Set(book.meals.filter(m=>m.space===target.space).map(m=>m.shop))].sort((a,b)=>b.length-a.length)
 box.hidden=false;box.textContent='正在本机读取凭证…';box.dataset.key=key
 const valid=()=>target===draft&&draft.pics.includes(key)&&box.dataset.key===key
 let img,raw=''
 try{
  img=await createImageBitmap(file)
  if(window.TextDetector)try{raw=(await new TextDetector().detect(img)).map(item=>item.rawValue).join('\n')}catch{}
  if(!raw&&valid())raw=readScreen(img,shops)
 }catch{}finally{img?.close()}
 if(!valid())return
 const result=billFields(raw,shops)
 box.textContent=''
 for(const field of ['shop','amount','date']){
  const value=result[field],input=$('#'+field)
  if(!value||input.value===value)continue
  const b=document.createElement('button')
  b.className='tiny';b.textContent='填入 '+(field==='amount'?'¥':'')+value
  b.onclick=()=>{
   if(!valid()||busy||together)return
   if(input.value&&!(field==='date'&&input.value===today())&&!confirm('替换已填写的'+({shop:'饭店',date:'日期',amount:'金额'})[field]+'？'))return
   input.value=value;dirty=true;refreshDraft();b.remove()
   if(!box.querySelector('button'))box.hidden=true
  }
  box.append(b)
 }
 box.prepend(box.children.length?'凭证识别 · 核对后点选':'未找到可补填的信息，可手动填写。')
}

function putReceipts(receipts){
 for(const [key,file] of receipts){
  draft.pics.push(key);draftPhotos.set(key,{file,url:URL.createObjectURL(file)})
 }
 if(receipts.size===1)suggestBill(...receipts.entries().next().value)
}
async function attach(files){
 const incoming=Array.from(files),original=draft
 if(!incoming.length)return
 if(incoming.length>10-draft.pics.length-draft.memory.photos.length)return formAlert('每顿可保存 5 张聚餐照和 5 张凭证。')
 for(const f of incoming)await validateImage(f)
 if(original!==draft)return
 const receipts=new Map()
 const rows=await classify(incoming,false,{photo:5-draft.memory.photos.length,bill:5-draft.pics.length})
 if(!rows||original!==draft)return
 addClassified(rows,draft.memory,draftSnaps,receipts)
 putReceipts(receipts)
 dirty=true;formAlert();drawPhotos();draftLabel()
}
$('#files').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';attach(files).catch(fail)}
// Photo memories and private receipts have distinct keys. A cancelled edit never writes blobs.
function draftLabel(){
 const {text,photos}=draft.memory
 setText('#draftCaption',text||photos.length?[text?'已写小记':'',photos.length?photos.length+' 张聚餐照':''].filter(Boolean).join(' · '):'添加照片和小记')
}
// Reorder photo keys only. Internal gestures never pass through the file importer.
const snapList=$('#snapList')
let snapDrag=null
function moveSnap(from,to,keyboard=false){
 const keys=editingStory.data.photos
 if(from===to||to<0||to>=keys.length)return
 const [key]=keys.splice(from,1)
 keys.splice(to,0,key)
 previewSnaps()
 const tile=snapList.children[to]
 if(keyboard)tile.querySelector('img').focus({preventScroll:true})
 setText('#snapSort span','已移到第 '+(to+1)+' 张 · 拖动照片调整顺序')
 motion(tile,[{transform:'scale(1.045)'},{transform:'scale(1)'}],190)
}
function endSnapDrag(commit=false){
 const drag=snapDrag
 if(!drag)return
 snapDrag=null
 if(snapList.hasPointerCapture(drag.id))snapList.releasePointerCapture(drag.id)
 snapList.classList.remove('sorting')
 for(const tile of drag.tiles){
  tile.style.removeProperty('transform')
  tile.classList.remove('lifting')
 }
 if(commit&&drag.started&&drag.to>=0&&editingStory===drag.session)moveSnap(drag.from,drag.to)
}
snapList.ondragstart=e=>e.preventDefault()
snapList.onpointerdown=e=>{
 if(!e.target.matches('img[tabindex]')||e.button!==0||!e.isPrimary||snapDrag||editingStory.loading)return
 e.preventDefault()
 const tiles=Array.from(snapList.children),from=tiles.indexOf(e.target.parentElement)
 for(const tile of tiles)tile.getAnimations().forEach(a=>a.cancel())
 snapList.setPointerCapture(e.pointerId)
 snapDrag={id:e.pointerId,x:e.clientX,y:e.clientY,from,to:from,tiles,session:editingStory,
  box:snapList.getBoundingClientRect(),slots:tiles.map(t=>t.getBoundingClientRect())}
}
snapList.onpointermove=e=>{
 const d=snapDrag
 if(!d||d.id!==e.pointerId)return
 const x=e.clientX,y=e.clientY,dx=x-d.x,dy=y-d.y
 if(!d.started){
  if(Math.hypot(dx,dy)<4)return
  d.started=true
  snapList.classList.add('sorting')
  d.tiles[d.from].classList.add('lifting')
 }
 d.tiles[d.from].style.transform=`translate(${dx}px,${dy}px)`
 const box=d.box
 let nearest=Infinity,to=-1
 if(x>=box.left-6&&x<=box.right+6&&y>=box.top-6&&y<=box.bottom+6){
  d.slots.forEach((r,i)=>{
   const distance=Math.hypot(x-r.left-r.width/2,y-r.top-r.height/2)
   if(distance<nearest){nearest=distance;to=i}
  })
 }
 if(to===d.to)return
 d.to=to
 const order=d.tiles.slice()
 if(to>=0)order.splice(to,0,order.splice(d.from,1)[0])
 d.tiles.forEach((tile,i)=>{
  if(i===d.from)return
  const dest=d.slots[order.indexOf(tile)],src=d.slots[i]
  tile.style.transform=`translate(${dest.left-src.left}px,${dest.top-src.top}px)`
 })
}
snapList.onpointerup=e=>{if(e.pointerId===snapDrag?.id)endSnapDrag(true)}
snapList.onpointercancel=snapList.onlostpointercapture=e=>{if(e.pointerId===snapDrag?.id)endSnapDrag()}
window.addEventListener('blur',()=>endSnapDrag())
snapList.onkeydown=e=>{
 if(!e.target.matches('img[tabindex]')||!['ArrowLeft','ArrowRight'].includes(e.key)||snapDrag||editingStory.loading)return
 e.preventDefault()
 const i=Array.from(snapList.children).indexOf(e.target.parentElement)
 moveSnap(i,i+(e.key==='ArrowLeft'?-1:1),true)
}
function previewSnaps(){
 endSnapDrag()
 const {data,urls}=editingStory
 $('#snapSort').hidden=data.photos.length<2
 setText('#snapSort span','拖动照片调整顺序')
 $('#snapList').innerHTML=data.photos.map((k,i)=>`<div class="thumb">
 <img draggable="false" ${data.photos.length>1?'tabindex="0" title="拖动排序，或按左右方向键移动" aria-keyshortcuts="ArrowLeft ArrowRight"':''} alt="聚餐照 ${i+1}" src="${urls.get(k)}">
 ${data.photos.length>1?`<button class="cover-pick" data-act="draftCover" data-key="${k}" aria-label="${k===coverKey(data)?'当前封面，第 '+(i+1)+' 张':'将第 '+(i+1)+' 张设为封面'}" ${k===coverKey(data)?'disabled':''}>${icon('star')}${k===coverKey(data)?'封面':'设为封面'}</button>`:''}
 <button class="remove" data-act="removeSnap" data-key="${k}" aria-label="移除聚餐照 ${i+1}">×</button></div>`).join('')
 $('#snapDrop').hidden=data.photos.length>=5
}
async function writeStory(id){
 if(together||editingStory||!noChanges())return
 if(id&&draft.id===id)id=null
 const target=id?meal(id):draft,data=copy(memoryOf(target))
 const session={id,target,data,files:new Map(),receipts:new Map(),urls:new Map(),loading:true}
 editingStory=session
 setText('#editorTitle',((id?target.shop:$('#shop').value.trim())||'这顿饭')+' · 聚餐小记')
 $('#storyText').value=data.text
 setText('#snapError','')
 setText('#saveStory',id?'保存小记':'放入这顿饭')
 $('#saveStory').disabled=true;$('#snapDrop').disabled=false
 $('#snapList').replaceChildren();$('#snapDrop').hidden=true
 editor.showModal()
 $('#storyText').focus()
 try{
  const blobs=await Promise.all(data.photos.map(k=>(!id&&draftSnaps.get(k))||readPhoto(k)))
  if(session!==editingStory)return
  data.photos.forEach((k,i)=>{
   session.urls.set(k,URL.createObjectURL(blobs[i]))
   if(!id&&draftSnaps.has(k))session.files.set(k,blobs[i])
  })
  previewSnaps()
  session.loading=false;$('#saveStory').disabled=false
 }catch(e){if(session===editingStory)fail(e)}
}
function closeStory(){
 endSnapDrag();$('#snapSort').hidden=true
 for(const url of editingStory.urls.values())URL.revokeObjectURL(url)
 editingStory=null;editor.close()
 $('#snapList').replaceChildren()
 $('#snapDrop').classList.remove('over')
}
function storyChanged(){
 if(!editingStory)return false
 const initial=memoryOf(editingStory.target)
 return editingStory.receipts.size>0||$('#storyText').value!==initial.text||initial.photos.join()!==editingStory.data.photos.join()||coverKey(initial)!==coverKey(editingStory.data)
}
function cancelStory(){
 if(!busy&&(!storyChanged()||confirm('放弃这次小记和照片的修改？')))closeStory()
}
editor.oncancel=e=>{e.preventDefault();if(snapDrag)endSnapDrag();else cancelStory()}
async function attachSnaps(files){
 const session=editingStory,list=Array.from(files)
 if(!session||!list.length||session.loading)return
 const room={photo:5-session.data.photos.length,bill:5-session.target.pics.length-session.receipts.size}
 if(list.length>room.photo+room.bill)return setText('#snapError','每顿可保存 5 张聚餐照和 5 张凭证。')
 session.loading=true;$('#saveStory').disabled=true;$('#snapDrop').disabled=true
 try{
  for(const file of list)await validateImage(file)
  if(editingStory!==session)return
  const rows=await classify(list,true,room)
  if(!rows||session!==editingStory)return
  addClassified(rows,session.data,session.files,session.receipts,session.urls)
  previewSnaps();setText('#snapError',session.receipts.size?'将同时保存 '+session.receipts.size+' 张私人凭证。':'')
 }catch(e){if(session===editingStory)setText('#snapError',e.message)}
 finally{
  if(session===editingStory){session.loading=false;$('#saveStory').disabled=false;$('#snapDrop').disabled=false}
 }
}
function removeSnap(k){
 const {data,files,urls}=editingStory
 data.photos=data.photos.filter(x=>x!==k)
 if(data.cover===k)delete data.cover
 URL.revokeObjectURL(urls.get(k));urls.delete(k);files.delete(k)
 previewSnaps();setText('#snapError','')
}
async function saveStory(){
 if(!editingStory||editingStory.loading)return
 const {id,data,files,receipts}=editingStory
 data.text=$('#storyText').value.trim()
 if(!id){
  draft.memory=data;draftSnaps.clear()
  putReceipts(receipts);drawPhotos()
  for(const [k,v] of files)draftSnaps.set(k,v)
  dirty=true;draftLabel();closeStory()
  notify('小记已放入，保存这顿饭后就能一起看。')
  return
 }
 const b=copy(book)
 const item=b.meals.find(m=>m.id===id)
 item.memory=data
 for(const [key,file] of receipts){item.pics.push(key);files.set(key,file)}
 await store(b,files)
 selectedMeal=id;closeStory();render(true);celebrate()
}
$('#snapFiles').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';attachSnaps(files).catch(fail)}
function imageTarget(){
 if(!draft||busy||together||journalPanel.open||modal.open||accounts.open||$('#postcard').open)return null
 return editor.open?$('#snapDrop'):$('#drop')
}
function receiveImages(files){
 if(!imageTarget())return
 if(editor.open)attachSnaps(files).catch(fail)
 else attach(files).catch(fail)
}
document.addEventListener('paste',e=>{
 if(!imageTarget()||!e.clipboardData?.files.length)return
 e.preventDefault();receiveImages(e.clipboardData.files)
})
document.ondragover=e=>{
 if(e.dataTransfer.types.includes('Files')){e.preventDefault();imageTarget()?.classList.add('over')}
}
document.ondragleave=e=>{if(!e.relatedTarget)imageTarget()?.classList.remove('over')}
document.ondrop=e=>{
 e.preventDefault();imageTarget()?.classList.remove('over')
 if(!snapDrag&&e.dataTransfer.files.length)receiveImages(e.dataTransfer.files)
}
async function editMeal(m){
 if(!noChanges())return
 if(locked(m))return showMeal(m)
 if(paused.has(m.space))return notify('请先保存或重置「'+spaces[m.space].name+'」里的草稿。')
 if(dirty&&!confirm('放弃左侧还没保存的内容，打开这笔聚餐？'))return
 const files=await Promise.all(m.pics.map(readPhoto))
 resetForm(m)
 m.pics.forEach((key,i)=>draftPhotos.set(key,{url:URL.createObjectURL(files[i])}))
 drawPhotos();$('#entry').scrollIntoView({block:'nearest'});$('#shop').focus()
}
async function saveMeal(){
 if(!noChanges())return
 if($('#addName').value.trim())await addPeople()
 const shop=$('#shop').value.trim(),date=$('#date').value,total=cents($('#amount').value)
 if(!validDay(date)||date>today())return formAlert('请选择不晚于今天的用餐日期。')
 if(!shop){$('#shop').focus();return formAlert('请填写饭店名称。')}
 const plan=refreshDraft()
 if(plan.error){if($('#splitHelp').hidden)formAlert(plan.error);return}
 const b=copy(book),edit=draft.id!==null,old=b.meals.find(m=>m.id===draft.id)
 if(edit&&(!old||locked(old)))return formAlert('本餐已有收款，请撤销收款后再改。')
 const m={space:draft.space,id:edit?draft.id:nextId(b.meals),shop,date,total,note:$('#note').value.trim(),ids:draft.ids.slice(),fixed:inCents(draft.raw),pics:draft.pics.slice(),memory:copy(draft.memory),paid:{}}
 if(edit)Object.assign(old,m);else b.meals.unshift(m)
 const extra=new Map([...draftPhotos].filter(([,v])=>v.file).map(([k,v])=>[k,v.file]))
 for(const [key,blob] of draftSnaps)extra.set(key,blob)
 await store(b,extra)
 selectedMeal=m.id
 if(date<range[0]||date>range[1]){mode='all';offset=0}
 resetForm();render();celebrate();lightGraph()
}


// Weekly/monthly views and collection records always use the same meal-level shares.
// A twisted ribbon drawn entirely offline. Only the illustration moves.
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
function drawEmblem(canvas=$('#ribbon'),readTheme=()=>spaces[scope].theme){
 const panel=canvas.parentElement,ctx=canvas.getContext('2d')
 if(!ctx)return ()=>{}
 const tau=2*Math.PI, N=162, bands=21
 // Sample the same number of points on every ribbon so it can fold between shapes.
 const curves={
  home:'M-1.55 .04 L-.18 -1.04 Q0 -1.19 .18 -1.04 L1.55 .04 Q1.69 .17 1.47 .17 H1.14 V.93 Q1.14 1.07 .96 1.07 H.37 V.5 A.37 .37 0 0 0 -.37 .5 V1.07 H-.96 Q-1.14 1.07 -1.14 .93 V.17 H-1.47 Q-1.7 .17 -1.55 .04 Z',
  orbit:'M1.13 0 A1.13 1.13 0 1 1 -1.13 0 A1.13 1.13 0 1 1 1.13 0 C2.97 -1.25 1.6 -1.23 -.22 -.35 C-2.95 .9 -2.31 1.67 .45 .38 Q.89 .18 1.13 0 Z',
  love:'M0 -.48 C-.62 -1.63 -2.12 -.63 -1.07 .37 C-.68 .76 -.23 1.02 0 1.21 C.24 1.02 .68 .76 1.07 .37 C2.12 -.63 .62 -1.63 0 -.48Z',
  work:'M-1.64 -.46 C-1.57 .6 -1.07 1.06 -.39 1.06 C.43 1.06 .78 .49 .84 -.25 C.96 -.98 2.17 -.34 1.58 .2 C1.37 .4 .97 .48 .64 .36 C.84 .16 .94 -.31 .89 -.46 C.49 -.92 -1.17 -.92 -1.64 -.46 C-1.31 -.07 .57 -.07 .89 -.46'
 }
 const ribbons={}
 for(const [key,d] of Object.entries(curves)){
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d',d)
  const length=path.getTotalLength()
  ribbons[key]=Array.from({length:N+1},(_,i)=>{
   const s=i*length/N,p=path.getPointAtLength(s)
   const a=path.getPointAtLength(Math.max(0,s-.017)),b=path.getPointAtLength(Math.min(length,s+.017))
   return {x:p.x,y:p.y,z:.23*Math.sin(tau*i/N),dx:b.x-a.x,dy:b.y-a.y,width:key==='love'?.25:key==='home'?.175:key==='orbit'?.19:.154}
  })
 }
 ribbons.all=[];ribbons.friends=[];ribbons.flower=[]
 for(let i=0;i<=N;i++){
  const u=i*tau/N,c=Math.cos(u),s=Math.sin(u),c2=Math.cos(2*u),s2=Math.sin(2*u)
  const radius=.935+.32*Math.cos(5*u),slope=-1.6*Math.sin(5*u)
  ribbons.flower.push({x:1.12*radius*s,y:-radius*c+.04,z:.42*Math.sin(5*u),
   dx:1.12*(slope*s+radius*c),dy:radius*s-slope*c,width:.195})
  ribbons.all.push({x:2.06*s,y:.59*s2,z:.73*c,dx:2.06*c,dy:1.18*c2,width:.45})
  ribbons.friends.push({x:.56*(s+2*s2),y:.38*(c-2*c2)-.02,z:-.64*Math.sin(3*u),dx:.56*(c+4*c2),dy:.38*(4*s2-s),width:.225})
 }
 for(const strip of Object.values(ribbons))for(const p of strip){
  const scale=p.width/(Math.hypot(p.dx,p.dy)||1)
  p.dx*=scale;p.dy*=scale
 }
 const palette={
  home:[255,111,69,255,224,124,'#793625','#ffd6ba','#ffffbb'],
  flower:[184,119,255,255,185,218,'#472b71','#ebe0ff','#ffefcd'],
  orbit:[69,160,255,119,255,237,'#192d68','#b9d9ff','#d3fff0'],
  all:[38,245,215,255,200,95,'#06362f','#c0fff3','#fff1bb'],
  work:[68,202,255,180,250,245,'#123a58','#b6e9ff','#edfff3'],
  friends:[255,132,62,255,228,99,'#71361e','#ffe2aa','#ffffba'],
  love:[255,94,152,255,188,140,'#732343','#ffbdd7','#ffe6cb']
 }
 let shape=readTheme(),previous=ribbons[shape],current=previous,fold=1,foldStart=0
 let colors=palette[shape],oldColors=colors
 function updateCurve(now){
  const theme=readTheme()
  if(shape!==theme){
   previous=current;oldColors=colors;shape=theme;foldStart=now
  }
  fold=reduced.matches?1:Math.min(1,Math.max(0,(now-foldStart)/660))
  if(fold===1){current=ribbons[shape];colors=palette[shape];return}
  const t=fold*fold*(3-2*fold)
  colors=palette[shape].map((v,i)=>i<6?oldColors[i]+(v-oldColors[i])*t:v)
  current=ribbons[shape].map((p,i)=>{
   const a=previous[i],out={}
   for(const k in p)out[k]=a[k]+(p[k]-a[k])*t
   return out
  })
 }
 let frame=0,angle=reduced.matches?0:-Math.PI,from=0,target=0,start=0,tracking=0,pointer=0,w,h
 function resize(){
  const dpr=Math.min(window.devicePixelRatio||1,2)
  w=canvas.clientWidth;h=canvas.clientHeight
  if(!w||!h)return
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  ctx.setTransform(dpr,0,0,dpr,0,0)
  draw()
 }
 function draw(){
  if(!w||!h)return
  ctx.clearRect(0,0,w,h)
  const r=Math.min(h*.318,w*.167)
  const tilt=.207+.195*tracking,ct=Math.cos(tilt),st=Math.sin(tilt)
  const spin=-.075+tracking*.11,co=Math.cos(spin),si=Math.sin(spin)
  updateCurve(performance.now())
  const pal=colors,verts=[]
  for(let i=0;i<=N;i++){
   const u=i*tau/N,p=current[i]
   const spin=u*1.5+angle+2.91+tracking*.42
   function corner(v){
    const spread=v*Math.cos(spin)
    const x=p.x-spread*p.dy,y=p.y+spread*p.dx,z=p.z+v*p.width*1.178*Math.sin(spin)
    const up=y*ct-z*st,depth=y*st+z*ct
    return {x:w*.50+r*(x*co-up*si),y:h*.495+r*(x*si+up*co),z:depth}
   }
   verts.push({a:corner(-1),b:corner(1)})
  }
  const order=Array.from({length:N},(_,i)=>i).sort((a,b)=>verts[a].a.z+verts[a].b.z-verts[b].a.z-verts[b].b.z)
  ctx.lineCap='round'
  for(const i of order){
   const {a,b}=verts[i],{a:c,b:d}=verts[i+1],u=tau*i/N
   const light=.5+.5*Math.sin(u*2+angle*2+2.04)
   ctx.fillStyle=pal[6]+'df'
   ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(d.x,d.y);ctx.lineTo(c.x,c.y);ctx.closePath();ctx.fill()
   for(let j=0;j<bands;j++){
    const f=j/(bands-1),side=j===0||j===bands-1
    const shine=.5+.5*Math.cos(3*u+angle*2+f*3.2)
    const depth=.5+.5*(a.z+(b.z-a.z)*f)
    const mix=Math.min(1,Math.max(0,(light-.24+shine*.12)*1.63))
    const lum=.48+.36*shine+.29*depth
    const red=Math.floor((pal[0]+(pal[3]-pal[0])*mix)*lum+48*shine)
    const green=Math.floor((pal[1]+(pal[4]-pal[1])*mix)*lum+23*shine)
    const blue=Math.floor((pal[2]+(pal[5]-pal[2])*mix)*lum+51*shine)
    ctx.strokeStyle=side?pal[mix>.5?8:7]:'rgba('+red+','+green+','+blue+','+(.57+.25*shine+.12*depth)+')'
    ctx.lineWidth=side?1.04:.84
    ctx.beginPath();ctx.moveTo(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f);ctx.lineTo(c.x+(d.x-c.x)*f,c.y+(d.y-c.y)*f);ctx.stroke()
   }
  }
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  if(shape==='work'){
   ctx.translate(w*.5,h*.495);ctx.rotate(spin)
   ctx.lineWidth=1.65
   ctx.strokeStyle='#aeeeff'
   for(let j=0;j<3;j++){
    ctx.globalAlpha=fold*(.65+.16*Math.cos(angle+j))
    const x=r*(-.34+(j-1)*.48),tip=r*(-1.07-(j===1?.18:0)),bend=r*(.17+Math.sin(angle)*.08)
    ctx.beginPath();ctx.moveTo(x,-r*.85);ctx.bezierCurveTo(x+bend,-r,x-bend,tip,x,tip-.06*r);ctx.stroke()
   }
   ctx.restore();ctx.save();ctx.globalCompositeOperation='lighter'
  }
  for(let j=0;j<2;j++){
   const edge=Math.round(angle*N/Math.PI)+j*65+26
   const tip=verts[(edge%N+N)%N][j?'a':'b']
   const glow=ctx.createRadialGradient(tip.x,tip.y,0,tip.x,tip.y,12)
   glow.addColorStop(0,'#fff9ce')
   glow.addColorStop(.16,'#fbd56a78')
   glow.addColorStop(1,'#ffffff00')
   ctx.fillStyle=glow
   ctx.fillRect(tip.x-16,tip.y-16,32,32)
  }
  ctx.restore()
 }
 function tick(now){
  frame=0
  const t=Math.max(0,Math.min(1,(now-start)/1050))
  angle=from+(target-from)*(1-Math.pow(1-t,3))
  tracking+=(pointer-tracking)*.14
  draw()
  if(t<1||fold<1||Math.abs(tracking-pointer)>.003)schedule()
 }
 function schedule(){if(!frame&&!reduced.matches&&!document.hidden)frame=requestAnimationFrame(tick)}
 function twist(direction=1){
  if(!w)resize()
  if(reduced.matches||!w){draw();return}
  from=angle;target=(Math.round(from/Math.PI)+direction)*Math.PI;start=performance.now();schedule()
 }
 panel.addEventListener('pointermove',e=>{
  if(reduced.matches||e.pointerType==='touch')return
  const box=panel.getBoundingClientRect()
  pointer=1.3*((e.clientX-box.left)/box.width-.5)+.75*((e.clientY-box.top)/box.height-.5)
  schedule()
 })
 panel.addEventListener('pointerleave',()=>{pointer=0;schedule()})
 reduced.addEventListener('change',()=>{cancelAnimationFrame(frame);frame=0;pointer=tracking=from=target=angle=0;draw()})
 new ResizeObserver(resize).observe(canvas)
 resize()
 return twist
}
let twist=()=>{}
function lightAmount(el,before){
 if(reduced.matches||before===el.textContent||!el.animate)return
 el.getAnimations().forEach(a=>a.cancel())
 el.animate([{filter:'brightness(1.45)',textShadow:'0 0 13px #cdfda77a'},{filter:'none',textShadow:'none'}],{duration:440,easing:'ease-out'})
}

// A decorative table setting for entries without a photo. Never saved as a user's photo.
function plateFor(m){
 const id=(m?.id||0)%4
 return /饺|馄饨|锅贴|云吞/.test(m?.shop)?id|1:/面馆|拉面|拌面|牛肉面|意面|小面|汤面|面条|米粉|米线/.test(m?.shop)?id&2:id
}
function tableArt(id){
 const palette=[['#fff3ca','#e5a24c','#16574c'],['#fff0d5','#db7052','#295b65'],['#f0ecd5','#529083','#bc4e29'],['#fff3df','#ee9c7e','#26685c']][id%4]
 const [cream,cloth,rim]=palette
 let seed=id+78
 const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 const many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
 const herbs=(x,y,count,r)=>many(count,()=>`<g transform="translate(${x+(rand()-.5)*r} ${y+(rand()-.5)*r}) rotate(${rand()*360})">
 <ellipse rx="4" ry="2.6" fill="#d3e582" stroke="${rand()>.5?'#328052':'#438244'}" stroke-width="2.6"/></g>`)
 const noodles=`<circle r="101" fill="#aa481e"/><circle r="97" fill="#dc7531"/>
 ${many(11,i=>`<g fill="none" transform="rotate(${i*32.73})">
 ${many(4,j=>`<path d="M -80 9 Q -64 -${90-j*10} 0 -${76-j*5} T 79 -5 Q 28 26 -43 10 T -54 55" stroke="${['#b75615','#f7bc43','#ffe39b','#efac3c'][j]}" stroke-width="${j===0?8:4}" stroke-linecap="round"/>`)}</g>`)}
 <g transform="translate(-52 11) rotate(-15)">
 ${many(3,i=>`<g transform="rotate(${54*i-60})"><path fill="#297349" d="M0 6Q-40-22-18-44Q-40-77 4-80Q42-78 21-40Q30-28 0 6Z"/><path d="M0 6V-67M0-29L-17-52M0-43L17-58" fill="none" stroke="#afd462" stroke-width="5"/></g>`)}</g>
 <g transform="translate(41 -34) rotate(20)" filter="url(#dishShadow)">
 <path d="M-41-4Q-42-29-20-35Q-7-55 20-39Q48-40 44-12Q56 5 38 19Q38 50 3 44Q-26 53-32 25Q-52 18-41-4Z" fill="#fffdf1" stroke="#ffe3a1" stroke-width="3"/>
 <circle r="24" fill="url(#yolk)"/><path d="M-18-6Q-16-15-5-17" stroke="#fff9cf" stroke-width="4" fill="none" stroke-linecap="round"/></g>
 ${many(3,i=>`<g transform="translate(${-13+i*27} ${67-i*i*4}) rotate(${20-i*22})"><ellipse rx="19" ry="17" fill="#c64024"/><ellipse cy="-3" rx="18" ry="16" fill="#f05928"/><path d="M-12-6q2-7 10-8" stroke="#ffb77a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="m0 0-5-4 6 2 5-5-1 6 4 5-6-2-7 4Z" fill="#397747"/></g>`)}
 ${herbs(-4,3,19,51)}${herbs(-10,-63,9,25)}`
 const dumplings=`<circle r="103" fill="#f1e6cd"/>
 ${many(9,i=>`<g transform="rotate(${i*40+3}) translate(0 -71)" filter="url(#dishShadow)">
 <path d="M-25-10Q-6-31 21-15Q34-8 18 9Q0 33-21 6Z" fill="url(#dough)" stroke="#d59d54" stroke-width="1.5"/>
 <path d="M-24-8Q-21-18-12-14Q-10-22-5-16Q0-22 7-16Q12-21 15-14Q23-17 23-8" fill="none" stroke="#fff2c9" stroke-width="6" stroke-linecap="round"/>
 <path d="M-13-13L-7-6M-6-16L-2-7M5-16L4-8M14-14L10-7" fill="none" stroke="#dbaa67" stroke-width="2.2" stroke-linecap="round"/>
 <path d="M-12 6Q0 17 11 6" fill="none" stroke="#f6b550" stroke-width="3.5" stroke-linecap="round"/>
 </g>`)}
 <g filter="url(#dishShadow)"><circle r="38" fill="#ffffef"/><circle r="34" fill="#204e48"/><circle r="31" fill="#9f3316"/><circle r="28" fill="#6c2417"/></g>
 ${herbs(-5,-4,10,25)}${herbs(-39,15,7,35)}${herbs(55,37,8,40)}`
 const isNoodles=id%2===0
 return `<svg class="place" aria-hidden="true" viewBox="0 0 408 290" preserveAspectRatio="xMidYMid slice">
 <defs>
 <pattern id="check" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-9)">
 <rect width="44" height="44" fill="${cream}"/><path d="M0 11h44M11 0v44" stroke="${cloth}" opacity=".35" stroke-width="22"/><rect width="22" height="22" fill="${cloth}" opacity=".45"/></pattern>
 <radialGradient id="yolk" cx=".36" cy=".27" r=".72"><stop stop-color="#ffdf60"/><stop offset="1" stop-color="#ff9016"/></radialGradient>
 <radialGradient id="dough" cx=".4" cy=".2" r=".72"><stop stop-color="#fffdf0"/><stop offset=".68" stop-color="#ffe19c"/><stop offset="1" stop-color="#edaa4c"/></radialGradient>
 <filter id="dishShadow" x="-30%" y="-30%" width="170%" height="180%"><feDropShadow dx="2" dy="4" stdDeviation="3" flood-color="#5a331c" flood-opacity=".36"/></filter>
 </defs>
 <rect width="408" height="290" fill="url(#check)"/>
 <g transform="translate(378 5)" filter="url(#dishShadow)"><circle r="57" fill="#fffde9"/><circle r="49" fill="#d98b2f"/><circle r="44" fill="#f8b947"/><path d="M-37 10Q-35 26-20 32" fill="none" stroke="#ffe7a2" stroke-width="6" stroke-linecap="round"/></g>
 <path d="M-10 246 148 214 186 300H-10Z" fill="${rim}"/><path d="M-10 258 148 226" stroke="#fff8d1" stroke-width="2" stroke-dasharray="4 3"/>
 <g transform="translate(183 145)">
 <circle r="130" fill="#fffced" filter="url(#dishShadow)"/><circle r="121" stroke="${rim}" stroke-width="3" fill="none"/>
 <circle r="114" stroke="${rim}" stroke-width="7" stroke-dasharray="2 15.05" fill="none"/>
 <circle r="105" stroke="${rim}" stroke-width="1.5" fill="none"/>
 ${isNoodles?noodles:dumplings}
 ${many(60,()=>`<ellipse transform="rotate(${rand()*360}) translate(${rand()*89+3} 0) rotate(${rand()*180})" rx="2.6" ry="1.3" fill="${rand()>.45?'#37281b':'#fff5cf'}"/>`)}
 </g>
 <g transform="translate(388 79) rotate(17)" filter="url(#dishShadow)">
 <rect x="-39" y="135" width="70" height="18" fill="#fff7d6" rx="8"/>
 ${many(2,i=>`<g transform="translate(${i*20-14} 0) rotate(${i*2-1})"><path d="M-6 0h12L3 225h-6Z" fill="#542917"/><path d="M-5 9h10M-5 16h10M-5 52h10" fill="none" stroke="#ffce6f" stroke-width="4"/><path d="M-5 23h10v23H-5Z" fill="#b84329"/></g>`)}
 </g></svg>`
}
// The album uses saved meals in the selected period. Only the memory fields are shared.
let photoIndex=0,albumKey='',albumURL='',coverRequest=0,lastPage=''
const pad=n=>String(n).padStart(2,'0')
const motion=(el,frames,duration,easing='cubic-bezier(.2,.76,.2,1)')=>{
 if(!reduced.matches&&el?.animate)el.animate(frames,{duration,easing})
}
function surprise(){
 const others=report.rows.filter(({m})=>m.id!==selectedMeal)
 if(!others.length)return
 selectedMeal=others[Math.floor(Math.random()*others.length)].m.id
 renderJournal(1);twist()
 const chosen=meal(selectedMeal)
 const days=Math.round((Date.parse(today())-Date.parse(chosen.date))/86400000)
 const stamp=$('#timeStamp')
 stamp.innerHTML=icon(spaces[chosen.space].icon)+(days>1?days+' 天前':days===1?'昨天':days===0?'今天':dateText(chosen.date))
 stamp.hidden=false
 if(reduced.matches||!stage.animate)return
 stamp.animate([{opacity:0,transform:'rotate(-19deg) scale(1.65)'},
  {offset:.55,opacity:1,transform:'rotate(-9deg) scale(.90)'},{opacity:1,transform:'rotate(-9deg) scale(1)'}],
  {duration:310,delay:425,fill:'backwards',easing:'cubic-bezier(.4,.02,.4,1)'})
 // The two backing cards fan out while the new polaroid turns face up.
 stage.querySelectorAll('.cover-sheet').forEach(el=>el.remove())
 for(const dir of [-1,1]){
  const card=document.createElement('i')
  card.className='cover-sheet';card.setAttribute('aria-hidden','true')
  stage.append(card)
  const shuffle=card.animate([{opacity:.6,transform:'rotate(2deg)'},
   {offset:.42,opacity:1,transform:`translate(${dir*9}%,-2%) rotate(${dir*13}deg)`},
   {opacity:0,transform:'translate(0,3%) rotate(2deg)'}],
   {duration:710,easing:'cubic-bezier(.36,.05,.33,1)'})
  shuffle.oncancel=shuffle.onfinish=()=>card.remove()
 }
}
function turnPage(step){
 if(!report||report.rows.length<2)return
 const rows=report.rows,index=rows.findIndex(r=>r.m.id===selectedMeal)
 selectedMeal=rows[(index-step+rows.length)%rows.length].m.id
 renderJournal(step);twist(step)
}
// Receipts are a view over the original attachments, never part of shared memory.
function cardPhotos(m){
 return memoryOf(m).photos
}
function cardPhotoName(m,key){
 const i=m?.pics.indexOf(key)??-1
 return i>=0?'凭证 '+(i+1):'聚餐照 '+(memoryOf(m).photos.indexOf(key)+1)
}
function chooseSnap(i){
 if(photoIndex===i)return
 const m=meal(selectedMeal),direction=i>photoIndex?1:-1
 if(!m||!cardPhotos(m)[i])return
 photoIndex=i;drawCover(m,direction)
}
function revealCover(direction){
 const card=$('#paperCover')
 card.getAnimations().forEach(a=>a.cancel())
 motion(card,[{transform:`perspective(1000px) translateX(${direction*15}%) rotateY(${-direction*84}deg) rotateZ(${direction*8}deg) scale(.88)`,opacity:.24},
 {offset:.66,transform:`perspective(1000px) translateX(0) rotateY(${direction*7}deg) rotateZ(-4deg) scale(1.025)`,opacity:1},
 {transform:'rotate(-3deg)'}],620)
}
async function drawCover(m,direction=0){
 const frame=$('#paperCover'),zoom=$('#zoomCover'),film=$('#film'),keys=cardPhotos(m)
 if(photoIndex>=keys.length)photoIndex=coverIndex(memoryOf(m))
 const request=++coverRequest,key=keys[photoIndex]
 const receipt=!!key&&m.pics.includes(key)
 const name=key?cardPhotoName(m,key):''
 zoom.title='放大查看'+name
 zoom.setAttribute('aria-label',zoom.title)
 const tag=receipt?`<span class="receipt-tag" title="凭证只在记账时显示，不随日记分享">${icon('receipt')}凭证</span>`:''
 film.innerHTML=tag+(keys.length<2?'':keys.map((k,i)=>`<button class="${m.pics.includes(k)?'is-receipt':''}" data-act="pickSnap" data-id="${i}" title="${cardPhotoName(m,k)}" aria-label="${cardPhotoName(m,k)}" aria-pressed="${i===photoIndex}"></button>`).join('')+`<small>${photoIndex+1} / ${keys.length}</small>`)
 if(albumKey!==key||!key){
  if(albumURL)URL.revokeObjectURL(albumURL)
  albumKey='';albumURL='';zoom.hidden=true
  if(!key){
   const plate='plate-'+plateFor(m)
   if(frame.dataset.cover!==plate){
    frame.innerHTML=tableArt(plateFor(m))
    frame.dataset.cover=plate
   }
  }else{
   frame.dataset.cover='';frame.replaceChildren()
   let url=''
   try{
    const file=await readPhoto(key)
    if(request!==coverRequest)return
    url=URL.createObjectURL(file)
    const img=new Image()
    img.alt=''
    img.src=url
    await img.decode()
    if(request!==coverRequest){URL.revokeObjectURL(url);return}
    frame.replaceChildren(img);zoom.hidden=false
    albumURL=url;albumKey=key
   }catch(e){
    if(url)URL.revokeObjectURL(url)
    if(request===coverRequest)frame.textContent='照片读取失败，请检查备份'
    return
   }
  }
 }
 if(key&&frame.querySelector('img'))frame.querySelector('img').alt=m.shop+' · '+name
 if(direction)revealCover(direction)
}
// FANDA_GRAPH_BEGIN
function orbitGraph({meals,scope,visit,options={}}){
 if(!meals.length)return
 const inline=!!options.mount
 const host=document.createElement(inline?'div':'dialog')
 host.id='mealOrbit'
 host.setAttribute('aria-label','饭搭关系图谱')
 host.style.cssText='margin:auto;padding:0;width:100vw;height:100dvh;max-height:none;max-width:none;border:none;border-radius:0;background:#050c18;color:white;overflow:hidden;animation:none'
 if(inline){
  host.id='embeddedOrbit'
  host.style.cssText='height:100%;width:100%;overflow:hidden'
  host.open=true;options.mount.replaceChildren(host)
 }else document.body.append(host)
 const root=document.createElement('div')
 host.append(root)
 const ui=root.attachShadow({mode:'open'})
 const paths={
  graph:'M6 16 11 7m3 0 4 9M8 18h8 M15 5a3 3 0 1 1-6 0a3 3 0 0 1 6 0 M8 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0M22 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0',
  meal:'M2 11h20a10 9 0 0 1-20 0ZM8 21h8M7 8Q5 6 7 4m5 4q-2-2 0-4m4 5 5-6',
  person:'M16 7a4 4 0 1 1-8 0a4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  back:'M20 12H4m6-6-6 6 6 6', close:'m6 6 12 12M6 18 18 6',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16',play:'M7 4l12 8-12 8Z',pause:'M8 5v14M16 5v14',
  reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',right:'m9 6 6 6-6 6',search:'M17 10a7 7 0 1 1-14 0a7 7 0 0 1 14 0m-2 5 6 6'
 }
 const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
 const el=s=>ui.querySelector(s)
 const types={person:'饭搭子',meal:'聚餐'}
 const colors={person:'#61ffe0',meal:'#ffcb77'}
 function model(records){
  const all=new Map(),links=[]
  function make(key,type,label){
   if(!all.has(key))all.set(key,{key,type,label,title:label,color:colors[type],rows:[],symbol:type==='person'?null:new Path2D(paths[type])})
   return all.get(key)
  }
  const duplicates=new Map()
  const showYear=new Set(records.map(m=>m.date.slice(0,4))).size>1
  for(const m of records){
   const date=m.date.slice(showYear?0:5).replaceAll('-','.')
   const label=date+'：'+m.shop
   const occurrence=(duplicates.get(label)||0)+1
   duplicates.set(label,occurrence)
   const suffix=occurrence===1?'':' · '+occurrence
   const dinner=make('meal:'+m.id,'meal',label+suffix)
   dinner.title=m.date+'：'+m.shop+suffix
   dinner.rows.push(m);m.node=dinner
   m.people=m.members.map(({id,name})=>{
    const p=make('person:'+id,'person',name)
    p.rows.push(m);links.push([p,dinner]);return p
   })
  }
  return {all,links}
 }
 // The visit history is separate from the path supported by the current diary.
 function relationships(edges){
  const adj=new Map()
  function add(a,b){
   if(!adj.has(a))adj.set(a,new Set())
   adj.get(a).add(b)
  }
  for(const [a,b] of edges){add(a,b);add(b,a)}
  return (start,end)=>{
   if(!start||start===end)return {path:[end],options:[]}
   const options=[...adj.get(start)||[]].filter(v=>v.type==='meal'&&adj.get(end)?.has(v))
   if(options.length)return {path:[start,options[0],end],options}
   const seen=new Map([[start,null]]),queue=[start]
   for(const node of queue){
    for(const next of adj.get(node)||[]){
     if(seen.has(next))continue
     seen.set(next,node)
     if(next===end){
      const path=[]
      for(let v=end;v;v=seen.get(v))path.push(v)
      return {path:path.reverse(),options}
     }
     queue.push(next)
    }
   }
   return {path:[],options}
  }
 }
 function relation(a){return a.type==='person'?'参加':'参与者'}
 const {all,links}=model(meals),list=Array.from(all.values()),connect=relationships(links)
 const home=list.filter(n=>n.type==='person').sort((a,b)=>b.rows.length-a.rows.length)[0]||meals[0].node


// Layout is expressed in world space. Keep the selected node at the origin.
function arrange(nodes, links, focus, route=[]) {
 const near = new Set()
 for (const [a,b] of links) {
  if (a===focus) near.add(b)
  if (b===focus) near.add(a)
 }
 const close=nodes.filter(n=>near.has(n)),far=nodes.filter(n=>!near.has(n)&&n!==focus)
 const places=new Map([[focus,[0,0,0]]])
 function ring(group,radius,phase){
  group.forEach((n,i)=>{
   const angle=i*2*Math.PI/group.length+phase
   const z=.22*Math.sin(2*angle+.37)+.08*Math.cos(3*angle)
   places.set(n,[Math.cos(angle)*radius,Math.sin(angle)*radius,z*radius])
  })
 }
 // A single turn reads left to right: origin, shared meal, destination.
 const preferred=route.slice(0,-1).reverse()
 const rank=n=>preferred.includes(n)?preferred.indexOf(n):Infinity
 if(preferred.length){
  close.sort((a,b)=>rank(a)-rank(b));far.sort((a,b)=>rank(a)-rank(b))
 }
 ring(close,far.length?(focus.type==='person'&&far.length<=5?.68:.57):.82,preferred.length?Math.PI+.22:-Math.PI/2+.18)
 ring(far,1,preferred.length>1?Math.PI-.14:-Math.PI/2-.2)
 return places
}
// Attendance is keyed by person identity and meal identity, never by names or dates.
function sharedView(selection,list,exclusive=false){
 const members=[...new Set(selection.filter(n=>n?.type==='person'))]
 if(!members.length)return null
 const attendance=members.map(p=>new Set(p.rows))
 const shared=members[0].rows.filter(m=>attendance.every(set=>set.has(m))&&
  (!exclusive||(m.count??m.people.length)===members.length)).map(m=>m.node)
 const lit=new Set([...members,...shared])
 const visible=[...lit]
 for(const n of list){
  if(visible.length>=Math.max(44,lit.size+4))break
  if(!lit.has(n))visible.push(n)
 }
 return {members,shared,lit,visible}
}
function arrangeGroup({members,shared,lit,visible}){
 const positions=new Map(),size=members.length
 members.forEach((node,i)=>{
  if(size===1)positions.set(node,[0,0,0])
  else if(size===2)positions.set(node,[i?.36:-.36,0,0])
  else if(size<=4){
   const x=size===3&&i===2?0:i%2?.245:-.245
   positions.set(node,[x,i<2?-.28:.28,0])
  }else{
   const angle=2*Math.PI*i/size-Math.PI/2
   positions.set(node,[.42*Math.cos(angle),.46*Math.sin(angle),.12*Math.cos(2*angle)])
  }
 })
 const count=shared.length
 // Leave the space between the outer meals clear for the selected people.
 shared.forEach((node,i)=>{
  if(size>=3&&count<=8){
   const left=i%2===0,rows=left?Math.ceil(count/2):Math.floor(count/2)
   const y=rows===1?0:(Math.floor(i/2)/(rows-1)-.5)*(rows===2?1.12:1.58)
   positions.set(node,[(left?-1:1)*(.9-.24*y*y),y,.05*Math.cos(i)])
   return
  }
  const upper=Math.ceil(count/2)
  const angle=i<upper?Math.PI*(1+(i+.5)/upper):Math.PI*(i-upper+.5)/(count-upper)
  const radius=count>12?.72+.16*Math.cos(i*2.4):.81
  const depth=count>12?.35*Math.sin(i*2.4):.09*Math.sin(2*angle)
  positions.set(node,[Math.cos(angle)*radius,Math.sin(angle)*radius,depth])
 })
 const rest=visible.filter(n=>!lit.has(n))
 rest.forEach((n,i)=>{
  const angle=(i+.3)*2*Math.PI/rest.length
  positions.set(n,[1.12*Math.cos(angle),1.1*Math.sin(angle),-.49])
 })
 return positions
}
function swivel(start,end,p){
 const q=1-(1-p)**4*(4*p+1),a=(1-q)*1.17,b=-q*1.17
 const x=(1-q)*(start[0]*Math.cos(b)-start[1]*Math.sin(b))+q*(end[0]*Math.cos(a)-end[1]*Math.sin(a))
 const y=(1-q)*(start[1]*Math.cos(b)+start[0]*Math.sin(b))+q*(end[1]*Math.cos(a)+end[0]*Math.sin(a))
 return [x,y,start[2]+(end[2]-start[2])*q+Math.sin(q*Math.PI)*.34*(start[0]-end[0])]
}
function rotate([x,y,z],yaw,pitch){
 const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch)
 const depth=z*a-x*b
 return [x*a+z*b,y*c-depth*d,y*d+depth*c]
}


// Reserve the middle for the full photograph. Attendees flank it, other meals stay accessible.
function portraitSlots(nodes,meal){
 const diners=nodes.filter(n=>n.type==='person'&&meal.rows[0].people.includes(n))
 const rest=nodes.filter(n=>n!==meal&&!diners.includes(n))
 const slots=new Map([[meal,[.5,.5]]])
 diners.forEach((n,i)=>{
  const rows=i%2?Math.floor(diners.length/2):Math.ceil(diners.length/2)
  const y=rows===1?.5:.28+.44*Math.floor(i/2)/(rows-1)
  slots.set(n,[i%2?.863:.137,y])
 })
 rest.forEach((n,i)=>{
  const count=i%2?Math.floor(rest.length/2):Math.ceil(rest.length/2)
  const u=.06+.88*(Math.floor(i/2)+.5)/count
  slots.set(n,[i%2?u<.5?u*.72:1-(1-u)*.72:u,i%2?.92:.075])
 })
 return slots
}
function spaceScene(canvas,nodes,links,onPick){
 const ctx=canvas.getContext('2d'),tau=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 let width,height,ratio,frame=0,elapsed=0,last=0,yaw=0,pitch=0,zoom=1,goal=1,spin=false
 let vx=0,vy=0,drag,hover,selected,targets,from,transition=-1,disposed=false
 const stars=Array.from({length:420},(_,i)=>[Math.sin(i*824.8)*.57,Math.sin(i*16.612)*.56,i%7])
 let asleep=false
 const redraw=()=>{if(!frame&&!disposed&&!asleep)frame=requestAnimationFrame(draw)}
 function resize(){
  width=canvas.clientWidth;height=canvas.clientHeight;ratio=Math.min(2,devicePixelRatio||1)
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
  ctx.setTransform(ratio,0,0,ratio,0,0);redraw()
 }
 const observer=new ResizeObserver(resize)
 observer.observe(canvas);resize()
 let route=[],lit=new Set(),diners=new Set(),pulse=0
 let portrait=null,slots,retreat=null,started=0
 function framePhoto(node){
  if(portrait===node)return
  retreat=node||reduced.matches?null:new Map(nodes.filter(n=>Number.isFinite(n.x)).map(n=>[n,[n.x,n.y,n.r]]))
  portrait=node
  slots=node?portraitSlots(nodes,node):null
  started=performance.now()
  hover=null;redraw()
 }
 let group=null,replayIndex=-1
 const primary=n=>n===selected||!!group?.members.includes(n)
 function focus(node,visibleNodes,edges,path,comparison=null,index=-1){
  replayIndex=index
  group=comparison
  route=path;lit=group?.lit||new Set(path);pulse=elapsed
  diners=new Set(node.type==='meal'?node.rows[0].people:[])
  nodes=visibleNodes;links=edges
  from=new Map(nodes.map(n=>[n,n.world?rotate(n.world,yaw,pitch):[0,0,0]]))
  selected=node;targets=group?arrangeGroup(group):arrange(nodes,links,node,path);transition=performance.now()
  // Bring a new meal in along the orbit instead of stacking it on the previous one.
  if(replayIndex>0&&!reduced.matches)from.set(node,[.83,-.32,-.24])
  const weight=new Map()
  for(const [p,m] of edges)if(node.type==='person'&&m.rows[0].people.includes(node))weight.set(p,(weight.get(p)||0)+1)
  for(const n of nodes){n.trail=[];n.affinity=Math.min(1,(weight.get(n)||0)/6)}
  vx=vy=yaw=pitch=0;goal=1;hover=null;redraw()
 }
 function circle(x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,tau)}
 function halo(x,y,r,color,alpha){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color+alpha);g.addColorStop(1,color+'00')
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
 }
 function bead(n){
  const {x,y,r,color}=n
  const active=primary(n),hot=n===hover
  ctx.save();ctx.translate(x,y)
  halo(0,0,r*(active?2.45:2),color,active?'65':hot?'82':'35')
  if(active||hot){
   ctx.save()
   ctx.rotate(elapsed*.00034)
   circle(0,0,r+9);ctx.strokeStyle=color+'94';ctx.lineWidth=1
   ctx.setLineDash([16,5,3,5,3,10,34,5]);ctx.stroke()
   ctx.setLineDash([]);circle(0,0,r+15);ctx.strokeStyle=color+'3a';ctx.stroke()
   circle(r+15,0,2.5);ctx.fillStyle='#ffffff';ctx.fill()
   ctx.restore()
  }
  const grad=ctx.createRadialGradient(-r*.3,-r*.4,r*.04,0,0,r)
  grad.addColorStop(0,color+'85');grad.addColorStop(.62,color+'2b');grad.addColorStop(.82,color+'20');grad.addColorStop(1,color+'66')
  circle(0,0,r);ctx.fillStyle='#081524';ctx.fill();ctx.fillStyle=grad;ctx.fill()
  ctx.lineWidth=active?2:1.3;ctx.strokeStyle=color;ctx.stroke()
  if(n.image?.naturalWidth){
   ctx.save();circle(0,0,r-2.5);ctx.clip()
   const s=Math.min(n.image.naturalWidth,n.image.naturalHeight)
   ctx.drawImage(n.image,(n.image.naturalWidth-s)/2,(n.image.naturalHeight-s)/2,s,s,-r,-r,2*r,2*r);ctx.restore()
  }else if(n.symbol){
   ctx.save();ctx.scale(r/19,r/19);ctx.translate(-12,-12);ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=1.7;ctx.strokeStyle='#f3fffc';ctx.stroke(n.symbol);ctx.restore()
  }else{
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 '+Math.round(r*.95)+'px "Microsoft YaHei",sans-serif'
   ctx.fillStyle='#f6ffff';ctx.fillText(n.label.slice(0,1),0,0)
  }
  ctx.restore()
 }
 function thread(a,b,i){
  const direct=a===selected||b===selected,hot=hover&&(a===hover||b===hover)
  const shared=group&&lit.has(a)&&lit.has(b)
  const dx=b.x-a.x,dy=b.y-a.y,k=(i%2?1:-1)*(direct?.15:.09)
  const x=shared?a.x+dx*.39:(a.x+b.x)/2-dy*k
  const y=shared?a.y+dy*.88:(a.y+b.y)/2+dx*k
  const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y)
  g.addColorStop(0,a.color);g.addColorStop(1,b.color)
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(x,y,b.x,b.y)
  const atTable=direct&&selected.type==='meal'
  ctx.strokeStyle=g
  if(portrait){
   const belongs=b===portrait
   ctx.globalAlpha=belongs?.95:hot?.6:.085
   ctx.lineWidth=belongs?1.9:.9;ctx.stroke()
  }else if(!group){
   ctx.globalAlpha=hot?.99:atTable?.8:route.length>1?(direct?.28:.12):direct?.72:hover?.09:.19+.36*a.affinity
   ctx.lineWidth=hot?2:atTable?1.9:direct?1.35:.75+a.affinity*1.05;ctx.stroke()
  }
  if(group&&!portrait){
   ctx.globalAlpha=shared?(hot?1:.8):.065
   ctx.lineWidth=shared?2:1
   if(shared){ctx.globalAlpha=.12;ctx.lineWidth=7;ctx.stroke();ctx.globalAlpha=hot?1:.82;ctx.lineWidth=2}
   ctx.stroke()
  }
  if((portrait?b===portrait:group?shared:(direct&&route.length<2||hot))&&!reduced.matches){
   const t=(elapsed*.00023+i*.382)%1,u=1-t
   const px=a.x*u*u+2*x*t*u+b.x*t*t,py=a.y*u*u+2*y*t*u+b.y*t*t
   halo(px,py,9,a.color,'cc');circle(px,py,1.9);ctx.fillStyle='#ffffff';ctx.fill()
  }
  ctx.globalAlpha=1
 }
 function trace(a,b,i){
  const dx=b.x-a.x,dy=b.y-a.y
  const bend=i%2?-.13:.13,x=(a.x+b.x)/2-dy*bend,y=(a.y+b.y)/2+dx*bend
  const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y)
  g.addColorStop(0,a.color);g.addColorStop(.53,'#edfffa');g.addColorStop(1,b.color)
  ctx.save();ctx.strokeStyle=g
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(x,y,b.x,b.y)
  ctx.globalAlpha=.16;ctx.lineWidth=8;ctx.stroke()
  ctx.globalAlpha=.96;ctx.lineWidth=2.3;ctx.stroke()
  const point=t=>[(1-t)**2*a.x+2*(1-t)*t*x+t*t*b.x,(1-t)**2*a.y+2*(1-t)*t*y+t*t*b.y]
  const progress=(Math.max(0,elapsed-pulse-540)/740)%(route.length-.55)-i
  if(!reduced.matches&&progress>=0&&progress<=1){
   const [px,py]=point(progress)
   halo(px,py,17,'#adfff1','dd');circle(px,py,3.2);ctx.fillStyle='#fff';ctx.fill()
  }
  if(Math.hypot(dx,dy)>a.r+b.r+32){
   const [mx,my]=point(.5)
   ctx.translate(mx,my);ctx.rotate(Math.atan2(dy,dx))
   ctx.beginPath();ctx.moveTo(-5,-5);ctx.lineTo(2,0);ctx.lineTo(-5,5)
   ctx.strokeStyle='#082837';ctx.lineWidth=5;ctx.stroke()
   ctx.strokeStyle='#ecffff';ctx.lineWidth=2.4;ctx.stroke()
  }
  ctx.restore()
 }
 function draw(time){
  frame=0
  if(!width||!height||!selected)return
  const dt=Math.min(42,time-(last||time));last=time
  if(!reduced.matches)elapsed+=dt
  const t=reduced.matches||transition<0?1:clamp((time-transition)/820,0,1)
  if(!drag){
   if(!portrait){yaw+=dt*(vx+(spin?.00026:0));pitch=clamp(pitch+dt*vy,-1.34,1.34)}
   vx*=Math.exp(-dt/240);vy*=Math.exp(-dt/240)
  }
  zoom=reduced.matches?goal:zoom+(goal-zoom)*(1-Math.exp(-dt/82))
  const cx=width/2,cy=height*.478
  const rx=Math.max(46,(width*.44-20)*zoom),ry=Math.max(46,(height*.43-19)*zoom)
  const unit=clamp(Math.min(width/690,height/570),.6,1.18)*Math.sqrt(zoom)
  ctx.clearRect(0,0,width,height)
  for(const [sx,sy,s] of stars){
   ctx.fillStyle='rgba(180,219,255,'+(.11+s*.056+.09*Math.sin(elapsed*.001+sx*68))+')'
   ctx.fillRect(cx+sx*width+Math.sin(yaw+sy)*s,cy+sy*height+pitch*s,.65+s*.15,.65+s*.15)
  }
  ctx.save();ctx.translate(cx,cy)
  if(canvas.dataset?.inline||replayIndex>=0||portrait){
   // Two fine bands twist around the same axis as the meal nodes.
   const phase=elapsed*.00032
   for(let j=0;j<17;j++){
    const band=(j-8)/8
    ctx.beginPath()
    for(let k=0;k<=112;k++){
     const a=k*tau/112,v=band*.052*Math.sin(a+phase)
     const [x,y,z]=rotate([Math.cos(a)*(1.065+v),Math.sin(a)*(.88+v)+.14*Math.sin(2*a+phase),.18*Math.cos(2*a)+band*.1],yaw,pitch)
     ctx.lineTo(x*rx/(1-z*.27),y*ry/(1-z*.27))
    }
    ctx.lineWidth=.75;ctx.strokeStyle=j===8?'#96ffe448':j<8?'#6bffdc17':'#ecce8316';ctx.stroke()
   }
   ctx.lineWidth=1
  }
  for(const factor of [.57,1,1.08]){
   ctx.beginPath()
   for(let j=0;j<=96;j++){
    const a=tau*j/96
    const [x,y,z]=rotate([Math.cos(a)*factor,Math.sin(a)*factor,factor*(.22*Math.sin(2*a+.37)+.08*Math.cos(3*a))],yaw,pitch)
    ctx.lineTo(x*rx/(1-z*.3),y*ry/(1-z*.3))
   }
   ctx.setLineDash(factor===1.08?[1,8]:[3,6]);ctx.strokeStyle='#8acce330';ctx.stroke()
  }
  ctx.restore()
  const photoProgress=reduced.matches?1:1-Math.pow(1-clamp((time-started)/440,0,1),3)
  if(photoProgress>=1)retreat=null
  for(const n of nodes){
   n.world=t===1?targets.get(n):swivel(from.get(n),targets.get(n),t)
   const [x,y,z]=rotate(n.world,yaw,pitch),s=1/(1-z*.3)
   n.x=cx+x*s*rx;n.y=cy+y*s*ry;n.z=z
   n.r=(primary(n)?(group?Math.max(15,Math.min(34,56/Math.sqrt(group.members.length))):40):n===hover?29:group&&!lit.has(n)?14:n.image?25:19)*unit*s
   if(portrait){
    const [u,v]=slots.get(n)
    n.x+=(width*u-n.x)*photoProgress;n.y+=(height*v-n.y)*photoProgress
    if(n!==portrait){
     const attendee=portrait.rows[0].people.includes(n)
     const r=attendee?clamp(width/34,14,24):clamp(height*.045,8,18)
     n.r+=(r-n.r)*photoProgress
    }
   }
   if(retreat?.has(n)){
    const [a,b,r]=retreat.get(n),mix=1-photoProgress
    n.x+=(a-n.x)*mix;n.y+=(b-n.y)*mix;n.r+=(r-n.r)*mix
   }
   if(t<1||drag||Math.abs(vx)+Math.abs(vy)>.00025)n.trail.push([n.x,n.y,time])
   while(n.trail.length&&time-n.trail[0][2]>145)n.trail.shift()
   if(n.trail.length>1){
    const [a,b]=n.trail[0],g=ctx.createLinearGradient(a,b,n.x,n.y)
    g.addColorStop(0,n.color+'00');g.addColorStop(1,n.color+'b5')
    ctx.beginPath()
    for(const [tx,ty] of n.trail)ctx.lineTo(tx,ty)
    ctx.strokeStyle=g;ctx.lineWidth=n===selected?4:2;ctx.stroke();ctx.lineWidth=1
   }
  }
  const order=nodes.slice().sort((a,b)=>a.z-b.z)
  const tracing=route.length>1
  for(let i=0;i<links.length;i++){
   const [a,b]=links[i]
   if(tracing&&lit.has(a)&&lit.has(b))continue
   thread(a,b,i)
  }
  for(const n of order)if(n!==selected&&!lit.has(n)){
   ctx.globalAlpha=portrait&&portrait.rows[0].people.includes(n)?1:group&&n!==hover?.28:tracing&&n!==hover&&!diners.has(n)?.56:1;bead(n);ctx.globalAlpha=1
  }
  for(let i=1;i<route.length;i++)trace(route[i-1],route[i],i-1)
  for(const n of group?group.shared:route)if(n!==selected){
   bead(n);circle(n.x,n.y,n.r+5);ctx.strokeStyle=n.color;ctx.lineWidth=1.4;ctx.stroke()
  }
  ctx.lineWidth=1
  if(group)for(const person of group.members)if(person!==selected)bead(person)
  bead(selected)
  const boxes=[]
  ctx.textAlign='center';ctx.textBaseline='middle'
  const sequence=[...new Set([selected,...(group?.members||[]),hover,...(group?group.shared:route),...diners,...order.reverse()].filter(Boolean))]
  for(const n of sequence){
   n.box=null
   if(portrait&&(n===portrait||(!portrait.rows[0].people.includes(n)&&n!==hover)))continue
   const active=primary(n),hot=n===hover,size=active?16:hot?14:width<500?12:14
   if(group&&!lit.has(n)&&!hot&&n.type==='meal')continue
   ctx.font=(active||hot?'bold ':'500 ')+size+'px "Microsoft YaHei",sans-serif'
   const limit=active||hot?width-24:Math.min(width*.38,205)
   let label=n.label
   if(ctx.measureText(label).width>limit){
    const letters=Array.from(label)
    while(letters.length>1&&ctx.measureText(letters.join('')+'…').width>limit)letters.pop()
    label=letters.join('')+'…'
   }
   const half=ctx.measureText(label).width/2+5,h=size/2+3
   const center=clamp(n.x,half+3,width-half-3)
   if(Math.abs(center-n.x)>half)continue
   const gap=(n.r+(active?30:16))*(active&&group?.members.length>=3&&n.y<cy?-1:1)
   const positions=[[center,n.y+gap],[center,n.y-gap],[center,n.y+Math.sign(gap)*(n.r+14)]]
   if(!active){
    const dx=n.r+half+8
    positions.push([n.x+dx,n.y],[n.x-dx,n.y])
   }
   for(const [x,y] of positions){
    if(x<half||x>width-half)continue
    if(y<h||y>height-h)continue
    if(!hot&&(boxes.some(b=>Math.abs(x-b.x)<half+b.half&&Math.abs(y-b.y)<h+b.h)||
     nodes.some(o=>o!==n&&(!group||lit.has(o))&&Math.abs(o.x-x)<o.r+half&&Math.abs(o.y-y)<o.r+h)))continue
    boxes.push(n.box={x,y,half,h})
    if(n.type==='meal'){
     ctx.fillStyle='#071220e6';ctx.beginPath();ctx.roundRect(x-half,y-h,half*2,h*2,6);ctx.fill()
    }
    ctx.lineWidth=4;ctx.lineJoin='round';ctx.strokeStyle='#07101fe6';ctx.strokeText(label,x,y)
    ctx.fillStyle=active||hot?'#ffffff':lit.has(n)||diners.has(n)?n.color:group?'#728599':tracing?'#98aabc':'#deebf9';ctx.fillText(label,x,y);break
   }
  }
  if(!reduced.matches||spin||Math.abs(vx)+Math.abs(vy)>.0001)redraw()
 }
 function hit(e){
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
  return nodes.filter(n=>Math.hypot(x-n.x,y-n.y)<Math.max(n.r+4,18)||(n.box&&Math.abs(n.box.x-x)<n.box.half&&Math.abs(n.box.y-y)<n.box.h))
   .sort((a,b)=>a===selected?-1:b===selected?1:b.z-a.z)[0]
 }
 canvas.onpointerdown=e=>{
  if(e.button||drag)return
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,dist:0}
  vx=vy=0;canvas.style.cursor='grabbing'
 }
 canvas.onpointermove=e=>{
  if(!drag){
   hover=hit(e);canvas.style.cursor=hover?'pointer':'grab';canvas.title=hover?.title||'';redraw();return
  }
  if(e.pointerId!==drag.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,dt=Math.max(9,e.timeStamp-drag.time)
  const f=3.8/Math.max(300,Math.min(width,height))
  if(portrait&&drag.dist+Math.hypot(dx,dy)>=5)foldPhoto()
  drag.dist+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY;drag.time=e.timeStamp
  yaw+=dx*f;pitch=clamp(pitch-dy*f,-1.34,1.34)
  vx=clamp(dx*f/dt,-.005,.005);vy=clamp(-dy*f/dt,-.004,.004);hover=null;redraw()
 }
 canvas.onpointerup=canvas.onpointercancel=e=>{
  if(!drag||e.pointerId!==drag.id)return
  if(reduced.matches||e.timeStamp-drag.time>75||drag.dist<5)vx=vy=0
  const n=drag.dist<5&&e.type==='pointerup'&&hit(e)
  drag=null;canvas.style.cursor='grab'
  if(n)onPick(n)
  else if(portrait&&e.type==='pointerup')foldPhoto()
  redraw()
 }
 canvas.onpointerleave=()=>{hover=null;redraw()}
 function scale(d){if(portrait)foldPhoto();goal=clamp(goal*d,.56,2.6);redraw()}
 canvas.onwheel=e=>{if(canvas.dataset?.inline&&!e.ctrlKey)return;e.preventDefault();scale(Math.exp(-clamp(e.deltaY,-100,100)*.0018))}
 return {focus,framePhoto,scale,redraw,sleep(value){asleep=value;if(!value)redraw()},spin(v){spin=v;redraw()},turn(x,y){if(portrait)foldPhoto();yaw+=x;pitch=clamp(pitch+y,-1.34,1.34);redraw()},
  stop(){disposed=true;observer.disconnect();cancelAnimationFrame(frame)}}
}

 ui.innerHTML=`<style>
 *{box-sizing:border-box}
 :host{color:#eaf4ff;font:16px/1.5 "Microsoft YaHei",system-ui,sans-serif;--dim:#a0b4cb;--edge:#91bad328;--mint:#75ffe1}
 main{height:100dvh;display:flex;flex-direction:column;background:radial-gradient(ellipse at 34% 48%,#10303b87,transparent 47%),radial-gradient(ellipse at 65% 85%,#201a4669,transparent 58%),#060d19;color:#f1f8ff}
 button,input{font:inherit;outline-offset:3px;color:inherit}
 button{cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;background:transparent;border:0;padding:0;min-height:38px;min-width:38px;border-radius:10px;transition:background .18s,color .18s}
 button:not(:disabled):hover,button[aria-pressed=true]{background:#94ffe915;color:var(--mint)}
 :focus-visible{outline:2px solid var(--mint)}
 [hidden]{display:none!important}
 button:disabled{opacity:.32;cursor:default}
 svg{height:18px;width:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex:none}
 header,footer,.stats,.tools,.line,.bar{display:flex;align-items:center}
 header{gap:14px;min-height:74px;padding:12px 26px;border-bottom:1px solid var(--edge)}
 .brand{height:39px;width:39px;display:grid;place-items:center;background:linear-gradient(140deg,#95ffe9,#28bfb4);border-radius:13px;color:#09332e;box-shadow:0 0 26px #54fad82b}
 .brand svg{width:24px;height:24px}
 h1,h2,p{margin:0}
 h1{font-size:19px;letter-spacing:.05em}
 #scope{border-left:1px solid #a8c9e24a;padding-left:16px;color:var(--dim);font-size:13px}
 .find{position:relative;width:min(26vw,300px);margin-left:auto}
 .find>svg{position:absolute;left:13px;top:11px;color:var(--dim)}
 input{width:100%;padding:0 14px 0 39px;border:1px solid var(--edge);border-radius:12px;height:40px;background:#101e30;font-size:13px}
 input::placeholder{color:#9bb1cb}
 #matches{position:absolute;background:#101d2f;left:0;top:45px;z-index:5;padding:8px;box-shadow:0 8px 30px #0007;border:1px solid var(--edge);border-radius:12px;width:100%;max-height:43vh;overflow:auto}
 .body{display:grid;min-height:0;flex:1;grid-template-columns:minmax(0,1fr) clamp(280px,25vw,360px);padding:0 24px 0 0}
 .left{min-width:0;min-height:0;display:flex;flex-direction:column}
 canvas{touch-action:none;cursor:grab;flex:1;width:100%;min-height:0;height:0}
 .bar{gap:20px;color:var(--dim);font-size:13px;margin:20px 0 0 30px}
 .bar span{display:flex;align-items:center;gap:7px}
 i{display:inline-block;width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 12px currentColor}
 .bar .relation{margin-left:auto;margin-right:24px;font-size:12px;letter-spacing:.04em}
 footer{padding:0 16px 22px;gap:16px;flex-direction:column-reverse;font-size:12px;color:var(--dim)}
 .tools{padding:4px;gap:3px;color:#dbe8fb;background:#112034d9;border:1px solid var(--edge);border-radius:16px;box-shadow:0 12px 26px #0003}
 #spin{font-size:13px;padding:0 12px;color:var(--mint)}
 aside{min-height:0;display:flex;flex-direction:column;margin:22px 0 24px;padding:20px;border:1px solid var(--edge);border-radius:22px;background:linear-gradient(150deg,#15293bc4,#0c1628e3 73%);overflow:auto;scrollbar-width:thin;scrollbar-color:#314966 transparent}
 .eyebrow{font-size:12px;color:var(--dim);display:flex;align-items:center;gap:8px;letter-spacing:.1em;margin:1px 0 9px}
 h2{font-size:25px;overflow-wrap:anywhere;font-weight:600}
 #sub{color:var(--dim);margin:5px 0 15px;font-size:13px}
 #photo{height:clamp(100px,20vh,213px);width:100%;object-fit:cover;border-radius:13px;display:block;flex:none}
 #visit{min-height:40px;margin-top:12px;background:#93ffe6;color:#092923;font-weight:bold}
 h3{color:var(--dim);font-size:12px;font-weight:500;letter-spacing:.1em;border-top:1px solid var(--edge);padding-top:15px;margin:16px 0 8px}
 #tags{display:flex;flex-wrap:wrap;gap:7px}
 #tags button{background:#a4ddff0b;border:1px solid var(--edge);font-size:14px;min-height:34px;padding:4px 10px;overflow-wrap:anywhere}
 .line{gap:10px;justify-content:flex-start;width:100%;text-align:left;font-size:14px;padding:6px}
 .line img,.tile{width:36px;height:36px;border-radius:10px;object-fit:cover;flex:none}
 .tile{display:grid;place-items:center;background:#ffffff09}
 .line b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .line small{display:block;color:var(--dim);font-size:12px;margin-top:2px}
 .line>svg{margin-left:auto;color:#98afc5;width:15px}
 #items{padding-bottom:4px}
 #compare{flex:none;min-height:33px;border:1px solid #58feda73;color:#95ffe4;background:#123d40;padding:0 12px;font-size:14px;font-weight:600}
 #compare[aria-pressed=true]{color:#072922;background:#93ffe6}
 #compare:hover{box-shadow:0 0 15px #68eec72b}
 #groupBar{flex:none;display:grid;gap:6px;margin:9px 22px 0 28px;color:var(--dim);font-size:13px}
 #roster,.groupTools{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
 #roster{max-height:86px;overflow:auto;padding:2px;scrollbar-width:thin}
 #groupBar label{display:inline-flex;align-items:center;gap:7px;cursor:pointer;padding:6px 10px;border:1px solid #9fbbd944;border-radius:10px;background:#102035;color:#cedbec;min-height:34px}
 #groupBar label:has(input:checked){color:#98ffe7;border-color:#66edcbac;background:#123b3d;box-shadow:inset 0 0 14px #3affce0c}
 #groupBar label:hover{border-color:var(--mint)}
 #groupBar input{width:16px;height:16px;flex:none;margin:0;padding:0;accent-color:#72f4cd;cursor:pointer;color-scheme:dark}
 #groupBar .exact{background:none;border:0;box-shadow:none;min-height:30px;padding:4px;font-size:13px}
 #groupCount{color:#ffde99;white-space:nowrap;margin-right:auto;font-weight:600}
 .groupTools button{min-height:30px;font-size:13px;padding:0 5px;color:#cfdfef}
 .groupTools button:disabled{cursor:default}
 .eyebrow{overflow-wrap:anywhere}
 #items button[aria-current]{background:#ffcf7817;color:#ffd888}
 @media(max-width:800px){
  #compare{font-size:13px;min-height:32px;padding:0 9px}
  #groupBar{margin:6px 10px 0;gap:4px}
  #groupBar label{padding:5px 8px;gap:5px}
  #roster,.groupTools{gap:4px}
  #roster{max-height:78px}
  .groupTools button{padding:0 3px}
 }
 @media(max-width:550px){#scope,#compare svg{display:none}#groupBar{font-size:12px}}
 #route,#trail{display:flex;flex:none;align-items:center;gap:8px;max-width:100%;font-size:13px;min-width:0}
 #route{padding:8px 0 0;margin:0 24px 0 30px;color:var(--dim)}
 #steps,#trail{display:flex;align-items:center;overflow:auto;scrollbar-width:thin;scrollbar-color:#35516b transparent;white-space:nowrap}
 #steps{gap:7px;min-width:0}
 #steps>* ,#trail>*,#switch{flex:none}
 #steps button,#steps b,#trail button,#trail b{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:9px;min-height:32px;background:#152739;border:1px solid #8bc1d933;font-weight:500;max-width:215px}
 #steps b{background:#142d34;border-color:#7affe277}
 #steps span,#trail span{overflow:hidden;text-overflow:ellipsis}
 #steps em{font-size:12px;font-style:normal;color:#b0c6d7}
 #steps em:after{content:' ›';font-size:17px;color:#88ffde}
 #steps button:hover,#trail button:hover{background:#224057}
 #switch{margin-left:auto;padding:0 10px;min-height:32px;border:1px solid #ffcb773e;color:#ffda97;background:#ffcb7709;font-size:12px}
 #trail{color:var(--dim);font-size:12px;gap:5px;max-width:calc(100% - 20px)}
 #trail button,#trail b{min-height:26px;border:0;background:none;padding:1px 5px;color:#c4d8e9}
 #trail b{color:var(--mint)}
 footer{gap:10px;padding-bottom:14px}
 .bar{margin-top:12px}
 @media(max-width:800px){
  #route{margin:0 10px;gap:6px;font-size:12px}
  #steps button,#steps b{padding:3px 6px;max-width:145px}
  #steps{gap:4px}
  #steps svg{display:none}
  #switch{padding:0 6px}
  #trail{max-width:100%;min-height:28px}
  #trail button,#trail b{min-height:28px}
  #trail button{background:#102339}
 }
 @media(max-height:480px){#trail{display:none}#route{padding-top:2px}}
 @media(max-width:800px){
  header{gap:8px;padding:9px 12px;min-height:60px}
  h1{font-size:16px;white-space:nowrap}.brand{width:30px;height:30px;border-radius:9px;flex:none}.brand svg{width:20px;height:20px}
  #scope,.bar .relation,footer p{display:none}
  .find{width:auto;min-width:0;max-width:220px}#matches{width:228px;right:0;left:auto}
  .body{grid-template-columns:1fr;grid-template-rows:1fr min(31dvh,255px);padding:0}
  .bar{margin:10px 0 0;justify-content:center;font-size:12px}
  footer{padding:0 5px 9px}
  aside{display:block;margin:0 10px 10px;padding:13px 16px;border-radius:16px}
  #photo{float:right;width:34%;height:83px;margin:0 0 8px 10px}h2{font-size:19px}
  .eyebrow{margin-bottom:3px}#sub{margin:3px 0 6px}
  h3{margin-top:8px;padding-top:8px;clear:both}#visit{min-height:32px;padding:0 15px;font-size:13px}
 }
 @media(max-height:480px){.body{grid-template-columns:1fr 230px;grid-template-rows:1fr}.bar,footer p{display:none}header{min-height:48px;padding:4px 10px}footer{padding:0 0 5px}aside{margin:5px;padding:10px}}

 #film,#toolsPair,#presets,#namePair{display:flex;gap:8px;align-items:center;font-size:13px}
 #film{width:min(91%,700px);align-self:center;padding:3px 12px;margin:0 0 10px;border-radius:16px;background:linear-gradient(105deg,#2b2930,#141e32);border:1px solid #f7cd802e;color:#ffdd98}
 #moment{flex:1;min-width:30px;padding:0;height:32px;background:none;accent-color:#ffcf84;cursor:pointer}
 #dateMark{font-variant-numeric:tabular-nums;white-space:nowrap}
 #replay,#endFilm{font-weight:600;padding:0 6px;white-space:nowrap}
 #endFilm{color:var(--mint)}
 #toolsPair,#presets{flex-wrap:wrap}
 #toolsPair button,#presets button,#namePair button{background:#18423f;border:1px solid #68fcd82d;color:var(--mint);padding:0 11px;min-height:34px}
 #presets{margin:0 0 6px}
 #presets button{font-size:12px;background:#1e3042;min-height:28px}
 #namePair{margin-top:8px}#groupName{padding-left:10px;min-width:0}
 #savedLabel{color:var(--mint);font-size:12px}
 #toolsPair #postPair{background:#ffda99;color:#332710}
 #photo{margin-bottom:10px}
 @media(min-width:801px){footer{gap:7px;padding-bottom:12px}}
 @media(max-width:800px){#film{width:95%;margin-bottom:6px;padding:0 5px;gap:4px;font-size:12px}#replay{gap:3px}#photo{margin-bottom:5px}.body{grid-template-rows:1fr min(28dvh,230px)}}
 @media(max-height:650px){footer p,.bar{display:none}footer{gap:3px;padding-bottom:4px}#film{margin:0}}
 #exit.start{background:#7df6d9;color:#072c27;padding:0 15px;font-weight:700;font-size:14px;white-space:nowrap;box-shadow:0 0 22px #62ffcf20}
 #exit.start:hover{background:#afffe7;color:#072c27}
 header:has(#exit.start) #compare{color:#b4ede6;background:#113032;border-color:#65e6d946}
 header:has(#exit.start) #compare[aria-pressed=true]{background:#225056;color:white}
 @media(max-width:620px){
  header:has(#exit.start){display:grid;grid-template-columns:30px 1fr auto auto;gap:7px 8px}
  header:has(#exit.start) .find{grid-row:2;grid-column:1/-1;max-width:none;width:100%}
  header:has(#exit.start) #matches{width:100%}
  #exit.start{padding:0 10px;min-height:35px;font-size:13px}
  #exit.start svg{display:none}
 }
 @media(max-height:560px) and (max-width:620px){header:has(#exit.start){display:flex}header:has(#exit.start) h1,header:has(#exit.start) .brand{display:none}}

 main.preview{height:100%;background:none;color:#e0fff9}
 .preview header,.preview aside,.preview .bar,.preview #film,.preview footer,.preview #route{display:none!important}
 .preview .body{display:flex;padding:0;min-height:0}
 .preview .left{width:100%;height:100%}
 .preview canvas{touch-action:pan-y}
 .preview .body,.preview .left{flex:none;height:auto}
 .preview #sky{flex:none;width:100%;height:var(--map-height,320px)}
 .preview #groupBar{order:1;display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;margin:0 16px;padding:9px 0;border-top:1px solid #bcfff321}
 .preview #roster{gap:5px;flex:1 1 auto;max-height:82px;min-width:0}
 .preview #groupBar label{font-size:13px;min-height:32px;padding:4px 9px;gap:5px;cursor:pointer;background:#102735;max-width:100%;overflow-wrap:anywhere}
 .preview #groupBar label:has(:checked){color:#a8ffe8;background:#103e40;border-color:#71efcc88}
 .preview #groupBar input{height:15px;width:15px}
 .preview #groupBar .exact{border-color:transparent;background:transparent}
 .preview .groupTools{gap:5px;font-size:13px}
 .preview #groupCount{display:none}
 @media(max-width:550px){.preview #groupBar{margin:0 9px}.preview #groupBar label{font-size:12px;padding-inline:7px}.preview #roster{gap:4px}}
 @media(prefers-reduced-motion:no-preference){.preview #groupBar:not([hidden]){animation:revealRoster .24s ease-out}@keyframes revealRoster{from{opacity:0;transform:translateY(6px)}}}
 #storyControls{display:flex;gap:7px;align-items:center;justify-content:center;padding:0 6px;margin-bottom:9px;flex-wrap:wrap}
 #storyControls button{font-size:13px;border-radius:10px;min-height:34px;padding:6px 12px;border:1px solid #85cfce30;background:#152638;color:#bce9e7}
 #storyControls button:hover{background:#20445a}
 #storyControls #jumpEnd{color:#ffe3a7}
 #storyControls #newCut{color:var(--mint)}
 #storyControls small{color:#b3cada;font-size:12px}
 .preview #storyControls{display:none}
 #photoSteps{display:flex;align-items:center;gap:5px;overflow:auto;margin-top:6px}
 #photoSteps button{flex:none;padding:2px;width:48px;min-height:42px;overflow:hidden;border:1px solid transparent}
 #photoSteps button[aria-pressed=true]{border-color:var(--mint)}
 #photoSteps img{width:100%;height:35px;object-fit:cover;border-radius:7px}
 #missing{font-size:12px;color:#9cb5c2;margin-bottom:14px}
 dialog{margin:auto;padding:24px 26px;border:1px solid #8eb7cd44;color:#edf9ff;background:linear-gradient(150deg,#173342,#0a1829 68%);box-shadow:0 24px 100px #0007;border-radius:22px;max-height:90dvh;overflow:auto;max-width:94vw;width:520px}
 dialog::backdrop{background:#020c19ac;backdrop-filter:blur(7px)}
 dialog h2{font-size:23px}
 dialog p{color:#bad0df;font-size:14px}
 dialog h3{color:#e6fffa;letter-spacing:.04em;font-size:14px}
 .dialogTitle,.dialogFoot,.again,.dates,.checks{display:flex;align-items:center;gap:8px}
 .dialogTitle{justify-content:space-between;margin-bottom:6px}
 .dialogFoot{position:sticky;bottom:-24px;background:#0b1b2c;padding:12px 0;margin:18px 0 -12px;border-top:1px solid var(--edge)}
 .dialogFoot span{margin-left:auto;font-size:13px;color:#ffe4b3}
 #applyFilter,#postActions button{background:#94ffe1;color:#0b382f;padding:8px 17px;font-weight:700}
 #applyFilter:hover,#postActions button:hover{background:#c3ffeb;color:#08241b}
 .checks{flex-wrap:wrap;gap:7px}
 .checks label,#exclusive{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:9px;border:1px solid #8cbac832;background:#162c3e;cursor:pointer;font-size:14px;overflow-wrap:anywhere}
 .checks label:has(:checked){color:#a4ffe8;border-color:#76efce80;background:#155147}
 #exclusive{background:none;border:none;padding:9px 2px 0;font-size:13px}
 dialog input[type=checkbox]{width:16px;height:16px;padding:0;margin:0;accent-color:#83ffdd;cursor:pointer;flex:none}
 .dates input{min-width:0;padding:6px 9px;color-scheme:dark}
 #finale{text-align:center;padding:30px 20px 19px;overflow-x:hidden;background:radial-gradient(ellipse at 50% 5%,#205456,#112739 57%,#0c1729)}
 #closeFinal{position:absolute;right:9px;top:9px;z-index:10}
 #fan{height:156px;display:flex;justify-content:center;align-items:center;margin:6px 0 20px}
 #fan img{width:33%;max-width:144px;height:130px;object-fit:cover;border:5px solid #f7f4e9;border-bottom-width:14px;box-shadow:0 8px 20px #00122180;border-radius:4px;transform:rotate(-9deg)}
 #fan img:nth-child(2){transform:rotate(4deg) translateY(-6px);margin:0 -7%;z-index:2}
 #fan img:nth-child(3){transform:rotate(12deg)}
 #fan svg{color:#ffda91;width:88px;height:88px;stroke-width:1;filter:drop-shadow(0 0 22px #fee7a569)}
 #spanDates{color:#8ce4d7;letter-spacing:.11em;font-size:12px}
 #sumTitle{font-size:clamp(21px,4vw,31px);margin:8px 0;color:#fff8de}
 #sumInfo{line-height:1.75}
 #postActions{margin:20px auto 6px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
 #postActions button{min-height:44px;max-width:100%;overflow-wrap:anywhere}
 .again{justify-content:center;gap:8px}
 .again button{font-size:13px;padding:4px 10px;color:#bdd6de}
 @media(max-width:800px){
  #storyControls{margin-bottom:5px}#storyControls button{font-size:12px;min-height:31px;padding:4px 8px}
 }
 @media(max-width:480px){dialog{padding:18px 15px}.dialogFoot{bottom:-18px}#applyFilter{padding-inline:10px}.dates input{padding-inline:5px;font-size:12px}}

 /* The focus card sits over the graph, without cropping the edges of a group photo. */
 #sky{flex:1;position:relative;min-height:0;isolation:isolate}
 #sky:has(#lens:not([hidden])) canvas:focus{outline:none}
 #sky canvas{display:block;height:100%;width:100%;position:absolute;inset:0}
 #lens{position:absolute;left:50%;top:47%;translate:-50% -50%;max-width:58%;color:#ffedc9;filter:drop-shadow(0 12px 20px #010916aa)}
 #lensImage{position:relative;margin:auto;min-width:0;min-height:0;padding:3px;background:linear-gradient(132deg,#ffedbc,#b49761 45%,#7edccd 95%);border-radius:14px;box-shadow:0 0 0 4px #fcd98715,0 0 34px #ffd2782e;cursor:zoom-in}
 #lensImage img{min-width:0;display:block;width:100%;height:100%;object-fit:contain;border-radius:11px;background:#0b1824}
 .photoTool{border:1px solid #ffffff45;min-height:30px;min-width:30px;background:#081727d9;border-radius:50%;color:white;box-shadow:0 1px 7px #02081150}
 .photoTool:not(:disabled):hover{background:#143f4a;color:#adffec}
 #foldPhoto{position:absolute;right:-12px;top:-11px}
 #lensImage span{position:absolute;right:8px;bottom:8px;display:grid;place-items:center;pointer-events:none}
 #lensLabel{max-width:100%;position:absolute;left:50%;translate:-50% 0;top:calc(100% + 7px);width:max-content;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:23px;padding:0 9px;font-size:13px;font-weight:600;letter-spacing:.03em;border-radius:8px;background:#091623e8}
 #lensSwitch{position:absolute;top:50%;left:-38px;right:-38px;translate:0 -50%;display:flex;justify-content:space-between;pointer-events:none}
 #lensSwitch button{pointer-events:auto}
 .prevShot svg{rotate:180deg}
 #photo{cursor:zoom-in;object-fit:contain}
 main:has(#lens:not([hidden])) aside:not(.recalling) #photo{display:none}
 #cinema{padding:0;overflow:hidden;background:#06111df7;width:fit-content;max-width:96vw;max-height:96dvh;border:1px solid #97cbcb4f;border-radius:16px;box-shadow:0 25px 90px #000a}
 #cinema::backdrop{background:#010711dd;backdrop-filter:blur(10px)}
 #cinema[open]{display:flex;flex-direction:column}
 #bigPhoto{display:block;max-width:94vw;max-height:calc(94dvh - 64px);width:auto;height:auto;object-fit:contain;margin:auto}
 #cinema nav{display:flex;align-items:center;gap:8px;padding:9px 12px;max-width:94vw;min-height:54px;justify-content:center}
 #cinema nav span{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-size:14px}
 #cinema button{min-height:34px;min-width:34px}
 #cinema .closeShot{position:absolute;right:10px;top:10px}
 #cinema #filmCount{font-size:12px;color:#9bf2db;flex:none}
 #shotStatus{position:absolute;background:#061522de;font-size:13px;border-radius:8px;top:50%;left:50%;translate:-50% -50%;padding:6px 10px;width:max-content;pointer-events:none}
 @media(max-width:500px){#lens{max-width:63%}#lensLabel{font-size:12px}#cinema nav{gap:5px;padding:6px}}
 /* During replay the graph owns the photograph. Keep the caption and controls clear of it. */
 .body:has(.recalling){grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);padding:0}
 .body:has(.recalling) .left{grid-row:2}
 .body:has(.recalling) #groupBar{display:none}
 .body:has(.recalling) #sky{margin:0 min(3vw,48px)}
 .body:has(.recalling) .bar{margin:6px 24px 0;justify-content:center;font-size:12px}
 .body:has(.recalling) .bar .relation{margin:0}
 aside.recalling{grid-row:1;display:flex;flex-direction:row;align-items:center;gap:18px;padding:9px 24px;margin:0;min-width:0;min-height:65px;border:none;border-bottom:1px solid var(--edge);border-radius:0;background:#1126356b;overflow:visible}
 aside.recalling #summary{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:20px;flex:1;min-width:0;align-items:center}
 aside.recalling #summary>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0}
 aside.recalling #photo{display:none}
 aside.recalling .eyebrow{grid-area:1/1;color:var(--mint);font-variant-numeric:tabular-nums}
 aside.recalling h2{grid-area:2/1;color:#ffefcb;font-size:18px;max-width:min(29vw,370px)}
 aside.recalling #sub{grid-area:2/2}
 aside.recalling #missing{grid-area:1/2}
 aside.recalling #visit{padding:0 14px;margin:0;font-size:13px;min-height:34px;flex:none;color:var(--mint);background:#173843;border:1px solid #8af5de40}
 aside.recalling #photoSteps{margin:0;max-width:32vw}
 .body:has(.recalling) #lensImage{transition:width .34s ease,height .34s ease}
 .body:has(.recalling) #lens{transition:width .34s ease}
 .body:has(.recalling) #lensLabel{color:#ffe3a4}
 @media(max-width:800px){
  aside.recalling{gap:9px;padding:8px 12px;min-height:60px}
  aside.recalling #summary{display:block}
  aside.recalling #sub,aside.recalling #missing{display:none}
  aside.recalling .eyebrow{font-size:11px;letter-spacing:0}
  aside.recalling h2{max-width:none;font-size:16px}
  aside.recalling #visit{padding:0 9px;font-size:12px}
  aside.recalling #photoSteps button{width:36px;min-height:34px}
  aside.recalling #photoSteps img{height:28px}
  .body:has(.recalling) #sky{margin:0}
 }
 @media(max-height:560px){
  aside.recalling{min-height:46px;padding-block:3px}
  .body:has(.recalling) footer{display:none}
  .body:has(.recalling) #storyControls{margin:4px 0}
 }
 @media(prefers-reduced-motion:reduce){.body:has(.recalling) #lensImage,.body:has(.recalling) #lens{transition:none}}
 </style>
 <main>
  <header><div class="brand">${icon('graph')}</div><h1>饭搭图谱</h1><span id="scope"></span>
   <div class="find">${icon('search')}<input id="search" type="search" placeholder="搜人、饭店或日期" aria-label="搜人、饭店或日期" autocomplete="off"><div id="matches" hidden></div></div>
   <button id="compare" aria-pressed="false" title="自由勾选饭搭子，高亮所有人都参加的聚餐">多人高亮</button>
   <button id="exit" title="关闭图谱" aria-label="关闭图谱">${icon('close')}</button>
  </header>
  <div class="body"><section class="left">
   <div class="bar"></div>
   <div id="groupBar" hidden>
    <div id="presets" hidden></div>
    <div id="roster" role="group" aria-label="选择饭搭子"></div>
    <div class="groupTools">
     <strong id="groupCount" aria-live="polite"></strong>
     <button id="groupAll">全选</button><button id="groupClear">清空</button>
     <label class="exact" title="仅显示没有其他人参加的聚餐"><input id="exact" type="checkbox">仅这几人</label>
    </div>
   </div>
   <nav id="route" aria-label="本次跳转关系" aria-live="polite"><div id="steps"></div><button id="switch" hidden></button></nav>
       <div id="sky">
    <canvas tabindex="0" aria-label="关系图，方向键旋转，搜索可定位节点"></canvas>
    <div id="lens" hidden>
     <button id="lensImage" aria-label="放大这顿的聚餐照" title="查看大图"><img alt=""><span class="photoTool"><svg viewBox="0 0 24 24"><path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/></svg></span></button>
     <div id="lensSwitch"><button class="photoTool prevShot" aria-label="上一张聚餐照">${icon('right')}</button><button class="photoTool nextShot" aria-label="下一张聚餐照">${icon('right')}</button></div>
     <button id="foldPhoto" class="photoTool" title="收起照片" aria-label="收起照片">${icon('close')}</button>
     <div id="lensLabel" aria-live="polite"></div>
    </div>
   </div>
   <div id="film"><button id="replay">时光回放</button><input type="range" min="0" id="moment" aria-label="回放进度"><span id="dateMark"></span><button id="endFilm" hidden>返回图谱</button></div>
   <div id="storyControls"><button id="newCut">自定义回忆</button><button id="jumpEnd" hidden>小结与分享</button></div>
   <footer><nav id="trail" aria-label="浏览足迹" hidden></nav><p>拖动旋转　·　滚轮缩放　·　点击节点查看跳转关系</p><div class="tools">
   <button id="back" title="回到上一节点" aria-label="回到上一节点">${icon('back')}</button>
   <button id="minus" title="缩小" aria-label="缩小">${icon('minus')}</button>
   <button id="plus" title="放大" aria-label="放大">${icon('plus')}</button>
   <button id="reset" title="回到初始视角" aria-label="回到初始视角">${icon('reset')}</button>
   <button id="spin" aria-pressed="false">${icon('play')}自动旋转</button></div></footer>
  </section>
  <aside><div id="summary" aria-live="polite"><img id="photo" alt="聚餐封面" tabindex="0" title="点击查看大图" hidden><div id="missing" hidden></div><div class="eyebrow"></div><h2></h2><p id="sub"></p></div>
   <div id="photoSteps" hidden></div><button id="visit">回到这顿饭</button>
   <div id="toolsPair" hidden><button id="keepPair">收藏组合</button><button id="postPair">专属小票</button></div><form id="namePair" hidden><input id="groupName" placeholder="给组合取个名字" aria-label="组合名称" maxlength="14" required><button>保存</button></form><span role="status" id="savedLabel"></span>
   <h3 id="kin"></h3><div id="tags"></div><h3 id="rows"></h3><div id="items"></div>
  </aside></div>
 </main>
<dialog id="cinema" aria-label="聚餐照大图">
 <img id="bigPhoto" alt="">
 <button class="photoTool closeShot" aria-label="关闭大图">${icon('close')}</button>
 <nav><button class="photoTool prevShot" aria-label="上一张聚餐照">${icon('right')}</button><span id="shotTitle"></span><span id="filmCount" aria-live="polite"></span><button class="photoTool nextShot" aria-label="下一张聚餐照">${icon('right')}</button></nav>
 <span id="shotStatus" role="status" hidden></span>
</dialog>
<dialog id="filtersBox" aria-label="自定义回忆">
 <div class="dialogTitle"><h2>自定义回忆</h2><button id="cancelFilter" aria-label="关闭筛选">${icon('close')}</button></div>
 <p>只回放所选人员都在场的饭局。未勾选的条件不限。</p>
 <h3>一起吃饭的人</h3><div id="pickPeople" class="checks"></div>
 <label id="exclusive"><input type="checkbox" id="filterOnly">仅这几人</label>
 <h3>日期范围</h3><div class="dates"><input aria-label="开始日期" id="fromDate" type="date"><span>至</span><input aria-label="结束日期" id="toDate" type="date"></div>
 <h3>饭店</h3><div id="pickShops" class="checks"></div>
 <div class="dialogFoot"><button id="clearFilter">重置</button><span id="filterCount" role="status"></span><button id="applyFilter">开始回放</button></div>
</dialog>
<dialog id="finale" aria-label="回忆小结">
 <button id="closeFinal" aria-label="关闭小结">${icon('close')}</button>
 <div id="fan"></div><p id="spanDates"></p><h2 id="sumTitle"></h2>
 <p id="sumInfo"></p><div id="postActions"></div>
 <div class="again"><button id="again">再看一次</button><button id="adjust">重新筛选</button><button id="backGraph">回到图谱</button></div>
</dialog>`

 // The selected meal owns its own images, even if several meals have the same date.
 const lens=el('#lens'),small=el('#lensImage img'),cinema=el('#cinema'),big=el('#bigPhoto')
 const shotList=m=>m.gallery?.length?m.gallery:m.photo?[m.photo]:[]
 let shotNode=null,shotIndex=0,shotToken=0,shotURL='',direct=false
 function forgetShot(){
  ++shotToken
  if(shotURL)URL.revokeObjectURL(shotURL)
  shotURL=''
  big.removeAttribute('src');small.removeAttribute('src')
  el('#shotStatus').hidden=true
 }
 function foldPhoto(){
  returning?.cancel();returning=null
  if(cinema.open)cinema.close()
  forgetShot();shotNode=null;direct=false
  lens.hidden=true;scene?.framePhoto(null)
 }
 function sizeLens(source){
  const image=source instanceof Image?source:small
  if(lens.hidden||!image.naturalWidth)return
  const w=el('#sky').clientWidth,h=el('#sky').clientHeight
  const film=playingNode===shotNode
  const factor=Math.min(w*(w<500?.56:.55)/image.naturalWidth,h*(film?.64:.61)/image.naturalHeight,(film?680:490)/image.naturalWidth)
  const b=el('#lensImage')
  b.style.width=Math.round(image.naturalWidth*factor+6)+'px'
  b.style.height=Math.round(image.naturalHeight*factor+6)+'px'
  lens.style.width=Math.max(Math.min(154,w*.52),Math.round(image.naturalWidth*factor+6))+'px'
 }
 const photoObserver=new ResizeObserver(sizeLens)
 photoObserver.observe(el('#sky'))
 small.onload=sizeLens
 function labelShot(){
  const n=shotNode,total=shotList(n.rows[0]).length
  const count=total>1?(shotIndex+1)+' / '+total:''
  el('#lensLabel').textContent=n.label+(count?'  ·  '+count:'')
  el('#shotTitle').textContent=n.title
  el('#filmCount').textContent=count
  small.alt=big.alt=n.title+' · 聚餐照 '+(shotIndex+1)
  el('#lensSwitch').hidden=total<2
  el('#cinema .nextShot').hidden=el('#cinema .prevShot').hidden=total<2
 }
 function flourish(target,from){
  if(quiet)return
  target.getAnimations().forEach(a=>a.cancel())
  target.animate([{opacity:.1,transform:from},{opacity:1,transform:'none'}],
   {duration:400,easing:'cubic-bezier(.2,.8,.2,1.07)'})
 }
 function revealLens(n,src){
  small.src=src;lens.hidden=false;labelShot()
  scene.framePhoto(n)
  const sky=el('#sky'),dx=(n.x??sky.clientWidth/2)-sky.clientWidth/2,dy=(n.y??sky.clientHeight*.47)-sky.clientHeight*.47
  if(n===playingNode){
   const preview=el('#photoSteps').children[shotIndex]?.firstElementChild
   if(preview)sizeLens(preview)
   if(!quiet)lens.animate([
    {opacity:0,transform:'translate('+dx+'px,'+dy+'px) perspective(940px) rotateY(-62deg) rotate(-12deg) scale(.11)'},
    {offset:.72,opacity:1,transform:'perspective(940px) rotateY(5deg) rotate(1.5deg) scale(1.025)'},
    {opacity:1,transform:'none'}
   ],{duration:610,easing:'cubic-bezier(.22,.72,.27,1)'})
   return
  }
  flourish(lens,'translate('+dx+'px,'+dy+'px) perspective(700px) rotateY(-28deg) rotate(-6deg) scale(.16)')
 }
 async function loadShot(index,step=0){
  const token=++shotToken,n=shotNode,load=shotList(n.rows[0])[index]
  let local=''
  const status=el('#shotStatus')
  status.hidden=true
  try{
   const src=await load()
   if(token!==shotToken||!host.open)return
   const image=new Image()
   image.src=src instanceof Blob?(local=URL.createObjectURL(src)):src
   await image.decode()
   if(token!==shotToken||!host.open)return
   if(shotURL)URL.revokeObjectURL(shotURL)
   shotURL=local;local=''
   shotIndex=index
   if(!direct&&lens.hidden)revealLens(n,image.src)
   else small.src=image.src
   if(cinema.open)big.src=image.src
   labelShot()
   if(step)flourish(cinema.open?big:small,'perspective(700px) translateX('+step*18+'px) rotateY('+step*18+'deg) scale(.96)')
  }catch{
   if(token!==shotToken)return
   if(cinema.open){status.textContent='这张照片暂时无法读取';status.hidden=false}
   else if(!lens.hidden)el('#lensLabel').textContent='这张照片暂时无法读取'
   else if(!direct&&n.image?.naturalWidth)revealLens(n,n.image.src)
  }finally{if(local)URL.revokeObjectURL(local)}
 }
 function spotlight(n){
  foldPhoto()
  if(!n||n.type!=='meal'||!shotList(n.rows[0]).length)return
  cancelIntro();shotNode=n;shotIndex=0
  el('canvas').focus({preventScroll:true})
  if(n.image?.naturalWidth)revealLens(n,n.image.src)
  loadShot(0)
 }
 function viewPhoto(n,index=0){
  if(!n||n.type!=='meal'||!shotList(n.rows[0]).length)return
  if(playingNode)pauseFilm()
  if(shotNode!==n||lens.hidden){
   foldPhoto();direct=true;shotNode=n;shotIndex=index
   const preview=n.image?.src
   if(preview)big.src=preview
   loadShot(index)
  }else big.src=small.src
  labelShot();cinema.showModal()
  flourish(cinema,'perspective(900px) rotateX(7deg) scale(.79)')
 }
 function turnShot(step){
  if(!shotNode)return
  if(shotNode===playingNode&&!direct)return roll.turn(step)
  const total=shotList(shotNode.rows[0]).length
  if(total>1)loadShot((shotIndex+step+total)%total,step)
 }
 el('#foldPhoto').onclick=foldPhoto
 el('#lensImage').onclick=()=>viewPhoto(shotNode)
 el('#photo').onclick=()=>viewPhoto(playingNode||(comparing?inspected:active),playingNode?slide:0)
 el('#photo').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el('#photo').click()}}
 el('#cinema .closeShot').onclick=()=>cinema.close()
 cinema.onclick=e=>{if(e.target===cinema||e.target===big)cinema.close()}
 cinema.onclose=()=>{if(direct&&!cinema.open)foldPhoto()}
 for(const box of [cinema,lens]){
  box.querySelector('.prevShot').onclick=()=>turnShot(-1)
  box.querySelector('.nextShot').onclick=()=>turnShot(1)
  box.onkeydown=e=>{
   if(box===cinema)e.stopPropagation()
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.stopPropagation();e.preventDefault();turnShot(e.key==='ArrowLeft'?-1:1)
   }
  }
 }
 const urls=[],history=[]
 let active,scene,spinning=false,comparing=false,comparison=null,inspected=null
 const people=list.filter(n=>n.type==='person')
 const picks=new Set(),fields=new Map()
 el('#compare').disabled=!people.length
 if(!people.length)el('#compare').title='当前范围没有可选的饭搭子'
 el('#scope').textContent=scope
 const counts=Object.keys(types).map(k=>'<span><i style="color:'+colors[k]+'"></i>'+types[k]+' <span id="total-'+k+'"></span></span>')
 function totals(person,meal){
  el('#total-person').textContent=person
  el('#total-meal').textContent=meal
 }
 el('.bar').innerHTML=counts.join('')+'<span class="relation">'+links.length+' 条关系</span>'
 function button(n,caption,info){
  const b=document.createElement('button')
  b.textContent=caption;b.title=n.title;b.mealNode=n
  if(info){
   b.className='line';b.innerHTML='<span class="tile">'+icon(n.type)+'</span><b></b>'
   b.firstChild.style.color=n.color
   if(n.image){
    const img=document.createElement('img');img.alt='';img.src=n.image.src;b.firstChild.replaceWith(img)
   }
   const detail=document.createElement('small');detail.textContent=info
   b.children[1].textContent=caption;b.children[1].append(detail)
  }
  b.onclick=()=>{el('#search').value='';el('#matches').hidden=true;choose(n)}
  return b
 }
 function side(){
  const n=active,m=n.rows[0],single=n.type==='meal'
  const friends=new Map()
  for(const r of n.rows)for(const p of r.people)if(p!==n)friends.set(p,(friends.get(p)||0)+1)
  const by=[...friends].sort((a,b)=>b[1]-a[1])
  const places=new Set(n.rows.map(r=>r.shop))
  const title=el('.eyebrow')
  title.style.color=n.color;title.innerHTML=icon(n.type)+types[n.type]
  el('h2').textContent=n.label
  el('#sub').textContent=single?m.count+' 人同桌':
   n.rows.length+' 顿饭  ·  '+places.size+' 家饭店  ·  '+friends.size+' 位饭搭子'
  const pic=el('#photo')
  pic.hidden=!single||!n.image
  if(!pic.hidden)pic.src=n.image.src
  el('#visit').hidden=!single
  el('#kin').hidden=!by.length
  el('#kin').textContent=single?'同桌的人':'一起吃过'
  el('#tags').replaceChildren(...by.map(([p,v])=>button(p,p.label+(single?'':' · '+v+' 次'))))
  const related=single?meals.filter(r=>r!==m&&r.shop===m.shop):n.rows
  el('#rows').hidden=el('#items').hidden=!related.length
  el('#rows').textContent=(single?'同店的其他聚餐':'聚餐记录')+' · '+related.length
  el('#items').replaceChildren(...related.map(r=>button(r.node,r.node.label,r.count+' 人同桌')))
  el('#back').disabled=!history.length
 }
// Keep playback separate from visit history and never change the ledger.
 let frames=[],frameIndex=-1,clock=0,playingNode=null
 // The film uses meal identities. Date and shop alone cannot identify a visit.
 const byTime=(a,b)=>a.date.localeCompare(b.date)||a.id-b.id
 const catalog=(options.catalog||meals).slice().sort(byTime)
 const peopleNames=new Map(catalog.flatMap(m=>m.members.map(p=>[p.id,p.name])))
 const filters=el('#filtersBox'),finale=el('#finale')
 const choices=(box,items)=>{
  const fields=[]
  for(const [value,text] of items){
   const label=document.createElement('label'),input=document.createElement('input')
   input.type='checkbox';label.append(input,text);el(box).append(label)
   fields.push({input,value})
  }
  return fields
 }
 const guests=choices('#pickPeople',peopleNames)
 const restaurants=choices('#pickShops',new Map(catalog.map(m=>[m.shop,m.shop])))
 const checked=fields=>fields.filter(f=>f.input.checked).map(f=>f.value)
 function criteria(){
  return {ids:checked(guests),shops:checked(restaurants),from:el('#fromDate').value,to:el('#toDate').value,only:el('#filterOnly').checked}
 }
 function matching(records,{ids,shops,from,to,only}){
  const places=new Set(shops)
  return records.filter(m=>(!from||m.date>=from)&&(!to||m.date<=to)&&
   (!places.size||places.has(m.shop))&&(!only||!ids.length||m.count===ids.length)&&
   ids.every(id=>m.members.some(p=>p.id===id)))
 }
 let cut=null,resume=false,slide=0,slideEpoch=0,slideURLs=[]
 function filterCount(){
  const rules=criteria(),count=matching(catalog,rules).length
  const reversed=rules.from&&rules.to&&rules.from>rules.to
  el('#filterCount').textContent=reversed?'结束日期早于开始日期':count?'共 '+count+' 顿':'没有符合的饭局'
  el('#applyFilter').disabled=!count
  el('#exclusive').hidden=!rules.ids.length
 }
 function fillFilters(rules){
  for(const f of guests)f.input.checked=rules.ids.includes(f.value)
  for(const f of restaurants)f.input.checked=rules.shops.includes(f.value)
  el('#fromDate').value=rules.from||'';el('#toDate').value=rules.to||''
  el('#filterOnly').checked=!!rules.only;filterCount()
 }
 function changeCut(){
  resume=!!clock;pauseFilm()
  if(finale.open)finale.close()
  const dates=meals.map(m=>m.date).sort()
  fillFilters(cut||{ids:comparing?[...picks].map(p=>p.rows[0].members.find(m=>'person:'+m.id===p.key).id):[],shops:[],from:dates[0],to:dates.at(-1),only:comparing&&el('#exact').checked})
  filters.showModal()
 }
 filters.oninput=filterCount
 filters.onkeydown=finale.onkeydown=e=>e.stopPropagation()
 el('#newCut').onclick=changeCut
 el('#clearFilter').onclick=()=>fillFilters({ids:[],shops:[]})
 el('#cancelFilter').onclick=()=>filters.close()
 filters.onclose=()=>{if(resume&&host.open&&playingNode&&!clock)startClock();resume=false}
 el('#applyFilter').onclick=()=>{
  const rules=criteria(),selected=matching(catalog,rules)
  if(!selected.length)return
  resume=false;filters.close();play(false)
  const records=selected.map(m=>({...m}))
  model(records)
  cut=rules;frames=records;frameIndex=-1
  el('#moment').max=frames.length-1;el('#film').hidden=false
  el('#compare').disabled=true
  el('#groupBar').hidden=true
  el('#newCut').textContent='调整筛选 · '+frames.length+' 顿'
  tick()
 }
 function clearSlides(){
  slideEpoch++
  clearTimeout(clock);clock=0;roll=null
  slideURLs.forEach(u=>URL.revokeObjectURL(u));slideURLs=[]
  el('#photoSteps').replaceChildren();el('#photoSteps').hidden=true
  el('#missing').hidden=true;el('aside').classList.remove('recalling')
 }
 function resetFilm(){
  foldPhoto();cut=null;completed=false;clearSlides()
  el('#scope').textContent=scope
  totals(people.length,meals.length)
  el('#compare').disabled=!people.length
  el('#groupBar').hidden=!comparing
  el('#newCut').textContent='自定义回忆'
  el('#jumpEnd').hidden=true
 }
 // A single timer owns the next cue. A scrub, a pause or a new playlist cancels it.
 const timing={arrive:620,first:2750,more:2250,empty:2150,return:500,decode:3500}
 let roll=null,returning=null,completed=false
 function cue(fn,delay){
  clearTimeout(clock)
  clock=setTimeout(fn,delay)
 }
 function advanceFilm(){
  if(frameIndex===frames.length-1){completed=true;finishFilm()}
  else tick()
 }
 function retract(){
  if(lens.hidden||quiet){foldPhoto();advanceFilm();return}
  scene.framePhoto(null)
  returning=lens.animate([
   {opacity:1,transform:'none'},
   {offset:.4,opacity:1,transform:'perspective(940px) rotateY(18deg) rotate(3deg) scale(.86)'},
   {opacity:0,transform:'perspective(940px) rotateY(62deg) rotate(12deg) scale(.11)'}
  ],{duration:timing.return,easing:'cubic-bezier(.42,0,.46,1)',fill:'forwards'})
  cue(()=>{foldPhoto();advanceFilm()},timing.return)
 }
 function photoRoll(m){
  clearSlides()
  const seq=slideEpoch,box=el('#photoSteps'),photo=el('#photo')
  const sources=shotList(m),shots=Array(sources.length).fill(null)
  el('aside').classList.add('recalling')
  photo.hidden=true;photo.removeAttribute('src')
  const message=el('#missing')
  message.hidden=false;message.textContent=sources.length?'照片载入中…':'这顿没有聚餐照'
  slide=-1
  let waiting=-1,held=false
  function display(i){
   if(seq!==slideEpoch||!shots[i])return
   waiting=-1
   const previous=slide
   slide=shotIndex=i;shotNode=m.node;direct=false
   message.hidden=true
   if(lens.hidden)revealLens(m.node,shots[i])
   else{
    small.src=shots[i];labelShot()
    if(previous!==i)flourish(small,'perspective(850px) translateX('+(i>previous?20:-20)+'px) rotateY('+(i>previous?24:-24)+'deg) scale(.93)')
   }
   if(cinema.open)big.src=shots[i]
   Array.from(box.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
   if(clock)cue(()=>next(i+1),previous<0?timing.first:timing.more)
  }
  function next(i){
   if(seq!==slideEpoch||!clock)return
   while(i<shots.length&&shots[i]===false)i++
   if(i===shots.length){
    waiting=-1
    if(slide<0){message.textContent='这顿的照片暂时无法读取';cue(advanceFilm,1200)}
    else retract()
   }else if(shots[i])display(i)
   else{
    waiting=i
    cue(()=>next(i+1),timing.decode)
   }
  }
  function still(){
   held=true;waiting=-1
   if(slide<0&&!cinema.open){
    const first=shots.findIndex(s=>s!==false)
    if(first>=0&&shots[first])display(first)
   }
  }
  function playRoll(){
   held=false
   if(!shots.length)cue(advanceFilm,timing.empty)
   else if(slide<0)cue(()=>next(0),quiet?0:timing.arrive)
   else{
    if(lens.hidden)display(slide)
    cue(()=>next(slide+1),timing.more)
   }
  }
  function turn(step){
   for(let d=1;d<shots.length;d++){
    const i=(slide+d*step+shots.length)%shots.length
    if(shots[i]){pauseFilm();display(i);return}
   }
  }
  sources.forEach(async(fn,i)=>{
   const button=document.createElement('button')
   button.setAttribute('aria-label','聚餐照 '+(i+1));button.hidden=true
   button.onclick=()=>{pauseFilm();display(i)}
   box.append(button)
   try{
    const src=await fn()
    if(seq!==slideEpoch||!host.open)return
    const url=src instanceof Blob?URL.createObjectURL(src):src
    if(src instanceof Blob)slideURLs.push(url)
    const img=new Image();img.alt='';img.src=url
    await img.decode()
    if(seq!==slideEpoch)return
    shots[i]=url;button.append(img);button.hidden=false
    box.hidden=false;message.hidden=true
   }catch{
    if(seq!==slideEpoch)return
    shots[i]=false
    if(shots.every(s=>s===false))message.textContent='这顿的照片暂时无法读取'
   }
   if(waiting===i)next(i)
   else if(held&&slide<0)still()
  })
  return {still,playRoll,turn}
 }
 function startClock(){
  roll.playRoll()
  el('#replay').innerHTML=icon('pause')+'暂停'
 }
 function openTicket(){
  const groups=new Map()
  for(const m of frames){
   const key=m.board||''
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(m)
  }
  const tools=el('#postActions')
  tools.replaceChildren()
  for(const list of groups.values()){
   const b=document.createElement('button')
   b.textContent=groups.size>1?list[0].boardName+' · 分享小票':'分享回忆小票'
   b.onclick=()=>options.post?options.post(list.map(m=>m.id)):downloadGuest(list,b)
   tools.append(b)
  }
 }
 async function downloadGuest(list,button){
  button.disabled=true
  try{
   const c=document.createElement('canvas'),ctx=c.getContext('2d')
   const lines=list.slice(-60)
   c.width=900;c.height=450+lines.length*184
   const ink='#0e453a'
   ctx.fillStyle='#fff9e9';ctx.fillRect(0,0,c.width,c.height)
   ctx.fillStyle=ink;ctx.fillRect(0,0,c.width,220)
   ctx.fillStyle='#c6f3df';ctx.font='bold 27px sans-serif';ctx.fillText('饭 搭 日 记    /    回 忆 小 票',55,68)
   ctx.fillStyle='white';ctx.font='bold 54px sans-serif';ctx.fillText('一起吃过的 '+lines.length+' 顿饭',50,163)
   let y=245
   for(const m of lines){
    ctx.fillStyle=ink;ctx.font='27px sans-serif';ctx.fillText(m.date+'   ·   '+m.count+' 人同桌',260,y+55)
    ctx.font='bold 36px sans-serif';ctx.fillText(m.shop,260,y+116,570)
    ctx.fillStyle='#e7ecd9';ctx.fillRect(50,y+10,184,134)
    if(m.photo)try{
     const img=new Image();img.src=await m.photo();await img.decode()
     const k=Math.max(184/img.width,134/img.height)
     ctx.drawImage(img,(img.width-184/k)/2,(img.height-134/k)/2,184/k,134/k,50,y+10,184,134)
    }catch{}
    y+=184
   }
   ctx.fillStyle=ink;ctx.fillRect(50,y+18,800,2);ctx.font='bold 38px serif';ctx.fillText('下一顿，也一起吃吧。',50,y+107)
   const blob=await new Promise(done=>c.toBlob(done))
   if(!blob)throw Error()
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='回忆小票.png';ui.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),15000)
   button.textContent='再次保存小票'
  }catch{button.textContent='保存失败，重试'}finally{button.disabled=false}
 }
 function finishFilm(){
  pauseFilm()
  if(!frames.length||finale.open)return
  const guests=new Set(frames.flatMap(m=>m.members.map(p=>p.id)))
  const places=new Set(frames.map(m=>m.shop))
  const date=m=>m.date.replaceAll('-','.')
  el('#spanDates').textContent=date(frames[0])+(frames[0].date===frames.at(-1).date?'':'   —   '+date(frames.at(-1)))
  el('#sumTitle').textContent='一起吃过的 '+frames.length+' 顿饭'
  el('#sumInfo').textContent=(guests.size?guests.size+' 位饭搭子 · ':'')+places.size+' 家饭店  /  下一顿，也一起吃吧。'
  const fan=el('#fan');fan.innerHTML=icon('meal')
  const covers=frames.filter(m=>m.photo).slice(-3)
  if(frames.length===1&&frames[0].gallery?.length>1){
   covers.splice(0,covers.length,...frames[0].gallery.slice(0,3).map(photo=>({photo,shop:frames[0].shop})))
  }
  const token=++ending
  for(const m of covers){
   const img=new Image();img.alt=m.shop;img.hidden=true;fan.append(img)
   Promise.resolve().then(()=>m.photo()).then(async src=>{
    if(!host.open||token!==ending)return
    if(src instanceof Blob){src=URL.createObjectURL(src);urls.push(src)}
    img.src=src;await img.decode()
    if(token!==ending)return
    fan.querySelector('svg')?.remove();img.hidden=false
    if(!quiet)img.animate([{opacity:0,transform:'scale(.2) rotate(-30deg)'},{opacity:1}],{duration:560,delay:70*covers.indexOf(m),fill:'backwards'})
   }).catch(()=>{})
  }
  openTicket()
  if(!options.post&&frames.length>60)el('#postActions button').textContent='保存最近 60 顿小票'
  finale.showModal()
  if(!quiet)finale.animate([{opacity:0,transform:'perspective(900px) rotateX(19deg) scale(.74)'},{opacity:1,transform:'none'}],{duration:600,easing:'cubic-bezier(.17,.82,.2,1.1)'})
 }
 let ending=0
 el('#jumpEnd').onclick=finishFilm
 el('#closeFinal').onclick=()=>finale.close()
 el('#again').onclick=()=>{finale.close();frameIndex=-1;tick()}
 el('#adjust').onclick=changeCut
 el('#backGraph').onclick=()=>{finale.close();endFilm()}
 const idsOf=()=>[...picks].map(p=>Number(p.key.slice(7)))
 function graphSelection(){
  return {pick:active.key,ids:comparing?idsOf():null,exact:comparing&&el('#exact').checked}
 }
 function syncTimeline(){
  resetFilm();frameIndex=-1;playingNode=null;pauseFilm()
  frames=(comparing&&comparison?comparison.shared.map(n=>n.rows[0]):meals).slice().sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)
  const slider=el('#moment')
  slider.max=Math.max(0,frames.length-1);slider.value=0
  el('#film').hidden=!frames.length
  el('#endFilm').hidden=true;el('#route').hidden=comparing
  el('#dateMark').textContent=frames.length?frames[0].date.slice(5).replace('-','.')+' — '+frames.at(-1).date.slice(5).replace('-','.'):''
  slider.setAttribute('aria-valuetext','按日期回放，共 '+frames.length+' 顿')
  el('#toolsPair').hidden=!comparing||picks.size<2
  el('#postPair').hidden=!options.post||!frames.length||!options.sameBook?.(frames)
  el('#keepPair').hidden=!options.keep||!options.canSave?.(idsOf())
  el('#namePair').hidden=true
  el('#savedLabel').textContent=''
  if(options.remember)options.remember(graphSelection())
  if(inline)options.onGroup?.(comparing,picks.size,comparison?.shared.length||0,spinning)
 }
 function pauseFilm(){
  clearTimeout(clock);clock=0
  if(returning){
   returning.cancel();returning=null
   if(!lens.hidden)scene.framePhoto(shotNode)
  }
  if(playingNode&&!completed)roll?.still()
  el('#replay').innerHTML=icon('play')+(frameIndex<0?'时光回放':completed?'重播':'继续')
 }
 function showFrame(index){
  const m=frames[index]
  if(!m)return
  foldPhoto();completed=false;frameIndex=index;playingNode=m.node
  const subset=frames.slice(Math.max(0,index-43),index+1)
  const shown=new Set(subset.flatMap(item=>[item.node,...item.people]))
  const edges=subset.flatMap(item=>item.people.map(person=>[person,item.node]))
  totals(shown.size-subset.length,subset.length)
  el('.relation').textContent=(index>=44?'最近 44 顿 · ':'')+edges.length+' 条关系'
  if(cut)el('#scope').textContent='自定义回忆 · '+frames.length+' 顿'
  scene.focus(m.node,[...shown],edges,[m.node],null,index)
  loadThumbs([m.node,...shown])
  el('#moment').value=index
  el('#moment').setAttribute('aria-valuetext',m.node.label)
  el('#dateMark').textContent=m.date.slice(5).replace('-','.')+' · '+(index+1)+'/'+frames.length
  el('#endFilm').hidden=false;el('#route').hidden=true;el('#trail').hidden=true;el('footer p').hidden=true
  el('#back').disabled=false;el('#namePair').hidden=true;el('#savedLabel').textContent=''
  el('#tags').hidden=el('#kin').hidden=el('#toolsPair').hidden=el('#rows').hidden=el('#items').hidden=true
  el('#visit').hidden=false
  el('.eyebrow').textContent='时光回放  /  '+m.date.replaceAll('-','.')
  el('h2').textContent=m.shop
  el('#sub').textContent=m.people.map(p=>p.label).join('、')||m.count+' 人同桌'
  roll=photoRoll(m)
  el('#jumpEnd').hidden=false
  el('aside').scrollTop=0
  if(!quiet)el('#summary').animate([{opacity:.2,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:380})
 }
 function tick(){
  showFrame(frameIndex+1)
  startClock()
 }
 function endFilm(){
  if(!playingNode)return
  el('#tags').hidden=false
  if(comparing)drawGroup()
  else {pick(active,false,via);el('footer p').hidden=!!history.length}
 }
 el('#moment').oninput=e=>{pauseFilm();play(false);showFrame(+e.target.value);pauseFilm()}
 el('#replay').onclick=()=>{
  if(clock)return pauseFilm()
  play(false)
  if(playingNode&&!finale.open&&frameIndex>=0&&!completed)return startClock()
  if(completed)frameIndex=-1
  tick()
 }
 el('#endFilm').onclick=endFilm
 el('#postPair').onclick=()=>options.post(frames.map(m=>m.id))
 el('#keepPair').onclick=()=>{
  el('#namePair').hidden=false
  el('#groupName').value=''
  el('#groupName').focus()
 }
 el('#namePair').onsubmit=e=>{
  e.preventDefault()
  const name=el('#groupName').value.trim()
  if(!name)return el('#groupName').focus()
  if(!options.keep(name,idsOf())){el('#savedLabel').textContent='无法收藏，请换个名称或检查浏览器存储';return}
  el('#namePair').hidden=true
  el('#savedLabel').textContent='已收藏到本机，记账时可直接选用'
  presetButtons()
 }
 function presetButtons(){
  const tray=el('#presets')
  tray.replaceChildren()
  for(const group of options.groups?.()||[]){
   const members=group.ids.map(id=>all.get('person:'+id))
   if(!members.every(Boolean))continue
   const b=document.createElement('button')
   b.textContent=group.name;b.title=members.map(n=>n.label).join('、')
   b.onclick=()=>{picks.clear();members.forEach(n=>picks.add(n));drawGroup()}
   tray.append(b)
  }
  tray.hidden=!tray.childElementCount
 }
 const quiet=matchMedia('(prefers-reduced-motion:reduce)').matches
 presetButtons()
 let via=0
 function choose(n){
  if(playingNode&&n.type==='meal'&&shotList(n.rows[0]).length)return viewPhoto(n,n===playingNode?Math.max(0,slide):0)
  if(cut&&playingNode){if(n.type==='meal'){host.close();visit(n.rows[0].id)}return}
  endFilm()
  if(inline&&!comparing){
   if(n!==active)pick(n,false)
   else spotlight(n)
   options.highlight(n)
   return
  }
  if(!comparing)return pick(n)
  if(n.type==='person'){
   if(picks.has(n))picks.delete(n)
   else picks.add(n)
   return drawGroup()
  }
  if(!comparison?.lit.has(n))return
  inspected=inspected===n?null:n
  spotlight(inspected)
  if(inline&&inspected)options.highlight(inspected,true)
  groupDetails()
 }
 function groupDetails(){
  const rows=comparison?.shared||[]
  const title=el('.eyebrow'),pic=el('#photo')
  title.textContent=comparison?comparison.members.map(p=>p.label).join('、'):'多人高亮'
  title.style.color=colors.person
  el('h2').textContent=inspected?.label||(comparison?(picks.size>1?'一起吃了 ':'参加了 ')+rows.length+' 顿饭':'勾选饭搭子')
  el('#sub').textContent=inspected?inspected.rows[0].people.map(p=>p.label).join('、'):
   !comparison?'勾选姓名或点击图上的人，可自由组合。':
   rows.length?new Set(rows.map(n=>n.rows[0].shop)).size+' 家饭店 · '+(el('#exact').checked?'仅所选人员参加':'所选人员都在场'):
   el('#exact').checked?'没有仅这几人参加的聚餐，可取消「仅这几人」。':'当前范围内没有共同聚餐，可取消部分勾选。'
  if(!inspected&&rows.length&&picks.size>1&&!el('#exact').checked){
   const only=rows.filter(n=>n.rows[0].count===picks.size).length
   if(only)el('#sub').textContent+='，其中 '+only+' 顿只有你们 '+picks.size+' 人。'
  }
  pic.hidden=!inspected?.image
  if(!pic.hidden)pic.src=inspected.image.src
  el('#visit').hidden=!inspected
  el('#kin').hidden=el('#tags').hidden=true
  el('#rows').hidden=el('#items').hidden=!rows.length
  el('#rows').textContent=picks.size>1?'共同聚餐':'聚餐记录'
  el('#items').replaceChildren(...rows.map(n=>{
   const item=button(n,n.label,n.rows[0].count+' 人同桌')
   if(n===inspected)item.setAttribute('aria-current','true')
   return item
  }))
  el('aside').scrollTop=0
 }
 function drawGroup(){
  inspected=null
  for(const [person,field] of fields)field.checked=picks.has(person)
  const chosen=people.filter(p=>picks.has(p))
  comparison=sharedView(chosen,list,el('#exact').checked)
  el('#groupCount').textContent='已选 '+chosen.length+' 人'+(comparison?' · '+(chosen.length>1?'共同 ':'')+comparison.shared.length+' 顿':'')
  el('#groupClear').disabled=!picks.size
  el('#groupAll').disabled=picks.size===people.length
  el('#trail').hidden=true
  el('footer p').hidden=false
  el('footer p').textContent=comparison?'金色高亮共同饭局　·　点击聚餐看照片':'点击人物选择或取消　·　也可使用上方名单'
  el('#back').disabled=false
  const anchor=chosen[0]||active
  const visible=comparison?.visible||[...new Set([anchor,...people,...list])].slice(0,44)
  const set=new Set(visible)
  const edges=links.filter(([a,b])=>set.has(a)&&set.has(b))
  el('.relation').textContent=comparison?'':edges.length+' 条关系'
  scene.focus(anchor,visible,edges,comparison?[]:[anchor],comparison)
  groupDetails();syncTimeline()
  loadThumbs(visible)
 }
 function compare(on){
  pauseFilm();comparing=on
  el('#compare').setAttribute('aria-pressed',String(on))
  el('#compare').textContent=on?'退出多选':'多人高亮'
  el('#route').hidden=on;el('#groupBar').hidden=!on
  if(inline)el('canvas').setAttribute('aria-label',on?'多人高亮，点击人物选择或取消，点击高亮饭局查看照片':'饭搭关系图，拖动旋转，点击饭局联动相册')
  el('#search').value='';el('#matches').hidden=true
  el('#search').placeholder=on?'搜索饭搭子':'搜人、饭店或日期'
  if(on){
   const previous=history.at(-1)?.node
   picks.clear()
   el('#exact').checked=false
   if(active.type==='person'){
    picks.add(active)
    if(previous?.type==='person')picks.add(previous)
   }
   play(false);drawGroup()
  }else{
   inspected=comparison=null
   el('#tags').hidden=false
   el('footer p').textContent='拖动旋转　·　滚轮缩放　·　点击节点查看跳转关系'
   pick(active,false,via)
  }
 }
 for(const person of people){
  const label=document.createElement('label'),field=document.createElement('input')
  field.type='checkbox'
  field.onchange=()=>{
   if(field.checked)picks.add(person)
   else picks.delete(person)
   drawGroup()
  }
  fields.set(person,field)
  label.append(field,person.label)
  el('#roster').append(label)
 }
 el('#groupAll').onclick=()=>{people.forEach(p=>picks.add(p));drawGroup()}
 el('#groupClear').onclick=()=>{picks.clear();el('#exact').checked=false;drawGroup()}
 el('#exact').onchange=drawGroup
 el('#compare').onclick=()=>compare(!comparing)
 function rewind(index){
  const {node,choice}=history[index]
  history.length=index
  pick(node,false,choice)
 }
 function pathsUI(path,options){
  const steps=el('#steps'),trail=el('#trail'),switcher=el('#switch')
  steps.replaceChildren();trail.replaceChildren()
  const start=history.at(-1)?.node
  function label(n,current,action,compact=false){
   const item=document.createElement(current?'b':'button')
   if(!compact)item.innerHTML=icon(n.type)
   const text=document.createElement('span')
   text.textContent=n.label
   item.append(text);item.title=n.title
   if(!compact)item.style.color=n.color
   if(!current)item.onclick=action
   else item.setAttribute('aria-current','step')
   return item
  }
  const chain=path.length?path:[start,active]
  for(const [i,n] of chain.entries()){
   if(i){
    const verb=document.createElement(path.length?'em':'span')
    verb.textContent=path.length?relation(chain[i-1]):'当前范围内无关联'
    steps.append(verb)
   }
   steps.append(label(n,n===active,()=>i===0?rewind(history.length-1):pick(n)))
  }
  if(!start)steps.append('点饭搭子或聚餐，查看关联')
  switcher.hidden=options.length<2
  if(!switcher.hidden){
   switcher.textContent='换一顿 '+(via+1)+'/'+options.length
   switcher.onclick=()=>pick(active,false,(via+1)%options.length)
  }
  el('footer p').hidden=!!start;trail.hidden=!start
  if(start){
   trail.append('足迹')
   history.forEach(({node},i)=>{trail.append(label(node,false,()=>rewind(i),true),'›')})
   trail.append(label(active,true,null,true))
   trail.scrollLeft=trail.scrollWidth
  }
  steps.scrollLeft=steps.scrollWidth
 }
 function pick(n,save=true,choice=0){
  if(save&&active===n)return spotlight(n)
  if(active&&save)history.push({node:active,choice:via})
  active=n;syncTimeline();el("#tags").hidden=false
  const {path,options}=connect(history.at(-1)?.node,n)
  via=options.length?choice%options.length:0
  if(options.length)path[1]=options[via]
  pathsUI(path,options)
  // Keep all records searchable while limiting the number of live trajectories.
  const visible=new Set([n,...path.slice(-44)])
  const add=m=>{for(const p of [m.node,...m.people])if(visible.size<44)visible.add(p)}
  for(const m of n.rows)add(m)
  for(const m of meals)add(m)
  const drawLinks=links.filter(([a,b])=>visible.has(a)&&visible.has(b))
  el('.relation').textContent=(visible.size<list.length?'显示 '+visible.size+' / '+list.length+' 个节点 · ':'')+drawLinks.length+' 条关系'
  scene??=spaceScene(el('canvas'),[...visible],drawLinks,choose)
  scene.spin(spinning);scene.focus(n,[...visible],drawLinks,path.slice(-44));side()
  if(n.type==='meal')spotlight(n)
  el('aside').scrollTop=0
  if(!inline&&!matchMedia('(prefers-reduced-motion:reduce)').matches)el('aside').animate([{opacity:.55,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:280})
  loadThumbs([n,...visible])
 }
 // A single photo becomes its own node, without blocking the next interaction.
 let intro=!quiet&&!options.autoPlay&&!inline,card=null
 function cancelIntro(){intro=false;card?.remove()}
 ui.addEventListener('pointerdown',cancelIntro,{once:true})
 ui.addEventListener('keydown',cancelIntro,{once:true})
 function welcomePhoto(node){
  if(!intro||!node.image||!Number.isFinite(node.x)||comparing||history.length)return
  intro=false
  const bounds=el('canvas').getBoundingClientRect(),size=Math.min(210,bounds.height*.58,bounds.width*.49)
  if(size<80)return
  card=node.image.cloneNode();card.alt=''
  card.style.cssText='position:fixed;pointer-events:none;object-fit:cover;box-shadow:0 0 40px #ffd88842;border:3px solid #fff6da;width:'+size+'px;height:'+size+'px;top:'+(bounds.y+(bounds.height-size)/2)+'px;left:'+(bounds.x+(bounds.width-size)/2)+'px'
  ui.append(card)
  const a=card.animate([{opacity:0,transform:'rotate(-11deg) scale(.72)',borderRadius:'8%'},{offset:.28,opacity:1,transform:'rotate(-4deg)',borderRadius:'8%'},{offset:.56,opacity:1,transform:'rotate(2deg)',borderRadius:'12%'},{opacity:0,transform:'translate('+(node.x-bounds.width/2)+'px,'+(node.y-bounds.height/2)+'px) scale('+2*node.r/size+')',borderRadius:'50%'}],{duration:1100,easing:'cubic-bezier(.34,.1,.32,1)'})
  a.onfinish=a.oncancel=cancelIntro
 }
 const seen=new Set(),queue=[]
 let running=0
 function loadThumbs(group){
  for(const node of group)if(node.type==='meal'&&node.rows[0].photo&&!seen.has(node)){
   seen.add(node);queue.push(node)
  }
  while(host.open&&running<3&&queue.length){
   const node=queue.shift()
   running++
   Promise.resolve().then(()=>node.rows[0].photo()).then(async src=>{
    if(!src||!host.open)return
    const tmp=src instanceof Blob?URL.createObjectURL(src):src
    const image=new Image()
    try{
     image.src=tmp;await image.decode()
     if(!host.open)return
     const scale=Math.min(1,680/Math.max(image.naturalWidth,image.naturalHeight))
     const c=document.createElement('canvas')
     c.width=Math.max(1,Math.round(image.naturalWidth*scale));c.height=Math.max(1,Math.round(image.naturalHeight*scale))
     c.getContext('2d').drawImage(image,0,0,c.width,c.height)
     const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.89))
     if(!blob||!host.open)return
     const thumb=new Image();thumb.src=URL.createObjectURL(blob);urls.push(thumb.src)
     await thumb.decode()
     if(!host.open)return
     node.image=thumb;scene.redraw();welcomePhoto(node)
     if(!playingNode&&(comparing?inspected:active)===node){el('#photo').src=thumb.src;el('#photo').hidden=false}
     for(const row of el('#items').children)if(row.mealNode===node&&row.firstChild.tagName==='SPAN'){
      const pic=thumb.cloneNode();pic.alt='';row.firstChild.replaceWith(pic)
     }
    }finally{if(src instanceof Blob)URL.revokeObjectURL(tmp)}
   }).catch(()=>{}).finally(()=>{running--;loadThumbs([])})
  }
 }
 function play(value){
  if(value)foldPhoto()
  spinning=value;scene.spin(value)
  el('#spin').setAttribute('aria-pressed',String(value))
  el('#spin').innerHTML=value?icon('pause')+'暂停旋转':icon('play')+'自动旋转'
 }
 function search(){
  const value=el('#search').value.trim().toLowerCase()
  const choices=(comparing?people:list).filter(n=>(n.title+' '+n.label).toLowerCase().includes(value))
  const box=el('#matches')
  box.hidden=false
  box.replaceChildren(...choices.map(n=>button(n,n.label,comparing?(picks.has(n)?'已勾选 · 点击取消':'点击勾选'):types[n.type])))
  if(!choices.length)box.textContent='没有找到相关记录'
 }
 el('#search').onfocus=el('#search').oninput=search
 ui.addEventListener('focusin',e=>{if(!e.target.closest('.find'))el('#matches').hidden=true})
 ui.addEventListener('pointerdown',e=>{if(!e.target.closest('.find'))el('#matches').hidden=true})
 el('#search').onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing)el('#matches button')?.click()
  if(e.key==='ArrowDown'){e.preventDefault();el('#matches button')?.focus()}
 }
 el('#back').onclick=()=>{if(playingNode)endFilm();else if(comparing)compare(false);else if(history.length)rewind(history.length-1)}
 el('#reset').onclick=()=>{play(false);if(comparing)return drawGroup();history.length=0;pick(home,false)}
 el('#spin').onclick=()=>{if(clock)pauseFilm();play(!spinning)}
 el('#plus').onclick=()=>scene.scale(1.2)
 el('#minus').onclick=()=>scene.scale(1/1.2)
 el('#visit').onclick=()=>{host.close();visit((playingNode||inspected||active).rows[0].id)}
 const exit=el('#exit')
 if(options.landing){
  const title=options.landing==='editor'?'去记账':'看日记'
  exit.classList.add('start')
  exit.title=title;exit.setAttribute('aria-label',title)
  exit.innerHTML=title+icon('right')
 }
 exit.onclick=()=>{
  if(options.onEntry)host.addEventListener('close',options.onEntry,{once:true})
  host.close()
 }
 host.onkeydown=e=>{
  e.stopPropagation()
  if(e.key==='Escape'&&!el('#matches').hidden){e.preventDefault();el('#matches').hidden=true;el('canvas').focus();return}
  if(ui.activeElement?.tagName==='INPUT'&&ui.activeElement.type!=='checkbox')return
  if(!lens.hidden&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
   e.preventDefault();turnShot(e.key==='ArrowLeft'?-1:1);return
  }
  if(e.key==='Escape'&&!lens.hidden){e.preventDefault();foldPhoto();return}
  if(e.key==='Escape'&&playingNode){e.preventDefault();endFilm();return}
  if(e.key==='Escape'&&comparing){e.preventDefault();compare(false);return}
  const delta={ArrowLeft:[-.22,0],ArrowRight:[.22,0],ArrowUp:[0,.18],ArrowDown:[0,-.18]}[e.key]
  if(delta){scene.turn(...delta);e.preventDefault()}
 }
 host.onclick=e=>e.stopPropagation()
 if(inline){
  el('main').classList.add('preview')
  host.style.height=root.style.height='auto'
  const cv=el('canvas');cv.dataset.inline='true'
  cv.setAttribute('aria-label','饭搭关系图，拖动旋转，点击饭局联动相册')
  pick(home)
  const observer=new IntersectionObserver(entries=>scene.sleep(!entries[0].isIntersecting))
  observer.observe(host)
  return {rotate(){foldPhoto();play(!spinning);return spinning},
   reset(){play(false);if(comparing)compare(false);pick(home,false);options.highlight(home)},
   toggleGroup(){compare(!comparing)},
   selection(){return comparing?graphSelection():null},
   open(){options.expand(graphSelection())},
   stop(){foldPhoto();photoObserver.disconnect();host.open=false;observer.disconnect();scene.stop();for(const u of urls)URL.revokeObjectURL(u);host.remove()}}
 }
 const old=document.documentElement.style.overflow
 document.documentElement.style.overflow='hidden'
 host.onclose=()=>{
  foldPhoto();photoObserver.disconnect();pauseFilm();clearSlides();ending++;document.documentElement.style.overflow=old;scene?.stop()
  for(const u of urls)URL.revokeObjectURL(u)
  host.remove()
 }
 host.showModal();el('#exit').focus({preventScroll:true});el('#matches').hidden=true
 const initial=options.initial
 pick(all.get(initial?.pick)||home)
 if(Array.isArray(initial?.ids)&&initial.ids.every(id=>all.has('person:'+id))){
  compare(true);picks.clear();initial.ids.forEach(id=>picks.add(all.get('person:'+id)))
  el('#exact').checked=!!initial.exact;drawGroup()
 }
 if(!quiet)el('main').animate([{opacity:.18,transform:'perspective(1300px) rotateY(-11deg) scale(.89)'},{opacity:1,transform:'none'}],{duration:540,easing:'cubic-bezier(.22,1,.36,1)'})
 if(options.autoPlay)el('#replay').click()
}
// FANDA_GRAPH_END
// Personal navigation preferences stay on this device and never enter the shared payload.
const localPrefs={
 get(k,def=null){try{return JSON.parse(localStorage.getItem('fanda.ui.v2.'+k))??def}catch{return def}},
 put(k,v){try{localStorage.setItem('fanda.ui.v2.'+k,JSON.stringify(v));return true}catch{return false}}
}
function savedGroups(){
 const items=localPrefs.get('groups',[])
 return Array.isArray(items)?items.filter(g=>g&&typeof g.name==='string'&&Array.isArray(g.ids)&&g.ids.length>=2&&g.ids.every(id=>member(id)&&!member(id).hidden&&(!id||member(id).space===g.space))):[]
}
function groupBook(ids){return member(ids.find(id=>id!==0))?.space}
function saveGroup(name,ids){
 const space=groupBook(ids),groups=savedGroups()
 if(!space||groups.some(g=>g.space===space&&g.name===name))return false
 if(!localPrefs.put('groups',[{name,ids,space},...groups]))return false
 quickGroups();return true
}
function quickGroups(){
 const tray=$('#fastGroups')
 tray.replaceChildren()
 if(draft.id)return
 for(const g of savedGroups().filter(g=>g.space===draft.space)){
  const holder=document.createElement('span'),go=document.createElement('button'),remove=document.createElement('button')
  go.textContent=g.name;go.title=g.ids.map(id=>displayName(member(id))).join('、')
  go.onclick=()=>{if(!busy&&!draft.id&&!together)choosePeople(g.ids.slice())}
  remove.textContent='×';remove.setAttribute('aria-label','取消收藏 '+g.name)
  remove.onclick=()=>{
   if(confirm('取消收藏「'+g.name+'」？已记录的饭局会保留。')){
    if(localPrefs.put('groups',savedGroups().filter(item=>item.space!==g.space||item.name!==g.name)))quickGroups()
    else notify('无法更新浏览器收藏')
   }
  }
  holder.append(go,remove);tray.append(holder)
 }
}
$('#repeatMeal').onclick=()=>{
 const m=meal(selectedMeal)
 if(!m||together||busy||!noChanges()||!cleanForm())return
 if(paused.has(m.space))return notify('这本日记还有草稿，请先切回去完成或重置。')
 resetForm(null,m.space)
 $('#shop').value=m.shop
 choosePeople(m.ids.slice())
 $('#entry').scrollIntoView({block:'nearest'});$('#amount').focus()
}
$('#diary').onclick=()=>{if(!busy)$('#shop').focus()}
document.addEventListener('click',e=>{
 const menu=$('#manageMenu')
 if(!menu.contains(e.target)||e.target.closest('button'))menu.open=false
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#manageMenu').open=false})
function lightGraph(){
 const a=$('#save').getBoundingClientRect(),b=launchOrbit.getBoundingClientRect()
 if(reduced.matches||!a.width||!b.width||b.bottom<0)return
 const p=document.createElement('i')
 p.style.cssText='position:fixed;z-index:99;width:10px;height:10px;border-radius:50%;background:#ffe594;box-shadow:0 0 15px #faaf2b;pointer-events:none;left:'+ (a.x+a.width/2)+'px;top:'+a.y+'px'
 document.body.append(p)
 const dx=b.x+b.width/2-a.x-a.width/2,dy=b.y+b.height/2-a.y
 const anim=p.animate([{opacity:0},{opacity:1,transform:'translate('+dx*.8+'px,'+dy*.34+'px) scale(1.6)'},{transform:'translate('+dx+'px,'+dy+'px) scale(.4)'}],{duration:680,easing:'ease-in-out'})
 anim.onfinish=()=>{p.remove();motion(launchOrbit,[{background:'#ffe6a1'},{background:'transparent'}],580)}
 anim.oncancel=()=>p.remove()
}
function graphPrefs(key,autoPlay){
 if(together||autoPlay)return {autoPlay}
 const pref='graph.'+key
 return {initial:localPrefs.get(pref),remember:value=>localPrefs.put(pref,value),
  groups:()=>savedGroups().filter(g=>scope==='all'||g.space===scope),
  canSave:ids=>ids.every(id=>!id||member(id)?.space===groupBook(ids)),
  keep:saveGroup,
  sameBook:items=>new Set(items.map(m=>meal(m.id)?.space)).size===1,
  post:ids=>{const meals=ids.map(meal).filter(Boolean);postView.open(meals,'我们一起吃过的饭')}
 }
}
function issueStats(list){
 const shops=new Map(),people=new Set()
 let photos=0
 for(const m of list){
  shops.set(m.shop,(shops.get(m.shop)||0)+1)
  m.ids.forEach(id=>people.add(id));photos+=memoryOf(m).photos.length
 }
 const most=[...shops].sort((a,b)=>b[1]-a[1])[0]
 const togetherCount=list.filter(m=>m.ids.length===people.size).length
 const summary=list.length+' 顿饭 · '+shops.size+' 家店 · '+people.size+' 位饭搭子'
 const line=list.length===1?'这个月的第一顿，吃的是'+list[0].shop+'。':most&&most[1]>1?'这个月，去了 '+most[1]+' 次'+most[0]+'。':people.size>1&&togetherCount?people.size+' 个人都到齐的饭局，有 '+togetherCount+' 顿。':'把这个月的好味道，留到以后慢慢翻。'
 return {summary,line,photos,togetherCount}
}
const recall=$('#recall'),poster=$('#poster')
let currentIssue=[],issuePhotos=[],edition=0,issueMonth='',photoOffset=0
function monthPages(){
 const key=$('#issueScope').value
 return [...new Set(book.meals.filter(m=>m.space===key).map(m=>m.date.slice(0,7)))].sort().reverse()
}
function turnIssue(month){
 const months=monthPages()
 issueMonth=months.includes(month)?month:months[0]
 const i=months.indexOf(issueMonth)
 if(i<0)return recall.close()
 $('#earlierIssue').disabled=i===months.length-1
 $('#laterIssue').disabled=i===0
 const key=$('#issueScope').value
 currentIssue=book.meals.filter(m=>m.space===key&&m.date.startsWith(issueMonth)).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
 issuePhotos=currentIssue.flatMap(m=>[coverKey(memoryOf(m))]).concat(currentIssue.flatMap(m=>memoryOf(m).photos.filter(k=>k!==coverKey(memoryOf(m))))).filter(k=>k&&!currentIssue.some(m=>m.pics.includes(k)))
 photoOffset=0
 $('#nextCover').hidden=issuePhotos.length<2
 const facts=issueStats(currentIssue)
 setText('#issueWhen',issueMonth.replace('-',' 年 ')+' 月')
 setText('#issueStory',facts.summary+'。'+facts.line)
 drawIssue()
}
async function drawIssue(){
 const version=++edition,items=currentIssue,facts=issueStats(items)
 const cv=document.createElement('canvas');cv.width=1200;cv.height=1640
 const c=cv.getContext('2d'),ink='#0d443a',paper='#fffbee',gold='#ffe9aa'
 const serif='"Songti SC","SimSun",serif',sans='"Microsoft YaHei",sans-serif'
 function label(text,x,y,size,color=ink,font=sans,w=1070){
  c.font='bold '+size+'px '+font;c.fillStyle=color;c.fillText(text,x,y,w)
 }
 $('#saveIssue').disabled=true
 setText('#issueNote','正在排版…')
 c.fillStyle=paper;c.fillRect(0,0,1200,1640)
 c.fillStyle=ink;c.fillRect(0,0,1200,480)
 label('饭 搭 日 记     /     月 刊',66,92,34,gold)
 label(issueMonth.replace('-','  .  '),920,92,40,gold,serif,208)
 c.fillStyle='#79a498';c.fillRect(66,134,1068,2)
 label(Number(issueMonth.slice(5))+' 月，一起吃饭的人',60,274,96,paper,serif)
 label(facts.summary,70,363,42,'#bde2ce')
 const photos=issuePhotos.slice(photoOffset).concat(issuePhotos.slice(0,photoOffset)).slice(0,3)
 let missing=0
 async function tile(key,x,y,w,h,art){
  let image
  try{
   if(key)try{image=await createImageBitmap(await readPhoto(key))}catch{missing++}
   if(!image){
    image=new Image()
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(tableArt(art).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="1224" height="870" '))
    await image.decode()
   }
   const scale=Math.max(w/image.width,h/image.height)
   c.save();c.beginPath();c.rect(x,y,w,h);c.clip()
   c.drawImage(image,x+(w-image.width*scale)/2,y+(h-image.height*scale)/2,image.width*scale,image.height*scale)
   c.restore()
  }finally{image?.close?.()}
 }
 try{
  const art=plateFor(items[0])
  if(photos.length<2)await tile(photos[0],66,425,1068,652,art)
  else{
   await tile(photos[0],66,425,653,652,art)
   await tile(photos[1],733,425,401,photos.length>2?319:652,art)
   if(photos.length>2)await tile(photos[2],733,758,401,319,art)
  }
  if(version!==edition)return
  label(facts.line,66,1171,48,ink,serif)
  const days=new Date(Date.UTC(+issueMonth.slice(0,4),+issueMonth.slice(5),0)).getUTCDate()
  const marks=new Set(items.map(m=>+m.date.slice(-2)))
  for(let i=1;i<=days;i++){
   const x=92+(i-1)%16*67,y=1265+Math.floor((i-1)/16)*68
   if(marks.has(i)){c.fillStyle='#db6039';c.beginPath();c.arc(x,y,27,0,Math.PI*2);c.fill()}
   c.textAlign='center';label(String(i),x,y+9,25,marks.has(i)?paper:'#68796d');c.textAlign='left'
  }
  c.fillStyle='#b8c6ad';c.fillRect(66,1410,1068,2)
  label('下个月，也一起吃饭吧。',65,1535,56,ink,serif)
  c.save();c.translate(1030,1510);c.rotate(-.19);c.strokeStyle='#cf5536';c.lineWidth=4
  for(const r of [76,85]){c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke()}
  label('下次',-41,-7,39,'#cf5536',serif);label('还约',-41,39,39,'#cf5536',serif);c.restore()
  poster.getContext('2d').drawImage(cv,0,0)
  poster.hidden=false;$('#saveIssue').disabled=false
  motion(poster,[{opacity:.35,transform:'perspective(1000px) rotateY(-22deg) translateX(10px)'},{opacity:1,transform:'none'}],450)
  setText('#issueNote',(missing?'部分照片读取失败，已用插画代替。':'')+'红点标出聚餐日。月刊不含姓名、金额、凭证或备注。')
 }catch{if(version===edition){poster.hidden=true;setText('#issueNote','月刊生成失败，请切换封面重试。')}}
}
$('#issueButton').onclick=()=>{
 if(!book?.meals.length||busy)return
 const key=shareScope()
 $('#issueScope').innerHTML=journals.filter(k=>(!together||k===key)&&book.meals.some(m=>m.space===k)).map(k=>'<option value="'+esc(k)+'">'+esc(spaces[k].name)+'</option>').join('')
 if([...$('#issueScope').options].some(o=>o.value===key))$('#issueScope').value=key
 $('#issueScope').disabled=together
 recall.showModal();turnIssue(meal(selectedMeal)?.date.slice(0,7))
}
recall.onkeydown=e=>e.stopPropagation()
recall.onclose=()=>{edition++;currentIssue=[];issuePhotos=[];poster.hidden=true;poster.getContext('2d').clearRect(0,0,1200,1640)}
$('#issueScope').onchange=()=>turnIssue(issueMonth)
$('#earlierIssue').onclick=()=>turnIssue(monthPages()[monthPages().indexOf(issueMonth)+1])
$('#laterIssue').onclick=()=>turnIssue(monthPages()[monthPages().indexOf(issueMonth)-1])
$('#nextCover').onclick=()=>{photoOffset=(photoOffset+1)%issuePhotos.length;drawIssue()}
$('#saveIssue').onclick=()=>{
 const name='饭搭月刊-'+issueMonth+'.png'
 poster.toBlob(blob=>{if(blob)download(blob,name);else setText('#issueNote','未能生成图片，请重试。')})
}
$('#closeRecall').onclick=()=>recall.close()
$('#issueSlip').onclick=()=>postView.open(currentIssue,'这个月的饭搭日记')
$('#revisit').onclick=()=>showOrbit(currentIssue.map(m=>({m})),spaces[$('#issueScope').value].name+' · '+issueMonth,true)

const launchOrbit=document.createElement('button')
launchOrbit.type='button'
launchOrbit.id='openGraph'

launchOrbit.innerHTML='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="#96ffe1" fill="none" stroke-width="1.7"><path d="m6 16 5-9m3 0 4 9M8 18h8"/><circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/></svg>图谱'
launchOrbit.setAttribute('aria-label','饭搭图谱')
$('#memories').before(launchOrbit)
launchOrbit.hidden=true
launchOrbit.onclick=event=>{
 event.stopPropagation()
 if(!report||!diaryRows().length||$('#mealOrbit'))return
 showOrbit(diaryRows(),orbitLabel(),false,mapView?.selection())
}
function graphMeal(m){
 const key=coverKey(memoryOf(m)),keys=[...new Set([key,...memoryOf(m).photos])].filter(k=>k&&!m.pics.includes(k))
 const gallery=keys.map(k=>()=>readPhoto(k))
 return {id:m.id,date:m.date,shop:m.shop,count:m.ids.length,board:m.space,boardName:spaces[m.space].name,
  members:m.ids.map(id=>({id,name:displayName(member(id))})),photo:key&&!m.pics.includes(key)?gallery[0]:null,gallery}
}
function diaryRows(){
 return report.rows.length?report.rows:book.meals.filter(m=>inScope(m)).map(m=>({m}))
}
function orbitLabel(){return spaces[scope].name+' · '+(report.rows.length?$('#range').textContent:'全部日期')}
let mapView=null,mapKey=''
function renderOrbit(){
 const rows=diaryRows()
 const signature=[scope,mode,offset,book.rev,together,rows.length].join('/')
 if(mapKey===signature)return
 mapView?.stop();mapView=null
 const stage=$('#orbStage'),bar=$('#orbitMeta'),empty=!rows.length
 $('.summary').classList.toggle('hasOrbit',!empty)
 stage.hidden=bar.hidden=empty
 $('#issueButton').disabled=empty
 launchOrbit.disabled=empty
 if(empty){mapKey=signature;return}
 const meals=rows.map(r=>graphMeal(r.m))
 const dates=meals.map(m=>m.date).sort()
 const days=1+Math.round((Date.parse(dates.at(-1))-Date.parse(dates[0]))/86400000)
 const lead=report.rows.length?'':'历史图谱 · '
 const caption=lead+(days>1?'跨越 '+days+' 天':'同一天')+' · '+meals.reduce((v,m)=>v+m.count,0)+' 人次同桌'
 function highlight(node,inGroup=false){
  if(!inGroup)setText('#orbCaption',node.type==='person'?node.label+' · '+node.rows.length+' 顿 · '+new Set(node.rows.map(m=>m.shop)).size+' 家店':node.title)
  if(node.type==='meal'&&report.rows.some(r=>r.m.id===node.rows[0].id)){
   selectedMeal=node.rows[0].id;renderJournal(1)
  }
 }
 function onGroup(on,count,shared,rotating){
  const button=$('#pickGroup')
  button.setAttribute('aria-pressed',String(on))
  button.querySelector('span').textContent=on?'退出多选':'多人高亮'
  $('#turnMap').setAttribute('aria-pressed',String(rotating))
  $('#turnMap').textContent=rotating?'暂停':'旋转'
  $('#watch').disabled=on&&!shared
  $('#watch').title=!on?'播放回忆':!count?'请先勾选饭搭子':shared?'回放这 '+shared+' 顿共同饭局':'没有符合条件的饭局'
  setText('#orbCaption',!on?caption:!count?'勾选姓名或点击图中人物':count+' 人 · '+(shared?'共同 '+shared+' 顿':'暂无共同饭局'))
 }
 mapView=orbitGraph({meals,scope:orbitLabel(),options:{mount:stage,highlight,onGroup,expand:selection=>showOrbit(rows,orbitLabel(),false,selection)}})
 mapKey=signature
}
$('#turnMap').onclick=()=>{
 if(!mapView)return
 const yes=mapView.rotate()
 $('#turnMap').setAttribute('aria-pressed',yes);$('#turnMap').textContent=yes?'暂停':'旋转'
}
$('#pickGroup').onclick=()=>mapView?.toggleGroup()
$('#fullOrbit').onclick=()=>mapView?.open()
$('#watch').onclick=$('#memories').onclick=()=>{
 if(busy||$('#mealOrbit')||!diaryRows().length)return
 const selection=mapView?.selection()
 if(selection&&$('#watch').disabled)return notify($('#watch').title)
 showOrbit(diaryRows(),orbitLabel(),true,selection)
}
function showOrbit(rows,label,autoPlay=false,selection=null){
 const options=graphPrefs(scope+'.'+range.join('.'),autoPlay)
 if(selection)options.initial=selection
 options.post=ids=>postView.open(ids.map(meal).filter(Boolean),'我们一起吃过的饭')
 const issued=recall.open
 if(!issued)options.catalog=book.meals.filter(m=>inScope(m)).map(graphMeal)
 orbitGraph({
  scope:label,options,meals:rows.map(r=>graphMeal(r.m)),
  visit(id){
   const record=meal(id)
   if(!record)return
   if(issued)recall.close()
   if(!report.rows.some(r=>r.m.id===id)){
    if(!noChanges())return
    if(record.space!==scope&&scope!=='all')switchJournal(record.space)
    if(!inScope(record))return
    mode='all';offset=0;render()
   }
   selectedMeal=id;renderJournal(1);$('#album').scrollIntoView({block:'nearest'})
  }
 })
}
function foldSheet(open,fromUser=false){
 if(!open&&changes.size){notify('请先保存或取消分摊调整。');return}
 const panel=$('#tablePanel'),box=$('#sheetFold')
 panel.classList.toggle('expanded',open)
 $('#toggleSheet').setAttribute('aria-expanded',String(open))
 box.inert=!open
 if(open&&fromUser){
  const reveal=()=>{if(panel.classList.contains('expanded'))panel.scrollIntoView({block:'nearest',behavior:reduced.matches?'instant':'smooth'})}
  if(!reduced.matches)motion(box,[{transform:'translateY(-10px)'},{offset:.7,transform:'translateY(4px)'},{transform:'none'}],470)
  setTimeout(reveal,reduced.matches?0:430)
 }
}
$('#toggleSheet').onclick=()=>foldSheet(!$('#tablePanel').classList.contains('expanded'),true)
function renderJournal(direction=0){
 launchOrbit.hidden=false;launchOrbit.disabled=!diaryRows().length
 $('#memories').disabled=!book.meals.some(m=>inScope(m))
 $('#repeatMeal').hidden=!report.rows.length||together
 $('#timeStamp').hidden=true
 $('#timeStamp').getAnimations().forEach(a=>a.cancel())
 const {rows,columns}=report,n=rows.length
 const places=new Set(rows.map(r=>r.m.shop)).size
 const count=rows.reduce((v,r)=>v+cardPhotos(r.m).length,0)
 const headline=$('#headline'),highlights=$('#highlights')
 const previous=headline.textContent
 const welcome={all:'今天，和谁一起吃？',work:'今天，和同事吃点什么？',friends:'这次，约哪家？',love:'今天，我们吃什么？'}
 const heading={all:'一起吃了',work:'和同事吃了',friends:'和朋友吃了',love:'我们一起吃了'}
 const named=scope==='all'||presetLabel(scope)
 const name=spaces[scope].name
 const lead=named?heading[scope]:['家人','球友','老同学','同学','爸妈','室友'].includes(name)?'和'+name+'吃了':'一起吃了'
 headline.innerHTML=n?`${esc(lead)} <em>${n}</em> 顿饭`:named?welcome[scope]:'第一顿，想吃点什么？'
 highlights.innerHTML=n?`<span>${columns.length} 位饭搭子</span><span>${places} 家餐厅</span>${count?`<span>${count} 张照片</span>`:''}`:''
 if(previous!==headline.textContent)motion(headline.querySelector('em'),[{opacity:.2,transform:'translateY(8px) rotateX(80deg)'},{opacity:1,transform:'none'}],500)
 const i=Math.max(0,rows.findIndex(r=>r.m.id===selectedMeal))
 const m=rows[i]?.m
 selectedMeal=m?.id??null
 const page=[selectedMeal,...range,scope,together,coverKey(memoryOf(m)),...cardPhotos(m)].join('|')
 if(lastPage!==page){
  if(lastPage&&!direction)direction=1
  lastPage=page;photoIndex=coverIndex(memoryOf(m))
 }
 const hasMeals=book.meals.some(item=>inScope(item))
 const group=spaces[shareScope()].name
 const mixed=scope==='all'&&rows.some(r=>r.m.space!==m?.space)
 $('#viewMode').disabled=!together&&(!hasMeals||(!m&&scope==='all'))
 $('#viewMode').title=together?'返回记账':'只展示「'+group+'」日记'
 $('#copyShares').innerHTML=icon('copy')+'复制分摊'+(mixed?' · '+esc(group):'')
 $('#copyShares').title='只复制「'+group+'」日记的分摊'
 $('#makePost').disabled=!n
 $('#makePost').title=n?'只用「'+group+'」日记的聚餐生成回忆小票':'这段时间还没有聚餐'
 $('#ribbon').title=n?'拧一下，生成回忆小票':'拧一下'
 $('#pager').hidden=n<2
 setText('#pageNo',pad(n-i)+' / '+pad(n))
 const edit=$('#editStory'),content=$('#storyContent')
 edit.hidden=!m||together
 if(m){
  const memo=memoryOf(m),weekday='日一二三四五六'[new Date(m.date+'T12:00:00Z').getUTCDay()]
  $('#when').innerHTML=(scope==='all'?`<span id="bookBadge" data-journal="${m.space}" data-tone="${spaces[m.space].theme}">${badge(m.space)}</span>`:'')+icon('calendar')+dateText(m.date)+'　周'+weekday
  const attendees=m.ids.map(id=>esc(displayName(member(id))))
  content.innerHTML=`<h3>${esc(m.shop)}</h3><div class="guests">${icon('people')}<span>${attendees.join('、')}</span></div>${memo.text?`<p class="excerpt">${esc(memo.text)}</p>`:''}`
  edit.dataset.id=m.id
  edit.innerHTML=icon(memo.text||memo.photos.length?'pen':'camera')+(memo.text||memo.photos.length?'编辑小记':'补照片和小记')
 }else{
  const label=spaces[scope].name
  setText('#when',scope==='all'?'聚餐日记':label.endsWith('日记')?label:label+'日记')
  content.innerHTML=hasMeals?'<h3>这段时间还没有聚餐</h3><button class="ghost" data-act="period" data-mode="all">翻看全部聚餐</button>':'<h3>留住第一顿饭的回忆</h3><p class="intro">记下饭店和同桌的人，再添一张照片，写几句趣事。</p>'
 }
 drawCover(m,direction).catch(fail)
 if(direction){
  content.getAnimations().forEach(a=>a.cancel())
  motion(content,[{opacity:.15,transform:`translateX(${direction*24}px)`},{opacity:1,transform:'none'}],420)
 }
}
function switchView(){
 if(!noChanges())return
 ++galleryRequest
 if(!together){returnScope=scope;scope=shareScope()}
 else{scope=returnScope;returnScope=null}
 together=!together;exposeShares=false
 document.body.classList.toggle('together',together)
 $('#toast').hidden=true
 const toggle=$('#viewMode')
 toggle.setAttribute('aria-pressed',together)
 toggle.innerHTML=together?icon('pen')+'返回记账':icon('play')+'一起看'
 setText('#showShares','显示分摊');$('#showShares').setAttribute('aria-expanded',false)
 render(true);twist(together?1:-1);revealCover(together?1:-1)
 motion($('#storyContent'),[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],510)
}
function switchShares(){
 if(!together)return
 exposeShares=!exposeShares
 setText('#showShares',exposeShares?'收起分摊':'显示分摊')
 $('#showShares').setAttribute('aria-expanded',exposeShares)
 const before=stage.getBoundingClientRect()
 $('#tablePanel').hidden=!exposeShares
 if(exposeShares)foldSheet(true)
 const after=stage.getBoundingClientRect()
 if(after.width&&before.width!==after.width){
  const x=before.x+before.width/2-after.x-after.width/2,y=before.y+before.height/2-after.y-after.height/2
  motion(stage,[{transform:'translate('+x+'px,'+y+'px) scale('+before.width/after.width+') rotate(-5deg)'},{transform:'none'}],465)
  motion($('#storyContent'),[{opacity:0,transform:'translateX(26px)'},{opacity:1,transform:'none'}],430)
 }
 twist(exposeShares?1:-1)
 if(exposeShares){
  motion($('#tablePanel'),[{opacity:0,transform:'perspective(1400px) translateY(14px) rotateX(-9deg)'},{opacity:1,transform:'none'}],410)
  $('#tablePanel').scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'nearest'})
 }
}
accounts.addEventListener('close',()=>{$('#toast').hidden=true;document.body.append($('#toast'))})
accounts.addEventListener('click',e=>{
 if(e.target!==accounts)return
 const r=accounts.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)accounts.close()
})
document.addEventListener('keydown',e=>{
 if(!(e.target instanceof Element)||!report||e.altKey||e.metaKey||e.ctrlKey||e.isComposing||busy||journalPanel.open||editor.open||accounts.open||$('#postcard').open||e.target.closest('input,textarea,select,#sheet'))return
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return
 const forward=e.key==='ArrowRight'
 if(modal.open){
  if(modal.classList.contains('photo'))modal.querySelector(forward?'[data-act=picNext]':'[data-act=picPrev]').click()
  return
 }
 e.preventDefault();turnPage(forward?1:-1)
})
const stage=$('#stage')
stage.addEventListener('pointermove',e=>{
 if(reduced.matches||e.pointerType==='touch')return
 const r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5
 stage.style.setProperty('--lean',(-y*15)+'deg')
 stage.style.setProperty('--yaw',(x*19)+'deg')
 stage.style.setProperty('--light',(x*120+50)+'%')
})
stage.addEventListener('pointerleave',()=>{stage.removeAttribute('style')})
function celebrate(){
 $('#toast').hidden=true
 twist()
 const r=stage.getBoundingClientRect()
 if(r.top>innerHeight||r.bottom<0)notify('已保存到聚餐日记')
 if(reduced.matches||typeof stage.animate!=='function')return
 for(let i=0;i<19;i++){
  const p=document.createElement('i'),a=Math.PI*2*i/19,dist=(.38+.31*Math.random())*r.width
  p.className='confetti'
  p.style.cssText=`left:${r.left+r.width*.52}px;top:${r.top+r.height*.54}px;background:${['#ffc250','#15a078','#ef8666','#97d479'][i%4]}`
  document.body.append(p)
  const x=Math.cos(a)*dist,y=Math.sin(a)*dist*.8
  const flight=p.animate([{opacity:0,transform:'scale(.3)'},{offset:.24,opacity:1},{offset:.58,opacity:.92,transform:`translate(${x*.8}px,${y*.8-12}px) rotate(${i*29}deg)`},{opacity:0,transform:`translate(${x}px,${y+39}px) rotate(${i*43}deg) scale(.38)`}],{duration:670+Math.random()*380,easing:'cubic-bezier(.17,.51,.36,.97)'})
  flight.onfinish=flight.oncancel=()=>p.remove()
 }
}

function setRange(){
 const now=today()
 range=mode==='all'?['0000','9999']:period(now,mode,offset)
 const [a,b]=range
 setText('#range',mode==='all'?'全部日期':mode==='month'?a.slice(0,4)+' 年 '+Number(a.slice(5,7))+' 月':dateText(a)+' – '+dateText(b).slice(a.slice(0,4)===b.slice(0,4)?5:0))
 $('.segment').style.setProperty('--active',mode==='week'?0:mode==='month'?1:2)
 for(const el of $$('.segment [data-mode]')){
  const chosen=mode===el.dataset.mode
  el.classList.toggle('on',chosen);el.setAttribute('aria-pressed',chosen)
  el.textContent=el.dataset.mode==='all'?'全部':(chosen&&offset?'按':'本')+(el.dataset.mode==='week'?'周':'月')
 }
 $('[data-act="prev"]').hidden=mode==='all'
 $('[data-act="next"]').hidden=mode==='all'
 $('[data-act="next"]').disabled=offset===0
}
function summarize(key=scope){
 const people=new Map(book.people.filter(p=>!p.id||inScope(p,key)).map(p=>[p.id,{...p,name:displayName(p),total:0,due:0,received:0,lines:[]}]))
 const rows=book.meals.filter(m=>inScope(m,key)&&m.date>=range[0]&&m.date<=range[1]).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).map(m=>{
  const fixed=changes.has(m.id)?inCents(changes.get(m.id)):m.fixed
  const plan=allocate(m.total,m.ids,fixed)
  const shares=new Map((plan.shares||[]).map(s=>[s.id,s.fee]))
  for(const id of m.ids){
   const p=people.get(id),fee=shares.get(id)||0,paid=m.paid[id]
   p.total+=fee
   if(id!==0){if(paid)p.received+=fee;else p.due+=fee}
   p.lines.push({m,fee,paid,manual:id in fixed})
  }
  return {m,shares,error:plan.error,fixed}
 })
 const columns=Array.from(people.values()).filter(p=>p.lines.length)
 if(key==='all'){
  const names=new Map()
  for(const p of columns)names.set(p.name,(names.get(p.name)||0)+1)
  for(const p of columns)if(p.id&&names.get(p.name)>1)p.name+='（'+spaces[p.space].name+'）'
 }
 const total=rows.reduce((v,r)=>v+r.m.total,0),due=sum(columns,'due'),mine=people.get(0).total,received=sum(columns,'received')
 const bad=rows.find(r=>r.error)
 if(!bad&&mine+received+due!==total)throw Error('分摊校验失败，操作已停止。')
 return {rows,columns,total,due,mine,received,bad}
}
function iconButton(act,id,title,pic){
 return `<button data-act="${act}" data-id="${id}" title="${esc(title)}" aria-label="${esc(title)}">${icon(pic)}</button>`
}
function sheetHTML(){
 const {rows,columns}=report
 if(!rows.length)return ''
 const body=rows.map(({m,shares})=>{
  const frozen=locked(m),title=esc(m.shop)
  const cells=columns.map(p=>{
   if(!shares.has(p.id))return '<td class="share"><span class="miss">—</span></td>'
   const n=shares.get(p.id)
   if(together||frozen)return `<td class="share read-fee">${cash(n)}</td>`
   return `<td class="share"><input class="fee-input" aria-label="${title} · ${esc(p.name)}" inputmode="decimal" maxlength="10" autocomplete="off" data-person="${p.id}" value="${p.id in m.fixed?cash(m.fixed[p.id]):''}"></td>`
  }).join('')
  return `<tr data-meal="${m.id}">
   <td>${together?`<span class="shop-label">${title}</span>`:`<button class="shop-btn truncate" data-act="details" data-id="${m.id}" title="${title} · 查看明细">${title}</button>`}<small>${dateText(m.date).slice(mode==='all'?0:5)} · ${m.ids.length} 人${scope==='all'?`<span class="book-dot" data-journal="${m.space}" data-tone="${spaces[m.space].theme}" title="${esc(spaces[m.space].name)}">${esc(spaces[m.space].name)}</span>`:''}</small></td>
   <td class="money">${cash(m.total)}</td>${cells}
   ${together?'':`<td class="edit">
   ${m.pics.length?iconButton('photo',m.id,'凭证 '+m.pics.length+' 张','picture'):''}
   ${frozen?`<button class="tiny" data-act="details" data-id="${m.id}">查看</button>`:iconButton('edit',m.id,'修改这顿饭','pen')}
   </td>`}</tr>`
 }).join('')
 return `<table aria-label="分摊总表"><thead><tr><th>饭店 / 日期</th><th>总额</th>${columns.map(p=>`<th class="who" title="${esc(p.name)}">${esc(p.name)}</th>`).join('')}${together?'':'<th>操作</th>'}</tr></thead><tbody>${body}</tbody>${rows.length>1?'<tfoot></tfoot>':''}</table>`
}
function paintLedger(){
 const {rows,columns,bad,total,mine,due,received}=report
 setText('#accountRange',spaces[scope].name+' · '+$('#range').textContent)
 const totals=$('#bySpace')
 totals.hidden=scope!=='all'||!rows.length
 totals.innerHTML=totals.hidden?'':journals.map(k=>{
  const group=rows.filter(r=>r.m.space===k)
  return group.length?`<span><span class="member-book" data-journal="${k}" data-tone="${spaces[k].theme}">${badge(k)}</span>${group.length} 顿 <b>${yuan(group.reduce((v,r)=>v+r.m.total,0))}</b></span>`:''
 }).join('')
 $('#tablePanel').hidden=!rows.length||(together&&!exposeShares)
 setText('#sheetMeta',rows.length+' 顿 · '+yuan(total))
 if(together&&exposeShares||changes.size)foldSheet(true)
 $('#showShares').hidden=!together||!rows.length
 $('#copyShares').hidden=!!changes.size
 for(const [key,value] of Object.entries({total,mine:bad?null:mine,due:bad?null:due,received})){
  const el=$('#'+key),previous=el.textContent
  el.textContent=value===null?'—':yuan(value)
  el.classList.toggle('long',el.textContent.length>=10)
  lightAmount(el,previous)
 }
 $('#pending').hidden=changes.size===0
 $('#apply').disabled=!!bad
 $('#pendingText').classList.toggle('error',!!bad)
 setText('#pendingText',bad?bad.m.shop+' · '+bad.error:changes.size+' 顿有调整，合计为预览值')
 $('#tableHint').hidden=together||!!changes.size||!rows.some(r=>!locked(r.m))
 for(const row of $$('#sheet tbody tr')){
  const {m,shares,error,fixed}=rows[row.sectionRowIndex]
  row.classList.toggle('dirty',changes.has(m.id))
  row.classList.toggle('bad-row',!!error)
  for(const field of row.querySelectorAll('[data-person]')){
   const pid=+field.dataset.person
   applyInput(field,shares.get(pid),pid in fixed)
   field.classList.toggle('invalid',!!error&&pid in fixed)
  }
 }
 if(rows.length>1)$('#sheet tfoot').innerHTML=`<tr><td>合计</td><td>${cash(total)}</td>${columns.map(p=>`<td class="who">${bad?'—':cash(p.total)}</td>`).join('')}${together?'':'<td></td>'}</tr>`
 const others=columns.filter(p=>p.id!==0).sort((a,b)=>b.due-a.due)
 $('#paymentPanel').hidden=!others.length
 $('#copyDue').hidden=!!bad||!due||changes.size>0
 $('#payList').innerHTML=bad?'<div class="empty">请先核对上方金额。</div>':others.map(p=>`<div class="pay">
  <span class="avatar">${esc([...p.name][0])}</span><span class="name truncate" title="${esc(p.name)}">${esc(p.name)}</span>
  <span class="details">${p.lines.length} 顿${p.received?' · 已收 '+yuan(p.received):''}</span>
  <span class="need">${p.due?'待收 <b>'+yuan(p.due)+'</b>':'<span class="paid">已结清</span>'}</span>
  <div class="actions"><button class="tiny" data-act="person" data-id="${p.id}">明细</button>
  <button class="ghost" data-act="collect" data-id="${p.id}" ${!p.due?'hidden':changes.size?'disabled':''}>确认收齐</button></div>
 </div>`).join('')
}
function render(keepPosition=false){
 const sheet=$('#sheet'),left=sheet.scrollLeft,top=sheet.scrollTop
 setRange();paintSpaces();report=summarize()
 if(!together)localPrefs.put('view',{scope,mode})
 sheet.innerHTML=sheetHTML();paintLedger();renderJournal();sharing.offerSync()
 try{renderOrbit()}catch(e){console.error(e);$('#orbStage').hidden=$('#orbitMeta').hidden=true}
 if(keepPosition){sheet.scrollLeft=left;sheet.scrollTop=top}
}
$('#sheet').oninput=e=>{
 const input=e.target
 if(!input.matches('input[data-person]'))return
 const id=+input.closest('tr').dataset.meal,m=meal(id),pid=+input.dataset.person
 if(locked(m)||draft.id===id){
  input.value=pid in m.fixed?cash(m.fixed[pid]):''
  return notify('请在左侧完成本餐的修改。')
 }
 const raw=changes.get(id)||priceFields(m.fixed)
 newRaw(raw,pid,input.value)
 const fixed=inCents(raw)
 if(Object.keys(fixed).length===Object.keys(m.fixed).length&&Object.entries(fixed).every(([k,v])=>v===m.fixed[k]))changes.delete(id)
 else changes.set(id,raw)
 report=summarize();paintLedger()
}
$('#sheet').onkeydown=e=>{
 if(e.key==='Enter'&&!e.isComposing&&changes.size&&!busy)applyChanges().catch(fail)
 if(e.key==='Escape'&&e.target.dataset.person!==undefined){
  changes.delete(+e.target.closest('tr').dataset.meal);render(true)
 }
}
async function applyChanges(){
 if(!changes.size)return
 const next=copy(book)
 for(const [id,raw] of changes){
  const m=next.meals.find(x=>x.id===id)
  if(!m||locked(m)||draft.id===id)throw Error('请先结束这顿饭的修改或撤销收款。')
  m.fixed=inCents(raw)
  const plan=allocate(m.total,m.ids,m.fixed)
  if(plan.error)return notify(m.shop+' · '+plan.error)
 }
 await store(next);changes.clear();render(true);twist();notify('分摊已更新')
}


// One compact editor for the tab bar and its live ribbon preview.
const journalPanel=$('#journalPanel'),journalForm=$('#journalForm'),journalName=$('#journalName')
let editingKey=null,selectedTheme='home',fromList=false,previewTwist=null
const suggestions=[['家人','home'],['老同学','flower'],['球友','orbit'],['旅行','orbit'],['一个人','work'],['周末小队','friends']]
const inDraft=k=>paused.has(k)||(draft.space===k&&(dirty||draft.id!==null))
const deletable=k=>journals.includes(k)&&!presets.some(j=>j.key===k)&&!inDraft(k)&&
 !book.meals.some(m=>m.space===k)&&!book.people.some(p=>p.space===k)
const taken=name=>journals.some(k=>k!==editingKey&&normalizedName(spaces[k].name)===normalizedName(name))
$('#ribbonChoices').innerHTML=Object.entries(themes).map(([key,t])=>`<button type="button" data-act="theme" data-tone="${key}" aria-pressed="false">${icon(t.icon)}${t.name}</button>`).join('')
function previewName(showError=false){
 const name=journalName.value.trim()
 const issue=invalidName(name)||(taken(name)?'已经有这个板块了，请换个名字。':'')
 setText('#previewName',Array.from(name).slice(0,12).join('')||'新板块')
 setText('#nameLength',nameSize(name)+' / 12')
 const visible=!!issue&&(showError||!!name)
 $('#journalIssue').hidden=!visible;setText('#journalIssue',visible?issue:'')
 journalName.setAttribute('aria-invalid',visible)
 return !issue
}
function chooseTheme(key){
 selectedTheme=key
 const preview=$('#journalPreview')
 changeTone(preview,preview,key)
 for(const button of $$('#ribbonChoices button'))button.setAttribute('aria-pressed',button.dataset.tone===key)
 if(!previewTwist)previewTwist=drawEmblem($('#journalRibbon'),()=>selectedTheme)
 previewTwist()
}
function openJournalForm(key=null){
 if(!noChanges())return
 fromList=journalPanel.open
 editingKey=key
 const j=key?spaces[key]:null
 $('#journalManager').hidden=true;journalForm.hidden=false
 setText('#journalTitle',j?'编辑板块':'添加板块')
 setText('#saveJournal',j?'保存修改':draft.id?'创建板块':'创建并进入')
 setText('#cancelJournal',fromList?'返回':'取消')
 $('#removeJournal').hidden=!j||!deletable(key)
 journalName.value=j?.name||''
 const picks=j?[]:suggestions.filter(([name])=>!taken(name)).slice(0,4)
 $('#quickNames').innerHTML=picks.map(([name,theme])=>`<button type="button" data-act="suggest" data-tone="${theme}">${name}</button>`).join('')
 setText('#previewLine',j?'原有记录和分摊保持不变':'独立名单 · 汇入全部日记')
 previewName()
 if(!journalPanel.open)journalPanel.showModal()
 chooseTheme(j?.theme||picks[0]?.[1]||'home')
 journalName.focus();journalName.select()
}
journalName.addEventListener('input',()=>previewName())
function manageJournals(focusKey=null){
 if(!noChanges())return
 const list=$('#journalList'),scroll=focusKey?list.scrollTop:0
 setText('#journalTitle','管理板块')
 journalForm.hidden=true;$('#journalManager').hidden=false
 const totals=new Map()
 for(const m of book.meals)totals.set(m.space,(totals.get(m.space)||0)+1)
 list.innerHTML=journals.map((key,i)=>{
  const j=spaces[key],name=esc(j.name)
  return `<div class="journal-row" data-tone="${j.theme}">
   <button class="jump" data-act="enterJournal" data-key="${key}" aria-label="进入${name}" aria-current="${scope===key}">
    <i>${icon(j.icon)}</i><span><b>${name}</b><small>${totals.get(key)||0} 顿${j.tucked?' · 已收起':''}${inDraft(key)?' · 有草稿':''}</small></span>
   </button>
   <button class="tiny" title="移到首位" aria-label="将${name}移到首位" data-act="firstJournal" data-key="${key}" ${!i&&!j.tucked?'disabled':''}>${icon('top')}</button>
   <button class="tiny" data-act="tuckJournal" data-key="${key}" aria-label="${j.tucked?'显示':'收起'}${name}">${j.tucked?'显示':'收起'}</button>
   <button class="tiny" data-act="editJournal" data-key="${key}" aria-label="编辑${name}">编辑</button>
  </div>`
 }).join('')
 if(!journalPanel.open)journalPanel.showModal()
 list.scrollTop=scroll
 if(focusKey)list.querySelector('[data-act="enterJournal"][data-key="'+focusKey+'"]')?.focus({preventScroll:true})
}
async function saveJournal(){
 if(busy)return
 if(!previewName(true)){journalName.focus();return}
 const key=editingKey||'j-'+crypto.randomUUID(),next=copy(book)
 const meta={key,name:journalName.value.trim(),theme:selectedTheme}
 if(editingKey)Object.assign(next.journals.find(j=>j.key===key),meta)
 else next.journals.push(meta)
 await store(next)
 if(editingKey){
  render(true);twist()
  manageJournals(key)
 }else{
  journalPanel.close()
  if(draft.id){render(true);notify('已添加「'+meta.name+'」，当前聚餐仍在编辑。');return}
  switchJournal(key)
  const tab=$('#journalTabs [data-journal="'+key+'"]')
  motion(tab,[{opacity:.1,transform:'translateY(6px) rotate(-5deg)'},{opacity:1,transform:'none'}],380)
  tab?.focus({preventScroll:true})
 }
}
journalForm.onsubmit=e=>{e.preventDefault();saveJournal().catch(fail)}
async function changeJournalList(action,key){
 const next=copy(book),i=next.journals.findIndex(j=>j.key===key)
 if(i<0)return
 const j=next.journals[i]
 if(action==='removeJournal'){
  if(!deletable(key)||!confirm('确定删除空板块「'+j.name+'」？'))return
  next.journals.splice(i,1)
 }else if(action==='firstJournal'){
  j.tucked=false
  next.journals.unshift(...next.journals.splice(i,1))
 }else j.tucked=!j.tucked
 await store(next)
 if(key===scope&&(j.tucked||action==='removeJournal'))scope='all'
 if(!spaces[draft.space]||(draft.space===key&&j.tucked&&!inDraft(key)))changeEntry(firstJournal())
 render(true);twist()
 manageJournals(action==='firstJournal'||action==='removeJournal'?null:key)
}
journalPanel.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
journalPanel.addEventListener('click',e=>{
 if(e.target!==journalPanel||busy)return
 const r=journalPanel.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)journalPanel.close()
})
function dialog(title,html,cls=''){
 modal.className=cls
 modal.innerHTML=`<div class="between title"><h2 class="text">${esc(title)}</h2><button data-act="close" class="x" aria-label="关闭">×</button></div>${html}`
 if(!modal.open)modal.showModal()
}
modal.addEventListener('click',e=>{if(e.target===modal&&!modal.classList.contains('sending')){
 const r=modal.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()
}})
function members(){
 dialog('人员管理',`<p class="notice">改名只影响所属日记。隐藏后不再出现在新聚餐的名单里，旧账不变。</p>
 ${book.people.filter(p=>!p.id||inScope(p)).map(p=>`<div class="flex item">
 ${p.id&&scope==='all'?`<span class="member-book" data-journal="${p.space}" data-tone="${spaces[p.space].theme}">${badge(p.space)}</span>`:'' }
 <span class="grow text">${esc(displayName(p))}${p.hidden?'（已隐藏）':''}</span>
 ${!p.id?'<small>垫付人</small>':`<button data-act="rename" data-id="${p.id}">改名</button>
 <button data-act="hide" data-id="${p.id}">${p.hidden?'显示':'隐藏'}</button>`}
 </div>`).join('')}<p class="notice">在左侧「参与人」处可一次添加多人。</p>`)
}
async function manage(id,rename){
 if(!id)return
 const b=copy(book),p=b.people.find(x=>x.id===id)
 if(rename){
  const name=prompt('修改姓名',p.name)?.trim()
  if(!name||name===p.name)return
  if(name==='我'||name.length>20||b.people.some(x=>(!x.id||x.space===p.space)&&x.name===name))return alert('请使用不重复的姓名，最多 20 个字。')
  p.name=name
 }else{
  if(!p.hidden&&paused.get(p.space)?.draft.ids.includes(id))return alert('请先在「'+spaces[p.space].name+'」的草稿中取消勾选此人。')
  if(!p.hidden&&draft.ids.includes(id)&&dirty)return alert('请先在左侧取消勾选此人。')
  p.hidden=!p.hidden
 }
 await store(b)
 if(p.hidden&&!draft.id){draft.ids=draft.ids.filter(x=>x!==id);delete draft.raw[id]}
 renderDiners();render(true);members()
}
let galleryRequest=0
function showCoverStatus(button,chosen){
 button.disabled=chosen
 button.innerHTML=icon('star')+(chosen?'当前封面':'设为封面')
 button.title=chosen?'这张照片是日记和小票的默认封面':'用这张照片作为日记和小票的默认封面'
}
async function saveCover(mid,key,button,request){
 if(together||busy||mid!==selectedMeal||request!==galleryRequest)return
 const next=copy(book),memo=next.meals.find(m=>m.id===mid)?.memory
 if(!memo?.photos.includes(key)||coverKey(memo)===key)return
 if(draft.id===mid&&!draft.memory.photos.includes(key))return alert('这张照片已从左侧草稿移除。请先保存或取消修改。')
 memo.cover=key
 button.disabled=true
 try{await store(next)}catch(e){button.disabled=false;throw e}
 if(draft.id===mid)draft.memory.cover=key
 // Refresh references without rebuilding the table over any unsaved split edits.
 report=summarize()
 photoIndex=coverIndex(memo)
 renderJournal(1)
 if(button.isConnected&&request===galleryRequest){
  showCoverStatus(button,true)
  motion(button.querySelector('svg'),[{transform:'scale(.6) rotate(-40deg)'},{offset:.62,transform:'scale(1.28) rotate(9deg)'},{transform:'none'}],380)
 }
}
async function moveToAlbum(key,temporary){
 const target=temporary?draft:book.meals.find(m=>m.pics.includes(key))
 if(!target||!target.pics.includes(key)||busy||together)return
 if(!temporary&&(draft.id===target.id||paused.has(target.space)))return notify('请先在左侧保存或取消编辑。')
 if(memoryOf(target).photos.length>=5)return alert('相册已有 5 张聚餐照，请先腾出位置。')
 if(!confirm('将这张图从私人凭证移到聚餐相册并设为封面？之后生成小票或分享照片时会使用它。'))return
 const b=temporary?null:copy(book)
 const item=temporary?draft:b.meals.find(m=>m.id===target.id)
 item.memory??={photos:[],text:''}
 item.pics=item.pics.filter(k=>k!==key)
 item.memory.photos.push(key);item.memory.cover=key
 if(temporary){
  const pic=draftPhotos.get(key)
  if(pic.file)draftSnaps.set(key,pic.file)
  URL.revokeObjectURL(pic.url);draftPhotos.delete(key)
  dirty=true;draftLabel();drawPhotos()
 }else{
  await store(b);selectedMeal=item.id;render(true)
 }
 modal.close();notify(temporary?'已设为聚餐封面，保存这顿饭后生效。':'已设为聚餐封面，更新分享后同事可见。')
}
async function showPhoto(keys,i=0,temporary=false,mid=null){
 const fromCard=mid!==null
 const memory=fromCard&&memoryOf(meal(mid)).photos.includes(keys[i])
 if((together&&!memory)||!keys[i])return
 const key=keys[i],request=++galleryRequest,label=memory?'聚餐照':'凭证'
 const url=temporary?draftPhotos.get(key)?.url:URL.createObjectURL(await readPhoto(key))
 if(!url)return
 if(request!==galleryRequest||(!memory&&together)||(fromCard&&mid!==selectedMeal)){if(!temporary)URL.revokeObjectURL(url);return}
 dialog(label+' '+(i+1)+' / '+keys.length,`<img alt="${label}" src="${url}">
 <div class="between bottom"><button data-act="picPrev" ${i?'':'disabled'}>上一张</button><a href="${url}" download="${label}-${i+1}">保存图片</a><button data-act="picNext" ${i<keys.length-1?'':'disabled'}>下一张</button></div>`,'photo')
 if(!temporary)modal.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true})
 if(!memory&&!together){
  const promote=document.createElement('button')
  promote.className='ghost';promote.textContent='转为聚餐封面'
  promote.onclick=()=>moveToAlbum(key,temporary).catch(fail)
  modal.querySelector('.title .x').before(promote)
 }
 if(memory&&!together&&memoryOf(meal(mid)).photos.length>1){
  const button=document.createElement('button')
  button.id='setCover';button.className='cover-pick';button.setAttribute('aria-live','polite')
  showCoverStatus(button,key===coverKey(memoryOf(meal(mid))))
  button.onclick=()=>saveCover(mid,key,button,request).catch(fail)
  modal.querySelector('.title .x').before(button)
 }
 for(const [act,step] of [['picPrev',-1],['picNext',1]])modal.querySelector('[data-act="'+act+'"]').onclick=()=>{if(!busy)showPhoto(keys,i+step,temporary,mid).catch(fail)}
}
modal.addEventListener('close',()=>{if(!modal.open){++galleryRequest;modal.replaceChildren()}})
// Re-key the same allocations and payment dates. Photo keys and order stay untouched.
async function relocate(m){
 const key=$('#shiftSpace').value
 if(!journals.includes(key)||key===m.space||!noChanges())return
 if(draft.id===m.id)return alert('请先在左侧完成或取消这顿饭的修改。')
 const b=copy(book),item=b.meals.find(x=>x.id===m.id),map=new Map([[0,0]]),matched=[]
 for(const id of item.ids){
  if(!id)continue
  const name=member(id).name
  let p=b.people.find(x=>x.id&&x.space===key&&x.name===name)
  if(p)matched.push(name)
  else{p={name,id:nextId(b.people),space:key};b.people.push(p)}
  map.set(id,p.id)
 }
 const question=`将「${m.shop}」从「${spaces[m.space].name}」移到「${spaces[key].name}」？\n分摊、收款记录、照片、小记和凭证会一起移动。`
 if(!confirm(question+(matched.length?'\n将与目标日记中的同名成员合并统计，请确认是同一人：'+matched.join('、'):'')))return
 const convert=obj=>Object.fromEntries(Object.entries(obj).map(([id,v])=>[map.get(+id),v]))
 item.space=key;item.ids=item.ids.map(id=>map.get(id))
 item.fixed=convert(item.fixed);item.paid=convert(item.paid)
 await store(b)
 modal.close()
 if(!dirty&&!draft.id)resetForm()
 else if(!draft.id)renderDiners()
 if(scope==='all')selectedMeal=m.id
 render();twist()
 notify('已移到「'+spaces[key].name+'」日记')
}
function showMeal(m,privateView=false){
 const {shares}=allocate(m.total,m.ids,m.fixed)
 dialog(m.shop,`<div class="between"><span>${m.date} · ${m.ids.length} 人</span><h2>${yuan(m.total)}</h2></div>
 <p class="notice text">${esc(m.note)}</p>
 ${m.pics.length?`<button class="ghost" data-act="photo" data-id="${m.id}">${icon('picture')} 查看 ${m.pics.length} 张凭证</button>`:''}
 <div class="group">${shares.map(s=>`<div class="between item">
  <span class="grow text">${esc(displayName(member(s.id)))}${privateView&&s.manual?' · 指定':''}${privateView&&m.paid[s.id]?'<small>'+m.paid[s.id]+' 已收</small>':''}</span>
  <b>${yuan(s.fee)}</b>${privateView?paymentButton(m,s.id,s.fee,'meal'):''}
 </div>`).join('')}</div>
 ${!privateView?`<div class="flex wrap"><button class="ghost" data-act="overview" data-id="${m.id}">${icon('receipt')}个人对账</button><button data-act="showStory" data-id="${m.id}">${icon('camera')}查看小记</button></div>`:''}
 ${!privateView?`<div class="shift-row flex"><label for="shiftSpace">所属日记</label><select id="shiftSpace" aria-label="移动到日记">${optionsFor(m.space)}</select><button data-act="relocate" class="ghost" data-id="${m.id}" disabled>移动到此日记</button></div>`:''}
 ${privateView&&locked(m)?'<p class="notice">本餐有已收款项。修改或删除前，请先撤销本餐的收款记录。</p>':''}
 <div class="between bottom"><button class="danger" data-act="erase" data-id="${m.id}" ${locked(m)?'disabled':''}>删除这顿饭</button>
 <button class="primary" data-act="edit" data-id="${m.id}" ${locked(m)?'disabled':''}>编辑这顿饭</button></div>`)
 if(!privateView)$('#shiftSpace').onchange=e=>{$('[data-act="relocate"]').disabled=e.target.value===m.space}
}
function paymentButton(m,id,fee,source){
 if(!id||!fee)return `<span class="small">${!id?'垫付人':'免付'}</span>`
 return `<button class="ghost" data-act="pay" data-id="${id}" data-mid="${m.id}" data-source="${source}">${m.paid[id]?'撤销收款':'确认已收'}</button>`
}
const statement=id=>report.columns.find(p=>p.id===id)
function personDetail(id){
 const p=statement(id)
 dialog(p.name+'的聚餐明细',`<p class="notice">${$('#range').textContent} · ${p.lines.length} 顿</p>
 <div class="between"><span>分摊 ${yuan(p.total)} · 已收 ${yuan(p.received)}</span><b>待收 ${yuan(p.due)}</b></div>
 ${p.lines.map(l=>`<div class="between item">
  <span class="grow text">${esc(l.m.shop)}<small>${l.m.date} · ${l.manual?'指定金额':l.m.ids.length+' 人参与'}${l.paid?' · '+l.paid+' 已收':''}</small></span><b>${yuan(l.fee)}</b>${paymentButton(l.m,id,l.fee,'person')}</div>`).join('')}
 <div class="between bottom"><button data-act="copy" data-id="${id}">复制明细</button><button class="primary" data-act="collect" data-id="${id}" ${!p.due?'disabled':''}>确认收齐 ${yuan(p.due)}</button></div>`)
}
async function pay(id,mid,source){
 if(!noChanges()||!id)return
 const p=statement(id)
 const lines=p.lines.filter(l=>l.fee>0&&(mid?l.m.id===mid:!l.paid))
 if(!lines.length)return
 if(lines.some(l=>l.m.id===draft.id))return alert('有一笔账正在左侧编辑，请先完成修改。')
 const undo=!!lines[0].paid
 if(!confirm(`${undo?'撤销收款记录':'确认已收到转账'}？\n${p.name} · ${mid?lines[0].m.shop:$('#range').textContent} · ${lines.length} 顿 · ${yuan(sum(lines,'fee'))}`))return
 const b=copy(book)
 for(const l of lines){
  const m=b.meals.find(x=>x.id===l.m.id)
  if(undo)delete m.paid[id];else m.paid[id]=today()
 }
 await store(b);render(true);twist(undo?-1:1)
 if(modal.open){if(source==='meal')showMeal(meal(mid),true);else personDetail(id)}
 else notify(undo?'已撤销收款':'已记录收款')
}
async function erase(m){
 if(locked(m)||!noChanges())return
 if(draft.id===m.id&&dirty)return alert('请先取消左侧修改。')
 if(!confirm('删除 '+m.date+' 的「'+m.shop+'」及其小记、照片和凭证？此操作不能撤销。'))return
 const next=copy(book)
 next.meals=next.meals.filter(r=>r.id!==m.id)
 await store(next);modal.close()
 if(draft.id===m.id||(!dirty&&!draft.id))resetForm()
 render();notify('已删除这顿饭')
}
async function copyList(id){
 const rows=[$('#range').textContent+' · 聚餐对账']
 if(id){
  const p=statement(id)
  rows.push(p.name+' · '+p.lines.length+' 顿')
  for(const l of p.lines)rows.push(l.m.date+' '+l.m.shop+' · 总额 '+yuan(l.m.total)+' / '+l.m.ids.length+' 人 · 分摊 '+yuan(l.fee)+(l.manual?'（指定）':'')+(!l.fee?' 免付':l.paid?' 已收':' 待收'))
  rows.push('分摊 '+yuan(p.total)+'，已收 '+yuan(p.received)+'，待收 '+yuan(p.due))
 }else{
  for(const p of report.columns.filter(p=>p.due))rows.push(p.name+' '+yuan(p.due))
  rows.push('待收合计 '+yuan(report.due))
 }
 return copyText(rows.join('\n'))
}
function copyShares(){
 const shared=scope==='all'?summarize(shareScope()):report
 if(!noChanges()||!shared.rows.length)return
 const rows=[$('#range').textContent+' · 一起吃了 '+shared.rows.length+' 顿饭']
 for(const {m} of [...shared.rows].reverse())rows.push(dateText(m.date).slice(5)+'  '+m.shop+'  '+yuan(m.total))
 rows.push('合计 '+yuan(shared.total),'','每人分摊')
 for(const p of shared.columns)rows.push(p.name+'  '+yuan(p.total))
 rows.push('','下次再一起吃饭！')
 return copyText(rows.join('\n'))
}
async function copyText(text){
 try{
  await navigator.clipboard.writeText(text)
  if(modal.open)modal.close()
  notify('已复制到剪贴板',true)
 }catch{
  dialog('请按 Ctrl + C 复制',`<textarea style="height:220px" readonly>${esc(text)}</textarea>`)
  modal.querySelector('textarea').select()
 }
}
// The publisher profile is kept outside backups. Sharing is distinct from owner sync.
const sharing=(()=>{
 const endpoint=location.origin
 const publisherHash='e9188b6ad6937ede4f091eb08c10aa4728fbf7c557cbc1b5d0d82c7467e8ec34' // FANDA_SHARE_HASH
 const dbKey='sharing:'+publisherHash
 const utf=new TextEncoder()
 const digest=s=>crypto.subtle.digest('SHA-256',utf.encode(s))
 const hex=ab=>Array.from(new Uint8Array(ab),v=>v.toString(16).padStart(2,'0')).join('')
 const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(20)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n&31]).join('')
 const write=data=>new Promise((resolve,reject)=>{
  const tx=db.transaction('books','readwrite')
  tx.oncomplete=resolve;tx.onabort=()=>reject(Error('无法保存本机发布配置。'))
  tx.objectStore('books').put(data,dbKey)
 })
 async function photo(key){
  const image=await createImageBitmap(await readPhoto(key))
  try{
   const c=document.createElement('canvas'),scale=Math.min(1,720/Math.max(image.width,image.height))
   c.width=Math.max(1,Math.round(image.width*scale));c.height=Math.max(1,Math.round(image.height*scale))
   const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height)
   return c.toDataURL('image/jpeg',.88)
  }finally{image.close()}
 }
 async function payload(key,rows,start,end,opts){
  const meals=[],files=[]
  let size=0
  for(const m of rows){
   if(m.space!==key)throw Error('板块发生变化，请重新打开。')
   const item={shop:m.shop,date:m.date,count:m.ids.length}
   if(opts.total||opts.shares)item.total=m.total
   if(opts.shares){
    const split=allocate(m.total,m.ids,m.fixed)
    if(split.error)throw Error(split.error)
    item.shares=split.shares.map(({id,fee})=>{
     const p=member(id)
     if(!p||id!==0&&p.space!==key)throw Error('请检查参与人的板块。')
     return [displayName(p),fee]
    })
   }
   const memo=memoryOf(m)
   if(opts.story&&memo.text)item.story=memo.text
   if(opts.photo&&coverKey(memo)){
    const keys=selectedPhotos(memo,opts.full)
    item.photos=[];item.originals=[];item.cover=keys.indexOf(coverKey(memo))
    for(const photoKey of keys){
     const file=await readPhoto(photoKey)
     if(!mediaTypes.includes(file.type)||file.size>16777216||!file.size)throw Error('原图格式或大小异常，请检查这顿饭的照片。')
     item.originals.push({type:file.type,offset:size,length:file.size+28})
     files.push(file)
     size+=file.size+28
     if(size>88*1024*1024)throw Error('原图超过 88 MB，请缩短日期范围。')
     const src=await photo(photoKey)
     item.photos.push(src)
    }
   }
   meals.push(item)
  }
  const order=opts.shares?book.people.filter(p=>rows.some(m=>m.ids.includes(p.id))).map(p=>displayName(p)):[]
  return {index:{title:spaces[key].name,theme:spaces[key].theme,start,end,time:Date.now(),meals,order},files}
 }
 function selectedPhotos(memo,full){
  const key=coverKey(memo)
  return !key?[]:full?memo.photos.slice():[key]
 }
 async function request(action,id,token,code,clear,packOnly=false){
  const headers={'x-publish':token}
  let body
  if(action==='publish'){
   const secret=id+'.'+code
   headers['x-proof']=hex(await digest('access.'+secret))
   const aes=await crypto.subtle.importKey('raw',await digest('data.'+secret),'AES-GCM',false,['encrypt'])
   const seal=async bytes=>{
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,bytes)
    return new Blob([iv,encrypted])
   }
   const chunks=[],refs=clear.index.meals.flatMap(m=>m.originals||[])
   for(const [i,f] of clear.files.entries()){
    const bytes=await f.arrayBuffer()
    refs[i].sha=hex(await crypto.subtle.digest('SHA-256',bytes))
    chunks.push(await seal(bytes))
   }
   const index=await seal(utf.encode(JSON.stringify(clear.index)))
   if(index.size>8388608)throw Error('预览图较多，请缩短日期范围。')
   if(chunks.length)headers['x-index-size']=String(index.size)
   body=new Blob([index,...chunks],{type:'application/octet-stream'})
   if(body.size>88*1024*1024)throw Error('原图和日记合计超过 88 MB，请缩短日期范围。')
   if(packOnly)return {body,size:index.size}
  }
  const res=await fetch(endpoint+'/api/'+action+'/'+id,{method:'POST',body,headers,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(240000)})
  if(res.status===403)throw Error('发布身份已失效，请重新登录。')
  if(res.status!==204)throw Error('服务未确认操作，请重试。')
 }
 // Attach the already published work diary on this device once, using the owner's key.
 async function authorize(publish){
  if(!publish?.token)return
  const current=await read('books',dbKey)
  if(!current?.token)await write({...publish,boards:{}})
 }
 async function attachWorkLink(profile){
  const when=1797577972951
  if(!profile?.token||profile.attachedWork===when)return
  const id=profile.work||hex(await digest('board.'+profile.token+'.work')).slice(0,32)
  const bytes=new Uint8Array(await digest('first-work.20261218.'+profile.token))
  const code=profile.code||Array.from(bytes.slice(0,20),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n&31]).join('')
  if(hex(await digest('verify.'+id+'.'+code))!=='96d40755672e0ed20ce5582719e9fc33fcba571735c6ed81a0ff01350557a2ac')return
  if(!(profile.boards.work?.time>when)){
   profile.boards.work={name:'同事',code,time:when,opts:{all:true,together:true,photo:true,full:true,shares:true,total:true}}
  }
  profile.attachedWork=when
  await write(profile)
 }
 const jobKey='team-outbox-v1',ackKey='team-ack-v1'
 function workSet(source=book){
  const rows=source.meals.filter(m=>m.space==='work'&&m.ids.includes(0)&&m.ids.length>1)
   .sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
  const photos=rows.flatMap(m=>memoryOf(m).photos)
  return {rows,photos}
 }
 // Compare only what coworkers are allowed to see.
 function workView(source){
  const {rows}=workSet(source)
  if(!rows.length)return ''
  const used=new Set(rows.flatMap(m=>m.ids))
  const board=source.journals.find(j=>j.key==='work')
  return JSON.stringify([board?.name,board?.theme,
   source.people.filter(p=>used.has(p.id)).map(p=>[p.id,displayName(p)]),
   rows.map(m=>[m.date,m.shop,m.total,m.ids,m.fixed,memoryOf(m).photos,coverKey(memoryOf(m))])])
 }
 function queueChange(books,before,after,force=false){
  if(!force&&workView(before)===workView(after))return false
  books.put(crypto.randomUUID(),jobKey)
  return true
 }
 let note='',retry=false,uploading=false
 function offerSync(){
  const panel=$('#originalSync'),button=$('#syncWork')
  panel.hidden=!endpoint||!personal.paired()||(scope!=='all'&&scope!=='work')
  if(panel.hidden)return
  setText('#syncNote',note||'同事链接 · 保存后自动更新聚餐照和分摊')
  button.hidden=!retry
  button.textContent='重试'
  button.disabled=uploading
  button.onclick=()=>personal.retryTeam()
 }
 function teamStatus(text,canRetry=false){
  note=text;retry=canRetry;offerSync()
 }
 function markPending(){teamStatus('同事链接 · 等待同步照片和分摊')}
 async function syncTeam(auth,base){
  if(!base||uploading)return
  const job=await read('books',jobKey)
  if(!job||job===await read('books',ackKey))return
  const rev=book.rev
  const stable=async()=>book.rev===rev&&(await read('books','main'))?.rev===rev&&await read('books',jobKey)===job
  if(!await stable())return
  uploading=true
  try{
   teamStatus('同事链接 · 正在更新…')
   const url=endpoint+'/api/personal/team'
   const init={cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'}
   const get=await fetch(url,{...init,headers:{'x-sync':auth},signal:AbortSignal.timeout(20000)})
   if(get.status===404){teamStatus('同事链接 · 已停止分享，不会自动重新发布');return}
   if(!get.ok)throw Error('暂时无法连接分享服务')
   const {work,code,version}=await get.json()
   if(!version||hex(await digest('verify.'+work+'.'+code))!=='96d40755672e0ed20ce5582719e9fc33fcba571735c6ed81a0ff01350557a2ac')throw Error('同事链接已变更，请核对分享设置')
   if(!await stable())return
   const {rows,photos}=workSet()
   const receipts=new Set(book.meals.flatMap(m=>m.pics))
   if(photos.some(k=>receipts.has(k)))throw Error('聚餐照与凭证重叠，请核对图片')
   const flags={all:true,together:true,photo:true,full:true,total:true,shares:true,story:false}
   const data=rows.length?await payload('work',rows,rows.at(-1).date,rows[0].date,flags):
    {index:{title:'同事',theme:'work',time:Date.now(),meals:[],order:[]},files:[]}
   if(data.files.length!==photos.length)throw Error('原图不完整')
   const packed=await request('publish',work,null,code,data,true)
   if(!await stable())return
   const sent=await fetch(url,{...init,method:'POST',body:packed.body,headers:{
    'x-sync':auth,'x-base':base,'x-team-base':version,'x-index-size':String(packed.size)
   },signal:AbortSignal.timeout(240000)})
   if(sent.status===404){teamStatus('同事链接 · 已停止分享，不会自动重新发布');return}
   if(sent.status===409)throw Error('版本有变化，稍后自动重试')
   if(sent.status!==204)throw Error('上传未确认，稍后自动重试')
   // A later save has a distinct job ID. A late acknowledgement cannot clear it.
   await new Promise((ok,no)=>{
    const tx=db.transaction('books','readwrite')
    tx.objectStore('books').put(job,ackKey)
    tx.oncomplete=ok;tx.onabort=()=>no(tx.error)
   })
   if(await stable())teamStatus('同事链接已更新 · '+rows.length+' 顿 · '+photos.length+' 张聚餐照')
  }catch(e){
   if(job===await read('books',jobKey))teamStatus('同事链接待更新 · '+(e instanceof TypeError||e.name==='TimeoutError'?'网络未连通，稍后自动重试':e.message),true)
  }finally{uploading=false;offerSync()}
 }
 async function open(selected=shareScope()){
  const profile=endpoint?await read('books',dbKey):{boards:{}}
  if(!profile)return personal.askPassword(()=>open(selected))
  await attachWorkLink(profile)
  const choices=book.journals.map(j=>[j.key,j.name])
  for(const [k,v] of Object.entries(profile.boards))if(!spaces[k])choices.push([k,v.name+'（仅可停止分享）'])
  const key=choices.some(([k])=>k===selected)?selected:choices[0][0]
  const old=profile.boards[key],id=key==='work'&&profile.work?profile.work:hex(await digest('board.'+profile.token+'.'+key)).slice(0,32)
  const url=endpoint+'/#'+id,opts=key==='work'&&old?.time===1797577972951?{all:true,together:true,photo:true,full:true,shares:true,total:true}:old?.opts||{}
  const team=key==='work'&&old?.time&&hex(await digest('verify.'+id+'.'+old.code))==='96d40755672e0ed20ce5582719e9fc33fcba571735c6ed81a0ff01350557a2ac'
  const direct=team?endpoint+'/':old?.time?url+'-'+old.code:''
  const options=[['story','回忆文字'],['photo','聚餐照'],['total','餐费总额'],['shares','人名和个人分摊']]
  dialog('发布日记',`<div id="pub">
   <select id="pubBoard" aria-label="分享板块">${choices.map(([k,v])=>`<option value="${esc(k)}" ${key===k?'selected':''}>${esc(v)}</option>`).join('')}</select>
   <div id="pubSaved" ${old?.time?'':'hidden'}>
    <div id="pubWhen">${old?.time?'上次发布 · '+esc(new Date(old.time).toLocaleString()):''}</div>
    <div class="directActions"><a id="openDirect" href="${esc(direct)}" target="_blank" rel="noopener noreferrer">打开日记</a><button id="copyDirect">${team?'复制同事网址':'复制分享链接'}</button></div>
    <input readonly id="pubDirect" aria-label="一键分享链接" value="${esc(direct)}" hidden>
    <div class="notice">${team?'同事打开首页，输入约好的密码即可查看。':'拿到链接即可查看，不用另外输入口令。只发给想分享的人。'}</div>
    <details ${team?'hidden':''}><summary>分开发送链接和口令</summary>
     <label>链接<input readonly id="pubURL" value="${esc(url)}"><button id="copyURL">复制链接</button></label>
     <label>口令<input readonly id="pubCode" value="${esc(old?.code)}"><button id="copyCode">复制口令</button></label>
    </details>
   </div>
   <div id="pubArea" ${spaces[key]?'':'hidden'}>
    <select id="pubRange" aria-label="发布日期范围"><option value="range">当前时段 · ${range.join(' 至 ')}</option><option value="all" ${opts.all?'selected':''}>该板块全部日期</option></select>
    <label class="flex" style="font-size:14px"><input type="checkbox" id="pubTogether" ${opts.together?'checked':''}>只选邵天祥也参加的多人饭局</label>
    <p id="pubCount"></p>
    <div class="pubFields">${options.map(([k,t])=>`<label><input type="checkbox" id="pub-${k}" ${opts[k]?'checked':''}>${t}</label>`).join('')}</div>
    <label class="flex" id="pubFullRow"><input type="checkbox" id="pubFull" ${opts.full!==false?'checked':''}>全部聚餐照原图，保留顺序和封面（取消则只发封面原图）</label>
    <details><summary>预览这次发布的内容</summary><div id="pubList"></div></details>
    <p class="notice">${team?'同事网址已开启自动同步。手动选择仅对本次发布有效，下次保存同事饭局后会恢复全部同桌聚餐照和分摊。':'仅含已保存的饭局。发布会替换原链接的内容。'}发票、私人备注和收款记录不公开。</p>
   </div>
   <p id="pubMsg" role="status" aria-live="polite">${old&&!old.time?'上次操作未确认，请重试发布或停止分享。':''}</p>
   <div class="between"><button id="pubStop" class="danger">停止分享</button><button id="pubGo" class="primary" ${spaces[key]?'':'hidden'}>${old?.time?'更新原链接':'发布日记'}</button></div>
  </div>`,'pubDialog')
  const msg=$('#pubMsg'),go=$('#pubGo'),stop=$('#pubStop')
  if(!endpoint){
   go.hidden=stop.hidden=true
   msg.textContent='当前仅本机预览。绑定公网分享站后即可发布，详见《公网分享说明》。'
   $('#pubArea details').open=true
  }
  $('#pubBoard').onchange=e=>open(e.target.value).catch(fail)
  const copyOut=async sel=>{
   const field=$(sel)
   try{await navigator.clipboard.writeText(field.value);msg.textContent=sel==='#pubDirect'?(team?'同事网址已复制，请另行告知密码。':'分享链接已复制，朋友点开就能看。'):sel==='#pubCode'?'口令已复制。':'链接已复制。建议和口令分开发送。'}
   catch{field.hidden=false;field.focus();field.select();msg.textContent='已选中，请按 Ctrl+C 复制。'}
  }
  $('#copyDirect').onclick=()=>copyOut('#pubDirect')
  $('#copyURL').onclick=()=>copyOut('#pubURL')
  $('#copyCode').onclick=()=>copyOut('#pubCode')
  let rows,start,end
  function preview(){
   const all=$('#pubRange').value==='all'
   const withOwner=$('#pubTogether').checked
   rows=book.meals.filter(m=>m.space===key&&(!withOwner||m.ids.includes(0)&&m.ids.length>1)&&(all||m.date>=range[0]&&m.date<=range[1])).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
   start=all?rows.at(-1)?.date:range[0]
   end=all?rows[0]?.date:range[1]
   go.disabled=!rows.length
   $('#pubFullRow').hidden=!$('#pub-photo').checked
   const photoCount=rows.reduce((n,m)=>n+($('#pubFull').checked?memoryOf(m).photos.length:Number(!!coverKey(memoryOf(m)))),0)
   $('#pubCount').textContent=rows.length?rows.length+' 顿 · 日期、饭店和人数'+($('#pub-photo').checked?' · '+photoCount+' 张照片':'')+($('#pub-shares').checked?' · 个人分摊':''):withOwner?'这个时段没有邵天祥也参加的多人饭局':'这个时段还没有饭局'
   if($('#pub-shares').checked)$('#pub-total').checked=true
   $('#pub-total').disabled=$('#pub-shares').checked
   $('#pubList').innerHTML=rows.map(m=>{
    const memo=memoryOf(m)
    const amounts=$('#pub-shares').checked?allocate(m.total,m.ids,m.fixed).shares.map(s=>esc(displayName(member(s.id)))+' ¥'+cash(s.fee)).join(' · '):''
    const previews=$('#pub-photo').checked?selectedPhotos(memo,$('#pubFull').checked).map((photoKey,i)=>`<img width="64" height="48" style="object-fit:cover;border-radius:7px;margin:3px" alt="聚餐照 ${i+1}" data-cover-id="${m.id}" data-photo-index="${i}">`).join(''):''
    return `<div class="item"><div>${previews}</div>${m.date} · ${esc(m.shop)} · ${m.ids.length} 人${$('#pub-total').checked?' · ¥'+cash(m.total):''}<div>${amounts}</div>${$('#pub-story').checked?esc(memo.text):''}</div>`
   }).join('')
   if($('#pubArea details').open)previewPhotos()
  }
  async function previewPhotos(){
   for(const img of $$('#pubList img:not([src])')){
    if(!img.isConnected)return
    try{img.src=await photo(selectedPhotos(memoryOf(meal(Number(img.dataset.coverId))),$('#pubFull').checked)[Number(img.dataset.photoIndex)])}
    catch{img.alt='图片缺失'}
   }
  }
  $('#pubArea details').ontoggle=e=>{if(e.target.open)previewPhotos()}
  if(old?.time)msg.textContent='下方的选择在更新后生效。'
  $('#pubArea').onchange=preview;preview()
  async function update(remove){
   if(remove&&!confirm('停止这个板块的分享？原链接将无法再打开日记，已保存的副本无法收回。'))return
   const cancel=e=>e.preventDefault()
   modal.addEventListener('cancel',cancel)
   modal.classList.add('sending')
   const saved=Array.from(modal.querySelectorAll('button,input,select')).filter(b=>!b.disabled)
   saved.forEach(b=>b.disabled=true)
   msg.textContent=remove?'正在停止分享…':'正在加密发布…'
   try{
    const current=await read('books',dbKey)
    if(JSON.stringify(current.boards[key])!==JSON.stringify(old))throw Error('另一个窗口已更新，请重新打开。')
    if(remove){
     await request('stop',id,profile.token)
     delete current.boards[key]
    }else{
     const flags=Object.fromEntries(options.map(([k])=>[k,$('#pub-'+k).checked]))
     flags.all=$('#pubRange').value==='all'
     flags.together=$('#pubTogether').checked
     flags.full=$('#pubFull').checked
     const clear=await payload(key,rows,start,end,flags)
     if((await read('books','main'))?.rev!==book.rev)throw Error('本机账本已更新，请刷新页面再发布。')
     const code=old?.code||newCode()
     if(!old){
      current.boards[key]={name:spaces[key].name,code}
      await write(current)
     }
     await request('publish',id,profile.token,code,clear)
     current.boards[key]={name:spaces[key].name,code,opts:flags,time:Date.now()}
    }
    await write(current)
    await open(key)
    if(key==='work')teamStatus(remove?'同事链接 · 已停止分享':'同事链接已更新 · 后续保存自动同步')
    $('#pubMsg').textContent=remove?'已停止分享，旧的分享链接已失效。':old?.time?'已更新，原链接继续有效。':'已发布，点「复制分享链接」即可分享。'
    modal.scrollTop=0
   }catch(e){msg.textContent=e instanceof TypeError||e.name==='TimeoutError'?'未收到站点确认，请检查网络后重试。':e.message}
   finally{modal.classList.remove('sending');modal.removeEventListener('cancel',cancel);saved.forEach(b=>b.disabled=false)}
  }
  if(endpoint){
   stop.onclick=()=>update(true)
   go.onclick=()=>update(false)
  }
 }
 return {open,offerSync,workSet,queueChange,jobKey,markPending,syncTeam,teamStatus,uploading:()=>uploading,authorize,endpoint,publisherHash,profile:()=>read('books',dbKey)}
})()
async function act(button){
 const {act,mode:periodMode,key,source}=button.dataset
 const id=Number(button.dataset.id),mid=Number(button.dataset.mid)
 if(busy||!book||!draft)return
 if(together&&!['close','view','shares','period','prev','next','older','newer','hop','openSnap','pickSnap','copyShares','post'].includes(act))return
 switch(act){
  case 'newJournal':return openJournalForm()
  case 'manageJournals':return manageJournals()
  case 'closeJournals':journalPanel.close();return
  case 'cancelJournal':if(fromList)manageJournals(editingKey);else journalPanel.close();return
  case 'suggest':
   journalName.value=button.textContent;previewName();chooseTheme(button.dataset.tone)
   journalName.focus();return
  case 'theme':return chooseTheme(button.dataset.tone)
  case 'editJournal':return openJournalForm(key)
  case 'enterJournal':journalPanel.close();return switchJournal(key)
  case 'removeJournal':return changeJournalList(act,editingKey)
  case 'firstJournal':case 'tuckJournal':return changeJournalList(act,key)
  case 'journal':return switchJournal(button.dataset.journal)
  case 'relocate':return relocate(meal(id))
  case 'hop':return surprise()
  case 'post':twist();return postView.open()
  case 'view':return switchView()
  case 'shares':return switchShares()
  case 'accounts':
   if(noChanges())accounts.showModal()
   return
  case 'closeAccounts':accounts.close();return
  case 'overview':showMeal(meal(id),true);return
  case 'write':return writeStory(id||null)
  case 'cancelStory':cancelStory();return
  case 'saveStory':return saveStory()
  case 'snap':$('#snapFiles').click();return
  case 'removeSnap':removeSnap(key);return
  case 'draftCover':
   if(editingStory?.data.photos.includes(key)){
    editingStory.data.cover=key
    previewSnaps()
    motion($('#snapList .cover-pick:disabled'),[{transform:'scale(.88)'},{transform:'scale(1)'}],250)
   }
   return
  case 'older':case 'newer':return turnPage(act==='older'?-1:1)
  case 'pickSnap':return chooseSnap(id)
  case 'openSnap':return showPhoto(cardPhotos(meal(selectedMeal)),photoIndex,false,selectedMeal)
  case 'showStory':
   modal.close();selectedMeal=id;renderJournal(1);$('#album').scrollIntoView({block:'nearest'});return
  case 'copyShares':return copyShares()
  case 'close':modal.close();return
  case 'members':if(noChanges())members();return
  case 'rename':case 'hide':return manage(id,act==='rename')
  case 'publish':
   if(!together&&noChanges())return sharing.open()
   return
  case 'backup':
   if(!noChanges())return
   if((dirty||paused.size)&&!confirm('备份包含全部日记中已保存的记录，未保存的草稿不会导出。继续吗？'))return
   return backup()
  case 'restore':
   if(paused.size)return notify('请先处理带圆点的日记中的草稿，再恢复备份。')
   if(noChanges()&&cleanForm())$('#backupFile').click();return
  case 'period':case 'prev':case 'next':
   if(!noChanges())return
   if(periodMode){mode=periodMode;offset=0}else offset=Math.min(0,offset+(act==='prev'?-1:1))
   selectedMeal=null;render();twist(act==='prev'?-1:1)
   if(!reduced.matches)$('#sheet').animate?.([{opacity:.58,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:240,easing:'ease-out'})
   return
  case 'add':return addPeople()
  case 'all':choosePeople([...new Set([...draft.ids,...available().map(p=>p.id)])]);return
  case 'none':choosePeople([]);return
  case 'even':draft.raw={};dirty=true;renderDiners();return
  case 'reset':
   if(!dirty||confirm('放弃本次未保存的填写？'))resetForm()
   return
  case 'choose':$('#files').click();return
  case 'removePic':
   URL.revokeObjectURL(draftPhotos.get(key).url)
   draftPhotos.delete(key);draft.pics=draft.pics.filter(k=>k!==key)
   dirty=true;drawPhotos();return
  case 'draftpic':return showPhoto(draft.pics,draft.pics.indexOf(key),true)
  case 'save':return saveMeal()
  case 'discard':changes.clear();render(true);return
  case 'apply':return applyChanges()
  case 'details':if(noChanges())showMeal(meal(id));return
  case 'photo':return showPhoto(meal(id).pics)
  case 'edit':modal.close();return editMeal(meal(id))
  case 'erase':return erase(meal(id))
  case 'person':if(noChanges())personDetail(id);return
  case 'collect':return pay(id)
  case 'pay':return pay(id,mid,source)
  case 'copy':if(noChanges())return copyList(id)
 }
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button[data-act]')
 if(button&&!button.disabled)act(button).catch(fail)
})
$('#backupFile').onchange=e=>{const file=e.target.files[0];e.target.value='';restore(file).catch(fail)}
document.addEventListener('focusin',e=>{
 if(e.target.matches('input.fee-input'))e.target.select()
})
window.addEventListener('beforeunload',e=>{
 if(busy||dirty||paused.size||changes.size||storyChanged()||personal.sending()){e.preventDefault();e.returnValue=''}
})

// The receipt editor never writes to the book. It can only resolve explicitly
// selected memory photo keys. Private notes and invoice keys stay out of scope.
const postView=(()=>{
 const dialog=$('#postcard'),canvas=$('#postCanvas'),viewport=$('#postViewport')
 const actions=[$('#postSave'),$('#postCopy'),$('#postMail')]
 const MAX=31,defaultMessage='再忙，也要留点时间一起吃饭。'
 const hint='仅用于本次分享。请检查照片和文字，原记录不会改变。'
 let state=null,scheduled=0
 function status(text=hint,warn=false){
  setText('#postStatus',text);$('#postStatus').classList.toggle('error',warn)
 }
 function disable(value){
  actions.forEach(button=>button.disabled=value)
 }
 function getTitle(){
  if(mode==='all')return '聚餐回忆小票'
  if(offset)return mode==='month'?Number(range[0].slice(5,7))+' 月回忆小票':'这周的回忆小票'
  return mode==='month'?'本月回忆小票':'本周回忆小票'
 }
 function newItem({m}){
  const memo=memoryOf(m)
  return {id:m.id,shop:m.shop,caption:memo.text,publicTitle:m.shop,date:m.date,
    guests:m.ids.slice(),photos:memo.photos.slice(),art:plateFor(m),photo:memo.photos.length?coverIndex(memo):-1,
    picked:false,expanded:false}
 }
 function open(custom=null,subject=''){
  if((!custom&&!report?.rows.length)||dialog.open||busy||journalPanel.open||modal.open||editor.open||accounts.open)return
  const sharing=custom?.[0]?.space||shareScope()
  const source=custom?custom.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).map(m=>({m})):report.rows
  const list=source.filter(r=>r.m.space===sharing).map(newItem)
  if(!list.length)return
  const info=spaces[sharing],couple=sharing==='love'&&presetLabel(sharing)
  $('#postTitle').innerHTML=icon('envelope')+'回忆小票 · '+esc(info.name)
  const score=it=>(it.id===selectedMeal?3:0)+(it.photos.length?8:0)+(it.caption?1:0)
  if(custom)list.slice(0,MAX).forEach(it=>it.picked=true)
  else list.slice().sort((a,b)=>score(b)-score(a)).slice(0,3).forEach(it=>it.picked=true)
  state={list,stock:['love','home'].includes(info.theme)?'clay':['friends','flower','orbit'].includes(info.theme)?'blue':'pine',generation:0,cache:new Map(),image:null,view:null,first:true,urls:new Set(),zoom:null}
  $('#postSubject').value=subject?subject:couple?'我们的吃饭日记':getTitle()
  $('#postTo').value=couple?'一起吃饭的你':'一起吃饭的你们'
  $('#postLine').value=couple?'下一顿，还想和你一起。':defaultMessage
  $('#postInvite').checked=true
  for(const b of $$('#postThemes button'))b.setAttribute('aria-pressed',b.dataset.theme===state.stock)
  setText('#pickAll',list.length>MAX?'最近 '+MAX+' 顿':'选全期')
  $('#pickAll').hidden=list.length===1;$('#pickThis').hidden=list.length===1||!list.some(it=>it.id===selectedMeal)
  setText('#postBlank','正在排版…');$('#postBlank').hidden=false
  viewport.classList.remove('large');canvas.hidden=true
  setText('#postSize','正在排版…');$('#postZoom').disabled=true
  $('#postMeals').innerHTML=list.map((it,i)=>`<div class="post-meal" data-i="${i}">
   <div class="line">
    <label><input type="checkbox" data-choice ${it.picked?'checked':''} aria-label="选择 ${it.date} ${esc(it.shop)}">
     <span class="grow"><b title="${esc(it.shop)}">${esc(it.shop)}</b>
     <small>${dateText(it.date)} · ${it.photos.length?it.photos.length+' 张照片':'餐桌插画'}${it.caption?' · 有小记':''}</small></span>
    </label>
    <button class="tiny" data-tune aria-expanded="false" ${it.picked?'':'disabled'}>换图 / 改字</button>
   </div>
   <div class="post-edit" hidden>
    <input type="text" data-title maxlength="40" value="${esc(it.shop)}" aria-label="第 ${i+1} 顿的展示店名" placeholder="展示店名">
    <textarea data-caption maxlength="240" aria-label="第 ${i+1} 顿的分享小记" placeholder="在小票上写一句趣事">${esc(it.caption)}</textarea>
    <div class="thumbs"></div>
    <label class="post-import">＋ 临时选图<input type="file" data-attach accept="image/png,image/jpeg,image/webp" hidden></label>
   </div>
  </div>`).join('')
  // Finish the album flip before the modal makes the underlying page inert.
  $('#paperCover').getAnimations().forEach(a=>a.cancel())
  dialog.showModal()
  $('.post-body').scrollTop=$('#postMeals').scrollTop=0
  schedule()
 }
 function close(){
  if(!state)return
  const s=state;state=null;cancelAnimationFrame(scheduled);scheduled=0
  for(const u of s.urls)URL.revokeObjectURL(u)
  s.cache.clear();s.image=null;s.view=null
  $('#postMeals').replaceChildren()
  canvas.hidden=true;canvas.width=1;canvas.height=1
  if(dialog.open)dialog.close()
 }
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()})
 $('#postClose').onclick=close
 function isCurrent(s,g){return state===s&&s.generation===g&&dialog.open}
 function illustration(id){
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(tableArt(id).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="1224" height="870" '))
 }
 async function asset(s,it,j){
  const key=it.photos[j],plate=(it.art+(j===-2?1:0))%4,id=key||'art'+plate
  if(!s.cache.has(id)){
   const pending=(async()=>{
    const img=new Image()
    if(key){
     const photo=key instanceof Blob?key:await readPhoto(key)
     if(s!==state)return null
     img.src=URL.createObjectURL(photo);s.urls.add(img.src)
    }else img.src=illustration(plate)
    await img.decode()
    return img
   })()
   s.cache.set(id,pending)
  }
  return s.cache.get(id)
 }
 function fit(){
  if(!state||canvas.hidden)return
  const w=viewport.clientWidth-22,h=viewport.clientHeight-24
  if(w<1||h<1)return
  const full=canvas.width,ratio=full/canvas.height
  const fitted=Math.min(w,h*ratio)
  const zoom=state.zoom??(fitted<w*.65)
  viewport.classList.toggle('large',zoom)
  const size=zoom?(fitted<w*.65?w:Math.min(full,Math.max(w,fitted*1.64))):fitted
  canvas.style.width=Math.round(size)+'px'
  $('#postZoom').disabled=false
  $('#postZoom').setAttribute('aria-pressed',zoom)
  $('#postZoom').innerHTML=icon('eye')+(zoom?'看全图':'放大预览')
 }
 function switchZoom(){
  if(!state||canvas.hidden)return
  state.zoom=!viewport.classList.contains('large')
  fit();viewport.scrollLeft=(viewport.scrollWidth-viewport.clientWidth)/2;viewport.scrollTop=0
 }
 $('#postZoom').onclick=canvas.onclick=switchZoom
 new ResizeObserver(fit).observe(viewport)
 async function showChoices(row,it){
  const s=state,group=row.querySelector('.thumbs')
  if(group.childElementCount)return
  for(const j of [...it.photos.keys(),-1,-2]){
   const btn=document.createElement('button'),label=j<0?'插画 '+(-j):'第 '+(j+1)+' 张'
   btn.dataset.pic=j;btn.title=label;btn.setAttribute('aria-label',label)
   btn.setAttribute('aria-pressed',j===it.photo)
   group.append(btn)
   try{
    const src=await asset(s,it,j)
    if(s!==state)return
    if(!btn.isConnected)return
    const thumb=new Image()
    thumb.className='post-thumb';thumb.alt=label;thumb.src=src.src;btn.append(thumb)
   }catch{btn.disabled=true;btn.textContent='无法读取'}
  }
 }
 function changePick(it,input){
  if(input.checked&&state.list.filter(v=>v.picked).length>=MAX){
   input.checked=false;status('每张小票最多选 '+MAX+' 顿，建议分几张保存。',true);return
  }
  it.picked=input.checked
  syncChoice(input,it);schedule()
 }
 function syncChoice(input,it){
  input.checked=it.picked
  const tune=input.closest('.post-meal').querySelector('[data-tune]')
  if(!it.picked&&it.expanded)tune.click()
  tune.disabled=!it.picked
 }
 $('#postMeals').onchange=async e=>{
  const row=e.target.closest('[data-i]')
  if(!row||!state)return
  const s=state,it=s.list[+row.dataset.i]
  if(e.target.matches('[data-choice]'))changePick(it,e.target)
  if(e.target.matches('[data-attach]')){
   const file=e.target.files[0];e.target.value=''
   if(!file)return
   try{await validateImage(file)}catch{if(s===state)status('请选择不超过 16 MB 的 JPG、PNG 或 WebP 照片。',true);return}
   if(s!==state)return
   const last=it.photos.at(-1)
   if(last instanceof Blob){
    it.photos.pop()
    const old=s.cache.get(last)
    if(old)old.then(img=>{if(img){URL.revokeObjectURL(img.src);s.urls.delete(img.src)}}).catch(()=>{})
    s.cache.delete(last)
   }
   it.photo=it.photos.push(file)-1
   row.querySelector('.thumbs').replaceChildren()
   showChoices(row,it);schedule()
  }
 }
 $('#postMeals').onclick=e=>{
  const row=e.target.closest('[data-i]'),btn=e.target.closest('button')
  if(!row||!btn||!state)return
  const it=state.list[+row.dataset.i]
  if(btn.hasAttribute('data-tune')){
   it.expanded=!it.expanded;row.querySelector('.post-edit').hidden=!it.expanded
   btn.setAttribute('aria-expanded',it.expanded)
   btn.textContent=it.expanded?'收起':'换图 / 改字'
   if(it.expanded){
    $('#postMeals').querySelectorAll('[data-tune][aria-expanded=true]').forEach(other=>{if(other!==btn)other.click()})
    showChoices(row,it)
    row.scrollIntoView({block:'nearest'})
   }
  }
  if(btn.hasAttribute('data-pic')){
   it.photo=+btn.dataset.pic
   for(const b of row.querySelectorAll('[data-pic]'))b.setAttribute('aria-pressed',b===btn)
   schedule()
  }
 }
 dialog.oninput=e=>{
  if(!state||e.target.matches('[data-choice],[data-attach]'))return
  const row=e.target.closest('[data-i]')
  if(row){
   const it=state.list[+row.dataset.i]
   if(e.target.hasAttribute('data-title'))it.publicTitle=e.target.value
   if(e.target.hasAttribute('data-caption'))it.caption=e.target.value
  }
  schedule()
 }
 function pickMany(onlyThis){
  state.list.forEach((it,i)=>{it.picked=onlyThis?it.id===selectedMeal:i<MAX})
  $$('#postMeals [data-choice]').forEach((box,i)=>syncChoice(box,state.list[i]))
  schedule()
 }
 $('#pickThis').onclick=()=>pickMany(true)
 $('#pickAll').onclick=()=>pickMany(false)
 $('#postThemes').onclick=e=>{
  const button=e.target.closest('[data-theme]')
  if(!state||!button)return
  state.stock=button.dataset.theme
  for(const b of $$('#postThemes button'))b.setAttribute('aria-pressed',b===button)
  schedule()
 }
 function periodLabel(selected){
  const a=selected[0].date,b=selected.at(-1).date
  if(a===b)return dateText(a)
  return dateText(a)+' – '+dateText(b).slice(a.slice(0,4)===b.slice(0,4)?5:0)
 }
 function schedule(){
  const s=state
  if(!s)return
  const g=++s.generation
  s.image=null;s.view=null;disable(true)
  cancelAnimationFrame(scheduled)
  const chosen=s.list.filter(v=>v.picked).reverse()
  setText('#postCount',chosen.length+' / '+s.list.length+' 顿')
  $('#postInviteRow').hidden=new Set(chosen.map(it=>flatten(it.publicTitle)||it.shop)).size<2
  if(!chosen.length){
   canvas.hidden=true;$('#postBlank').hidden=false;$('#postZoom').disabled=true
   setText('#postBlank','选一顿想分享的饭');setText('#postSize','图片预览')
   status('请至少选一顿饭。');return
  }
  status('正在排版…')
  scheduled=requestAnimationFrame(()=>compose(s,g,chosen).catch(e=>{
   if(!isCurrent(s,g))return
   console.error(e);disable(true);canvas.hidden=true
   $('#postBlank').hidden=false;setText('#postBlank','排版未完成')
   status('生成失败，请减少勾选的餐次或更换照片。',true)
  }))
 }
 async function compose(s,g,chosen){
  const items=[],people=new Set()
  let missing=false
  for(const it of chosen){
   let image,real=!!it.photos[it.photo]
   try{image=await asset(s,it,it.photo)}
   catch{
    if(!isCurrent(s,g))return
    image=await asset(s,it,-1);missing=true;real=false
   }
   if(!isCurrent(s,g))return
   it.guests.forEach(id=>people.add(id))
   const day='日一二三四五六'[new Date(it.date+'T12:00:00Z').getUTCDay()]
   items.push({date:it.date,day,seats:it.guests.length,shop:flatten(it.publicTitle)||it.shop,text:flatten(it.caption),image,real})
  }
  const shops=[...new Set(items.map(i=>i.shop))]
  const data={items,people:people.size,shops,stock:s.stock,subject:flatten($('#postSubject').value)||'聚餐回忆小票',
   to:flatten($('#postTo').value)||'饭搭子们',dates:periodLabel(chosen),words:flatten($('#postLine').value),
   invite:$('#postInvite').checked&&shops.length>1}
  drawPaper(canvas,data)
  canvas.hidden=false;$('#postBlank').hidden=true
  canvas.setAttribute('aria-label',data.subject+'，'+data.dates+'，'+items.length+' 顿饭，'+people.size+' 位饭搭子')
  setText('#postSize',canvas.width+' × '+canvas.height+'  ·  PNG')
  fit()
  if(s.first){
   viewport.scrollTop=viewport.scrollLeft=0;s.first=false
   motion(canvas,[{clipPath:'inset(0 0 92% 0)',opacity:.3,transform:'translateY(-7px)'},{clipPath:'inset(0)',opacity:1,transform:'none'}],630)
  }
  s.view=data;disable(false)
  status(missing?'部分照片无法读取，已换成插画。请检查后再保存。':hint,missing)
 }

// Everything on the paper comes from a separate, public view of selected meals.
const stocks={
 pine:['#082e2b','#1b6650','#103f35','#bb492e','#ebaa51','#d6e7b7','#fffaf0','#fff4da'],
 blue:['#112b50','#28638a','#113960','#bd422c','#e99e51','#c8e8fa','#fffcf3','#eef6fa'],
 clay:['#69291e','#c05a37','#562c24','#aa4128','#e89944','#f3d982','#fff8eb','#ffeaca']
}
const bodyFont='"Noto Sans SC","Microsoft YaHei UI","PingFang SC",sans-serif'
const titleFont='"Source Han Serif SC Heavy","Noto Serif SC","Songti SC","SimSun",serif'
const digitFont='Georgia,"Times New Roman",serif'
const cluster=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null
const splitChars=s=>cluster?Array.from(cluster.segment(s),t=>t.segment):Array.from(s)
const flatten=s=>s.trim().replace(/\s+/g,' ')
function drawPaper(out,data){
 const {items,people,to,subject,words,dates,invite,shops,stock}=data
 const [base,bg,ink,red,sun,leaf,cream,foot]=stocks[stock],W=1080,n=items.length
 const c=out.getContext('2d',{alpha:false})
 if(!c)throw Error('当前浏览器无法绘制图片。')
 function layer(fn){c.save();fn();c.restore()}
 function place(x,y,a,k,fn){layer(()=>{c.translate(x,y);c.rotate(a);c.scale(k,k);fn()})}
 function box(x,y,w,h,col,r=0){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
 function dot(x,y,r,col){c.beginPath();c.fillStyle=col;c.arc(x,y,r,0,Math.PI*2);c.fill()}
 function line(x,y,xx,yy,col=ink,w=2,dash=[]){
  c.lineWidth=w;c.strokeStyle=col;c.setLineDash(dash);c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();c.setLineDash([])
 }
 function shape(d,col,w=0){
  const p=new Path2D(d)
  if(w){c.strokeStyle=col;c.lineWidth=w;c.stroke(p)}else{c.fillStyle=col;c.fill(p)}
 }
 function txt(v,x,y,sz,color=ink,wt=600,fnt=bodyFont,align='left',max=835,spacing=0){
  c.font=wt+' '+sz+'px '+fnt;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle'
  c.letterSpacing=spacing+'px';c.fillText(v,x,y,max);c.letterSpacing='0px'
 }
 function wrap(v,limit,sz,weight=500,font=bodyFont){
  c.font=weight+' '+sz+'px '+font
  const lines=[]
  let s=''
  for(const ch of splitChars(flatten(v))){
   if(s&&c.measureText(s+ch).width>limit&&!/^[，。？！、；：’”）》」,.!?…]/.test(ch)){lines.push(s);s=''}
   s+=ch
  }
  if(s)lines.push(s)
  return lines
 }
 function star(x,y,size,col){place(x,y,.12,size,()=>shape('M0 -1Q.1 -.1 1 0Q.1 .1 0 1Q-.1 .1 -1 0Q-.1 -.1 0 -1',col))}
 function bowl(x,y,k,col){
  place(x,y,0,k,()=>{
   c.lineCap='round';c.lineJoin='round'
   shape('M-35 0H35A35 29 0 0 1 -35 0ZM-11 32H11M-16 -11Q-23 -19-16 -25M-1 -11Q-8 -19-1 -25M11 -10L32 -33M24 -9L42 -22',col,5.6)
  })
 }
 function shade(blur,dy=8,a=.23){c.shadowColor='rgba(38,30,16,'+a+')';c.shadowBlur=blur*scale;c.shadowOffsetY=dy*scale}
 const layout=items.map(it=>{
  const name=wrap(it.shop,n===1?564:450,45,800)
  const note=wrap(it.text,n===1?790:454,31)
  const h=n===1?562+Math.max(0,note.length-1)*45+Math.max(0,name.length-1)*55:
    Math.max(n===2?278:254,123+name.length*55+Math.max(note.length,1)*43)
  return {it,name,note,h}
 })
 const message=wrap(words,754,37,800,titleFont)
 const end=397+layout.reduce((s,l)=>s+l.h,0)
 const tear=end+175
 const hasVote=invite&&shops.length>1
 const H=Math.max(1440,tear+(hasVote?312:287)+Math.max(0,(message.length-1)*54))
 // A short card is 1440px wide. Keep very long month strips within canvas limits.
 const scale=Math.min(4/3,15600/H)
 out.width=Math.round(W*scale);out.height=Math.round(H*scale);c.scale(out.width/W,out.height/H)
 let seed=1967
 const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 const gradient=c.createLinearGradient(0,0,W,H)
 gradient.addColorStop(0,base);gradient.addColorStop(.55,bg);gradient.addColorStop(1,base)
 box(0,0,W,H,gradient)
 for(let i=0;i<20;i++){
  c.strokeStyle='#fff7c718';c.lineWidth=1.5;c.beginPath()
  c.ellipse(672,762,519+i*24,330+i*23,-.63+.02*i,0,Math.PI*2);c.stroke()
 }
 for(const [x,y,s] of [[42,183,17],[26,212,8],[1040,487,14],[1022,H-210,19],[42,H-360,12],[770,H-32,12],[182,35,11]])star(x,y,s,'#ffe6a7')
 const paper=new Path2D()
 paper.moveTo(72,79)
 for(let i=0;i<36;i++){paper.lineTo(85+i*26,66);paper.lineTo(98+i*26,79)}
 paper.lineTo(1008,H-79)
 for(let i=35;i>=0;i--){paper.lineTo(85+i*26,H-66);paper.lineTo(72+i*26,H-79)}
 paper.closePath()
 layer(()=>{shade(34,17,.32);c.fillStyle=cream;c.fill(paper)})
 layer(()=>{
  c.clip(paper)
  const sheet=c.createLinearGradient(0,0,1080,1700)
  sheet.addColorStop(0,cream);sheet.addColorStop(1,foot);box(72,52,936,H-104,sheet)
  box(72,tear,936,H-tear,cream)
  for(let i=0;i<Math.min(165000,H*35);i++){
   c.fillStyle=rand()>.48?'#3c2f2009':'#ffffff6a';c.fillRect(70+rand()*940,54+rand()*H,rand()*2+.5,rand()*1.5+.7)
  }
  for(let i=0;i<28;i++){
   const x=123+i*30
   shape('M'+x+' 103l7 -10h17l-7 10Z',i%2?red+'b5':ink+'c4')
  }
  bowl(153,158,.63,ink);txt('饭搭日记',193,157,33,ink,780,bodyFont,'left',203,3)
  line(373,157,505,157,ink+'43',1.8)
  star(527,157,8,red)
  const tSize=Math.min(87,Math.max(47,633/Math.max(splitChars(subject).length,1)))
  txt(subject,126,250,tSize,ink,900,titleFont,'left',633,2.5)
  // Perforated postage, sunset, hills and a bowl, followed by a cancellation mark.
  place(871,212,.095,1,()=>{
   layer(()=>{shade(7,2,.18);box(-79,-85,158,170,'#fffdf4')})
   for(const a of [-1,1]){
    for(let j=0;j<10;j++)dot(a*80,-76+j*17,4,cream)
    for(let j=0;j<9;j++)dot(-68+j*17,a*85,4,cream)
   }
   box(-67,-74,134,148,ink)
   box(-63,-70,126,139,leaf)
   dot(19,-27,29,sun)
   shape('M-63 -3 Q-35 -35 -8 -13 T63 -14 V70H-63Z',bg)
   shape('M-63 19 Q-24 -7 1 10 T63 -3 V70H-63Z',ink)
   bowl(-2,7,1.02,cream)
   star(-42,-40,9,'#fffde7');star(43,29,7,sun)
   line(-41,51,41,51,sun,2);dot(0,51,5,sun)
  })
  layer(()=>{
   c.globalAlpha=.62
   for(let i=0;i<3;i++)place(763,247+i*10,-.14,1,()=>shape('M0 0 Q15 -8 30 0T60 0T90 0T120 0',red,2.3))
  })
  txt('寄给',129,345,27,red,650);txt(to,211,345,32,ink,600,bodyFont,'left',369)
  txt(dates,948,345,28,ink,600,bodyFont,'right',350)
  line(126,396,954,396,ink+'82',2,[10,9])
  function picture(item,x,y,w,h,angle){
   place(x,y,angle,1,()=>{
    layer(()=>{shade(16,6,.19);box(-w/2-11,-h/2-11,w+22,h+29,'#fff',3)})
    const image=item.image
    const iw=image.width,ih=image.height
    layer(()=>{
     c.beginPath();c.rect(-w/2,-h/2,w,h);c.clip()
     const cover=Math.max(w/iw,h/ih),fit=Math.min(w/iw,h/ih)
     const contain=item.real&&fit/cover<.78
     if(contain){
      c.drawImage(image,-iw*cover/2,-ih*cover/2,iw*cover,ih*cover)
      box(-w/2,-h/2,w,h,ink+'aa')
     }
     const k=contain?fit:cover
     c.drawImage(image,-iw*k/2,-ih*k/2,iw*k,ih*k)
    })
    place(0,-h/2-10,.056,1,()=>{
     box(-59,-13,118,29,'#ffdb8bc7')
     for(let i=-53;i<52;i+=10)line(i,-13,i+8,15,'#e7b6599e',2)
    })
   })
  }
  let y=397
  for(const [i,{it,name,note,h}] of layout.entries()){
   const index=pad(i+1),date=it.date.slice(5).replace('-','.')+'  周'+it.day
   if(n===1){
    picture(it,540,y+196,760,318,-.015)
    txt(date,133,y+433,31,red,700,bodyFont,'left',213)
    for(const [j,l] of name.entries())txt(l,950,y+431+j*55,46,ink,800,bodyFont,'right',560)
    const first=y+502+(name.length-1)*55
    if(note.length)note.forEach((v,j)=>txt(v,540,first+j*45,31,ink,500,bodyFont,'center',794))
    else{line(309,first,483,first,ink+'5e',2);star(540,first,15,red);line(597,first,771,first,ink+'5e',2)}
   }else{
    const center=y+h/2
    const block=58+name.length*55+(note.length?note.length*43:29)
    const start=center-block/2+18
    picture(it,291,center,290,n===2?197:181,i%2?.041:-.047)
    txt(date,495,start,28,red,650)
    txt(index,947,start-4,30,ink+'94',600,digitFont,'right',77,1)
    name.forEach((v,j)=>txt(v,494,start+62+j*55,45,ink,800,bodyFont,'left',460))
    const lineY=start+74+name.length*55
    if(note.length)note.forEach((v,j)=>txt(v,495,lineY+j*43,31,ink,500,bodyFont,'left',458))
    else txt(it.seats+' 人同桌',495,lineY-5,28,ink+'b6',500)
   }
   y+=h
   if(i<n-1)line(130,y,950,y,ink+'27',1.5)
  }
  line(126,end,954,end,ink+'70',2,[9,8])
  txt('合计',133,end+68,34,ink,650,bodyFont,'left',94,5)
  txt(n,311,end+60,63,ink,700,digitFont,'right',86)
  txt('顿',324,end+71,33)
  txt(shops.length,458,end+60,63,ink,700,digitFont,'right',88)
  txt('家店',469,end+71,33)
  txt(people,638,end+60,63,ink,700,digitFont,'right',90)
  txt('位饭搭子',648,end+71,33)
  place(878,end+69,-.21,.82,()=>{
   for(const r of [92,84]){
    c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.strokeStyle=red;c.lineWidth=r===92?5:2;c.stroke()
   }
   txt('下次',0,-31,49,red,900,titleFont,'center',133,2)
   txt('还约',0,24,49,red,900,titleFont,'center',133,2)
   star(-65,-1,11,red);star(65,-1,11,red)
   for(let i=0;i<1300;i++){
    const a=rand()*Math.PI*2,r=rand()**.5*94
    box(Math.cos(a)*r,Math.sin(a)*r,2+rand()*2,2,'#fff9e357')
   }
  })
  line(73,tear,1007,tear,ink+'82',2,[13,11])
  if(hasVote){
   message.forEach((s,j)=>txt(s,540,tear+55+j*53,37,ink,800,titleFont,'center',772))
   const py=tear+(message.length?54+message.length*53:79)
   line(130,py,950,py,ink+'20',2)
   txt('下顿约哪家？',131,py+47,31,red,670,bodyFont,'left',191)
   for(let i=0;i<2;i++){
    const x=384+308*i
    dot(x,py+48,25,i?ink:red)
    txt(i?'B':'A',x,py+45,29,cream,700,digitFont,'center')
    txt(shops[i],x+43,py+47,33,ink,700,bodyFont,'left',220)
   }
  }else{
   message.forEach((s,j)=>txt(s,540,tear+78+j*53,37,ink,800,titleFont,'center',775))
   const py=tear+(message.length?91+message.length*53:104)
   place(540,py,0,1,()=>{
    line(-165,0,-51,0,ink+'55',1.75);line(51,0,165,0,ink+'55',1.75)
    shape('M-21 -13H21V13H-21ZM-21 -13L0 3 21 -13',red,3.2)
   })
  }
 })
 for(const x of [72,1008])dot(x,tear,17,base)
}

 // Draft mail is an offline multipart file, with both a readable text version
 // and the exact same PNG as the preview. It has no addresses or remote URLs.
 function b64u(v){
  const bytes=new TextEncoder().encode(v)
  let binary=''
  for(let i=0;i<bytes.length;i+=4096)binary+=String.fromCharCode(...bytes.subarray(i,i+4096))
  return btoa(binary)
 }
 function lines64(v){return v.replace(/.{76}(?=.)/g,'$&\r\n')}
 function emailText(data){
  const {subject,dates,to,items,people,shops,invite,words}=data
  const lines=[subject,dates,'寄给 '+to,'']
  for(const i of items)lines.push(dateText(i.date)+' 周'+i.day+'  '+i.shop+(i.text?'\r\n'+i.text:''),'')
  lines.push('合计 '+items.length+' 顿饭 · '+shops.length+' 家店 · '+people+' 位饭搭子')
  if(words)lines.push('',words)
  if(invite)lines.push('','下顿约哪家？','A  '+shops[0]+'    B  '+shops[1])
  lines.push('','饭搭日记')
  return lines.join('\r\n')
 }
 // Encode only when requested. Typing or picking photos does not queue full-size PNG encodes.
 function makePNG(){
  if(!state?.view)return null
  if(state.image)return state.image
  const url=canvas.toDataURL('image/png')
  if(!url.startsWith('data:image/png;base64,'))throw Error('无法生成图片')
  const binary=atob(url.slice(url.indexOf(',')+1)),bytes=new Uint8Array(binary.length)
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
  state.image=new Blob([bytes],{type:'image/png'})
  return state.image
 }
 async function saveEmail(){
  const s=state,v=s?.view,blob=makePNG()
  if(!v||!blob)return
  const id=crypto.randomUUID(),outer='fd-'+id,inner='pic-'+id,cid='memory-'+id+'@fanda.local'
  const png=(await fileURL(blob)).split(',')[1]
  if(state!==s||s.view!==v)return
  const h=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(v.subject)}</title></head><body style="margin:0;background:#f1f4ef"><div style="max-width:690px;margin:auto"><img style="display:block;width:100%;height:auto" src="cid:${cid}" alt="${esc(v.subject+' · '+v.dates)}"></div></body></html>`
  const content=[
   'X-Unsent: 1','Date: '+new Date().toUTCString(),'Subject: =?UTF-8?B?'+b64u(v.subject)+'?=',
   'MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+outer+'"','',
   '--'+outer,'Content-Type: text/plain; charset="UTF-8"','Content-Transfer-Encoding: base64','',lines64(b64u(emailText(v))),'',
   '--'+outer,'Content-Type: multipart/related; type="text/html"; boundary="'+inner+'"','',
   '--'+inner,'Content-Type: text/html; charset="UTF-8"','Content-Transfer-Encoding: base64','',lines64(b64u(h)),'',
   '--'+inner,'Content-Type: image/png; name="memory.png"','Content-ID: <'+cid+'>','Content-Disposition: inline; filename="memory.png"',
   'Content-Transfer-Encoding: base64','',lines64(png),'--'+inner+'--','--'+outer+'--',''
  ].join('\r\n')
  download(new Blob([content],{type:'message/rfc822'}),saveName(v)+'.eml')
  status('已发起邮件草稿下载，未填写邮箱地址，也未发送。')
 }
 const saveName=v=>'饭搭日记-'+v.subject.replace(/[<>:"/\\|?*\x00-\x1f]/g,'')+'-'+v.items.at(-1).date
 $('#postMail').onclick=()=>saveEmail().catch(()=>status('邮件生成失败，请改用保存高清图。',true))
 $('#postSave').onclick=()=>{
  if(!state?.view)return
  try{download(makePNG(),saveName(state.view)+'.png')}catch{status('保存失败，请尝试减少餐次。',true);return}
  status('已发起高清图片下载。可在浏览器下载记录中查看。')
 }
 $('#postCopy').onclick=async()=>{
  const s=state
  if(!s?.view)return
  try{
   const blob=makePNG()
   await navigator.clipboard.write([new ClipboardItem({'image/png':blob})])
   if(state===s&&s.image===blob)status('图片已复制，可以粘贴到聊天窗口。')
  }catch{
   if(state===s)status('浏览器未允许复制图片，请点「保存高清图」。',true)
  }
 }
 return {open}
})()

$('#ribbon').addEventListener('click',()=>{
 twist()
 if(report?.rows.length){
  const shown=report,mid=selectedMeal
  if(reduced.matches)postView.open()
  else setTimeout(()=>{if(shown===report&&mid===selectedMeal&&!document.querySelector('dialog[open]'))postView.open()},310)
 }
})
// Personal sync uses its own encrypted index and original-size attachments.
const personal=(()=>{
 const desktop=location.protocol==='file:', origin=sharing.endpoint
 const localOnly=!desktop&&new URLSearchParams(location.search).has('local')
 const identity='personal-device-v1',stateKey='cloud-state-v1'
 const run=$('#cloudRun'),open=$('#cloudWeb'),other=$('#cloudOther')
 const enc=new TextEncoder(),dec=new TextDecoder()
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
 const digest=s=>hash(enc.encode(s))
 let home,access,key,active=false,working=false,pending=false,again=false,conflict=null,timer,child,waiting=false
 function status(text,error=false){
  $('#cloudBar').toggleAttribute('data-error',error)
  setText('#cloudState',text)
 }
 const unsaved=()=>busy||dirty||draft?.id!=null||paused.size||changes.size||together||document.querySelector('dialog[open]')||$('#addName').value.trim()
 const put=(database,name,value)=>new Promise((ok,no)=>{
  const tx=database.transaction('books','readwrite')
  tx.objectStore('books').put(value,name)
  tx.oncomplete=ok;tx.onabort=()=>no(tx.error||Error('无法保存同步配置'))
 })
 async function derive(token){
  if(!/^[a-f0-9]{64}$/.test(token)||await digest(token)!==sharing.publisherHash)throw Error('登录信息无效，请重新输入密码。')
  const raw=await crypto.subtle.digest('SHA-256',enc.encode('fanda-private-data-v1:'+token))
  return {auth:await digest('fanda-private-access-v1:'+token),key:await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])}
 }
 async function use(device){
  access=device.auth;key=device.key
  active=true
 }
 const accountId=()=>$('meta[name="fanda-personal"]')?.content||localStorage.getItem('fanda-owner-account')||''
 async function unlock(account,password){
  const scope='fanda-login-v1:'+account
  const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
  const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(scope),iterations:310000},material,512))
  const proof=Array.from(bits.slice(0,32),v=>v.toString(16).padStart(2,'0')).join('')
  const response=await fetch(origin+'/api/personal/login',{method:'POST',body:JSON.stringify({account,proof}),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(25000)})
  if(response.status===429)throw Error('尝试次数过多，请 10 分钟后重试。')
  if(response.status===403)throw Error('密码不正确，请重试。')
  if(!response.ok)throw Error('暂时无法连接，请稍后重试。')
  const wrap=await crypto.subtle.importKey('raw',bits.slice(32),'AES-GCM',false,['decrypt'])
  bits.fill(0)
  const sealed=Uint8Array.from(atob(await response.text()),c=>c.charCodeAt(0))
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.slice(0,12),additionalData:enc.encode(account)},wrap,sealed.slice(12))
  const result=JSON.parse(dec.decode(bytes))
  const raw=Uint8Array.from(result.raw.match(/../g),x=>parseInt(x,16))
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
  raw.fill(0)
  return {auth:result.auth,key,publish:result.publish,account}
 }
 function retryTeam(){return conflict?compare():sync()}
 async function askPassword(onPublish=null){
  if(!onPublish&&unsaved())return notify('请先保存当前修改，再登录。')
  let id=accountId()
  if(!id&&active&&onPublish){
   try{
    const response=await call('identity')
    if(response.ok)id=await response.text()
    if(!/^[a-f0-9]{32}$/.test(id))throw Error()
   }catch{return notify('暂时无法核实发布权限，请检查网络后重试。')}
  }
  if(!id){dialog('连接个人账本','<p class="notice">请在自己的电脑上打开原账本，登录后点「打开网页版」连接此浏览器。同事可以直接在首页查看已分享的饭局。</p><a href="/" class="ghost">返回同事日记</a>','owner-login');return}
  const count=desktop&&!onPublish?sharing.workSet().photos.length:0
  dialog(count?'同步同事聚餐照':'登录饭搭日记',`<div class="owner-fields">
   ${count?'<p class="notice">同步个人账本，并把同事板块的 '+count+' 张聚餐原图和分摊更新到原网址。凭证、备注和其他板块仅自己可见。</p>':''}
   <label>账本密码<input id="ownerPassword" type="password" inputmode="numeric" autocomplete="current-password" placeholder="输入密码" maxlength="128"></label>
   <p class="notice" id="loginFeedback" role="status">此浏览器会记住登录，换设备时再输入密码。</p>
   <button class="primary" id="confirmLogin">${onPublish?'登录并继续':count?'同步同事聚餐照':'登录并同步'}</button>${count?'<button class="ghost" id="privateOnly">仅同步个人账本</button>':''}</div>`,'owner-login')
  const input=$('#ownerPassword'),feedback=$('#loginFeedback'),submit=$('#confirmLogin')
  let withPhotos=!!count
  if(count)$('#privateOnly').onclick=()=>{if(!submit.disabled){withPhotos=false;submit.click();withPhotos=true}}
  input.focus()
  submit.onclick=async()=>{
   if(submit.disabled)return
   const account=id,sendPhotos=withPhotos
   if(!input.value){feedback.textContent='请输入账本密码。';input.focus();return}
   submit.disabled=true;feedback.textContent='正在登录…'
   try{
    const device=await unlock(account,input.value)
    if(!modal.open||!submit.isConnected)return
    input.value=''
    localStorage.setItem('fanda-owner-account',account)
    modal.close()
    if(onPublish){
     await sharing.authorize(device.publish)
     if(active)await put(home,identity,device)
     await onPublish()
    }else await connect(device,sendPhotos)
   }catch(e){
    const message=e instanceof TypeError?'网络未连接，请稍后重试。':e.message
    if(modal.open&&submit.isConnected){feedback.textContent=message;input.select()}
    else status(message,true)
   }finally{submit.disabled=false}
  }
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit.click()}}
 }
 async function connect(device,sendPhotos=false){
  if(working||active)return
  if(unsaved())throw Error('请先保存当前修改，再连接。')
  status('正在连接个人账本…')
  const response=await call('index',null,'',device.auth)
  if(![200,404].includes(response.status))throw Error('连接失败，请检查网络后重试。')
  if(response.body)await response.body.cancel()
  if(unsaved())throw Error('请先保存当前修改，再连接。')
  await put(home,identity,device)
  if(device.account)try{localStorage.setItem('fanda-owner-account',device.account)}catch{}
  if(desktop){
   await sharing.authorize(device.publish);await use(device)
   if(sendPhotos)await put(db,sharing.jobKey,crypto.randomUUID())
   sharing.offerSync();startSync()
  }
  else{try{localStorage.setItem('fanda-paired-v1','yes')}catch{}location.replace('/edit?connected=1')}
 }
 async function prepare(){
  home=db
  if(localOnly)return
  let device=await read('books',identity)
  if(!device&&desktop){
   const profile=await sharing.profile()
   if(profile?.token&&await digest(profile.token)===sharing.publisherHash){
    device=await derive(profile.token)
    await put(home,identity,device)
   }
  }
  if(!device)return
  await use(device)
  if(!desktop){
   db=await openDB('fanda-personal-v1')
   try{localStorage.setItem('fanda-paired-v1','yes')}catch{}
  }
  await sharing.authorize(device.publish)
 }
 async function call(resource,bytes=null,base='',auth=access){
  const headers={'x-sync':auth}
  if(base)headers['x-base']=base
  const response=await fetch(origin+'/api/personal/'+resource,{
   method:bytes?'POST':'GET',headers,body:bytes,cache:'no-store',credentials:'omit',
   referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(bytes||resource!=='index'?90000:20000)
  })
  if(response.status===403)throw Error('同步身份未通过，请检查站点配置。')
  if(response.status===413)throw Error('数据超过单次同步上限，请检查附件大小。')
  if(response.status===409)throw Error('另一端刚有更新，正在重新核对。')
  if(!response.ok&&response.status!==404)throw Error('暂时无法同步，本机记录已保留。')
  return response
 }
 async function seal(bytes,name){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},key,bytes)
  const result=new Uint8Array(12+cipher.byteLength)
  result.set(iv);result.set(new Uint8Array(cipher),12)
  return result
 }
 async function unseal(bytes,name){
  return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:enc.encode(name)},key,bytes.slice(12))
 }
 function summary(b){
  const photos=b.meals.reduce((n,m)=>n+memoryOf(m).photos.length,0)
  return b.meals.length+' 顿 · '+photos+' 张聚餐照 · '+(pics(b).length-photos)+' 张凭证'
 }
 async function done(tag){
  waiting=false;pending=false;conflict=null
  status('已同步 · '+summary(book))
  await sharing.syncTeam?.(access,tag)
  run.textContent='立即同步';run.className='ghost'
 }
 async function push(meta){
  const snap=copy(book),refs={},names=pics(snap)
  pending=true
  for(const [i,k] of names.entries()){
   if(meta.refs?.[k]){refs[k]=meta.refs[k];continue}
   status('正在同步原图和凭证 '+(i+1)+' / '+names.length)
   const file=await readPhoto(k)
   const bytes=await seal(await file.arrayBuffer(),k)
   const resource='img-'+await hash(bytes)
   const res=await call(resource,bytes)
   if(res.status!==204)throw Error('图片未传完，将自动重试。')
   refs[k]={resource,type:file.type}
  }
  if(book.rev!==snap.rev){again=true;return}
  const data=await seal(enc.encode(JSON.stringify({version:1,book:snap,refs})),'index')
  const sent=await call('index',data,meta.etag||'new')
  const tag=sent.headers.get('x-version')
  if(!tag)throw Error('未收到云端版本确认。')
  await put(db,stateKey,{etag:tag,rev:snap.rev,refs})
  if(book.rev===snap.rev)await done(tag)
  else again=true
 }
 async function remoteData(res){
  const etag=res.headers.get('x-version')
  const raw=await unseal(new Uint8Array(await res.arrayBuffer()),'index')
  const data=JSON.parse(dec.decode(raw))
  if(!etag||data.version!==1||!data.refs)throw Error('云端账本不完整，本机数据未变。')
  return {book:check(data.book),etag,refs:data.refs}
 }
 // Preserve the original IDs on the desktop. Reassign IDs only for genuinely new web meals.
 function addWebMeals(original,web){
  const result=copy(original),known=new Set(pics(result))
  const mapPerson=(id,space)=>{
   if(!id)return 0
   const name=web.people.find(p=>p.id===id).name
   let person=result.people.find(p=>p.space===space&&p.name===name)
   if(!person){person={id:nextId(result.people),space,name};result.people.push(person)}
   return person.id
  }
  for(const row of web.meals){
   const matches=result.meals.filter(m=>m.space===row.space&&m.date===row.date&&m.shop.trim()===row.shop.trim())
   if(matches.length){
    if(matches.length===1&&matches[0].total===row.total){
     const target=matches[0]
     target.memory??={text:'',photos:[]}
     for(const [to,from] of [[target.pics,row.pics],[target.memory.photos,memoryOf(row).photos]]){
      for(const k of from)if(!known.has(k)&&to.length<5){to.push(k);known.add(k)}
     }
     if(!target.memory.text)target.memory.text=memoryOf(row).text
    }
    continue
   }
   if(!result.journals.some(j=>j.key===row.space))continue
   const m=copy(row)
   m.id=nextId(result.meals)
   m.ids=m.ids.map(id=>mapPerson(id,m.space))
   for(const prop of ['fixed','paid'])m[prop]=Object.fromEntries(Object.entries(m[prop]).map(([id,v])=>[mapPerson(Number(id),m.space),v]))
   result.meals.push(m)
  }
  result.meals.sort((a,b)=>b.date.localeCompare(a.date))
  return check(result)
 }
 async function fromBrowser(){
  if(desktop||book.rev||!home)return null
  const readOld=(store,id)=>new Promise((ok,no)=>{
   const req=home.transaction(store).objectStore(store).get(id)
   req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
  })
  const prev=await readOld('books','main')
  if(!prev?.fromWorkShare||prev.rev<2)return null
  const images=new Map()
  for(const k of pics(check(prev))){
   const file=await readOld('photos',k)
   await validateImage(file);images.set(k,file)
  }
  return {book:prev,images}
 }
 async function pull(remote,meta,merge=false){
  const before=book.rev,extra=new Map(),names=pics(remote.book)
  for(const [i,k] of names.entries()){
   const ref=remote.refs[k]
   if(!ref||!/^img-[a-f0-9]{64}$/.test(ref.resource)||!mediaTypes.includes(ref.type))throw Error('原图信息不完整，本机账本未变。')
   if(meta.refs?.[k]?.resource===ref.resource&&(await read('photos',k)) instanceof Blob)continue
   status('正在读取原图和凭证 '+(i+1)+' / '+names.length)
   const res=await call(ref.resource),encrypted=new Uint8Array(await res.arrayBuffer())
   if(!res.ok||'img-'+await hash(encrypted)!==ref.resource)throw Error('图片校验失败，未替换本机账本。')
   const blob=new Blob([await unseal(encrypted,k)],{type:ref.type})
   await validateImage(blob)
   extra.set(k,blob)
  }
  const previous=await fromBrowser()
  if(merge)remote.book=addWebMeals(book,remote.book)
  else if(previous){
   remote.book=addWebMeals(remote.book,previous.book)
   for(const [k,file] of previous.images)if(!extra.has(k))extra.set(k,file)
   merge=true
  }
  if(before!==book.rev||unsaved()){status('云端有更新，完成当前编辑后再同步。');return}
  const prior=scope
  $('#main').inert=true
  try{
   await store(remote.book,extra,{etag:remote.etag,refs:remote.refs,needsPush:merge})
   scope=prior==='all'||spaces[prior]?prior:'all'
   if(!before){mode='all';offset=0}
   selectedMeal=null;albumKey='';lastPage=''
   resetForm(null,scope==='all'?firstJournal():scope);render()
   $('header').inert=false
   if(merge){pending=true;again=true}else await done(remote.etag)
  }finally{$('#main').inert=false}
 }
 async function sync(){
  if(!active)return
  if(working){again=true;return}
  working=true;run.disabled=true
  try{
   const meta=(await read('books',stateKey))||{rev:0,etag:'',refs:{}}
   if(((await read('books','main'))?.rev||0)!==book.rev){
    status('另一个标签页已更新，保存草稿后请刷新。',true);return
   }
   const res=await call('index',null,meta.etag)
   if(res.status===404){
    if(meta.etag)throw Error('暂时找不到已连接的云端账本，本机记录已保留。')
    const previous=await fromBrowser()
    if(previous&&!book.rev&&!unsaved()){
     await store(previous.book,previous.images,{etag:'',refs:{},needsPush:true})
     mode='all';offset=0;resetForm(null,firstJournal());render();$('#main').inert=false;$('header').inert=false
    }
    if((!desktop&&!book.fromWorkShare)||!book.meals.length){
     waiting=true;status(desktop?'已连接 · 保存第一顿饭后自动同步':'已连接 · 等待原账本首次同步，完成后会自动显示')
     return
    }
    return await push(meta)
   }
   if(res.status===204){
    if(book.rev!==meta.rev||meta.needsPush)return await push(meta)
    await done(meta.etag);return
   }
   const remote=await remoteData(res)
   if(desktop&&!meta.etag&&book.meals.length&&remote.book.fromWorkShare){
    if(unsaved()){status('完成当前编辑后将合并网页版新增记录。');return}
    return await pull(remote,meta,true)
   }
   if(book.rev!==meta.rev||meta.needsPush){
    // A lost response after a successful commit must not produce a false conflict.
    if(JSON.stringify({...book,rev:0})===JSON.stringify({...remote.book,rev:0})){
     await put(db,stateKey,{etag:remote.etag,rev:book.rev,refs:remote.refs});await done(remote.etag);return
    }
    conflict={remote,meta,rev:book.rev}
    sharing.teamStatus?.('同事链接暂停更新 · 请先核对两个版本')
    status('本机与云端都有修改，已暂停覆盖。',true)
    run.textContent='核对版本';run.className='primary';return
   }
   if(unsaved()){status('云端有更新，完成当前编辑后再同步。');return}
   await pull(remote,meta)
  }catch(e){
   status(e instanceof TypeError||e.name==='TimeoutError'?'网络未连通，本机已保留，稍后自动重试。':e.message,true)
  }finally{
   working=false;run.disabled=false
   if(again){again=false;schedule()}
  }
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(sync,350)}
 function changed(){
  if(!active)return
  pending=true;status('已存本机 · 正在同步…');schedule()
 }
 function compare(){
  if(unsaved())return notify('请先完成当前编辑。')
  const c=conflict
  if(!c||c.rev!==book.rev)return sync()
  dialog('两边都有修改',`<p>本机 · ${summary(book)}</p><p>云端 · ${summary(c.remote.book)}</p><p class="notice">选择要保留的整本记录。另一版会先下载为备份，未确认前不会覆盖。</p><div class="between"><button id="keepHere" class="ghost">保留本机版</button><button id="keepThere" class="primary">保留云端版</button></div>`)
  for(const here of [true,false])$(here?'#keepHere':'#keepThere').onclick=async()=>{
   if(working||book.rev!==c.rev)return
   working=true
   try{
    if(here){
     const images={}
     for(const k of pics(c.remote.book)){
      const ref=c.remote.refs[k],res=await call(ref.resource)
      if(!res.ok)throw Error('无法备份云端图片，操作已取消。')
      images[k]=await fileURL(new Blob([await unseal(new Uint8Array(await res.arrayBuffer()),k)],{type:ref.type}))
     }
     download(new Blob([JSON.stringify({type:'饭搭账本',book:c.remote.book,images})],{type:'application/json'}),'饭搭账本备份-云端-'+Date.now()+'.json')
    }else await backup()
    if(!confirm('确认已下载备份，并用'+(here?'本机':'云端')+'版本替换另一版？'))return
    modal.close()
    if(here)await push({...c.meta,etag:c.remote.etag})
    else await pull(c.remote,c.meta)
   }catch(e){status(e.message,true)}finally{working=false}
  }
 }
 function startSync(){
  status('正在核对云端账本…')
  run.hidden=false;run.textContent='立即同步';run.className='ghost'
  run.onclick=()=>conflict?compare():sync()
  open.hidden=!desktop
  $('#copyTeam').hidden=false
  $('#copyTeam').onclick=async()=>{
   try{await navigator.clipboard.writeText(origin+'/');notify('已复制同事网址，输入密码即可查看已发布的饭局。')}
   catch{prompt('请复制同事网址',origin+'/')}
  }
  if(!desktop){
   other.hidden=false;other.onclick=()=>location.assign('/edit?local=1')
   if(!book.rev){
    $('#main').inert=true
    $('header').inert=true
    setText('#headline','正在连接你的个人账本')
    setText('#storyContent','在本地账本登录后，这里会自动显示照片和凭证。')
   }
  }
  open.onclick=()=>{
   child=window.open(origin+'/edit#connect','_blank')
   if(!child)status('请允许打开新窗口，再点「打开网页版」。',true)
  }
  window.addEventListener('online',schedule)
  window.addEventListener('focus',schedule)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()})
  setInterval(()=>{if(!document.hidden&&!working&&!conflict)sync()},15000)
  return sync()
 }
 async function start(){
  if(desktop){
   window.addEventListener('message',event=>{
    if(child&&event.source===child&&event.origin===origin&&event.data==='fanda-device-ready'&&active){
     child.postMessage({type:'fanda-connect-v1',auth:access,key,account:accountId()},origin);child=null
    }
   })
  }
  if(active)return startSync()
  if(localOnly){
   status('本机副本 · 与个人云账本分开保留')
   other.hidden=false;other.textContent='返回个人账本';other.onclick=()=>location.assign('/edit')
   return
  }
  run.hidden=false
  run.textContent='密码登录'
  status('登录后自动同步账本，同事链接只展示聚餐照和分摊')
  run.onclick=()=>askPassword()
  if(desktop&&accountId())askPassword()
  if(!desktop&&location.hash==='#connect'&&window.opener){
   const parent=window.opener
   window.addEventListener('message',event=>{
    if(event.source!==parent||event.origin!=='null'||event.data?.type!=='fanda-connect-v1')return
    window.opener=null
    connect(event.data).catch(e=>status(e.message,true))
   })
   parent.postMessage('fanda-device-ready','*')
  }
 }
 return {start,prepare,changed,paired:()=>active,sending:()=>working&&pending||!!sharing.uploading?.(),askPassword,retryTeam}
})()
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
 if(hex(await digest('verify.'+secret))!=="96d40755672e0ed20ce5582719e9fc33fcba571735c6ed81a0ff01350557a2ac")return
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

async function start(){
 db=await openDB()
 await personal.prepare()
 if(!personal.paired()){
  const linking=location.hash==='#connect'&&window.opener
  const localCopy=new URLSearchParams(location.search).has('local')&&!!(await read('books','personal-device-v1'))
  if(!linking&&!localCopy){
   location.replace('/?view=team'+(location.hash==='#connect'?'':location.hash))
   return
  }
 }
 book=check((await read('books','main'))??fresh())
 if(!personal.paired()&&location.hash!=='#connect')try{await openWebBook()}catch(e){banner('未能载入分享副本，请刷新重试。')}
 mountJournals()
 const lastView=localPrefs.get('view',{})
 if(journals.includes(lastView.scope))scope=lastView.scope
 if(['month','week','all'].includes(lastView.mode))mode=lastView.mode
 resetForm();render()
 setText('#status',book.rev?'已保存到本机':'本机账本')
 $('#main').inert=false
 personal.start().catch(fail)
 try{twist=drawEmblem();twist()}catch(e){console.warn('当前浏览器未启用动效。',e)}
}
start().catch(e=>{
 console.error(e);setText('#status','无法读取')
 banner('未能打开本机账本。请用普通窗口的 Chrome 或 Edge 打开，并允许本地存储。请勿清除已有浏览器数据。')
})
