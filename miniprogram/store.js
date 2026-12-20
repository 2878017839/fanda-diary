const {allocate}=require('./calc')
const key='meal-book-v1'
const fresh=()=>({version:1,people:[{id:0,name:'我'}],meals:[]})
const file=name=>wx.env.USER_DATA_PATH+'/'+name
const fs=()=>wx.getFileSystemManager()
function check(b){
 const ids=new Set(b.people.map(p=>p.id))
 if(b.version!==1||!ids.has(0)||ids.size!==b.people.length||!b.people.every(p=>Number.isSafeInteger(p.id)&&p.id>=0&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=12))throw Error('人员信息异常')
 if(new Set(b.meals.map(m=>m.id)).size!==b.meals.length)throw Error('记录重复')
 for(const m of b.meals){
  const plan=allocate(m.total,m.ids,m.fixed)
  if(plan.error||plan.shares.some(s=>!s.fee&&m.paid[s.id]))throw Error('分摊金额异常')
  if(!Number.isSafeInteger(m.id)||!/^\d{4}-\d\d-\d\d$/.test(m.date)||typeof m.shop!=='string'||!m.shop.trim()||typeof m.note!=='string'||!Number.isInteger(m.total)||m.total<m.ids.length||m.total>999999999||!Array.isArray(m.ids)||!m.ids.length||new Set(m.ids).size!==m.ids.length||!m.ids.every(i=>ids.has(i))||!Array.isArray(m.pics)||!m.pics.every(n=>/^meal-\d+-\d+\.jpg$/.test(n))||!m.paid||!Object.keys(m.paid).every(i=>+i&&m.ids.includes(+i)&&typeof m.paid[i]==='string'))throw Error('账目异常')
 }
 return b
}
function load(){return check(wx.getStorageSync(key)||fresh())}
function write(b){wx.setStorageSync(key,check(b))}
function clean(names){for(const n of names){try{fs().unlinkSync(file(n))}catch(e){console.warn(e)}}}
function backup(b){
 const images={}
 for(const m of b.meals)for(const n of m.pics)images[n]=fs().readFileSync(file(n),'base64')
 const path=file('饭搭备份.json')
 fs().writeFileSync(path,JSON.stringify({book:b,images}),'utf8')
 const done=()=>{try{fs().unlinkSync(path)}catch(e){}}
 try{wx.shareFileMessage({filePath:path,complete:done,fail:()=>wx.showModal({title:'未导出',content:'请在支持分享文件的手机微信中重试',showCancel:false})})}catch(e){done();throw e}
}
function restore(path){
 const {book,images}=JSON.parse(fs().readFileSync(path,'utf8'))
 check(book)
 const created=[]
 try{
  for(const m of book.meals)for(const n of m.pics){
    if(!Object.prototype.hasOwnProperty.call(images,n)||!images[n])throw Error()
    fs().writeFileSync(file(n),images[n],'base64')
    created.push(n)
  }
  write(book)
  return book
 }catch(e){clean(created);throw e}
}
module.exports={load,write,clean,file,backup,restore}

