const {period,cents}=require('./book')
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
// Share the same integer-cent split as saved meals. Never display a stale
// amount while the total is incomplete or no diners are selected.
function previewSplit(people,{money,ids,fixed}){
 const total=cents(money)
 const plan=allocate(total,ids,fixed)
 const {error}=plan
 const shares=new Map((plan.shares||[]).map(s=>[s.id,s.fee]))
 const selected=new Set(ids)
 const roster=people.map(p=>({
  ...p,selected:selected.has(p.id),manual:!!fixed&&fixed[p.id]!==undefined,
  fee:shares.has(p.id)?cash(shares.get(p.id)):''
 }))
 const mine=shares.get(0)||0
 const summary={
  error,warning:!ids.length||money?error:'',
  adjusted:!!fixed&&Object.keys(fixed).length>0,canAdjust:ids.length>0&&total>=ids.length,
  remainder:plan.remainder||0,
  average:error?'':cash(Math.round(total/ids.length)),
  mine:error?'':cash(mine),due:error?'':cash(total-mine)
 }
 return {roster,summary}
}
function report(book,start,end){
 const people=book.people.map(p=>({...p,total:0,due:0,lines:[]}))
 const byId=new Map(people.map(p=>[p.id,p]))
 const meals=book.meals.filter(m=>m.date>=start&&m.date<=end)
 .sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).map(m=>{
   const shares=allocate(m.total,m.ids,m.fixed).shares.map(s=>{
     const p=byId.get(s.id)
     const paid=m.paid[s.id]||''
     const debt=s.id!==0&&!paid?s.fee:0
     p.total+=s.fee
     p.due+=debt
     p.lines.push({id:m.id,date:m.date,shop:m.shop,fee:cash(s.fee),manual:s.manual,paid,amount:cash(m.total),count:m.ids.length})
     return {...s,name:p.name,paid,debt,amount:cash(s.fee)}
   })
   return {...m,locked:Object.keys(m.paid).length>0,short:m.date.slice(8),month:m.date.slice(0,7),shares,names:shares.map(x=>x.name).join('、'),amount:cash(m.total),due:cash(sum(shares,'debt'))}
 })
 // Keep columns in roster order even when changing a share changes the debt ranking.
 const columns=people.filter(p=>p.lines.length).map(p=>({
  id:p.id,name:p.name,amount:cash(p.total),balance:cash(p.due),count:p.lines.length
 }))
 for(const m of meals){
  const byPerson=new Map(m.shares.map(s=>[s.id,s]))
  m.cells=columns.map(p=>{
   const s=byPerson.get(p.id)
   return {id:p.id,mid:m.id,name:p.name,amount:s?s.amount:'',manual:!!(s&&s.manual),paid:!!(s&&s.paid),locked:m.locked}
  })
 }
 const total=sum(meals,'total'),due=sum(people,'due'),mine=people.find(p=>p.id===0).total
 return {meals,columns,amount:cash(total),mine:cash(mine),received:cash(total-mine-due),due:cash(due),
 people:people.filter(p=>p.lines.length).sort((a,b)=>b.due-a.due).map(p=>({...p,initial:p.name.slice(0,1),amount:cash(p.total),balance:cash(p.due)}))}
}
module.exports={split,allocate,previewSplit,report,cents,cash,period}


