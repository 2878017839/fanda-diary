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
// The read-only diary shares the editor's visual components, never its storage or write handlers.
function section(source,start,end){
 source=source.replaceAll('\r\n','\n')
 const a=source.indexOf(start),b=source.indexOf(end,a+start.length)
 if(a<0||b<0)throw Error('未找到日记组件 '+start)
 return source.slice(a,b)
}
const sharedStyle=section(html,'#journey{display:flex','#journals{order:4')+
 section(html,'#recall{width:min(970px','</style>')+
 section(html,'/* Live diary map */','</style>')
const sharedOrbit=section(html,'<div id="orbStage"','</div>\n  </div>\n  <section class="album')+'</div>'
const issueMarkup=section(html,'<dialog id="recall"','</dialog>')+'</dialog>'
const sharedIssue=section(js,'function issueStats(list){','const recall=')+
 section(js,'async function drawIssue(){',"$('#issueButton').onclick=")
const guestSource=worker
 .replace('/* shared receipt column */',()=>section(js,'function billCell(m,count,attrs)','function visibleReceipts(m)'))
 .replace('/* shared diary styles */',()=>sharedStyle)
 .replace('<!-- shared diary graph -->',()=>sharedOrbit)
 .replace('<!-- shared monthly poster -->',()=>issueMarkup.replace(/<div class="desk">.*?<\/div>/,''))
 .replace('/* shared poster renderer */',()=>sharedIssue)
 .replace('/* shared graph controls */',()=>section(js,'function onGroup(on,count,shared,rotating){','mapView=orbitGraph({meals,scope:orbitLabel()'))
const routes=guestSource
 .replace("path==='/editor.js'","path==='/editor.js'||path==='"+editorPath+"'")
 .replace("path==='/guest.js'","path==='/guest.js'||path==='"+guestPath+"'")
 .replace('src="/guest.js"','src="'+guestPath+'"')
const editorPage=html.replace('src="/editor.js"','src="'+editorPath+'"')
if(!routes.includes(guestPath)||!editorPage.includes(editorPath))throw Error('请核对网页脚本的版本路径')
await writeFile(path('dist/server/index.js'),routes+'\nconst graphJS='+JSON.stringify(graph)+';\nconst editorHTML='+JSON.stringify(editorPage)+';\nconst editorJS='+JSON.stringify(js)+';\n')
