import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
import {unlinkSync} from 'node:fs'
const path=resolve('test-'+randomUUID()+'.db')
const origin='https://test.example.org'
Object.assign(process.env,{HOSTED_API:'1',DATABASE_URL:'file:'+path,PORT:'0',
  API_TOKEN:randomUUID(),PROVIDER_SECRET:randomUUID(),FRONTEND_ORIGIN:origin})
delete process.env.TEST_DB
await import('./hosted-schema.js')
await import('./seed.js')
await import('./hosted-schema.js?restart')
const {server,disconnect}=await import('./server.js')
try{
  if(!server.listening)await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  assert.equal((await fetch(url+'/health')).status,200)
  assert.equal((await fetch(url+'/demo/dashboard')).status,404)
  assert.equal((await fetch(url+'/dashboard')).status,401)
  const preflight=await fetch(url+'/dashboard',{method:'OPTIONS',headers:{origin}})
  assert.equal(preflight.status,204)
  assert.equal(preflight.headers.get('access-control-allow-origin'),origin)
  assert.equal((await fetch(url+'/dashboard',{headers:{origin:'https://other.example.org'}})).status,403)
  const headers={origin,Authorization:'Bearer '+process.env.API_TOKEN}
  const paths=['/dashboard','/listings?channel=WEB','/listings?channel=SHOPEE','/listings?channel=LAZADA']
  const responses=await Promise.all(paths.map(p=>fetch(url+p,{headers})))
  assert.deepEqual(responses.map(r=>r.status),[200,200,200,200])
  const dashboard=await (await fetch(url+'/dashboard',{headers})).json()
  assert.ok(dashboard.products>0)
  assert.equal(dashboard.demo,false)
  console.log('Hosted schema, restart, health, origin checks and Live authentication passed')
}finally{
  await new Promise(done=>server.close(done))
  await disconnect()
  unlinkSync(path)
}
