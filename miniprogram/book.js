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
module.exports={period,cents}

