const {period,cents,cash,allocate,previewSplit,report}=require('../calc')
const db=require('../store')
const pad=n=>('0'+n).slice(-2)
function today(){
 const d=new Date()
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
}
const clone=b=>JSON.parse(JSON.stringify(b))
const toast=title=>wx.showToast({title,icon:'none'})
const ask=(title,content,fn)=>wx.showModal({title,content,success:r=>{if(r.confirm)fn()}})
const data=e=>e.currentTarget.dataset
const blank=()=>({shop:'',date:today(),money:'',note:'',ids:[0],fixed:{},pics:[]})
Component({
 data:{mode:'week',offset:0,tab:'sheet',screen:'home',draft:blank(),result:{meals:[],people:[],columns:[]},roster:[],summary:{},editor:null,error:''},
 lifetimes:{attached(){
  try{this.book=db.load();this.refresh();if(!this.book.meals.length)this.newMeal()}catch(e){this.setData({screen:'broken'})}
 }},
 pageLifetimes:{show(){if(this.book)this.refresh()}},
 methods:{
  refresh(){
   const {mode,offset,personId,mealId}=this.data
   const [from,to]=mode==='all'?['0000','9999']:period(today(),mode,offset)
   const result=report(this.book,from,to)
   const meal=result.meals.find(x=>x.id===mealId)||null
   const person=result.people.find(p=>p.id===personId)||null
   this.setData({from,to,result,meal,person,today:today(),members:this.book.people,
    heading:mode==='all'?'全部日期':mode==='month'?from.slice(0,4)+' 年 '+Number(from.slice(5,7))+' 月':from.slice(0,4)+'.'+from.slice(5).replace('-','.')+' – '+(from.slice(0,4)===to.slice(0,4)?to.slice(5):to).replace(/-/g,'.'),
    photos:meal?meal.pics.map(db.file):[]})
  },
  commit(next){
   try{db.write(next)}catch(e){wx.showModal({title:'保存失败',content:'请检查存储空间，原账目未变更。',showCancel:false});return false}
   this.book=next
   this.refresh()
   return true
  },
  periodTap(e){this.setData({mode:data(e).mode,offset:0});this.refresh()},
  move(e){this.setData({offset:Math.min(0,this.data.offset+Number(data(e).step))});this.refresh()},
  tab(e){this.setData({tab:data(e).tab})},
  go(screen){this.setData({screen,error:''});wx.pageScrollTo({scrollTop:0,duration:0})},
  home(){this.go('home')},
  settings(){this.go('members')},
  showMeal(e){this.setData({mealId:data(e).id,back:this.data.screen});this.refresh();this.go('detail')},
  back(){this.go(this.data.back==='person'&&this.data.person?'person':'home')},
  showPerson(e){this.setData({personId:data(e).id});this.refresh();this.go('person')},
  newMeal(){
   const draft=blank()
   const last=this.book.meals[0]
   if(last)draft.ids=[0,...last.ids.filter(id=>id!==0&&!this.book.people.find(p=>p.id===id).hidden)]
   this.startDraft(draft,last?last.shop:'')
  },
  edit(){
   const {id,shop,date,amount,note,ids,pics,paid,fixed}=this.data.meal
   if(Object.keys(paid).length)return toast('请先撤销这顿饭的收款')
   this.startDraft({id,shop,date,money:amount,note,ids:ids.slice(),fixed:{...fixed},pics:pics.map(db.file)},'')
  },
  startDraft(draft,lastShop){
   this.initialDraft=clone(draft)
   this.setData({screen:'form',draft,lastShop,error:'',...this.splitView(draft)})
   wx.pageScrollTo({scrollTop:0,duration:0})
  },
  cancel(){
   const exit=()=>this.go(this.data.draft.id?'detail':'home')
   if(JSON.stringify(this.initialDraft)===JSON.stringify(this.data.draft))exit()
   else ask('放弃本次填写？','已保存的账目不受影响。',exit)
  },
  splitView(draft){
   // Keep historical diners available throughout an edit, even after unticking.
   const people=this.book.people.filter(p=>!p.hidden||this.initialDraft.ids.includes(p.id))
   return previewSplit(people,draft)
  },
  updateDraft(key,value){
   const patch={['draft.'+key]:value,error:''}
   const draft={...this.data.draft,[key]:value}
   if(key==='ids'){
    const fixed={...draft.fixed}
    for(const id of Object.keys(fixed))if(!value.includes(Number(id)))delete fixed[id]
    draft.fixed=patch['draft.fixed']=fixed
   }
   if(['money','ids','fixed'].includes(key))Object.assign(patch,this.splitView(draft))
   this.setData(patch)
  },
  // Stage changes separately. Closing the editor must leave both the persisted
  // meal and an unsaved new meal untouched.
  openFees(e){
   const {mid,id}=data(e)
   const isDraft=this.data.screen==='form'
   const m=isDraft?this.data.draft:this.book.meals.find(x=>x.id===mid)
   if(!m)return
   if(!isDraft&&Object.keys(m.paid).length)return toast('请先在餐次详情撤销收款')
   const total=isDraft?cents(m.money):m.total
   if(!m.ids.length||!(total>=m.ids.length))return toast('请先填写金额并选择参与人')
   const raw={}
   for(const [key,fee] of Object.entries(m.fixed||{}))raw[key]=cash(fee)
   this.feeDraft={isDraft,mid,total,ids:m.ids.slice(),raw,shop:m.shop||'本次聚餐',date:m.date,target:id}
   this.renderFees()
  },
  feePlan(){
   const {total,ids,raw}=this.feeDraft
   const fixed={}
   for(const [id,value] of Object.entries(raw))fixed[id]=cents(value)
   return {fixed,...allocate(total,ids,fixed)}
  },
  renderFees(){
   const {total,ids,raw,shop,date,target,isDraft}=this.feeDraft
   const plan=this.feePlan()
   const amounts=new Map((plan.shares||[]).map(s=>[s.id,s.fee]))
   const rows=ids.map(id=>({
    id,name:this.book.people.find(p=>p.id===id).name,target:id===target,
    value:raw[id]||'',manual:raw[id]!==undefined,amount:amounts.has(id)?cash(amounts.get(id)):'—'
   }))
   if(target!==undefined)rows.sort((a,b)=>Number(b.target)-Number(a.target))
   const status=plan.error||(plan.auto?plan.auto+' 人平摊 ¥'+cash(plan.rest):'已全部指定金额')
   this.setData({editor:{isDraft,shop,date,amount:cash(total),rows,status,error:plan.error,
    due:plan.error?'':cash(total-(amounts.get(0)||0))}})
  },
  feeInput(e){
   const id=data(e).id
   if(!this.feeDraft||!this.feeDraft.ids.includes(id))return
   const value=e.detail.value.trim()
   if(value==='')delete this.feeDraft.raw[id]
   else this.feeDraft.raw[id]=value
   this.renderFees()
  },
  resetFee(e){delete this.feeDraft.raw[data(e).id];this.renderFees()},
  resetFees(){this.feeDraft.raw={};this.renderFees()},
  closeFees(){this.feeDraft=null;this.setData({editor:null})},
  applyFees(){
   if(!this.feeDraft)return
   const {isDraft,mid}=this.feeDraft
   const {fixed,error}=this.feePlan()
   if(error)return toast(error)
   if(isDraft)this.updateDraft('fixed',fixed)
   else{
    const b=clone(this.book),m=b.meals.find(x=>x.id===mid)
    if(!m||Object.keys(m.paid).length)return toast('本餐已有收款，无法调整')
    m.fixed=fixed
    if(!this.commit(b))return
    toast('已更新本餐分摊')
   }
   this.closeFees()
  },
  input(e){this.updateDraft(data(e).key,e.detail.value)},
  repeat(){this.updateDraft('shop',this.data.lastShop)},
  changePeople(e){
   // A checkbox-group reports strings in display order, not selection order.
   const checked=new Set(e.detail.value.map(Number))
   const ids=this.data.draft.ids.filter(id=>checked.has(id))
   for(const p of this.data.roster)if(checked.has(p.id)&&!p.selected)ids.push(p.id)
   this.updateDraft('ids',ids)
  },
  selectAll(){this.updateDraft('ids',this.data.draft.ids.concat(this.data.roster.filter(p=>!p.selected).map(p=>p.id)))},
  clearPeople(){this.updateDraft('ids',[])},
  add(e){
   const id=data(e).id
   wx.showModal({title:id?'修改称呼':'添加饭搭子',editable:true,placeholderText:'姓名或昵称',content:id?this.book.people.find(p=>p.id===id).name:'',success:r=>{
    if(!r.confirm)return
    const name=(r.content||'').trim()
    const b=clone(this.book)
    if(!name||name.length>12||b.people.some(p=>p.name===name&&p.id!==id))return toast('请用不重复的 1–12 字称呼')
    const uid=id||Date.now()
    if(id)b.people.find(p=>p.id===id).name=name
    else b.people.push({id:uid,name})
    if(this.commit(b)&&this.data.screen==='form'){
     this.updateDraft('ids',this.data.draft.ids.concat(uid))
    }
   }})
  },
  hide(e){
   const b=clone(this.book),p=b.people.find(p=>p.id===data(e).id)
   p.hidden=!p.hidden
   this.commit(b)
  },
  choose(){
   wx.chooseMedia({count:3-this.data.draft.pics.length,mediaType:['image'],sizeType:['compressed'],success:r=>{
    this.setData({'draft.pics':this.data.draft.pics.concat(r.tempFiles.map(x=>x.tempFilePath))})
   },fail:r=>{if(!r.errMsg.includes('cancel'))toast('请检查相册或相机权限')}})
  },
  removePic(e){this.setData({'draft.pics':this.data.draft.pics.filter((_,i)=>i!==data(e).index)})},
  preview(e){wx.previewImage({current:data(e).src,urls:this.data.screen==='form'?this.data.draft.pics:this.data.photos})},
  save(){
   if(this.data.screen!=='form')return
   const d=this.data.draft,total=cents(d.money)
   const error=this.splitView(d).summary.error||(!d.shop.trim()?'请填写饭店名称':'')
   if(error)return this.setData({error})
   const b=clone(this.book),old=b.meals.find(m=>m.id===d.id)
   if(old&&Object.keys(old.paid).length)return toast('请先撤销这顿饭的收款')
   const pics=[],created=[],stamp=Date.now()
   try{
    d.pics.forEach((src,i)=>{
     let n=old&&old.pics.find(x=>db.file(x)===src)
     if(!n){
      n='meal-'+stamp+'-'+i+'.jpg'
      wx.getFileSystemManager().copyFileSync(src,db.file(n))
      created.push(n)
     }
     pics.push(n)
    })
   }catch(e){db.clean(created);return this.setData({error:'凭证保存失败，请检查可用空间后重试'})}
   const m={id:d.id||stamp,shop:d.shop.trim(),note:d.note.trim(),date:d.date,total,ids:d.ids,fixed:d.fixed,pics,paid:{}}
   if(old)Object.assign(old,m)
   else b.meals.unshift(m)
   if(!this.commit(b)){db.clean(created);return}
   if(old)db.clean(old.pics.filter(x=>!pics.includes(x)))
   if(d.date<this.data.from||d.date>this.data.to)this.setData({mode:'all',offset:0})
   this.setData({tab:'sheet',draft:blank()})
   this.refresh()
   this.home()
   toast('已记账')
  },
  erase(){
   const m=this.data.meal
   if(Object.keys(m.paid).length)return toast('请先撤销这顿饭的收款')
   ask('删除这笔聚餐？',m.shop+' ¥'+m.amount+'，凭证也会删除。',()=>{
    const b=clone(this.book)
    b.meals=b.meals.filter(x=>x.id!==m.id)
    if(this.commit(b)){db.clean(m.pics);this.home()}
   })
  },
  pay(e){
   const {id,mid}=data(e),p=this.data.result.people.find(x=>x.id===id)
   if(!id)return
   const lines=p.lines.filter(l=>l.fee!=='0.00'&&(mid?l.id===mid:!l.paid))
   if(!lines.length)return
   const undo=!!lines[0].paid
   ask(undo?'撤销收款记录？':'确认已收到转账？',p.name+' · '+lines.length+' 顿 · ¥'+(mid?lines[0].fee:p.balance),()=>{
    const b=clone(this.book)
    for(const l of lines){
     const m=b.meals.find(x=>x.id===l.id)
     if(undo)delete m.paid[id]
     else m.paid[id]=today()
    }
    if(this.commit(b))toast(undo?'已撤销':'已记录收款')
   })
  },
  copy(){
   const {heading,result,person,screen}=this.data
   const rows=screen==='person'?person.lines.map(l=>l.date.slice(5)+' '+l.shop+' ¥'+l.amount+' / '+l.count+'人 · 分摊 ¥'+l.fee+(l.manual?'（指定）':'')+(person.id?(l.fee==='0.00'?' 免付':l.paid?' 已收':' 待收'):'')).concat('合计 ¥'+person.amount+'，待收 ¥'+person.balance):result.people.filter(p=>p.due).map(p=>p.name+' ¥'+p.balance)
   wx.setClipboardData({data:[heading+' · '+(screen==='person'?person.name+' 的聚餐明细':'聚餐待收 ¥'+result.due),...rows].join('\n')})
  },
  exportBook(){ask('导出含凭证的备份？','备份包含所有人员和发票，请只发送给自己的文件传输助手。',()=>{try{db.backup(this.book)}catch(e){toast('导出失败，请检查空间或微信版本')}})},
  importBook(){
   if(this.book.meals.length||this.book.people.length>1)return toast('仅空账本可恢复')
   wx.chooseMessageFile({count:1,type:'file',extension:['json'],success:r=>{
    ask('从备份恢复？','请确认这是本人导出的账本文件。',()=>{
     try{this.book=db.restore(r.tempFiles[0].path);this.refresh();this.home();toast('已恢复')}catch(e){toast('备份无效或空间不足')}
    })
   }})
  }
 }
})

