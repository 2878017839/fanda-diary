import {mkdir,readFile,copyFile,writeFile} from 'node:fs/promises'
const path=name=>new URL('../'+name,import.meta.url)
const read=name=>readFile(path('worker/'+name),'utf8')
const [worker,html,js,graph]=await Promise.all(['index.js','editor.html','editor.js','graph.js'].map(read))
if(!js.replaceAll('\r\n','\n').includes(graph.trim().replaceAll('\r\n','\n')))throw Error('请先将图谱同步到本地账本和编辑页')
await mkdir(path('dist/server/'),{recursive:true})
await mkdir(path('dist/.openai/'),{recursive:true})
await copyFile(path('.openai/hosting.json'),path('dist/.openai/hosting.json'))
await writeFile(path('dist/server/index.js'),worker+'\nconst graphJS='+JSON.stringify(graph)+';\nconst editorHTML='+JSON.stringify(html)+';\nconst editorJS='+JSON.stringify(js)+';\n')
