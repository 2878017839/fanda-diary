// Each object replaces one board atomically. The host never needs a photo or a guest code in clear text.
const encoder = new TextEncoder()
const hex = bytes => Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,'0')).join('')
async function digest(value) { return hex(await crypto.subtle.digest('SHA-256',encoder.encode(value))) }
const security = {
  'Cache-Control':'private, no-store, max-age=0',
  'X-Robots-Tag':'noindex, nofollow, noarchive',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; img-src data: blob:; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
}
const maxBytes=88*1024*1024
// Only the encrypted device package is returned. The passphrase and publisher key
// are never part of the site bundle or the login request.
async function ownerLogin(req,env,send){
 if(req.method!=='POST')return send(405)
 if(!env.OWNER_LOGIN)return send(503)
 const size=Number(req.headers.get('Content-Length'))
 if(!size||size>512)return send(400)
 let data
 try{data=await req.json()}catch{return send(400)}
 if(!/^[0-9a-f]{32}$/.test(data?.account)||!/^[0-9a-f]{64}$/.test(data?.proof))return send(403)
 const cfg=JSON.parse(env.OWNER_LOGIN)
 if(await digest(data.account)!==cfg.account)return send(403)
 return checkLogin(env,send,'personal/login-v1/'+cfg.account,cfg,data.proof)
}
async function checkLogin(env,send,path,cfg,proof){
 const prev=await env.BUCKET.get(path)
 const now=Date.now()
 let attempts=prev?JSON.parse(await new Response(prev.body).text()):null
 if(!attempts||now>=attempts.until)attempts={failed:0,until:now+600000}
 if(attempts.failed>=5)return send(429)
 const valid=await digest(proof)===cfg.proof
 if(!valid||attempts.failed){
  const state=valid?{failed:0,until:0}:{failed:attempts.failed+1,until:attempts.until}
  const onlyIf=prev?{etagMatches:prev.etag}:{etagDoesNotMatch:'*'}
  const saved=await env.BUCKET.put(path,encoder.encode(JSON.stringify(state)),{onlyIf})
  if(!saved||state.failed>=5)return send(429)
 }
 if(!valid)return send(403)
 return send(200,cfg.box)
}
// The owner may only refresh the existing team board. Never create a stopped link.
async function teamSync(req,env,send){
 if(!env.TEAM_LOGIN)return send(404)
 const {work,code}=JSON.parse(JSON.parse(env.TEAM_LOGIN).box)
 if(!/^[a-f0-9]{32}$/.test(work)||!/^([A-Z2-9]){20}$/.test(code))return send(503)
 const name='diary/'+work
 const check=await digest(await digest('access.'+work+'.'+code))
 const info=async path=>{
  const obj=await env.BUCKET.get(path,{range:{offset:0,length:1}})
  if(obj?.body)await obj.body.cancel()
  return obj
 }
 const team=await info(name)
 if(!team||team.customMetadata?.check!==check)return send(404)
 if(req.method==='GET')return send(200,JSON.stringify({work,code,version:team.etag}),'application/json')
 if(req.method!=='POST')return send(405)
 if(!team.etag||req.headers.get('x-team-base')!==team.etag)return send(409)
 const n=Number(req.headers.get('content-length')),size=Number(req.headers.get('x-index-size'))
 if(!Number.isSafeInteger(n)||n>maxBytes||!Number.isSafeInteger(size)||size<29||size>8388608||size>n)return send(413)
 const latest=await info('personal/v1/index')
 if(!latest?.etag||latest.etag!==req.headers.get('x-base'))return send(409)
 const result=await env.BUCKET.put(name,req.body,{onlyIf:{etagMatches:team.etag},customMetadata:{check,indexSize:String(size)}})
 return send(result?204:409)
}
export default {
  async fetch(req,env) {
    const path = new URL(req.url).pathname
    const headers = new Headers(security)
    function send(status,body=null,type='text/plain;charset=utf-8'){
      headers.set('Content-Type',type)
      return new Response(body,{status,headers})
    }
    const teamPass=hour=>digest('team-session-v1:'+hour+':'+env.TEAM_LOGIN)
    const hour=Math.floor(Date.now()/3600000)
    // The domestic viewer uses the same authenticated, read-only team protocol.
    // No cookies, owner endpoints, other journals or writes are exposed to it.
    const viewer=req.headers.get('Origin')
    if(env.TEAM_LOGIN && (viewer==='https://workbuddy-space-static.codebuddy.work'||viewer==='null') &&
       (path==='/api/team'||path.startsWith('/api/open/'))){
      const board=JSON.parse(JSON.parse(env.TEAM_LOGIN).box).work
      if(path==='/api/team'||path==='/api/open/'+board){
        headers.set('Access-Control-Allow-Origin',viewer)
        headers.set('Access-Control-Allow-Methods','POST, OPTIONS')
        headers.set('Access-Control-Allow-Headers','x-proof, x-team, x-team-version, x-photo')
        headers.set('Access-Control-Expose-Headers','x-team-version')
        headers.set('Access-Control-Max-Age','600')
        headers.set('Vary','Origin')
        if(req.method==='OPTIONS')return send(204)
      }
    }
    if(path==='/api/team'){
      if(req.method!=='POST')return send(405)
      if(!env.TEAM_LOGIN)return send(503)
      const proof=req.headers.get('x-proof')||''
      if(!/^[a-f0-9]{64}$/.test(proof))return send(403)
      try{
        const cfg=JSON.parse(env.TEAM_LOGIN)
        cfg.box=JSON.stringify({...JSON.parse(cfg.box),pass:await teamPass(hour)})
        const ip=req.headers.get('cf-connecting-ip')||'shared'
        return await checkLogin(env,send,'team/login/'+await digest(ip),cfg,proof)
      }catch{return send(503)}
    }
    // A sealed personal ledger is separate from guest snapshots. Write the index last.
    if(path.startsWith('/api/personal/')){
      if(req.headers.get('Origin')==='null'){
        headers.set('Access-Control-Allow-Origin','null')
        headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS')
        headers.set('Access-Control-Allow-Headers','content-type, x-sync, x-base, x-team-base, x-index-size')
        headers.set('Access-Control-Expose-Headers','x-version')
        headers.set('Access-Control-Max-Age','600')
        headers.set('Vary','Origin')
      }
      if(req.method==='OPTIONS')return send(204)
      if(path==='/api/personal/login'){
        try{return await ownerLogin(req,env,send)}catch{return send(503)}
      }
      const auth=req.headers.get('x-sync')||''
      if(!env.SYNC_HASH||!/^[a-f0-9]{64}$/.test(auth)||await digest(auth)!==env.SYNC_HASH)return send(403)
      const name=path.slice('/api/personal/'.length),index=name==='index'
      if(name==='team'){
        try{return await teamSync(req,env,send)}catch{return send(503)}
      }
      if(name==='identity'&&req.method==='GET'&&env.OWNER_LOGIN){
        const cfg=JSON.parse(env.OWNER_LOGIN)
        if(cfg.deviceAccount&&await digest(cfg.deviceAccount)===cfg.account)return send(200,cfg.deviceAccount)
        return send(404)
      }
      if(!index&&!/^img-[a-f0-9]{64}$/.test(name))return send(404)
      const object='personal/v1/'+name
      const base=req.headers.get('x-base')||''
      try{
        if(req.method==='GET'){
          const found=await env.BUCKET.get(object)
          if(!found)return send(404)
          headers.set('x-version',found.etag)
          if(index&&base===found.etag){await found.body.cancel();return send(204)}
          return send(200,found.body,'application/octet-stream')
        }
        if(req.method!=='POST')return send(405)
        const n=Number(req.headers.get('Content-Length'))
        if(!Number.isSafeInteger(n)||n<29||n>(index?8388608:16777244))return send(413)
        if(index&&!/^(new|[a-zA-Z0-9_-]{1,100})$/.test(base))return send(400)
        const onlyIf=index&&base!=='new'?{etagMatches:base}:{etagDoesNotMatch:'*'}
        const result=await env.BUCKET.put(object,await req.arrayBuffer(),{onlyIf})
        if(!result)return send(index?409:204)
        headers.set('x-version',result.etag)
        return send(204)
      }catch{return send(503)}
    }
    if(req.method==='GET'){
      if(path==='/edit'||path==='/edit/')return send(200,editorHTML,'text/html;charset=utf-8')
      if(path==='/editor.js')return send(200,editorJS,'text/javascript;charset=utf-8')
      if(path==='/')return send(200,html,'text/html;charset=utf-8')
      if(path==='/guest.js')return send(200,graphJS+'\n'+guestJS,'text/javascript;charset=utf-8')
      if(path==='/favicon.ico')return send(204)
    }
    const match=/^\/api\/(open|publish|stop)\/([a-f0-9]{32})$/.exec(path)
    if(!match)return send(404)
    const [,action,id]=match
    if(action!=='open' && req.headers.get('Origin')==='null'){
      headers.set('Access-Control-Allow-Origin','null')
      headers.set('Access-Control-Allow-Methods','POST, OPTIONS')
      headers.set('Access-Control-Allow-Headers','content-type, x-publish, x-proof, x-index-size')
      headers.set('Vary','Origin')
    }
    if(req.method==='OPTIONS')return send(204)
    if(req.method!=='POST')return send(405)
    const key='diary/'+id
    const proof=req.headers.get('x-proof')||''
    try{
      if(action==='open'){
        if(env.TEAM_LOGIN&&id===JSON.parse(JSON.parse(env.TEAM_LOGIN).box).work){
          const pass=req.headers.get('x-team')
          if(!pass||pass!==await teamPass(hour)&&pass!==await teamPass(hour-1))return send(401)
        }
        if(!/^[0-9a-f]{64}$/.test(proof))return send(403)
        const part=req.headers.get('x-photo')
        if(part&&!/^\d{1,9}:\d{1,9}$/.test(part))return send(400)
        const [offset,length]=(part||'0:0').split(':').map(Number)
        if(part&&(length<29||length>16777244||offset+length>maxBytes))return send(400)
        const poll=!part&&req.headers.get('x-team-version')
        const obj=await env.BUCKET.get(key,part?{range:{offset,length}}:poll?{range:{offset:0,length:1}}:undefined)
        if(!obj || obj.customMetadata?.check!==await digest(proof)){
          if(obj)await obj.body.cancel()
          return send(403)
        }
        headers.set('x-team-version',obj.etag)
        if(poll){await obj.body.cancel();return send(poll===obj.etag?204:205)}
        const size=Number(obj.customMetadata.indexSize)
        if(size&&!part){
          await obj.body.cancel()
          const index=await env.BUCKET.get(key,{range:{offset:0,length:size},onlyIf:{etagMatches:obj.etag}})
          if(!index?.body)return send(409)
          return send(200,index.body,'application/octet-stream')
        }
        return send(200,obj.body,'application/octet-stream')
      }
      const token=req.headers.get('x-publish')||''
      if(!/^[0-9a-f]{64}$/.test(token))return send(403)
      const check=await digest(token)
      if(check!==env.PUBLISH_HASH&&(!env.OWNER_LOGIN||check!==JSON.parse(env.OWNER_LOGIN).grant))return send(403)
      if(action==='stop'){
        await env.BUCKET.delete(key)
        return send(204)
      }
      const length=Number(req.headers.get('Content-Length'))
      if(length<29||length>maxBytes||!/^[0-9a-f]{64}$/.test(proof))return send(413)
      const indexSize=Number(req.headers.get('x-index-size')||0)
      if(!Number.isInteger(indexSize)||indexSize<0||indexSize>8388608||indexSize>length||(!indexSize&&length>8388608))return send(413)
      const customMetadata={check:await digest(proof)}
      if(indexSize)customMetadata.indexSize=String(indexSize)
      await env.BUCKET.put(key,req.body,{customMetadata})
      return send(204)
    }catch{return send(503)}
  }
}

const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>饭搭日记 · 一起看</title><style>
:root{--ink:#15342e;--muted:#61716c;--line:#e2e9e6;--cream:#f4f6f2;--green:#11634e;--leaf:#e5f4ed;--gold:#ffdf86;--amber:#88521a;--warn:#ac382a;--radius:18px}
*{box-sizing:border-box}
body{margin:0;background:var(--cream);color:var(--ink);font:14px/1.5 "Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif;font-variant-numeric:tabular-nums}
[hidden]{display:none!important}
input,button,select,textarea{font:inherit;color:inherit}
button{display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;white-space:nowrap;border:0;border-radius:9px;min-height:34px;padding:6px 11px;background:transparent;color:var(--green);font-weight:600;transition:background-color .16s,color .16s,transform .16s,box-shadow .16s}
button:hover{background:#eaf3ef}
button:active:not(:disabled){transform:scale(.97)}
.primary{position:relative;overflow:hidden}
.primary::after{content:"";position:absolute;inset:-45% auto -45% -48%;width:32%;transform:skewX(-25deg);background:linear-gradient(90deg,transparent,#fff2,transparent);pointer-events:none}
.primary:hover::after{animation:sweep .62s ease-out}
@keyframes sweep{to{left:125%}}
button:disabled{opacity:.46;cursor:default}
button:focus-visible,summary:focus-visible{outline:3px solid #629a7e;outline-offset:1px}
input,select,textarea{display:block;background:white;border:1px solid #dbe1d9;border-radius:9px;min-width:0;width:100%;padding:8px 11px;outline:0;height:40px}
input:focus,select:focus,textarea:focus{border-color:#4b896d;box-shadow:0 0 0 3px #337a541a}
input::placeholder,textarea::placeholder{color:#697971;font-weight:400}
input[type=checkbox]{width:18px;height:18px;padding:0;accent-color:var(--green);flex:none;cursor:pointer;margin:0}
input[type=checkbox]:focus-visible{outline:2px solid #528777;outline-offset:3px}
.diner input.clicked{animation:tick .28s ease-out}
@keyframes tick{40%{transform:scale(1.15) rotate(-7deg)}}
h1,h2,h3,p{margin:0}
h1{font-size:22px;letter-spacing:1px}
h2{font-size:19px}
h3{font-size:16px}
small,.small{font-size:12px;color:var(--muted)}
svg.icon{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.flex,.between,.brand,.actions,.tools{display:flex;align-items:center;gap:10px}
.between{justify-content:space-between}
.wrap{flex-wrap:wrap}
.grow{flex:1;min-width:0}
.actions{gap:5px}
.ghost{border:1px solid #dbe1d9;background:white}
.primary{background:var(--green);color:white;padding:9px 18px}
.primary:hover:not(:disabled){background:#0c402f}
.danger{color:var(--warn)}
.danger:hover{background:#fff0ec}
.tiny{font-size:13px;padding:4px 7px;min-height:28px}
.page{width:min(1510px,100%);margin:auto;padding:0 clamp(20px,3.2vw,58px) 26px}
header{min-height:80px;gap:16px}
.tools{gap:3px}.tools button{font-size:13px;font-weight:550;color:#41574f}
.tools button:hover{background:#dfece7;color:#0d5141}
.logo{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:13px;background:#0a483b;color:#d6ff99}
.logo svg.icon{width:25px;height:25px}
.status{font-size:13px;color:var(--muted);display:inline-flex;gap:7px;align-items:center;padding-right:17px;margin-right:5px;border-right:1px solid #d5dacf}
.dot{width:8px;height:8px;border-radius:50%;background:#4b9167;box-shadow:0 0 0 3px #e9efe3}
.layout{display:grid;grid-template-columns:clamp(342px,28vw,385px) minmax(0,1fr);align-items:start;gap:22px}
.panel{background:white;border:1px solid #e3eae6;border-radius:var(--radius);box-shadow:0 5px 15px -10px #122d2712,0 1px 3px #15372c04}
.entry{padding:20px 22px 22px;display:grid;gap:15px;min-width:0}
.section-title{display:flex;align-items:center;gap:9px}
.section-title .icon{width:21px;height:21px;color:var(--green)}
.fields{display:grid;grid-template-columns: minmax(130px, 43%) 1fr;gap:10px}
.field{display:grid;gap:6px;font-size:13px;font-weight:600}
.field input{font-size:14px;font-weight:400}
#date{padding:7px 8px;font-size:13px}
.price{position:relative}
.price span{position:absolute;top:50%;left:13px;transform:translateY(-50%);font-size:21px;color:var(--green)}
.price input{font-size:27px;letter-spacing:-.4px;font-weight:650;height:51px;padding:6px 12px 6px 39px;background:#f6f9f8;border:1px solid transparent}
.price input:focus{background:#fff;border-color:#31836b}
.price input::placeholder{color:#a1aaa3}
.roster{border-top:1px solid var(--line);padding-top:13px}
#selectedCount{font-size:13px;color:var(--muted);font-weight:500}
.add{margin:9px 0 8px;gap:6px}
.add input{height:36px;font-size:13px}
.add button{background:var(--leaf);height:36px}
.add button:hover{background:#deede1}
#diners{max-height:235px;overflow-y:auto;padding:2px 3px 2px 0}
.diner{display:flex;align-items:center;gap:7px;padding:4px 0;min-height:41px}
.diner label{display:flex;align-items:center;gap:10px;cursor:pointer;min-width:0;flex:1;font-weight:600;min-height:33px}
.diner label span,.truncate{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.diner .why{font-size:12px;color:#835719}
.diner:has(input:focus) label{color:var(--green)}
.diner .blank{background:transparent}
.diner .fee-input:disabled{visibility:hidden}
.fee-input{background:#f1f7f4;border:1px solid transparent;transition:background-color .18s,border-color .18s;border-radius:7px;text-align:right;font-size:14px;font-weight:600;width:91px;min-width:70px;padding:6px 8px;height:34px;color:#174d38}
.fee-input::placeholder{color:#1c513d;font-weight:600;opacity:1}
.fee-input:hover,.fee-input:focus{border-color:#6ca386}
.fee-input.manual{background:#fff4d4;border-color:#eacc79;color:#724200}
.fee-input.invalid{outline:1px solid #cd6358}
.diner .fee-input:disabled{background:#f8f8f6}
.diner .fee-input:disabled::placeholder{color:#8d9691;font-weight:400}
.diner:has(:not(:checked)[type=checkbox]) label{color:#707970;font-weight:400}
#tip{line-height:1.6}
.extras{display:flex;gap:10px;align-items:center}
.attachment{border:1px dashed #b7c9c1;min-height:38px;padding:6px 11px;font-size:13px;font-weight:550}
.attachment:hover,.attachment.over{background:var(--leaf);border-color:var(--green)}
.thumbs{display:flex;flex-wrap:wrap;gap:10px}
.thumbs:empty{display:none}
.thumb{position:relative}
.thumb img{width:76px;height:59px;object-fit:cover;border-radius:9px;display:block;border:1px solid #dde4dc}
.thumb button{padding:0}
.thumb .remove{position:absolute;top:-4px;right:-4px;min-height:20px;width:20px;color:white;background:#24372c;border-radius:50%}
#note{flex:1;font-size:13px;height:38px}
#save{height:45px;font-size:16px;border-radius:11px;background:linear-gradient(112deg,#11644e,#084235);box-shadow:inset 0 1px #ffffff17,0 4px 9px #123c2b0f}
#save:hover{box-shadow:0 5px 15px #15554026;transform:translateY(-1px)}
#save:active{transform:translateY(0)}
#right{min-width:0;display:grid;gap:17px}
.summary{isolation:isolate;padding:19px 26px 24px;position:relative;overflow:hidden;color:#f6fff8;
 border-radius:var(--radius);background:radial-gradient(75% 220% at 102% 20%,#1d755e 0%,transparent 60%),linear-gradient(116deg,#0b312c 4%,#0d493e 85%);box-shadow:inset 0 1px 1px #ffffff21,0 8px 22px -12px #073f3455}
#ribbon{position:absolute;right:0;top:0;height:100%;cursor:pointer;z-index:0}
.filters{display:flex;align-items:center;gap:22px;flex-wrap:wrap;margin-bottom:22px}
.segment{--active:1;display:grid;grid-template-columns:repeat(3,1fr);gap:0;padding:3px;background:#031d1b59;box-shadow:inset 0 0 0 1px #ffffff17;border-radius:11px;position:relative;isolation:isolate}
.segment::before{content:"";position:absolute;left:3px;top:3px;bottom:3px;width:calc((100% - 6px)/3);transform:translateX(calc(100% * var(--active)));border-radius:8px;background:#f3fff8;box-shadow:0 2px 4px #06231d30;z-index:-1;transition:transform .33s cubic-bezier(.2,.92,.23,1.12)}
.segment button{padding:5px 15px;min-height:30px;font-size:13px;color:#d1e8df;font-weight:500}
.segment button:hover{color:white;background:#ffffff0d}
.segment .on,.segment .on:hover{color:#123c30;font-weight:650}
.segment button:focus-visible,.range button:focus-visible{outline:2px solid #d6ff96}
#range{font-weight:550;font-size:14px;color:#e3f3ee}
.range button{padding:3px 5px;min-height:30px;color:#e3f3ee}
.range button:hover{background:#ffffff1c}
.range{gap:5px}
.numbers{display:grid;grid-template-columns:1.33fr 1fr 1.05fr .92fr;align-items:end;gap:12px;width:77%}
.numbers div{min-width:0}
.numbers span{display:block;font-size:13px;color:#c3ddd4;margin-bottom:5px}
.numbers strong{font-size:clamp(19px,1.58vw,25px);font-weight:600;display:block;line-height:1.14;letter-spacing:-.45px;overflow-wrap:anywhere}
.numbers div:first-child strong{font-size:clamp(28px,2.45vw,38px);font-weight:650;letter-spacing:-1.15px;color:#d6ff96}
.numbers div:first-child span{color:#ecfff3}
.numbers:has(.long) strong{font-size:clamp(16px,1.35vw,22px)}
.numbers:has(.long) div:first-child strong{font-size:clamp(20px,1.8vw,29px)}
.table-panel{overflow:hidden}
.panel-head{padding:17px 21px 14px;flex-wrap:wrap}
#tableHint{font-size:12px;color:var(--muted)}
#pending{margin:0 16px 12px;padding:10px 12px;border-radius:10px;background:#fff5cf;gap:8px;font-size:13px;flex-wrap:wrap}
#pending .primary{padding:6px 13px}
#sheet{overflow:auto;max-height:max(330px,52vh);border-top:1px solid var(--line)}
table{width:100%;border-spacing:0;border-collapse:separate;font-size:14px;white-space:nowrap;text-align:right}
th,td{padding:12px 10px;border-bottom:1px solid #edf0eb;vertical-align:middle}
th{background:#f6f9f7;font-size:13px;color:#516058;text-align:right;font-weight:600}
thead th{position:sticky;top:0;z-index:2}
tr>:first-child{text-align:left;padding-left:20px;position:sticky;left:0;background-color:white;z-index:1;min-width:126px;max-width:185px;box-shadow:1px 0 #e8ede8}
thead tr>:first-child{z-index:3;background:#f6f9f7}
tr>:last-child{padding-right:18px}
th.who,td.share{text-align:center}
td.share{padding:8px 5px}
td .fee-input{display:inline-block;text-align:center;min-width:72px;width:clamp(73px,6vw,96px);height:35px;padding:5px}
td .miss{color:#96a097}
td.money{font-weight:650}
tbody tr:not(.bad-row,.dirty):hover td{background:#f8fbfa}
tbody tr:hover .fee-input:not(.manual,.invalid){border-color:#c7ded4}
td .fee-input:not(.manual,.invalid){background:#f3f8f5}
td .fee-input:not(.manual,.invalid):focus{background:white;border-color:#328264}
td .fee-input::placeholder{color:#1a4e3c;font-weight:550}
td .fee-input.manual{color:#78500f;border-color:#f1d793;background:#fff6dd}
td .shop-btn{color:#183b30}
td.edit{padding-right:15px;white-space:nowrap}
td .shop-btn{padding:0;text-align:left;justify-content:flex-start;display:block;max-width:157px;width:100%;line-height:1.5;min-height:auto;font-weight:650}
td .shop-btn:hover{background:transparent;text-decoration:underline}
td small{display:block;margin-top:2px}
.edit button{padding:4px 6px;min-height:31px}
.edit svg.icon{width:16px;height:16px}
.read-fee{color:#606d65;font-weight:600}
.paid{color:#2b7452;font-weight:600}
.dirty td{background:#fffcf1}
.bad-row td{background:#fff4f1}
tfoot tr td,tfoot tr>:first-child{font-weight:650;background:#eef6f2;color:#164f3b;border-bottom:0}
tfoot .who{text-align:center}
#payList{padding:0 20px 6px}
.pay{display:flex;align-items:center;gap:10px;border-top:1px solid var(--line);min-height:63px;padding:8px 0}
.avatar{font-size:16px;background:#e2efe4;border-radius:50%;display:grid;place-items:center;width:35px;height:35px;color:var(--green);font-weight:700;flex:none}
.pay:nth-child(3n+2) .avatar{background:#fff0bf;color:#865316}
.pay:nth-child(3n) .avatar{background:#e5eefb;color:#385677}
.pay .name{width:clamp(80px,8vw,120px);font-weight:650}
.pay .details{color:var(--muted);font-size:13px;flex:1}
.pay .actions{min-width:135px;justify-content:flex-start}
.pay .actions .ghost{background:#eef6f2;border-color:transparent;color:#155d49}
.pay .actions .ghost:hover{background:#d9efe5}
.pay .need{min-width:104px;font-weight:650;text-align:right}
.pay .need b{font-size:16px}
.pay button{font-size:13px}
#paymentPanel .empty{padding:14px 15px 30px}
#paymentPanel .panel-head{padding-bottom:12px}
.error{color:var(--warn)!important;font-size:13px}
#banner{background:#fff2d2;color:#804113;border:1px solid #f6d28c;border-radius:12px;padding:13px 16px;margin-bottom:15px}
dialog{border:1px solid #e5eae2;border-radius:20px;color:var(--ink);width:min(510px,95vw);max-height:88vh;padding:23px;box-shadow:0 16px 90px #0d281a20}
dialog::backdrop{background:#101c16a1;backdrop-filter:blur(2px)}
dialog .title{margin-bottom:16px}
dialog .group{padding:15px 0;display:grid;gap:12px}
dialog .item{border-bottom:1px solid #e7ece6;padding:11px 0}
dialog .item input{height:36px}
dialog .bottom{margin-top:17px}
dialog small{display:block;margin-top:4px}
dialog .notice{color:var(--muted);font-size:13px;margin:8px 0;line-height:1.65}
dialog .text{overflow-wrap:anywhere}
dialog.photo{width:fit-content;max-width:94vw;max-height:96vh;padding:15px}
dialog.photo img{max-width:88vw;max-height:75vh;display:block;margin:auto}
dialog.photo:has(#setCover) img{max-height:min(75vh,calc(96vh - 150px))}
dialog.photo .title h2{margin-right:auto}
.cover-pick{font-size:13px;line-height:1.4;color:var(--green);background:#e8f4ee;border:1px solid #cbe3d7;gap:5px}
.cover-pick:hover:not(:disabled){background:#d8eee4}
.cover-pick .icon{width:16px;height:16px}
.cover-pick:disabled{opacity:1;color:#88500f;background:#fff1cf;border-color:#f2d69d}
.cover-pick:disabled .icon{fill:#f6bc44;stroke:#9f630d}
#snapList .cover-pick{width:100%;margin-top:5px;font-size:12px;min-height:28px;gap:3px;border-radius:7px;background:#f0f6f2;border-color:transparent}
#snapList .cover-pick .icon{width:13px;height:13px}
#snapList .cover-pick:disabled{background:#fff1cf}
#snapList .thumb:has(.cover-pick:disabled) img{outline:2px solid #dfa044;outline-offset:1px}
@media(max-width:440px){dialog.photo .title{gap:4px}dialog.photo .title h2{font-size:16px}#setCover{padding:5px 7px}}
dialog .x{font-size:23px;padding:0 6px;line-height:1}
#toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:#193d30;color:white;padding:12px 22px;border-radius:12px;max-width:90vw;z-index:100;box-shadow:0 5px 24px #16281a24;pointer-events:none}
@media(max-width:1180px){
 .page{padding:0 20px 25px}.layout{gap:16px;grid-template-columns:333px minmax(0,1fr)}
 #ribbon{width:25%}.numbers{width:82%;gap:8px}
 .summary{padding:16px 20px 19px}.entry{padding:17px;gap:13px}
 .filters{gap:10px}.segment button{padding:5px 11px}
 .pay{gap:6px}.pay .name{width:64px}.pay .details{font-size:12px}
}
@media(max-width:985px){#ribbon{width:35%}.numbers{width:71%;grid-template-columns:1fr 1fr;gap:12px}.pay{flex-wrap:wrap}.pay .details{min-width:135px}.filters{margin-bottom:10px}.tools{gap:1px}.status{display:none}.pay .need{margin-left:auto}}
@media(max-width:820px){.layout{grid-template-columns:1fr}.entry{order:0}.page{padding:0 12px 25px}header{min-height:72px;flex-wrap:wrap;padding:12px 0}h1{font-size:19px}.tools button{font-size:13px;padding:5px}.summary{padding:15px}#ribbon{width:35%}.pay .actions{margin-left:auto}.filters{gap:6px}.numbers{grid-template-columns:1fr 1fr}}
@media(min-width:821px) and (max-height:880px){
 header{min-height:64px}.entry{padding:15px 18px;gap:10px}.roster{padding-top:9px}
 #diners{max-height:184px}.diner{min-height:35px;padding:2px 0}.entry .fee-input{height:31px}
 .attachment{min-height:39px;padding:8px 4px}.add{margin:6px 0}
 .panel-head{padding:14px 18px 11px}.pay{min-height:55px}.summary{padding:13px 21px 16px}
 .filters{margin-bottom:16px}#right{gap:14px}
}
@media(min-width:821px) and (max-height:740px){#diners{max-height:147px}}
@media(max-width:540px){#ribbon{width:30%}.numbers{width:82%}.pay .actions{min-width:auto}}
@media(min-width:821px) and (max-height:710px){header{min-height:56px}.entry{gap:8px}#diners{max-height:141px}.entry .price input{height:43px}}
@media(prefers-reduced-motion:no-preference){
 dialog[open]{animation:unfold .24s cubic-bezier(.2,.8,.23,1)}
 #pending:not([hidden]),#toast:not([hidden]){animation:reveal .22s ease-out}
 @keyframes reveal{from{opacity:0;translate:0 5px}}
 @keyframes unfold{from{opacity:0;transform:perspective(900px) translateY(12px) rotateX(-6deg) scale(.985)}}
}
@media(prefers-reduced-motion:reduce){*,*::after,*::before{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
/* A tabletop journal. The shared view has no form or settlement controls. */
body{min-height:100vh;background:radial-gradient(800px 520px at 0 0,#eaf3ed,transparent),var(--cream)}
header{position:relative}
.top-actions{justify-content:flex-end;flex-wrap:wrap}
#viewMode{padding:8px 16px;border-radius:12px}
#viewMode .icon{width:15px}
#viewMode:hover{transform:translateY(-2px);box-shadow:0 6px 15px #063f3525}
#save,.memory-button{min-height:40px}
.memory-button{width:100%;background:#fdf4e1;color:#754623;border:1px solid #f7e4bd;justify-content:flex-start;padding:7px 12px;gap:9px;font-size:13px}
.memory-button:hover{background:#fff0cd;box-shadow:0 2px 7px #93540014}
.memory-button span:last-child{margin-left:auto;display:flex}
.memory-button:hover span:last-child{transform:translateX(2px)}
#storyText{height:112px;resize:vertical;line-height:1.65;padding:13px;background:#fffcf5;border-color:#e8e1d2}
#snapList:not(:empty){margin-top:12px}
#snapSort{margin:13px 0 -4px;color:#586f64;display:flex;align-items:center;gap:6px;font-size:12px}
#snapSort svg{width:16px}
#snapList img{user-select:none;-webkit-user-drag:none}
#snapList img[tabindex]{cursor:grab;touch-action:none}
#snapList .thumb img:focus-visible{outline:3px solid var(--green);outline-offset:2px}
#snapList.sorting{cursor:grabbing;user-select:none}
#snapList.sorting .thumb{pointer-events:none;transition:transform .18s cubic-bezier(.2,.75,.2,1)}
#snapList.sorting .lifting{z-index:2;transition:none;filter:drop-shadow(0 7px 6px #113c3236)}
#snapList.sorting .lifting img{box-shadow:0 0 0 3px white}
#snapDrop{width:100%;min-height:62px;margin:14px 0 5px}
#accounts{width:min(780px,94vw)}
#accountRange{color:var(--muted)}
#accounts .numbers{width:100%;padding:21px 22px;border-radius:15px;color:white;background:linear-gradient(125deg,#0b312c,#16614e)}
#accounts .numbers strong{font-size:21px;font-weight:600;letter-spacing:0}
#accounts .numbers:has(.long) strong{font-size:17px}
#accounts .numbers div:first-child strong{color:#fff0b9}
#accounts .panel-head{padding:23px 0 13px}
#accounts #payList{padding:0}
.summary{padding:18px 26px 20px;background:radial-gradient(ellipse 52% 140% at 86% 73%,#25765d 0%,transparent 75%),linear-gradient(116deg,#0b352f 5%,#105146 90%);min-height:141px;display:grid;align-content:space-between;gap:17px}
.filters{margin:0;width:fit-content;max-width:100%;position:relative;z-index:1}
#ribbon{width:33%;animation:drift 8s ease-in-out infinite;mask-image:linear-gradient(90deg,transparent,black 14%)}
.summary:before{content:"";position:absolute;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(ellipse 28% 92% at 87% 76%,#c3ffbb25,transparent 78%),repeating-radial-gradient(ellipse 42% 136% at 88% 83%,transparent 0%,transparent 12%,#c3ffda12 12.26%,transparent 12.62%);mask-image:linear-gradient(90deg,transparent 35%,black)}
.glimmers{position:absolute;inset:0;pointer-events:none;z-index:-1}
.glimmers i{position:absolute;background:#fff4ba;height:15px;width:15px;clip-path:polygon(50% 0%,58% 37%,65% 43%,100% 50%,65% 57%,58% 63%,50% 100%,42% 63%,35% 57%,0 50%,35% 43%,42% 37%);animation:gleam 4.8s ease-in-out infinite;right:29%;top:29%}
.glimmers i:nth-child(2){right:4%;top:73%;height:20px;width:20px;animation-delay:-3s}
.glimmers i:nth-child(3){right:3%;top:62%;height:8px;width:8px;animation-delay:-1s}
.glimmers i:nth-child(4){right:31%;top:45%;height:8px;width:8px;animation-delay:-1.6s}
.glimmers i:nth-child(5){right:10%;top:10%;height:12px;width:12px;animation-delay:-2.2s}
@keyframes drift{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px) rotate(-1.5deg)}}
@keyframes gleam{0%,100%{opacity:.42;transform:scale(.7) rotate(5deg)}46%{opacity:1;transform:scale(1.15) rotate(100deg)}}
.memory-title{position:relative;z-index:1;width:fit-content;display:flex;align-items:center;gap:clamp(14px,2vw,28px);flex-wrap:wrap;max-width:74%}
#headline{font-size:clamp(23px,2vw,30px);line-height:1.17;letter-spacing:1.2px;font-weight:600;color:#fffef0}
#headline em{color:#ffdc88;font-family:Georgia,"Times New Roman",serif;font-size:1.8em;font-style:italic;display:inline-block;font-weight:500;line-height:.95;vertical-align:-.06em;margin-right:2px}
#highlights{display:flex;align-items:center;align-self:flex-end;gap:13px;flex-wrap:wrap;padding-bottom:3px;color:#d4eee5}
#highlights:empty{display:none}
#highlights span+span{display:flex;align-items:center;gap:13px}
#highlights span+span:before{content:"";display:inline-block;width:3px;height:3px;border-radius:50%;background:#e8efa9}
.album{position:relative;isolation:isolate;display:grid;grid-template-columns:clamp(164px,24%,245px) minmax(0,1fr);align-items:center;gap:clamp(28px,2.8vw,48px);padding:22px 25px 23px 35px;background:linear-gradient(105deg,#fff6df,#fffaf0 35%,#fffdfa);border-color:#efe6d5;overflow:hidden}
.album:before{content:"";position:absolute;width:48%;left:0;top:0;bottom:0;z-index:-1;background-image:radial-gradient(#c9a45860 .82px,transparent 1px);background-size:13px 13px;mask-image:linear-gradient(90deg,black,transparent)}
.stage{isolation:isolate;position:relative;aspect-ratio:1.36;display:grid;align-items:center;transform:perspective(1100px) rotateX(var(--lean,0deg)) rotateY(var(--yaw,0deg));transition:transform .42s cubic-bezier(.21,.75,.21,1);transform-style:flat}
.stage:before,.stage:after{content:"";pointer-events:none;position:absolute;inset:2% 0 2% 1%;border-radius:5px;box-shadow:0 7px 13px -6px #63340142,0 1px 2px #78460124;transform:rotate(5deg);background:#f7ce8a}
.stage:after{background:#fffdf8;transform:rotate(1.8deg) translateY(2px)}
#frame{position:absolute;z-index:1;inset:0}
#paperCover{position:absolute;inset:0;display:grid;grid-template: minmax(0,1fr) / minmax(0,1fr);pointer-events:none;padding:4% 4% 7%;background:white;transform:rotate(-3deg);box-shadow:0 4px 12px #512f1030,0 1px 2px #512f1021;border-radius:5px;transform-origin:center}
#paperCover::before{content:"";position:absolute;z-index:2;inset:-3.3% auto auto 33%;width:33%;height:11%;background:repeating-linear-gradient(110deg,#f8d571b8 0 4px,#ffe99ec9 4px 8px);transform:rotate(6deg);opacity:.95;pointer-events:none}
#paperCover::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;opacity:0;background:linear-gradient(109deg,transparent 22%,#fff8 43%,transparent 65%) var(--light,50%) center / 240% 100%;transition:opacity .3s,background-position .34s}
.stage:hover #paperCover::after{opacity:.44}
.place,#paperCover img{width:100%;height:100%;display:block;object-fit:cover;min-width:0;min-height:0;border-radius:2px;overflow:hidden}
#zoomCover{position:absolute;inset:1%;z-index:2;padding:0;background:transparent;cursor:zoom-in}
.story{min-width:0}
#when,.guests{display:flex;align-items:center;gap:7px;font-size:13px;color:#81663c;font-weight:550}
#when .icon,.guests .icon{width:16px;height:16px}
#pager{gap:3px}
#pageNo{font-size:12px;letter-spacing:.55px;color:#795c31;font-weight:600;white-space:nowrap;padding:0 5px}
#pager button{padding:0;width:31px;min-height:31px;background:#fffaf1;color:#775d36;border:1px solid #e8e0ce;border-radius:50%}
#pager button:hover{background:#ffeecc;border-color:#f1cd86;transform:rotate(-10deg) scale(1.09)}
#storyContent{overflow-wrap:anywhere}
#storyContent h3{font-size:clamp(22px,1.8vw,28px);letter-spacing:.3px;margin:5px 0 6px;font-weight:670;line-height:1.33}
.guests,.intro{font-weight:400;color:#51695e;font-size:14px}
.guests .icon{align-self:flex-start;margin-top:3px}
.excerpt{color:#704828;white-space:pre-wrap;line-height:1.75;letter-spacing:.14px;margin:10px 0 0;border-left:2px solid #f2c36a;padding-left:11px}
.album-actions{margin-top:9px;gap:4px;flex-wrap:wrap}
.album-actions:has(#film:empty):has(#editStory[hidden]){display:none}
#editStory{background:#f9edd3;color:#764c1f;font-weight:550;padding:6px 10px}
#editStory:hover{background:#ffdf9e}
#editStory .icon{width:15px}
#film{gap:0}
#film button{width:21px;min-height:30px;padding:0}
#film button:before{content:"";width:7px;height:7px;border-radius:30px;background:#cebfa4;transition:width .25s,background-color .25s}
#film button[aria-pressed=true]:before{width:16px;background:var(--green)}
#film small{margin-left:6px}
.shop-label{display:block;white-space:normal;overflow-wrap:anywhere;font-weight:600}
.read-fee{color:#244d3f}
.confetti{position:fixed;z-index:50;height:10px;width:6px;border-radius:40% 10%;pointer-events:none}
.confetti:nth-child(3n){width:8px;height:8px;border-radius:50%}
.together .tools,.together #banner,.together #entry{display:none}
.together .page{max-width:1240px}
.together .layout{grid-template-columns:minmax(0,1fr)}
.together .album{padding:clamp(44px,4.8vw,72px) clamp(28px,4vw,64px);grid-template-columns:42% minmax(0,1fr);gap:clamp(45px,6.3vw,94px);min-height:clamp(380px,57vh,640px)}
.together #storyContent h3{font-size:clamp(32px,3vw,50px);margin:22px 0 15px;letter-spacing:1px}
.together #when,.together .guests{font-size:17px}
.together .guests .icon{margin-top:4px}
.together .excerpt{font-size:clamp(16px,1.38vw,22px);margin-top:28px;padding-left:19px;border-left-width:3px;line-height:1.84}
.together .album-actions{margin-top:22px}
.together #pager button{width:40px;min-height:40px}
.together #pageNo{font-size:14px}
.together .summary{min-height:155px;padding:22px 32px}
.together #headline{font-size:32px}
.together #highlights{font-size:16px}
.together #sheet{max-height:60vh}
.together .read-fee{font-weight:500}
dialog.photo[open] img{animation:reveal .4s ease-out}
@media(min-width:821px) and (max-height:880px){
 .summary{min-height:132px;padding:15px 22px 18px;gap:12px}
 .album{padding:19px 22px 19px 30px;grid-template-columns:clamp(158px,23%,198px) minmax(0,1fr)}
 .together .album{min-height:clamp(345px,54vh,490px)}
 #right{gap:14px}
 .entry{gap:10px}
}
@media(max-width:1180px){
 .memory-title{gap:12px;max-width:76%}
 #highlights,#highlights span+span{font-size:13px;gap:8px}
 #ribbon{width:29%}
 .summary{padding:17px 20px}
 .album{padding:19px 17px 19px 26px;gap:25px}
 #pager{gap:0}
 #right{gap:14px}
 .tools button{padding:6px 8px}
}
@media(max-width:1060px){
 .memory-title{flex-direction:column;align-items:flex-start;gap:8px}
 #highlights{align-self:auto;padding:0}
 .summary{gap:11px}
 .filters{gap:6px}
 #ribbon{width:37%}
 .album{gap:21px;grid-template-columns:145px minmax(0,1fr)}
 .together .album{gap:38px}
 #when{font-size:12px;gap:4px}
}
@media(max-width:880px){
 .tools button{padding:5px}
 .top-actions{gap:4px}
 .together .album{grid-template-columns:40% minmax(0,1fr);padding:36px 28px;gap:30px}
 .together #storyContent h3{font-size:28px}
 .together #when,.together .guests{font-size:14px}
}
@media(max-width:700px){
 .album,.together .album{grid-template-columns:minmax(0,1fr);padding:28px 20px 18px;gap:24px}
 .stage{width:min(78%,350px);margin:auto}
 .summary,.together .summary{padding:14px}
 .top-actions,.tools{flex-wrap:wrap}
 #headline,.together #headline{font-size:21px}
 #highlights,.together #highlights{font-size:12px;flex-wrap:wrap;gap:6px}
 .together .excerpt{font-size:16px}
 #accounts .numbers{grid-template-columns:1fr 1fr}
}
@media(min-width:821px){
 .together:has(#tablePanel:not([hidden])) .album{padding:22px 40px;min-height:0;gap:48px;grid-template-columns:clamp(160px,15vw,228px) minmax(0,1fr)}
 .together:has(#tablePanel:not([hidden])) .summary{min-height:128px;padding:15px 28px 19px;gap:13px}
 .together:has(#tablePanel:not([hidden])) #storyContent h3{font-size:28px;line-height:1.25;margin:4px 0 8px}
 .together:has(#tablePanel:not([hidden])) .excerpt{font-size:16px;margin-top:10px;padding-left:14px;border-left-width:2px}
 .together:has(#tablePanel:not([hidden])) .album-actions{margin-top:8px}
 .together:has(#tablePanel:not([hidden])) #pager button{width:32px;min-height:32px}
 .together:has(#tablePanel:not([hidden])) .guests,.together:has(#tablePanel:not([hidden])) #when{font-size:15px}
 .together header{position:sticky;top:0;background:linear-gradient(180deg,#f2f6f2fa 70%,#f2f6f2cc);backdrop-filter:blur(14px);z-index:6;border-radius:0 0 12px 12px}
}
@media(prefers-reduced-motion:reduce){#ribbon{cursor:default}.stage{transform:none}#paperCover:after{display:none}}

/* Offline, share-only postcard preview. No changes are written to the ledger. */
#makePost{border:1px solid #cfdbce;background:#fffef8;color:#1a5745;min-height:37px;border-radius:11px;padding:7px 13px}
#makePost:hover{transform:translateY(-1px) rotate(-1.2deg);background:#fff4cf;border-color:#dfc998}
#makePost:hover svg{transform:rotate(-9deg)}
#postcard{padding:0;width:min(1010px,96vw);max-width:96vw;max-height:94vh;border:0;background:#fffefb;box-shadow:0 28px 100px #031e1855}
#postcard::backdrop{background:#071e19a8;backdrop-filter:blur(6px)}
.post-layout{height:min(800px,92vh);display:grid;grid-template-columns:minmax(0,1fr) clamp(398px,37vw,440px);overflow:hidden}
.post-left{min-width:0;min-height:0;padding:13px 22px 24px;display:grid;grid-template-rows:38px minmax(0,1fr);gap:10px;background:radial-gradient(ellipse at top,#eff5eb,#d8e3da);box-shadow:inset -1px 0 #2445380e}
.post-toolbar{font-size:12px;color:#3c594d}
.post-toolbar button{color:#18523e}
.post-toolbar button:hover{background:#ffffff9e}
#postViewport{min-width:0;min-height:0;display:flex;overflow:auto;overscroll-behavior:contain;position:relative;padding:4px 10px 16px;outline-offset:2px}
#postCanvas{display:block;max-width:100%;height:auto;flex:none;align-self:flex-start;cursor:zoom-in;margin:auto;box-shadow:0 12px 24px -9px #092d2d58,0 1px 3px #12262623;outline:1px solid #0001}
#postViewport.large #postCanvas{max-width:none;cursor:zoom-out}
#postBlank{margin:auto;color:#516e62}
.post-right{min-width:0;min-height:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto}
.post-head{padding:19px 23px 12px}
.post-head h2{font-size:22px}
.post-head .icon{width:24px;height:24px}
.post-body{overscroll-behavior:contain;overflow:auto;min-height:0;padding:0 23px 13px}
#postThemes{display:flex;padding:4px;gap:4px;border-radius:12px;background:#f2f3ed}
#postThemes button{flex:1;font-size:13px;color:#4f615b;border:1px solid transparent;font-weight:500;min-height:31px;padding:4px 8px;gap:8px}
#postThemes button::before{content:"";height:13px;width:13px;border-radius:50%;background:#165641}
#postThemes [data-theme=blue]::before{background:#255885}
#postThemes [data-theme=clay]::before{background:#ba5739}
#postThemes button[aria-pressed=true]{background:white;border:1px solid #e3e7df;color:#153c31;box-shadow:0 1px 3px #0d1d1814;font-weight:650}
.post-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin:16px 0 18px}
.post-fields label:last-child{grid-column:1/-1}
.post-body input:not([type=checkbox]){height:38px;padding:7px 10px;font-size:14px;font-weight:400}
.post-picks{margin-bottom:9px;flex-wrap:wrap}
.post-picks small{display:inline;margin-left:4px;font-weight:400}
.post-picks h3{font-size:15px}
#postMeals{display:grid;gap:7px;max-height:clamp(155px,28vh,300px);overflow:auto;overscroll-behavior:contain}
.post-meal{border:1px solid #dbe6df;border-radius:12px;padding:9px 10px;background:white}
.post-meal:has(input[type=checkbox]:checked){border-color:#b2cebd;background:#f5faf6}
.post-meal .line{display:flex;align-items:center;gap:9px}
.post-meal label{display:flex;align-items:center;min-width:0;gap:10px;cursor:pointer;flex:1}
.post-meal b,.post-meal small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.post-meal small{margin-top:2px}
.post-meal .thumbs{gap:6px;padding:3px 0}
.post-thumb{width:51px;height:40px;object-fit:cover;border-radius:6px;flex:none;display:block;background:#f4e7ca}
.post-edit{padding:9px 0 3px;display:grid;gap:7px}
.post-edit textarea{height:67px;resize:vertical;line-height:1.55}
.post-edit button{padding:2px;border-radius:8px;border:2px solid transparent}
.post-edit button[aria-pressed=true]{border-color:#1c7656}
#postInviteRow{margin-top:16px;display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px}
.post-foot{border-top:1px solid #e1e9df;padding:13px 23px 21px;background:#fffefb}
#postStatus{color:var(--muted);font-size:12px;line-height:1.55;margin-bottom:10px}
.post-save{display:flex;gap:8px;align-items:stretch}
.post-save button{padding:9px 12px;font-size:14px;min-height:43px}
.post-save .primary{flex:1}
@media(max-width:1120px){.tools .status{display:none}}
@media(max-width:950px){.tools button{padding:6px 5px}.post-left{padding:10px 12px 20px}.post-body{padding:0 16px 14px}.post-foot{padding:10px 16px 17px}}
@media(max-width:820px){
 .post-layout{height:auto;display:block;overflow:visible}.post-left{height:59vh}
 .post-right{display:block}.post-head{padding:12px 16px}.post-save{flex-wrap:wrap}.post-save button{padding:7px 9px;font-size:13px}
 .post-foot{position:sticky;bottom:0;z-index:1}.post-picks{gap:5px}
 #postcard{overscroll-behavior:contain}
}

.post-edit .post-import{width:fit-content;padding:4px 7px;cursor:pointer;font-size:13px;display:inline-flex;color:var(--green);font-weight:600}
.post-edit .post-import:hover{background:#dcece1}
#postMeals:has(.post-edit:not([hidden])){max-height:340px}


/* Ribbon palettes are shared by the editor, overview badges and journal tabs. */
[data-tone=all]{--tag:#0b614c;--tint:#deeee6}
[data-tone=work]{--tag:#1d6080;--tint:#e2f1f8}
[data-tone=friends]{--tag:#97501e;--tint:#ffebcc}
[data-tone=love]{--tag:#a43c5b;--tint:#fce4eb}
[data-tone=home]{--tag:#a34a2b;--tint:#ffe3d5;--cover:radial-gradient(ellipse 55% 137% at 84% 67%,#b8583c,transparent 79%),linear-gradient(112deg,#512322,#913e32)}
[data-tone=flower]{--tag:#70459b;--tint:#eee4fa;--cover:radial-gradient(ellipse 64% 122% at 84% 80%,#8264a7,transparent 75%),linear-gradient(116deg,#2f244b,#574075)}
[data-tone=orbit]{--tag:#4054a6;--tint:#e2eaff;--cover:radial-gradient(ellipse 54% 149% at 85% 58%,#4768af,transparent 79%),linear-gradient(115deg,#151f45,#283f78)}
body[data-tone]:not([data-tone=all]) .summary{background:var(--cover)}
body[data-tone=home] .album{background:linear-gradient(108deg,#ffe6d6,#fff6ed 36%,#fffefa);border-color:#f0decb}
body[data-tone=flower] .album{background:linear-gradient(108deg,#f0e5fa,#faf6fc 38%,#fffcfa);border-color:#e8dff0}
body[data-tone=orbit] .album{background:linear-gradient(108deg,#e4eaff,#f5f8ff 40%,#fffefa);border-color:#dce3f4}
body[data-tone=home] .stage:before{background:#e99671}
body[data-tone=flower] .stage:before{background:#bf9dda}
body[data-tone=orbit] .stage:before{background:#96ade7}
body[data-tone=flower] #headline em{color:#ffdcfb}
body[data-tone=orbit] #headline em{color:#a4ecff}
.brand{flex:none;white-space:nowrap}
header.between{justify-content:flex-start;column-gap:clamp(16px,2vw,34px)}
.top-actions{margin-left:auto}
#journals{display:flex;align-items:center;gap:4px}
#journalTabs button{position:relative;gap:6px;border-radius:9px;font-size:14px;min-height:38px;padding:6px 10px;color:#536960;font-weight:550;letter-spacing:.2px;flex:none}
#journalTabs button span{font-size:12px;line-height:1.1;font-variant-numeric:tabular-nums;opacity:.84}
#journalTabs .icon{width:18px;height:18px}
#journalTabs button:is([aria-pressed=true],:hover){color:var(--tag);background:var(--tint)}
#journalTabs button[aria-pressed=true]{font-weight:700}
#journalTabs button:after{content:"";position:absolute;height:3px;border-radius:3px;bottom:-4px;width:18px;background:var(--tag);transform:scaleX(0);transition:transform .36s cubic-bezier(.19,.93,.27,1.5)}
#journalTabs button[aria-pressed=true]:after{transform:scaleX(1)}
#journals .has-draft:before{content:"";position:absolute;top:3px;right:1px;background:var(--tag);width:6px;height:6px;border-radius:50%}
.together #journals{display:none}
#entryBook,#bookBadge,.member-book,#presenting{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;color:var(--tag);background:var(--tint);padding:4px 9px;border-radius:7px;font-size:12px;line-height:1.5;font-weight:600}
#presenting{font-size:15px;padding:6px 12px;gap:7px}
#entryBook{padding:0 0 0 8px;position:relative;gap:0}
#entryMark{display:flex;pointer-events:none;position:absolute}
#entryMark svg,#bookBadge svg,.member-book svg{width:15px;height:15px}
#entryBook:has(select:enabled):hover{box-shadow:0 0 0 1px var(--tag)}
#entryBook:has(select:enabled):after{content:"";position:absolute;pointer-events:none;right:10px;width:5px;height:5px;border:solid var(--tag);border-width:0 1.5px 1.5px 0;transform:translateY(-2px) rotate(45deg)}
#draftSpace{appearance:none;margin-left:-8px;padding:4px 25px 4px 28px;border:0;width:auto;height:29px;font:inherit;font-size:13px;cursor:pointer;background:none;color:inherit;border-radius:7px;outline-offset:2px}
#draftSpace:focus-visible,.shift-row select:focus-visible{outline:2px solid var(--tag,#277962);outline-offset:2px}
#draftSpace:disabled{padding-right:10px;opacity:1;-webkit-text-fill-color:currentColor;cursor:default}
select option{color:#203d32;background:white}
#when{flex-wrap:wrap;row-gap:4px}
#when #bookBadge{margin-right:3px}
.book-dot{font-size:12px;color:var(--tag);margin-left:7px;white-space:nowrap}
.book-dot:before{content:"";display:inline-block;vertical-align:2px;background:currentColor;width:5px;height:5px;border-radius:50%;margin-right:4px}
.shift-row{border-top:1px solid #e2e8e2;margin-top:16px;padding-top:14px;font-size:13px;color:#64726d}
.shift-row label{flex:none}
.shift-row select{width:auto;flex:1;height:34px;border:1px solid #cad9cf;color:#183e35;border-radius:7px;padding:0 23px 0 9px;background:white;cursor:pointer;font:inherit}
.shift-row button{margin-left:auto}
#bySpace{display:flex;gap:18px;flex-wrap:wrap;margin:12px 0 2px;color:var(--muted);font-size:13px}
#bySpace>span{display:inline-flex;align-items:center;gap:7px}
#bySpace b{color:#193e35;font-weight:600}
.together:has(#tablePanel:not([hidden])) #pager #hop{width:auto}
#pager #hop{background:none;border:0;gap:5px;width:auto;color:#7d5b29;padding:3px 9px;margin-right:5px;font-size:13px;border-radius:10px}
#pager #hop:hover{transform:none;background:#ffedc5}
#hop svg{transition:transform .42s cubic-bezier(.2,.8,.25,1);width:16px;height:16px}
#hop:hover svg{transform:rotate(-22deg)}
.cover-sheet{position:absolute;inset:0;border-radius:5px;background:#fff3ce;border:7px solid white;border-bottom-width:12px;box-shadow:0 8px 14px #58382029;pointer-events:none}
.cover-sheet:nth-of-type(2){background:#c0e0d4}
.journal-wash{position:absolute;z-index:-3;inset:0;pointer-events:none}
#timeStamp{display:inline-flex;align-items:center;gap:5px;position:absolute;z-index:2;bottom:-3%;right:-4%;border-radius:5px;background:#fff9e9;color:#ae462e;pointer-events:none;white-space:nowrap;letter-spacing:.5px;padding:4px 9px;font:700 13px/1.4 "Microsoft YaHei",sans-serif;box-shadow:0 2px 6px #67340c26,inset 0 0 0 1px #b34d3350,inset 0 0 0 3px #fff9e9,inset 0 0 0 4px #b14c35b0;transform:rotate(-9deg)}
#timeStamp svg{width:14px;height:14px}
.together #timeStamp{font-size:clamp(14px,1.3vw,18px);padding:6px 13px}
.together:has(#tablePanel:not([hidden])) #timeStamp{font-size:13px;padding:4px 9px}
[data-tone=work]{--cover:radial-gradient(ellipse 62% 135% at 88% 70%,#256982,transparent 75%),linear-gradient(116deg,#0d3543,#144b60)}
[data-tone=friends]{--cover:radial-gradient(ellipse 58% 145% at 87% 69%,#a25e2b,transparent 74%),linear-gradient(115deg,#47251e,#783c25)}
[data-tone=love]{--cover:radial-gradient(ellipse 52% 140% at 86% 73%,#a04b69,transparent 75%),linear-gradient(116deg,#421f38,#733450)}
body[data-tone=work] #headline em{color:#a1f3f9}
body[data-tone=love] #headline em{color:#ffd2d8}
body:is([data-tone=love],[data-tone=friends],[data-tone=home],[data-tone=flower],[data-tone=orbit]) :is(#highlights,.range button,.segment button:not(.on),#range){color:#ffede1}
body[data-tone=love] .album{background:linear-gradient(112deg,#ffe9e2 0%,#fff6ef 37%,#fffcfa);border-color:#f0ddd7}
body[data-tone=work] .album{background:linear-gradient(110deg,#e4f2f3,#f6fbfa 39%,#fffefa);border-color:#d6e5e7}
body[data-tone=work] .album:before{background-image:radial-gradient(#729eab70 .85px,transparent 1px)}
body[data-tone=love] .album:before{background-image:radial-gradient(#c7807e70 .85px,transparent 1px)}
body[data-tone=work] .stage:before{background:#90c7db}
body[data-tone=love] .stage:before{background:#ecaab2}
@media(max-width:1380px){.tools .status{display:none}}
@media(max-width:1230px){
 header.between{column-gap:14px}
 #journals{gap:2px}#journalTabs button{padding:5px 7px;gap:5px}
 .top-actions{gap:6px}.tools button{padding:6px}
}
@media(max-width:1130px){
 .tools button .icon{display:none}
 #journalTabs button{padding:5px 6px;font-size:13px}
 #journalTabs .icon{width:16px;height:16px}
 #pager #hop{font-size:0;gap:0;padding:3px 6px;margin-right:1px}
 #pager #hop svg{width:18px;height:18px}
 #when{font-size:12px;gap:5px}
 #when>.icon{display:none}
}
@media(max-width:1010px){
 header.between{flex-wrap:wrap;row-gap:4px;padding:10px 0 13px}
 #journals{order:3;flex-basis:100%;gap:6px}
 #journalTabs button{padding:5px 10px}
}
@media(max-width:740px){
 #journals{gap:2px}
 #journalTabs button{flex:1;padding:4px 3px;font-size:13px;gap:4px}
 #journalTabs .icon{display:none}
 .top-actions{margin-left:0}
 .story>.between:first-child{flex-wrap:wrap;gap:4px}
}

/* Keep the overview, active journal and controls reachable at any width. */
#journals{flex:1;min-width:0;gap:5px}
#journalTabs{display:contents}
#journalTabs button{min-width:0}
#journalTabs button b{min-width:0;overflow:hidden;text-overflow:ellipsis;max-width:9em;font-weight:inherit}
#journalTabs button[data-journal=all]{flex:none}
#journalTabs button[aria-pressed=true]:not([data-journal=all]){flex-shrink:1}
#journals .journal-tool{flex:none;width:32px;min-height:32px;gap:4px;border-radius:10px;padding:5px;color:#506c61}
#journals .journal-tool:hover{background:#dfece4;color:#094b3c}
#journals #newJournal{color:#17634d;border:1px dashed #8cb5a3;background:#f9fcf8;margin-left:2px}
#journals #newJournal:hover{background:#dfeee5;border-color:#39876b}
#newJournal svg{transition:transform .35s cubic-bezier(.26,.72,.2,1.24)}
#newJournal:hover svg{transform:rotate(90deg)}
#journals #manageJournals:has(span:not([hidden])){width:auto;padding-inline:6px;font-size:12px}
#journals #manageJournals.has-draft{position:relative;--tag:#bb6524}
#entry>.between:first-child>.flex,#entryBook{min-width:0}
#entryTitle{white-space:nowrap;flex:none}
#draftSpace{field-sizing:content;max-width:155px;text-overflow:ellipsis}
#draftSpace option{font-size:14px}
#bookBadge,.member-book,#presenting{min-width:0;max-width:100%}
#bookBadge b,.member-book b,#presenting b{overflow:hidden;text-overflow:ellipsis;font-weight:inherit;max-width:9em}
#when #bookBadge{max-width:142px}
.book-dot{display:inline-block;overflow:hidden;text-overflow:ellipsis;vertical-align:bottom;max-width:104px}
#tablePanel .panel-head{flex-wrap:wrap;gap:6px}
#copyShares{max-width:100%}
#accountRange{overflow-wrap:anywhere}
#journalPanel{width:min(470px,94vw);border:0;padding:22px 24px 24px;overflow:auto;overscroll-behavior:contain}
#journalPanel .title{margin-bottom:14px}
#journalPanel .bottom{gap:6px;margin-top:21px}
#journalPanel .primary{min-width:102px;min-height:39px}
#journalPreview{position:relative;isolation:isolate;display:flex;align-items:center;gap:5px;background:var(--cover);padding:0 12px 0 20px;color:#fffefa;border-radius:14px;height:110px;overflow:hidden}
#journalPreview:before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:repeating-radial-gradient(ellipse 42% 130% at 87% 83%,transparent 0%,transparent 12%,#fffcdf16 12.26%,transparent 12.62%);mask-image:linear-gradient(90deg,transparent 18%,black)}
#journalRibbon{width:43%;height:100%;flex:none}
#previewName{display:block;margin:0 0 6px;font-size:22px;line-height:1.3;letter-spacing:.7px;text-wrap:balance;overflow-wrap:anywhere;font-weight:650}
#previewLine{display:block;color:#fff9e9;font-size:12px;letter-spacing:.4px}
#journalPanel .field-title{margin:18px 0 7px;font-weight:650}
#nameLength{font-weight:400}
#journalName{height:42px}
#journalName[aria-invalid=true]{border-color:#bc6156}
#journalIssue{margin-top:6px}
#quickNames{gap:7px;margin-top:9px;flex-wrap:wrap}
#quickNames:empty{display:none}
#quickNames button{background:#f2f6f3;border-radius:7px;color:#436358;font-size:12px;min-height:28px;padding:4px 10px;font-weight:500}
#quickNames button:hover{color:#0c503c;background:#e2f1e7}
#ribbonChoices{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px}
#ribbonChoices button{flex-direction:column;gap:5px;background:#fff;border:1px solid #dfe7e1;padding:10px 1px 8px;font-size:12px;color:var(--tag);font-weight:550;transition:background-color .22s,border-color .22s,transform .2s}
#ribbonChoices button:hover{transform:translateY(-2px);background:var(--tint)}
#ribbonChoices button[aria-pressed=true]{border-color:var(--tag);background:var(--tint);box-shadow:inset 0 0 0 .5px var(--tag);font-weight:700}
#ribbonChoices svg{width:22px;height:22px}
#journalList{max-height:min(420px,53vh);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;margin:6px -4px 0;padding:0 4px}
.journal-row{display:flex;align-items:center;gap:4px;padding:5px 0;border-bottom:1px solid var(--line)}
.journal-row:last-child{border-bottom:0}
.journal-row .jump{justify-content:flex-start;gap:10px;flex:1;min-width:0;white-space:normal;text-align:left;padding:6px 3px;color:var(--ink);overflow-wrap:anywhere}
.journal-row .jump small{margin-top:1px;font-weight:450}
.journal-row .jump i{display:grid;place-items:center;width:35px;height:35px;flex:none;border-radius:10px;color:var(--tag);background:var(--tint)}
.journal-row .jump svg{width:19px;height:19px}
.journal-row .tiny{flex:none;padding:5px 7px}
.journal-row .jump[aria-current=true] b{color:var(--tag)}
#journalList [data-act=firstJournal]{color:var(--muted)}
#journalList [data-act=firstJournal]:disabled{opacity:.3}
@media(min-width:1011px){.top-actions{flex:none}}
@media(max-width:1480px){.tools .status{display:none}}
@media(max-width:1010px){#journals{flex:1 0 100%}}
@media(max-width:740px){
 #journals{gap:4px}
 #journals .journal-tool .icon{display:block}
 #journalTabs button{flex:0 0 auto}
 #journalPanel{padding:18px 16px}
 #draftSpace{max-width:125px}
 #ribbonChoices{gap:5px}
}
#journals.measuring #journalTabs button{flex:none}
#bySpace .member-book b{color:inherit}
#previewName{max-height:3.9em;overflow:hidden}
#journals.compact{gap:2px}
#journals.compact #journalTabs button{padding-inline:5px;gap:4px;font-size:13px}
#journals.compact #journalTabs .icon{width:16px;height:16px}
#journals.compact #journalTabs button span{font-size:11px}
@media(min-width:1011px) and (max-width:1100px){#journals.compact #journalTabs button:not([aria-pressed=true]) svg{display:none}}
@media(min-width:1181px) and (max-width:1250px){header:has(#journalTabs button:nth-child(5)) .tools button .icon{display:none}}
@media(min-width:1011px) and (max-width:1300px){
 header.between{column-gap:13px}
 .top-actions{gap:6px}.tools button{padding-inline:6px}
}
@media(min-width:1011px) and (max-width:1180px){
 .tools button .icon{display:none}
}
header:has(#journalTabs button:nth-child(6)) .tools .status{display:none}
#journalList .jump b{overflow-wrap:anywhere}
#postTitle{overflow-wrap:anywhere}
@media(max-width:420px){
 #journalPreview{padding:0 8px 0 13px}
 #journalPreview strong{font-size:18px}
 #previewLine{font-size:11px}
 #journalPanel .bottom{gap:2px}
 #journalPanel .primary{min-width:0;padding-inline:11px}
}
.pubDialog{width:min(510px,95vw)}
#pub,#pubArea,#pubSaved{display:grid;gap:12px}
#pubSaved{padding:14px;background:#eef6ef;border-radius:12px;gap:8px}
#pubSaved label,.pubFields label{display:flex;align-items:center;gap:8px;font-size:14px;white-space:nowrap}
#pubSaved input{flex:1;font-size:14px;padding:7px}
#pubSaved button{color:var(--green);padding:7px 4px;font-size:14px}
#pubSaved .directActions{display:flex;gap:10px}
#pubSaved .directActions>*{flex:1;text-align:center;padding:10px 8px;border-radius:10px;line-height:1.45;font-weight:650;font-size:15px}
#pubSaved .directActions button{color:white;background:var(--green)}
#pubSaved .directActions a{color:var(--green);background:white;text-decoration:none}
#pubSaved summary{padding:4px 0}
#pubSaved details label{margin-top:6px}
#pub .pubFields{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#pubCount,#pubMsg,#pub .notice{margin:0}
#pubWhen,#pubMsg,#pub details{font-size:14px;line-height:1.55;color:var(--green)}
#pub summary{cursor:pointer}
#pubList{max-height:145px;overflow:auto;color:var(--ink);overflow-wrap:anywhere}
#pubMsg:empty{display:none}
#pubStop{font-size:14px;padding-inline:0}
@media(min-width:1011px) and (max-width:1390px){.tools button .icon{display:none}}
@media(min-width:1011px) and (max-width:1120px){.tools button{font-size:12px;padding-inline:4px}.top-actions{gap:4px}}
@media(max-width:500px){#pub .pubFields{grid-template-columns:1fr}}

#ticket{max-width:410px;margin:14vh auto 0;background:white;border-radius:20px;box-shadow:0 12px 36px #244c3215;overflow:hidden}
#ticket .banner{background:linear-gradient(125deg,#105748,#103b36);padding:26px 24px;color:white}
#ticket .banner small{color:#dcffa7}#ticket h1{font-size:24px;margin-top:10px}
#ticket #login{padding:24px;font-size:16px}#login input{margin:10px 0 16px;padding:12px}
#login button{background:var(--green);padding:10px;color:white;width:100%}
#msg:not(:empty){margin-top:8px;color:var(--warn)}
#bookBadge{font-size:14px}
#entry .diner label{cursor:default}#entry .field input{min-width:0;width:100%}
#entry .diner input[type=checkbox]{pointer-events:none;accent-color:#10654c}
#entry .diner .fee-input{padding:6px 9px;font-weight:600}
#entry .diner .absent{color:var(--muted)}
#sheet .fee-input{cursor:pointer;vertical-align:middle;line-height:23px}
#sheet tr[data-idx]{cursor:pointer}
#sheet tbody tr.picked td:first-child{box-shadow:inset 3px 0 #1a7b69}
#sheet .share span.fee-input{font-weight:550;color:#1b4a40}
#sheet tbody tr:hover td{background-color:#f6faf7}
#photoRail{display:flex;gap:8px;overflow-x:auto;padding:3px 2px;min-width:0;max-width:100%;scrollbar-width:thin}
#entry>*{min-width:0}
#photoRail button{padding:0;flex-shrink:0;background-size:cover;background-position:center;width:70px;height:54px;border-radius:8px}
#photoRail button:hover,#photoRail button.active{outline:2px solid var(--green);outline-offset:1px}
#photoViewer .between{gap:10px}
#photoViewer img{object-fit:contain;touch-action:pan-y pinch-zoom;max-height:min(75vh,calc(96dvh - 146px))}
#photoViewer #largePhoto{min-width:min(290px,83vw);min-height:100px;display:grid;place-items:center}
#photoViewer a{color:var(--green);font-weight:600}
#photoViewer #photoNo{font-size:13px;color:var(--muted)}
#photoViewer .title{justify-content:flex-start}
#photoViewer .x{margin-left:auto}
#dialogTitle{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#photoViewer .x{font-size:24px}
#ledgerButton{margin-top:3px}
#storyContent h3{overflow-wrap:anywhere}
#entry .fields{grid-template-columns:minmax(108px,40%) minmax(0,1fr)}
#entry .field{min-width:0}
#entry .field input:not(#amount){padding:9px}
#entry .price input{height:51px}
#emptyTime{padding:18px;color:var(--muted)}
#photosJump span:last-child{margin-left:auto}
#main[data-compact=true]{display:block}
#main[data-compact=true] #entry{display:none}
#main[data-compact=true] .album{grid-template-columns:minmax(180px,40%) minmax(0,1fr)}
#main[data-compact=true] #storyContent h3{font-size:clamp(22px,3.3vw,44px);margin:18px 0}
#main[data-compact=true] .guests{font-size:17px}
#main[data-compact=true] .stage{max-height:52vh}
#main[data-compact=true] #tablePanel{margin-top:16px}
#bookBadge{position:relative;min-height:38px;padding:6px 10px;gap:6px;border-radius:9px;font-weight:700}
#bookBadge:after{content:"";position:absolute;bottom:-4px;left:calc(50% - 9px);width:18px;height:3px;background:var(--tag);border-radius:3px}
#bookBadge span{font-size:12px;opacity:.84}
#ticket:has(#loading:not([hidden])) .banner{display:none}
#ticket:has(#loading:not([hidden])){margin:4vh auto;background:transparent;box-shadow:none;color:var(--green);text-align:center}
#loading:before{content:"";display:inline-block;width:16px;height:16px;margin:0 10px -3px 0;border:2px solid #13775430;border-top-color:var(--green);border-radius:50%;animation:openDiary .9s linear infinite}
@keyframes openDiary{to{transform:rotate(1turn)}}
@media(max-width:820px){
 #main{display:flex;flex-direction:column;gap:12px}#right{display:contents}
 .summary{order:-3;width:100%}#album{order:-2;width:100%}#entry{width:100%;gap:10px;padding:16px}
 #tablePanel{width:100%;order:1}
 #entry .diner{min-height:34px;padding:0}#entry .price input{height:40px;font-size:22px}
 #entry #diners{max-height:none}
 #entry #ledgerButton{display:none}
 .top-actions{margin-left:auto;gap:4px}
 #main[data-compact=true] #album{margin-top:16px;grid-template-columns:1fr}
 #tableHint{display:none}#sheet{max-height:none}
}
@media(max-width:600px){
 #bookBadge{display:none}header.between{column-gap:7px;min-height:62px}
 h1{font-size:18px}.logo{width:32px;height:32px}
 .top-actions button{padding:6px;font-size:13px}
 #viewMode{padding:6px 9px}
 #sheet :is(td,th){padding:7px 6px}#sheet tr>:first-child{min-width:102px}
 #sheet .share{min-width:70px}
 #sheet td .fee-input{min-width:55px;width:100%;height:auto;line-height:1.6;padding:4px}
 #entry .fields{grid-template-columns:117px minmax(0,1fr)}
 #album .story{min-width:0}
 #entryTitle{font-size:17px}
}
@media print{header,.filters,#entry,#pager,#copyShares,#photosJump{display:none!important}#main{display:block}#sheet{max-height:none;overflow:visible}#album{break-inside:avoid}}

#entryMark{position:static}
#entry input[type=checkbox]:disabled{appearance:none;border:1px solid #9eaca5;border-radius:3px;background:white;opacity:1}
#entry input[type=checkbox]:checked{background:#11634e;border-color:#11634e;position:relative}
#entry input[type=checkbox]:checked:after{content:'';position:absolute;width:5px;height:10px;top:0;left:5px;transform:rotate(40deg);border:solid white;border-width:0 2px 2px 0}
#photoRail button{background-size:100% 100%;background-size:cover}
@media(max-width:600px){


 #sheet table{font-size:12px;min-width:0}
 #sheet th,#sheet td{min-width:0;font-size:12px;padding:8px 2px;text-align:center}
 #sheet tr>:first-child{padding-left:6px;text-align:left;min-width:76px;width:26%;white-space:normal}
 #sheet tr>:last-child{display:none}
 #sheet td .shop-btn{white-space:normal;overflow-wrap:anywhere;font-size:12px}
 #sheet td small{font-size:11px;white-space:nowrap}
 #sheet .share{min-width:44px}
 #sheet .share span.fee-input{min-width:41px;font-size:12px;padding:5px 1px}
 #sheet .who{min-width:44px}
 #entry .diner{margin-top:3px}
}
@media(max-width:365px){.top-actions button .icon{display:none}#guestActions{gap:1px}.brand{gap:5px}}
/* shared diary styles */
#journey{margin-right:4px}
header.between{justify-content:flex-start}
#bookBadge{max-width:11em;overflow:hidden;white-space:nowrap}
#ownerEntry{margin-left:auto}
#orbitMeta button{min-height:36px}
#sheetFold #sheet{min-width:0}
#sheetFold>div{min-width:0}
#tablePanel #toggleSheet{flex-wrap:wrap;gap:6px}
#sheetMeta{white-space:nowrap}
#tablePanel .panel-head{gap:8px}
#recall .pin select:disabled{opacity:1;color:#27574c}
#entry #shop{overflow:hidden;text-overflow:ellipsis}
@media(max-width:1050px){
 #journey button,#journey #openGraph{padding-inline:9px}
 header.between{gap:8px}
 #guestActions{gap:4px}
 #guestActions button{padding-inline:8px}
 #bookBadge{display:none}
}
@media(max-width:820px){
 body:not(.together) #main #album{order:-1}
 body:not(.together) #main .summary{order:-2}
 #main #entry{order:0}
 #journey{order:3}
 #main .summary.hasOrbit{max-width:100%}
 #orbitMeta button{min-height:40px}
 #guestActions button{min-height:36px}
}
@media(max-width:715px){
 #journey{width:100%;margin:0}
 #journey button,#journey #openGraph{flex:1}
 #ownerEntry{font-size:13px;padding:4px}
 #guestActions{flex-wrap:nowrap}
 #guestActions button{padding-inline:4px}


 header:has(#journey:not([hidden])) #ownerEntry{display:none}
 #guestActions .icon{display:none}
 #guestActions #sharePage{white-space:nowrap}
 #guestActions #viewMode{padding-inline:8px}
 #tablePanel #toggleSheet small{font-size:12px}
}
@media(max-width:400px){
 #tablePanel #copyShares{padding-inline:0}
 #tablePanel #copyShares .icon{display:none}
 #tablePanel .panel-head{gap:2px}
 #tablePanel #toggleSheet{font-size:14px;gap:3px}
 .filters .segment button{padding-inline:6px}
}
</style><style>
#billBox{margin:12px 0;border:1px solid #d8e8df;border-radius:14px;background:#f6faf7;padding:11px 13px;text-align:left}
#billBox .billHead{background:transparent;display:flex;width:100%;align-items:center;gap:6px;color:#0d594a;padding:0;min-height:26px;font-size:15px}
#billBox .billHead span{margin-left:auto;font-size:13px}
.billGroup{display:flex;flex-wrap:wrap;gap:7px;color:#60766d;font-size:13px;margin-top:8px}
.billGroup button{display:flex;align-items:center;background:#fff;border:1px solid #dfe9e5;gap:7px;padding:5px 9px 5px 5px;border-radius:9px;font-size:12px;color:#22584a}
.billGroup img{width:34px;height:46px;object-fit:cover;object-position:top;border-radius:5px}
#photoViewer #largePhoto.billLarge{max-height:70dvh;overflow:auto;width:min(82vw,590px);align-items:start}
#photoViewer .billLarge img{cursor:zoom-in}
#photoViewer .billLarge img.billZoom{cursor:zoom-out;width:100%;height:auto;max-height:none}
</style></head>
<body data-tone="work"><div class="page">
<header class="between"><div class="brand"><span class="logo" data-icon="bowl"></span><h1>饭搭日记</h1></div>
<nav id="journey" aria-label="主要功能" hidden>
 <button id="diary" data-icon="book" aria-current="page">日记</button>
 <button id="openGraph" data-icon="graph" aria-haspopup="dialog">图谱</button>
</nav>
<a id="ownerEntry" href="/edit" class="ghost" style="text-decoration:none" hidden>去记账</a>
<span id="bookBadge" hidden></span><div class="flex top-actions" id="guestActions" hidden>
<button id="sharePage" class="ghost" data-icon="copy">复制链接</button>
<button id="showShares" class="ghost" aria-expanded="false" hidden>显示分摊</button><button id="viewMode" class="primary" data-icon="play">一起看</button></div></header>
<section id="ticket" hidden><div class="banner"><small>饭搭邀请函</small><h1>那些一起吃过的饭</h1></div>
<div id="login"><form hidden autocomplete="off"><label><span id="prompt">查看口令</span><input id="code" type="password" placeholder="输入朋友发来的口令" maxlength="48" required></label><button>打开日记</button></form>
<div id="hint" hidden><label>收到分享链接了吗？<input id="invite" type="text" autocomplete="off" spellcheck="false" placeholder="粘贴完整链接" maxlength="512"></label><button id="visit">打开日记</button><a href="/edit" style="display:block;color:#11634f;margin-top:16px;text-align:center">进入我的记账页</a></div>
<p id="loading" role="status" hidden>正在打开日记…</p><p id="msg" role="alert"></p></div></section>

<section id="stream" hidden><main id="main" class="layout">
<section id="entry" class="entry panel">
<div class="between"><div class="flex"><h2 id="entryTitle" class="section-title" data-icon="receipt">这顿饭</h2><span class="member-book" id="entryMark"></span></div><small>只读</small></div>
<div class="fields"><label class="field">日期<input id="date" readonly></label><label class="field">饭店<input id="shop" readonly></label></div>
<label class="field" id="priceBlock">消费金额<div class="price"><span>¥</span><input id="amount" readonly></div></label>
<div class="roster"><div class="between"><div class="flex"><h3>参与人</h3><span id="selectedCount"></span></div><small id="each">个人分摊</small></div>
<div id="diners"></div></div>
<button class="memory-button" id="photosJump" data-act="gallery" data-icon="camera"><span id="photoCount"></span><span data-icon="next"></span></button>
<div id="photoRail"></div><div id="billBox" hidden></div>
<button id="ledgerButton" class="primary" data-icon="copy">复制这顿分摊</button>
</section><section id="right">
 <div class="summary">
  <div class="filters">
   <div class="segment"><button data-act="period" data-mode="week">本周</button><button data-act="period" data-mode="month">本月</button><button data-act="period" data-mode="all">全部</button></div>
   <div class="flex range"><button aria-label="上一期" data-act="prev" data-icon="prev"></button><span id="range"></span><button aria-label="下一期" data-act="next" data-icon="next"></button></div>
   <button type="button" id="issueButton" data-icon="book" aria-haspopup="dialog">月刊</button>
   <button id="pickGroup" type="button" data-icon="people" aria-pressed="false" aria-controls="orbStage" aria-expanded="false" title="勾选姓名，查看共同参加的饭局" hidden><span>多人高亮</span></button>
  </div>
  <div class="memory-title" aria-live="polite"><h2 id="headline"></h2><div id="highlights"></div></div>
  <div class="glimmers" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
  <canvas id="ribbon" width="500" height="340" aria-hidden="true"></canvas>
   <!-- shared diary graph -->
 </div>
 <section class="album panel" id="album" aria-label="聚餐相册">
  <div class="stage" id="stage"><span id="timeStamp" hidden></span><div id="frame"><div id="paperCover"></div><button type="button" data-act="openSnap" id="zoomCover" aria-label="放大查看聚餐照" title="放大查看聚餐照" hidden></button></div></div>
  <div class="story">
   <div class="between">
    <span id="when"></span>
    <div class="actions" id="pager">
     <button data-act="hop" id="hop" data-icon="shuffle" aria-label="随机回味" title="在当前日记和日期范围里随机抽一顿">随机回味</button>
     <button data-act="older" data-icon="prev" aria-label="上一顿" title="上一顿（←）"></button>
     <span id="pageNo"></span>
     <button data-act="newer" data-icon="next" aria-label="下一顿" title="下一顿（→）"></button>
    </div>
   </div>
   <div id="storyContent" aria-live="polite"></div>
   <div class="between album-actions">
    <div class="flex" id="film"></div>
    <button data-act="gallery" id="editStory" class="tiny" data-icon="camera">查看照片</button>
   </div>
  </div>
 </section>
 <section class="panel table-panel" id="tablePanel">
  <div class="between panel-head"><button id="toggleSheet" data-icon="next" aria-controls="sheetFold" aria-expanded="false"><span id="sheetTitle">分摊明细</span><small id="sheetMeta"></small></button><span id="tableHint">点一行查看这顿饭</span><button class="tiny" id="copyShares" data-act="copyShares" data-icon="copy">复制分摊</button></div>
  <div id="sheetFold" inert><div><div id="sheet"></div></div></div>
 </section>


</section>
</main></section></div>
<!-- shared monthly poster -->
<dialog class="photo" id="photoViewer" aria-labelledby="dialogTitle"><div class="between title"><h2 id="dialogTitle"></h2><span id="photoNo"></span><button class="x" aria-label="关闭照片" id="closePhoto">×</button></div><div id="largePhoto"></div><div class="between bottom"><button id="before">上一张</button><a id="saveImage" download>保存图片</a><button id="after">下一张</button></div></dialog>
<div id="toast" role="status" hidden></div><script src="/guest.js"></script></body></html>`

// Read only the device record already created by the editor. The team PIN and
// localStorage hints never grant access to personal records.
async function pairedBrowser(){
 const name='fanda-desktop-202612-v1'
 try{
  if(indexedDB.databases&&!(await indexedDB.databases()).some(d=>d.name===name))return false
  return await new Promise(resolve=>{
   const req=indexedDB.open(name)
   req.onupgradeneeded=()=>req.transaction.abort()
   req.onerror=req.onblocked=()=>resolve(false)
   req.onsuccess=()=>{
    const db=req.result
    try{
     const read=db.transaction('books','readonly').objectStore('books').get('personal-device-v1')
     read.onsuccess=()=>{
      const device=read.result
      resolve(/^[a-f0-9]{64}$/.test(device?.auth)&&device?.key instanceof CryptoKey&&device.key.algorithm.name==='AES-GCM')
     }
     read.onerror=()=>resolve(false)
    }catch{resolve(false)}finally{db.close()}
   }
  })
 }catch{return false}
}
async function openHome(pairedBrowser,route){
 if(location.hash)return route(false)
 const paired=await pairedBrowser()
 if(paired&&!location.hash&&new URLSearchParams(location.search).get('view')!=='team'){
  location.replace('/edit')
  return
 }
 route(paired)
}
function guestRuntime(pairedBrowser,openHome){
'use strict'
const $=id=>document.querySelector(id),stream=$('#stream'),form=$('form')
const utf=new TextEncoder(), money=n=>'¥'+(n/100).toFixed(2)
const digest=s=>crypto.subtle.digest('SHA-256',utf.encode(s))
const hex=ab=>Array.from(new Uint8Array(ab),v=>v.toString(16).padStart(2,'0')).join('')
let epoch=0,loadOriginal=null,viewerEpoch=0
const originals=new Map()
/* shared receipt column */
const receiptRequests=new WeakMap()
function receiptSource(ref){
 if(!receiptRequests.has(ref)){
  const task=loadOriginal(ref).catch(error=>{receiptRequests.delete(ref);throw error})
  receiptRequests.set(ref,task)
 }
 return receiptRequests.get(ref)
}
const parse=hash=>/^#([a-f0-9]{32})(?:-([A-HJ-NP-Z2-9]{20}))?$/.exec(hash)
let teamSession=null,checking=false
async function refreshTeam(){
 const s=teamSession
 if(!s||checking||recall.open||document.hidden||$('#mealOrbit')||$('#photoViewer').open||s.epoch!==epoch)return
 checking=true
 try{
  const r=await fetch('/api/open/'+s.id,{method:'POST',headers:{...s.auth,'x-team-version':s.version},credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(teamSession!==s||epoch!==s.epoch||recall.open||$('#mealOrbit')||$('#photoViewer').open)return
  if(r.status===403||r.status===401){route();$('#msg').textContent=r.status===401?'请重新输入同事密码。':'同事分享已停止。';return}
  if(r.status===205)await unlock(s.id,s.code,false,s.auth['x-team'],true)
 }catch{}finally{checking=false}
}
setInterval(refreshTeam,45000)
window.addEventListener('online',refreshTeam)
document.addEventListener('visibilitychange',refreshTeam)
function reset(){
 observeBills(null);releaseGraph();recall.close();foldShares(false)
 $('#journey').hidden=true
 $('#mealOrbit')?.close()
 teamSession=null
 epoch++
 loadOriginal=null;viewerEpoch++
 for(const u of originals.values())URL.revokeObjectURL(u)
 originals.clear()
 $('#saveImage').removeAttribute('href')
 stream.hidden=true;$('#guestActions').hidden=true;$('#bookBadge').hidden=true
 $('#photoViewer').close();billList=[];billPosition=-1;$('#billBox').replaceChildren();$('#main').dataset.compact='false'
 document.body.classList.remove('together');$('#showShares').hidden=true
 $('#viewMode').innerHTML=icon('play')+'一起看'
 data=null;rows=[];albums=[];$('#sheet').replaceChildren();$('#paperCover').replaceChildren();$('#storyContent').replaceChildren();$('#photoRail').replaceChildren();$('#diners').replaceChildren();$('#largePhoto').replaceChildren()
 $('#date').value=$('#shop').value=$('#amount').value=''
 $('#ticket').hidden=false;$('#msg').textContent='';form.reset()
 $('#hint').hidden=form.hidden=$('#loading').hidden=true
 $('#invite').value=''
 $('#login form button').disabled=false
}
function route(){
 reset()
 const parts=parse(location.hash)
 const team=!location.hash
 $('#ownerEntry').hidden=!team||!ownerPreview
 $('#prompt').textContent=team?'同事日记密码':'查看口令'
 $('#code').placeholder=team?'输入密码':'输入朋友发来的口令'
 $('#code').inputMode=team?'numeric':'text'
 $('#ticket small').textContent=team?'饭搭日记 · 同事':'饭搭邀请函'
 if(team){
  form.hidden=false
  $('#code').focus()
  return
 }
 if(!parts){$('#hint').hidden=false;return}
 if(!parts[2]){form.hidden=false;return}
 unlock(parts[1],parts[2],true)
}
function visit(){
 try{
  const url=new URL($('#invite').value.trim())
  if(url.origin===location.origin&&parse(url.hash)){
   history.replaceState(null,'',url.hash)
   route()
   return
  }
 }catch{}
 $('#msg').textContent='请粘贴完整的饭搭分享链接，包含 # 后的内容。'
}
function add(parent,tag,txt,cls){
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(txt!==undefined)n.textContent=txt
 parent.append(n);return n
}
const $$=s=>Array.from(document.querySelectorAll(s))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const icons={
 graph:'<path d="M6 16 11 7m3 0 4 9M8 18h8"/><circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/>',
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

function drawEmblem(canvas=$('#ribbon'),readTheme=()=>document.body.dataset.tone){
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

const motion=(el,frames,duration,easing='cubic-bezier(.2,.76,.2,1)')=>{
 if(!reduced.matches&&el?.animate)el.animate(frames,{duration,easing})
}

function revealCover(direction){
 const card=$('#paperCover')
 card.getAnimations().forEach(a=>a.cancel())
 motion(card,[{transform:`perspective(1000px) translateX(${direction*15}%) rotateY(${-direction*84}deg) rotateZ(${direction*8}deg) scale(.88)`,opacity:.24},
 {offset:.66,transform:`perspective(1000px) translateX(0) rotateY(${direction*7}deg) rotateZ(-4deg) scale(1.025)`,opacity:1},
 {transform:'rotate(-3deg)'}],620)
}

let data=null,rows=[],albums=[],people=[],focus=0,pic=0,viewer=0,twist,mode='all',offset=0,timer
const cash=n=>(n/100).toFixed(2),pad=v=>String(v).padStart(2,'0'),day=d=>d.toISOString().slice(0,10)
const dateText=str=>str.replaceAll('-','.')
const sum=(list,fn)=>list.reduce((a,v)=>a+fn(v),0)
const named=m=>Array.isArray(m.shares)&&m.shares.length>0
const cents=(m,n)=>m.shares?.find(([name])=>name===n)?.[1]
const pictures=m=>(Array.isArray(m.photos)?m.photos:[m.photo]).filter(src=>typeof src==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(src))
const toast=t=>{clearTimeout(timer);$('#toast').textContent=t;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,1900)}
async function copy(t){
 try{await navigator.clipboard.writeText(t);toast('已复制')}
 catch{prompt('选中后复制',t)}
}
function show(payload,previous){
 if(!Array.isArray(payload.meals))throw Error()
 if(!payload.meals.length){
  $('#msg').textContent='还没有可查看的同事聚餐，记下新的一顿后会自动出现。'
  return
 }
 data=payload
 data.meals.sort((a,b)=>b.date.localeCompare(a.date))
 data.meals.forEach((m,i)=>{m.id=i;m.images=pictures(m)})
 const theme=Object.hasOwn({work:1,friends:1,love:1,home:1,orbit:1,flower:1},data.theme)?data.theme:({'朋友':'friends','对象':'love'}[data.title]||'work')
 document.body.dataset.tone=theme
 const badge=icon(({work:'cup',friends:'clink',love:'heart',home:'home',flower:'flower',orbit:'orbit'})[theme]||'book')+esc(data.title)
 $('#entryMark').innerHTML=badge
 $('#bookBadge').innerHTML=badge+' <span>'+data.meals.length+'</span>'
 $('#ownerEntry').hidden=true
 $('#journey').hidden=false;$('#bookBadge').hidden=false;$('#ticket').hidden=true;stream.hidden=false;$('#guestActions').hidden=false
 $('#sharePage').hidden=!!location.hash&&!parse(location.hash)?.[2]
 if(!location.hash)$('#sharePage').textContent='复制网址'
 mode=data.meals[0].date.slice(0,7)===data.meals.at(-1).date.slice(0,7)?'month':'all'
 offset=0
 if(previous){
  mode=previous.mode
  offset=previous.offset
  if(mode==='month'&&offset){
   const month=d=>Number(d.slice(0,4))*12+Number(d.slice(5,7))
   offset+=month(previous.first)-month(data.meals[0].date)
  }
  if(mode==='week'&&offset){
   const week=d=>Math.floor((Date.parse(d)/86400000+3)/7)
   offset+=week(previous.first)-week(data.meals[0].date)
  }
  if(offset>0)offset=0
  foldShares(previous.expanded)
 }
 if(!twist)twist=drawEmblem($('#ribbon'),()=>document.body.dataset.tone==='work'?'all':document.body.dataset.tone)
 render()
 if(previous?.meal){
  const i=rows.findIndex(m=>m.shop===previous.meal.shop&&m.date===previous.meal.date)
  if(i>=0)select(i)
 }
}
const launchOrbit=$('#openGraph')
const setText=(selector,value)=>{$(selector).textContent=value}
let mapView=null
function releaseGraph(){
 mapView?.stop()
 mapView=null
}
function guestMeal(m){
 const src=m.images[m.cover]||m.images[0]
 const gallery=[...new Set([src,...m.images])].filter(Boolean).map(image=>()=>image)
 // Graph selections use numeric IDs. Keep the same mapping in the preview, enlarged graph and replay.
 const members=(m.shares||[]).map(([name])=>({id:people.indexOf(name),name}))
 return {id:m.id,date:m.date,shop:m.shop,count:m.count,members,photo:gallery[0]||null,gallery}
}
function scopeLabel(){return data.title+' · '+$('#range').textContent}
function visitMeal(id,scroll=false){
 const index=rows.findIndex(m=>m.id===id)
 if(index<0)return
 select(index)
 if(scroll)$('#album').scrollIntoView({block:'nearest'})
}
function showGraph(autoPlay,initial){
 if(!rows.length||$('#mealOrbit'))return
 orbitGraph({
  meals:rows.map(guestMeal),scope:scopeLabel(),options:{landing:'viewer',autoPlay,initial},
  visit(id){visitMeal(id,true)}
 })
}
function renderOrbit(){
 releaseGraph()
 const stage=$('#orbStage'),empty=!rows.length
 stage.hidden=$('#orbitMeta').hidden=empty
 $('.summary').classList.toggle('hasOrbit',!empty)
 launchOrbit.disabled=$('#issueButton').disabled=empty
 $('#issueButton').hidden=!people.length
 $('#pickGroup').hidden=empty||!people.length
 if(empty)return
 const meals=rows.map(guestMeal)
 const days=1+Math.round((Date.parse(rows[0].date)-Date.parse(rows.at(-1).date))/86400000)
 const caption=(days>1?'跨越 '+days+' 天':'同一天')+' · '+sum(rows,m=>m.count)+' 人次同桌'
 function highlight(node,inGroup=false){
  if(!inGroup)setText('#orbCaption',node.type==='person'?node.label+' · '+node.rows.length+' 顿 · '+new Set(node.rows.map(m=>m.shop)).size+' 家店':node.title)
  if(node.type==='meal')visitMeal(node.rows[0].id)
 }
 /* shared graph controls */
 mapView=orbitGraph({meals,scope:scopeLabel(),options:{mount:stage,highlight,onGroup,expand:selection=>showGraph(false,selection)}})
}
launchOrbit.onclick=$('#fullOrbit').onclick=()=>mapView?.open()
$('#turnMap').onclick=()=>{
 if(!mapView)return
 const on=mapView.rotate()
 $('#turnMap').setAttribute('aria-pressed',String(on));setText('#turnMap',on?'暂停':'旋转')
}
$('#pickGroup').onclick=()=>mapView?.toggleGroup()
$('#diary').onclick=()=>{
 mapView?.reset()
 $('.summary').scrollIntoView({block:'nearest'})
}
function foldShares(open){
 $('#sheetFold').inert=!open
 $('#tablePanel').classList.toggle('expanded',open)
 $('#toggleSheet').setAttribute('aria-expanded',String(open))
}
$('#toggleSheet').onclick=()=>foldShares($('#sheetFold').inert)

const recall=$('#recall'),poster=$('#poster')
let issueMonth='',edition=0,currentIssue=[],issuePhotos=[],photoOffset=0
const memoryOf=m=>({photos:m.images})
async function readPhoto(src){
 // A validated shared thumbnail can be used offline without contacting the owner's storage.
 const [header,base64]=src.split(',')
 return new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:header.slice(5,-7)})
}
/* shared poster renderer */
function months(){return [...new Set(data.meals.map(m=>m.date.slice(0,7)))]}
function turnIssue(month){
 if(!month)return
 issueMonth=month
 const keys=months(),index=keys.indexOf(month)
 $('#earlierIssue').disabled=index===keys.length-1
 $('#laterIssue').disabled=index===0
 currentIssue=data.meals.filter(m=>m.date.startsWith(month)).map(m=>({...m,ids:(m.shares||[]).map(pair=>pair[0])}))
 issuePhotos=currentIssue.flatMap(m=>[m.images[m.cover]||m.images[0]]).filter(Boolean)
 issuePhotos.push(...currentIssue.flatMap(m=>m.images.filter((_,i)=>i!==(m.images[m.cover]?m.cover:0))))
 photoOffset=0
 $('#nextCover').hidden=issuePhotos.length<2
 const facts=issueStats(currentIssue)
 setText('#issueWhen',issueMonth.replace('-',' 年 ')+' 月')
 setText('#issueStory',facts.summary+'。'+facts.line)
 drawIssue()
}
$('#issueButton').onclick=()=>{
 $('#issueScope').replaceChildren(new Option(data.title))
 $('#issueScope').disabled=true
 poster.hidden=true
 recall.showModal();recall.scrollTop=0;$('#closeRecall').focus({preventScroll:true})
 turnIssue(rows[focus].date.slice(0,7))
}
$('#earlierIssue').onclick=()=>turnIssue(months()[months().indexOf(issueMonth)+1])
$('#laterIssue').onclick=()=>turnIssue(months()[months().indexOf(issueMonth)-1])
$('#nextCover').onclick=()=>{photoOffset=(photoOffset+1)%issuePhotos.length;drawIssue()}
$('#saveIssue').onclick=()=>{
 const link=document.createElement('a')
 link.href=poster.toDataURL('image/png');link.download='饭搭月刊-'+issueMonth+'.png'
 link.click()
}
$('#closeRecall').onclick=()=>recall.close()
recall.addEventListener('click',e=>{if(e.target===recall)recall.close()})
recall.onclose=()=>{edition++;currentIssue=[];issuePhotos=[];poster.width=1200}
function render(){
 const first=data.meals[0].date
 const start=new Date(first+'T00:00:00Z'),end=new Date(start)
 let label='全部日期'
 if(mode==='month'){
  start.setUTCDate(1);start.setUTCMonth(start.getUTCMonth()+offset)
  end.setTime(start.getTime());end.setUTCMonth(start.getUTCMonth()+1,0)
  label=start.getUTCFullYear()+' 年 '+(start.getUTCMonth()+1)+' 月'
 }else if(mode==='week'){
  start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7+offset*7)
  end.setTime(start.getTime());end.setUTCDate(start.getUTCDate()+6)
  label=dateText(day(start).slice(5))+' – '+dateText(day(end).slice(5))
 }
 $('#range').textContent=label
 $('.segment').style.setProperty('--active',['week','month','all'].indexOf(mode))
 for(const b of $$('[data-mode]')){
  b.classList.toggle('on',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
  b.textContent=b.dataset.mode==='all'?'全部':(first.startsWith(day(new Date()).slice(0,7))?'本':'按')+(b.dataset.mode==='month'?'月':'周')
 }
 $('[data-act=prev]').disabled=mode==='all'||day(start)<=data.meals.at(-1).date
 $('[data-act=next]').disabled=mode==='all'||offset===0
 rows=data.meals.filter(m=>mode==='all'||m.date>=day(start)&&m.date<=day(end))
 people=Array.from(new Set(rows.flatMap(m=>(m.shares||[]).map(pair=>pair[0]))))
 if(data.order)people.sort((a,b)=>data.order.indexOf(a)-data.order.indexOf(b))
 albums=rows.flatMap(m=>m.images.map((src,i)=>({src,m,i})))
 renderOrbit()
 const spots=new Set(rows.map(m=>m.shop)).size
 $('#headline').innerHTML=rows.length?`${data.title==='对象'?'我们一起吃了':'和'+esc(data.title)+'吃了'} <em>${rows.length}</em> 顿饭`:'这段时间没有聚餐'
 $('#highlights').innerHTML=rows.length?`${people.length?'<span>'+people.length+' 位饭搭子</span>':''}<span>${spots} 家餐厅</span>${albums.length?'<span>'+albums.length+' 张照片</span>':''}`:''
 $('#entry').hidden=$('#album').hidden=$('#tablePanel').hidden=!rows.length
 const compact=$('#main').dataset.compact==='true'
 $('#viewMode').disabled=!rows.length&&!compact
 $('#showShares').hidden=!compact||!rows.length
 if(compact&&$('#showShares').getAttribute('aria-expanded')!=='true')$('#tablePanel').hidden=true
 if(!rows.length){twist();return}
 const hasTotal=rows.every(m=>Number.isSafeInteger(m.total))
 const showBills=rows.some(m=>Array.isArray(m.bills))
 const table=$('#sheet')
 $('#copyShares').hidden=!people.length
 $('#sheetTitle').textContent=people.length?'分摊明细':'聚餐明细'
 const billCount=rows.reduce((s,m)=>s+(m.bills?.length||0),0)
 setText('#sheetMeta',rows.length+' 顿'+(hasTotal?' · '+money(sum(rows,m=>m.total)):'')+(billCount?' · '+billCount+' 张凭证':''))
 const body=rows.map((m,i)=>`<tr data-idx="${i}">
  <td><button type="button" class="shop-btn truncate" title="${esc(m.shop)}">${esc(m.shop)}</button><small>${dateText(m.date).slice(mode==='all'?0:5)} · ${m.count} 人</small></td>
  ${hasTotal?'<td class="money" aria-label="'+money(m.total)+'">'+cash(m.total)+'</td>':''}
  ${showBills?billCell(m,m.bills?.length||0,'data-bill="1"'):''}
  ${people.map(n=>`<td class="share">${cents(m,n)==null?'<span class="miss">—</span>':'<span class="fee-input">'+cash(cents(m,n))+'</span>'}</td>`).join('')}
  <td class="edit">${m.images.length?'<button class="tiny" data-gallery="'+i+'" aria-label="查看这顿的照片">'+icon('picture')+' '+m.images.length+'</button>':'<span class="miss">—</span>'}</td></tr>`).join('')
 table.innerHTML=`<table aria-label="分摊总表"><thead><tr><th>饭店 / 日期</th>${hasTotal?'<th>总额</th>':''}${showBills?'<th class="billCell" scope="col">付款凭证</th>':''}${people.map(n=>'<th class="who">'+esc(n)+'</th>').join('')}<th>照片</th></tr></thead><tbody>${body}</tbody>${hasTotal?`<tfoot><tr><td>合计</td><td class="money">${cash(sum(rows,m=>m.total))}</td>${showBills?'<td class="billCell">'+billCount+' 张</td>':''}${people.map(n=>'<td class="who">'+cash(sum(rows,m=>cents(m,n)||0))+'</td>').join('')}<td></td></tr></tfoot>`:''}</table>`
 observeBills(row=>receiptSource(rows[+row.dataset.idx].bills[0]))
 $('#photosJump').hidden=$('#photoRail').hidden=!albums.length
 $('#photoCount').textContent='聚餐相册 · '+albums.length+' 张'
 $('#photoRail').replaceChildren()
 albums.forEach(({m,i,src},j)=>{
  const b=add($('#photoRail'),'button')
  b.style.backgroundImage='url("'+src+'")';b.title=m.shop+' · 第 '+(i+1)+' 张';b.setAttribute('aria-label',b.title)
  b.onclick=()=>openPhoto(j)
 })
 select(0,1)
}
function select(index,direction=1){
 focus=(index+rows.length)%rows.length
 const m=rows[focus];pic=m.images[m.cover]?m.cover:0
 $('#date').value=m.date;$('#shop').value=m.shop;$('#shop').title=m.shop
 $('#priceBlock').hidden=m.total==null
 $('#amount').value=m.total==null?'':cash(m.total)
 $('#selectedCount').textContent=m.count+' 人'
 $('#each').hidden=$('#ledgerButton').hidden=!named(m)
 $('#diners').innerHTML=people.map(n=>{
  const fee=cents(m,n)
  return `<div class="diner"><label><input type="checkbox" disabled ${fee!=null?'checked':''}><span>${esc(n)}</span></label>${fee==null?'<span class="miss">—</span>':'<span class="fee-input">¥'+cash(fee)+'</span>'}</div>`
 }).join('')
 $('#when').innerHTML=icon('calendar')+dateText(m.date)+'　周'+('日一二三四五六'[new Date(m.date+'T12:00:00Z').getUTCDay()])
 $('#pageNo').textContent=pad(rows.length-focus)+' / '+pad(rows.length)
 $('#pager').hidden=rows.length<2
 $('#storyContent').innerHTML=`<h3>${esc(m.shop)}</h3><div class="guests">${icon('people')}<span>${named(m)?m.shares.map(p=>esc(p[0])).join('、'):m.count+' 人'} </span></div>${m.story?'<p class="excerpt">'+esc(m.story)+'</p>':''}`
 drawBills(m)
 $('#editStory').hidden=!m.images.length
 $$('#sheet tbody tr').forEach((tr,i)=>tr.classList.toggle('picked',i===focus))
 motion($('#storyContent'),[{opacity:.2,transform:'translateX('+direction*18+'px)'},{opacity:1,transform:'none'}],370)
 cover(direction);twist(direction)
}
function cover(dir){
 const m=rows[focus],src=m.images[pic]
 const paper=$('#paperCover')
 if(src){const img=new Image();img.alt=m.shop+' · 聚餐照';img.src=src;paper.replaceChildren(img)}
 else paper.innerHTML=tableArt(plateFor(m))
 $('#zoomCover').hidden=!src
 $('#film').innerHTML=m.images.length<2?'':m.images.map((_,i)=>`<button data-snap="${i}" data-act="pickSnap" aria-label="查看第 ${i+1} 张照片" aria-pressed="${i===pic}"></button>`).join('')+'<small>'+(pic+1)+' / '+m.images.length+'</small>'
 $$('#photoRail button').forEach((b,i)=>b.classList.toggle('active',albums[i].m===m&&albums[i].i===pic))
 revealCover(dir)
}
const dialog=$('#photoViewer')
let billPosition=-1,billList=[]
function drawBills(m){
 billList=rows.flatMap(meal=>(meal.bills||[]).map((ref,i)=>({meal,ref,i})))
 const box=$('#billBox')
 box.hidden=!billList.length
 box.replaceChildren()
 if(!billList.length)return
 const head=add(box,'button')
 head.className='billHead'
 head.innerHTML=icon('receipt')+'<strong>付款凭证</strong><span>全部 '+billList.length+' 张 ›</span>'
 head.onclick=()=>openBill(0)
 const group=add(box,'div')
 group.className='billGroup'
 if(!m.bills?.length){group.textContent='这顿饭还没有凭证';return}
 for(const [i,ref] of m.bills.entries()){
  const b=add(group,'button')
  b.type='button';b.title=m.shop+' · 查看凭证 '+(i+1)
  b.setAttribute('aria-label',b.title)
  const image=add(b,'img');image.alt=''
  const label=add(b,'span')
  label.textContent='本顿凭证 '+(i+1)
  b.onclick=()=>openBill(billList.findIndex(r=>r.meal===m&&r.i===i))
  if(loadOriginal)receiptSource(ref).then(url=>{if(b.isConnected)image.src=url}).catch(()=>{image.hidden=true})
 }
}
async function openBill(index){
 const rec=billList[index]
 if(!rec||!loadOriginal)return
 const {meal,ref,i}=rec
 if(meal!==rows[focus])select(rows.indexOf(meal))
 billPosition=index
 const ticket=++viewerEpoch,link=$('#saveImage'),info=$('#photoNo'),large=$('#largePhoto')
 $('#dialogTitle').textContent='付款凭证 '+(index+1)+' / '+billList.length
 info.textContent=meal.date+' · '+meal.shop
 $('#before').disabled=index===0
 $('#after').disabled=index===billList.length-1
 link.hidden=true;link.removeAttribute('href')
 large.className='billLarge';large.textContent='正在加载凭证…'
 if(!dialog.open)dialog.showModal()
 try{
  const url=await receiptSource(ref)
  if(ticket!==viewerEpoch||!dialog.open)return
  const img=new Image()
  img.alt=meal.shop+' · 付款凭证 '+(i+1)
  img.title='点击放大或还原';img.src=url
  img.onclick=()=>{img.classList.toggle('billZoom');large.scrollTop=0}
  large.replaceChildren(img);large.scrollTop=0
  await img.decode()
  if(ticket!==viewerEpoch||!dialog.open)return
  link.href=url;link.download=meal.date+'-'+meal.shop+'-凭证'+(i+1)+'.'+ref.type.split('/')[1]
  link.textContent='保存凭证原图';link.hidden=false
 }catch{
  if(ticket!==viewerEpoch||!dialog.open)return
  large.textContent='暂时无法加载凭证。'
  const retry=add(large,'button');retry.textContent='重新加载';retry.onclick=()=>openBill(index)
 }
}

async function openPhoto(i){
 if(!albums.length)return
 const ticket=++viewerEpoch
 viewer=(i+albums.length)%albums.length
 const {m,src,i:idx}=albums[viewer]
 if(m!==rows[focus])select(rows.indexOf(m))
 if(pic!==idx){pic=idx;cover(1)}
 $('#dialogTitle').textContent='聚餐照 '+(idx+1)+' / '+m.images.length
 const info=$('#photoNo'),link=$('#saveImage'),ref=m.originals?.[idx]
 info.textContent=m.shop
 link.removeAttribute('href');link.hidden=true
 const img=new Image();img.alt=m.shop+' · 聚餐照';img.src=src
 $('#largePhoto').replaceChildren(img)
 $('#before').disabled=idx===0;$('#after').disabled=idx===m.images.length-1
 if(!dialog.open)dialog.showModal()
 motion(img,[{opacity:.3,transform:'scale(.97)'},{opacity:1,transform:'none'}],225)
 if(!ref||!loadOriginal)return
 info.textContent='正在打开原图…'
 try{
  const original=await loadOriginal(ref)
  if(ticket!==viewerEpoch||!dialog.open)return
  img.src=original
  await img.decode()
  if(ticket!==viewerEpoch||!dialog.open)return
  info.textContent=img.naturalWidth+' × '+img.naturalHeight
  link.href=original;link.download=m.date+'-'+m.shop+'-'+(idx+1)+'.'+ref.type.split('/')[1]
  link.textContent='保存原图';link.hidden=false
 }catch{
  if(ticket!==viewerEpoch||!dialog.open)return
  img.src=src;info.textContent='暂时只能看预览'
  link.hidden=false;link.textContent='重试原图';link.href='#'
 }
}
$('#saveImage').onclick=e=>{if(e.currentTarget.getAttribute('href')==='#'){e.preventDefault();openPhoto(viewer)}}
function photoStep(n){if(billPosition>=0)return openBill(billPosition+n);if(albums[viewer+n]?.m===albums[viewer]?.m)openPhoto(viewer+n)}
$('#before').onclick=()=>photoStep(-1)
$('#after').onclick=()=>photoStep(1)
$('#closePhoto').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
dialog.onclose=()=>{viewerEpoch++;billPosition=-1;$('#largePhoto').className='';$('#largePhoto').replaceChildren();$('#saveImage').removeAttribute('href')}
let swipe
$('#largePhoto').ontouchstart=e=>swipe=e.touches.length===1?e.touches[0].clientX:null
$('#largePhoto').ontouchend=e=>{
 if(swipe==null)return
 const dx=e.changedTouches[0].clientX-swipe
 if(Math.abs(dx)>45)photoStep(dx<0?1:-1)
 swipe=null
}
function turn(n){if(rows.length>1)select(focus+n,n)}
window.addEventListener('keydown',e=>{
 if(stream.hidden||!rows.length||recall.open||$('#mealOrbit')||e.defaultPrevented||!['ArrowRight','ArrowLeft'].includes(e.key)||e.altKey||e.ctrlKey)return
 const n=e.key==='ArrowRight'?1:-1
 if(dialog.open)photoStep(n);else turn(n)
})
$('#viewMode').onclick=()=>{
 const main=$('#main'),on=main.dataset.compact!=='true'
 main.dataset.compact=String(on)
 document.body.classList.toggle('together',on)
 $('#tablePanel').hidden=on||!rows.length;foldShares(false)
 $('#showShares').hidden=!on||!rows.length
 $('#showShares').setAttribute('aria-expanded','false')
 $('#showShares').textContent='显示分摊'
 $('#viewMode').disabled=!rows.length&&!on
 $('#viewMode').innerHTML=icon(on?'receipt':'play')+(on?'返回总表':'一起看')
 twist()
 revealCover(on?1:-1)
}
$('#showShares').onclick=()=>{
 const show=$('#tablePanel').hidden
 $('#tablePanel').hidden=!show;foldShares(show)
 $('#showShares').textContent=show?'收起分摊':'显示分摊'
 $('#showShares').setAttribute('aria-expanded',String(show))
 if(show)$('#tablePanel').scrollIntoView({block:'nearest',behavior:reduced.matches?'instant':'smooth'})
 twist(show?1:-1)
}
$('#ribbon').onclick=()=>twist()
$('#sharePage').onclick=()=>copy(location.hash?location.href:location.origin+'/')
$('#ledgerButton').onclick=()=>{
 const m=rows[focus]
 copy(m.date+' · '+m.shop+'\n'+m.shares.map(([n,v])=>n+' '+money(v)).join('\n'))
}
$('#copyShares').onclick=()=>copy(data.title+' · '+rows.length+' 顿\n'+people.map(n=>n+' '+money(sum(rows,m=>cents(m,n)||0))).join('\n'))
stream.onclick=e=>{
 const b=e.target.closest('button'),tr=e.target.closest('tr[data-idx]')
 if(tr){
  select(+tr.dataset.idx)
  if(b?.dataset.bill)return openBill(billList.findIndex(r=>r.meal===rows[focus]))
  if(b?.dataset.gallery!=null)openPhoto(albums.findIndex(a=>a.m===rows[focus]&&a.i===pic))
  else if(matchMedia('(max-width:820px)').matches)$('#album').scrollIntoView({block:'start',behavior:reduced.matches?'auto':'smooth'})
  return
 }
 if(!b)return
 switch(b.dataset.act){
  case 'period':mode=b.dataset.mode;offset=0;render();break
  case 'prev':offset--;render();break
  case 'next':offset++;render();break
  case 'hop':turn(1+Math.floor(Math.random()*(rows.length-1)));break
  case 'older':turn(1);break
  case 'newer':turn(-1);break
  case 'pickSnap':pic=+b.dataset.snap;cover(1);break
  case 'openSnap':case 'gallery':openPhoto(Math.max(0,albums.findIndex(a=>a.m===rows[focus]&&a.i===pic)));break
 }
}
async function unlock(id,code,direct,pass,refresh=false){
 let attempt=refresh?epoch:++epoch
 if(!refresh)teamSession=null
 const secret=id+'.'+code
 const msg=$('#msg'),button=$('#login form button')
 $('#loading').hidden=!direct
 button.disabled=true;button.textContent='正在打开…';msg.textContent=''
 try{
  const proof=hex(await digest('access.'+secret))
  const auth={'x-proof':proof}
  if(pass)auth['x-team']=pass
  const res=await fetch('/api/open/'+id,{method:'POST',headers:auth,cache:'no-store',credentials:'omit'})
  if(res.status===401){location.replace('/');return}
  if(res.status===403){if(attempt===epoch)msg.textContent=direct?'分享已停止或链接已失效，请向朋友索取新链接。':'口令不正确或分享已停止。';return}
  if(!res.ok)throw Error()
  const bytes=new Uint8Array(await res.arrayBuffer())
  const key=await crypto.subtle.importKey('raw',await digest('data.'+secret),'AES-GCM',false,['decrypt'])
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.subarray(12))
  if(attempt!==epoch)return
  const content=JSON.parse(new TextDecoder().decode(clear))
   const previous=refresh&&data?{mode,offset,first:data.meals[0].date,meal:focus>0?rows[focus]:null,expanded:!$('#sheetFold').inert}:null
  if(refresh){
   if($('#photoViewer').open||$('#mealOrbit')||recall.open)return
   reset();attempt=epoch
   form.hidden=false
  }
  const base=bytes.byteLength
  loadOriginal=async ref=>{
   if(originals.has(ref.sha))return originals.get(ref.sha)
   if(!['image/jpeg','image/png','image/webp'].includes(ref.type))throw Error()
   const result=await fetch('/api/open/'+id,{method:'POST',headers:{...auth,'x-photo':(base+ref.offset)+':'+ref.length},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(90000)})
   if(!result.ok)throw Error()
   const sealed=new Uint8Array(await result.arrayBuffer())
   if(sealed.length!==ref.length)throw Error()
   const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(0,12)},key,sealed.subarray(12))
   if(hex(await crypto.subtle.digest('SHA-256',raw))!==ref.sha||attempt!==epoch)throw Error()
   if(!originals.has(ref.sha))originals.set(ref.sha,URL.createObjectURL(new Blob([raw],{type:ref.type})))
   return originals.get(ref.sha)
  }
  form.reset();show(content,previous)
  // The diary stays in place. Full screen and playback are explicit actions.
  const version=res.headers.get('x-team-version')
  if(pass&&version)teamSession={id,code,version,auth,epoch:attempt}
 }catch{if(attempt===epoch)msg.textContent='日记暂时打不开，请检查网络并刷新重试。'}
 finally{
  if(attempt===epoch){
   button.disabled=false;button.textContent='打开日记';$('#loading').hidden=true
   if(direct&&stream.hidden)$('#hint').hidden=false
  }
 }
}
async function enterTeam(pin){
 const attempt=++epoch,button=$('#login form button')
 const msg=$('#msg')
 button.disabled=true;button.textContent='正在打开…';msg.textContent=''
 try{
  const proof=hex(await digest('fanda-team-v1:'+pin.trim()))
  const response=await fetch('/api/team',{method:'POST',headers:{'x-proof':proof},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)})
  if(attempt!==epoch)return
  if(response.status===429){msg.textContent='尝试次数过多，请在 10 分钟后重试。';return}
  if(response.status===403){msg.textContent='密码不正确，请重试。';$('#code').select();return}
  if(!response.ok)throw Error()
  const {work,code,pass}=await response.json()
  if(attempt!==epoch)return
  if(!/^[a-f0-9]{32}$/.test(work)||!/^([A-Z2-9]){20}$/.test(code))throw Error()
  await unlock(work,code,false,pass)
 }catch{if(attempt===epoch)msg.textContent='暂时无法打开，请稍后重试。'}
 finally{if(attempt===epoch){button.disabled=false;button.textContent='打开日记'}}
}
form.onsubmit=e=>{
 e.preventDefault()
 const parts=parse(location.hash)
 if(!location.hash)return enterTeam($('#code').value)
 if(parts)unlock(parts[1],$('#code').value.toUpperCase().replace(/[\s-]/g,''),false)
}
$('#visit').onclick=visit
$('#invite').onkeydown=e=>{if(e.key==='Enter')visit()}
let ownerPreview=false
const startHome=()=>openHome(pairedBrowser,paired=>{ownerPreview=paired;route()})
window.addEventListener('hashchange',startHome)
window.addEventListener('pagehide',reset)
window.addEventListener('pageshow',e=>{if(e.persisted)startHome()})
startHome()
}
const guestJS='('+guestRuntime.toString()+')('+pairedBrowser.toString()+','+openHome.toString()+')'
