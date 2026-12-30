import {mkdir,readFile,copyFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const path=name=>new URL('../'+name,import.meta.url)
const read=name=>readFile(path('worker/'+name),'utf8')
const [worker,html,js,graph]=await Promise.all(['index.js','editor.html','editor.js','graph.js'].map(read))
if(!js.replaceAll('\r\n','\n').includes(graph.trim().replaceAll('\r\n','\n')))throw Error('请先将图谱同步到本地账本和编辑页')
await mkdir(path('dist/server/'),{recursive:true})
await mkdir(path('dist/.openai/'),{recursive:true})
await copyFile(path('.openai/hosting.json'),path('dist/.openai/hosting.json'))
// Pin each document to its asset revision, retaining the legacy endpoints for open tabs.
const revision=createHash('sha256').update(worker).update(graph).update(html).update(js).digest('hex').slice(0,16)
const editorPath='/editor-'+revision+'.js',guestPath='/guest-'+revision+'.js'
const routes=worker
 .replace("path==='/editor.js'","path==='/editor.js'||path==='"+editorPath+"'")
 .replace("path==='/guest.js'","path==='/guest.js'||path==='"+guestPath+"'")
 .replace('src="/guest.js"','src="'+guestPath+'"')
const editorPage=html.replace('src="/editor.js"','src="'+editorPath+'"')
if(!routes.includes(guestPath)||!editorPage.includes(editorPath))throw Error('请核对网页脚本的版本路径')
await writeFile(path('dist/server/index.js'),routes+'\nconst graphJS='+JSON.stringify(graph)+';\nconst editorHTML='+JSON.stringify(editorPage)+';\nconst editorJS='+JSON.stringify(js)+';\n')
