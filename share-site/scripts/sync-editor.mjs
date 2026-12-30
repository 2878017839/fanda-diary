// Refresh the two static editor resources after editing the standalone desktop app.
import {readFile,writeFile} from 'node:fs/promises'
const file=path=>new URL(path,import.meta.url)
const read=path=>readFile(file(path),'utf8')
const source='../../交付/饭搭账本.html'
const original=await read(source)
const graph=(await read('../worker/graph.js')).trim()
const page=original.replace(/(\/\/ FANDA_GRAPH_BEGIN\r?\n)[\s\S]*?(\/\/ FANDA_GRAPH_END)/,(_,start,end)=>start+graph+'\n'+end)
if(!page.includes(graph))throw Error('未找到饭搭图谱的嵌入位置')
if(page!==original)await writeFile(file(source),page)
const desktop=page.replace(/<meta name="fanda-personal" content="[a-f0-9]{32}">\r?\n/,'').replaceAll('\r\n','\n')
if(desktop.includes('<meta name="fanda-personal"'))throw Error('禁止发布个人配置')
const parts=desktop.split(/<script>|<\/script>/)
if(parts.length!==3)throw Error('请检查账本脚本结构')
const [before,script,after]=parts
const check=script.match(/digest\('verify\.'[^\n]+?!=='([a-f0-9]{64})'/)?.[1]
if(!check||!script.includes('async function start(){')||!script.includes("book=check((await read('books','main'))??fresh())"))throw Error('请检查原账本的启动与分享逻辑')
const adapter=(await read('web-book.js')).replace('WORK_LINK_CHECK',JSON.stringify(check))
const bar='',css=''
const html=before.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'').replace('<title>饭搭日记 · 饭搭账本</title>','<title>饭搭日记 · 在线记账</title>').replace('</head>',css+'</head>').replace('<div id="banner"',bar+'<div id="banner"')+'<script src="/editor.js"></script>'+after
const web=script.replace(/const endpoint='[^']+' \/\/ FANDA_SHARE_ORIGIN/,'const endpoint=location.origin').replace('async function start(){\n db=await openDB()',line=>adapter+'\n'+line).replace(' await personal.prepare()',line=>line+`
 if(!personal.paired()){
  const linking=location.hash==='#connect'&&window.opener
  const localCopy=new URLSearchParams(location.search).has('local')&&!!(await read('books','personal-device-v1'))
  if(!linking&&!localCopy){
   location.replace('/?view=team'+(location.hash==='#connect'?'':location.hash))
   return
  }
 }`).replace("book=check((await read('books','main'))??fresh())",line=>line+`
 if(!personal.paired()&&location.hash!=='#connect')try{await openWebBook()}catch(e){banner('未能载入分享副本，请刷新重试。')}`)
if(!web.includes('const endpoint=location.origin')||!html.includes('id="cloudBar"')||/#[a-f0-9]{32}-[A-Z2-9]{20}/.test(html+web))throw Error('在线版资源检查失败')
await writeFile(file('../worker/editor.html'),html)
await writeFile(file('../worker/editor.js'),web)
