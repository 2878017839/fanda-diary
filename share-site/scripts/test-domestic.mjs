import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
const work='0'.repeat(32)
const env={TEAM_LOGIN:JSON.stringify({box:JSON.stringify({work})})}
const viewer='https://workbuddy-space-static.codebuddy.work'
const request=(path,origin=viewer,method='OPTIONS')=>worker.fetch(new Request('https://example.test/api/'+path,{method,headers:{origin}}),env)
for(const path of ['team','open/'+work]){
 for(const origin of [viewer,'null']){
  const res=await request(path,origin)
  assert.equal(res.status,204)
  assert.equal(res.headers.get('access-control-allow-origin'),origin)
  assert.doesNotMatch(res.headers.get('access-control-allow-headers'),/sync|publish|base/)
  assert.equal(res.headers.get('access-control-expose-headers'),'x-team-version')
 }
 assert(!(await request(path,'https://example.org')).headers.has('access-control-allow-origin'))
}
for(const path of ['open/'+'a'.repeat(32),'personal/team','personal/index','personal/login','publish/'+work,'stop/'+work]){
 assert(!(await request(path)).headers.has('access-control-allow-origin'))
}
assert.equal((await request('personal/index',viewer,'POST')).status,403)
assert.equal((await request('personal/team',viewer,'POST')).status,403)
assert.equal((await request('open/'+work,viewer,'POST')).status,401)
console.log('PASS domestic guest allowed for team reads only, denied owner writes')
