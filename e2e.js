import {topics} from './web/guide.js'
import {readFileSync} from 'node:fs'
// Run after setup. Copy only the schema to an isolated SQLite file.
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {unlinkSync} from 'node:fs'
import assert from 'node:assert/strict'
import {signature} from './domain.js'

const file=resolve('test-'+randomUUID()+'.db')
const source=new DatabaseSync(process.env.SCHEMA_DB||'island.db',{readOnly:true})
const dest=new DatabaseSync(file)
try {
  for(const {sql} of source.prepare("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type DESC").all()) dest.exec(sql)
} finally {source.close();dest.close()}
// This suite exercises the local dashboard even in an API-only environment.
delete process.env.HOSTED_API
delete process.env.FRONTEND_ORIGIN
process.env.TEST_DB='file:'+file
process.env.API_TOKEN=randomUUID()
process.env.PROVIDER_SECRET=randomUUID()
process.env.PORT='0'
process.argv.push('--demo')
let app
try {
  await import('./seed.js')
  app=await import('./server.js')
  if(!app.server.listening) await once(app.server,'listening')
  const url='http://127.0.0.1:'+app.server.address().port
  async function api(path,body,status=200,token=process.env.API_TOKEN){
    const response=await fetch(url+path,{method:body?'POST':'GET',
      headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined})
    const json=await response.json()
    assert.equal(response.status,status,path+' '+response.status+' '+(json.error||''))
    return json
  }
  for(const path of ['/','/workspace.html','/app.js','/style.css','/guide.js']){
    const r=await fetch(url+path)
    assert.equal(r.status,200)
    const content=await r.text()
    assert.ok(content.length>500)
    if(path==='/')assert.match(content,/href="\/workspace\.html"/)
    if(path==='/workspace.html')assert.match(content,/src="\/app\.js"/)
  }
  const readme=readFileSync('README.md','utf8')
  for(const {id} of topics){
    const path='/flow/'+id+'.svg'
    assert.ok(readme.includes('](web'+path+')'))
    const response=await fetch(url+path)
    assert.equal(response.status,200)
    assert.match(response.headers.get('Content-Type'),/^image\/svg\+xml/)
    assert.match(await response.text(),/^<svg /)
  }
  assert.equal((await fetch(url+'/flow/unknown.svg')).status,404)
  console.log(topics.length,'README diagrams and dashboard assets verified')
  await api('/dashboard',null,401,'wrong')
  await api('/provider',{sign:'invalid'},403)
  await api('/reset',{},404)
  await api('/demo/provider',{},404)
  for(const path of ['/dashboard','/requests','/listings?channel=WEB','/report','/pushes','/delivery?id=x','/deliveries'])
    await api(path,null,401,null)
  for(const path of ['/orders','/admin/credit','/admin/price','/refunds'])
    await api(path,{},401,null)
  await api('/demo/dashboard',null,200,null)
  await api('/demo/reset',{},200,null)
  console.log('Anonymous demo and Live access controls passed')
  const demo=await api('/demo/dashboard')
  assert.equal(demo.demo,true)
  assert.equal(demo.products,160)
  assert.equal(demo.sales.length,12)
  assert.equal(demo.pushes.length,3)
  const channels=['WEB','SHOPEE','LAZADA']
  const [summary,...groups]=await Promise.all([api('/dashboard'),...channels.map(c=>api('/listings?channel='+c))])
  assert.equal(summary.sales.length,0)
  for(const [index,channel] of channels.entries()){
    const all=groups[index].flatMap(g=>g.cells)
    assert.equal(all.length,summary.products)
    const [a,b]=all
    const sku=a.sku
    await api('/admin/price',{channel,sku,sen:725})
    const updated=await api('/listings?channel='+channel)
    assert.equal(updated.flatMap(g=>g.cells).find(p=>p.sku===sku).sen,725)
    if(channel!=='WEB') assert.equal((await api('/dashboard')).pushes[0].sen,725)
    const body={channel,external:'test-'+channel,items:[{sku,quantity:2},{sku:b.sku,quantity:1}],
      ...(channel==='WEB'?{}:{settlement:1500})}
    const id=await api('/orders',body)
    assert.equal(await api('/orders',body),id)
    await api('/orders',{...body,items:[body.items[0]]},400)
    const sale=(await api('/dashboard')).sales.find(s=>s.id===id)
    const [first,second]=sale.lines.find(l=>l.quantity===2).units
    const third=sale.lines.find(l=>l.quantity===1).units[0]
    assert.equal((await api('/requests')).length,3)
    const event={code:'0000',data:{eventType:1,orderInfo:{
      channelOrderNo:first.id,orderNo:randomUUID(),qrCode:'LPA:test'}}}
    event.sign=signature(event,process.env.PROVIDER_SECRET)
    await api('/provider',event)
    await api('/provider',event)
    assert.equal((await api('/delivery?id='+first.id)).unit.lpa,'LPA:test')
    await api('/simulate',{unitId:second.id,success:true},404)
    await api('/demo/simulate',{unitId:second.id,success:true},404)
    for(const [u,code] of [[second,'0000'],[third,'5044']]){
      const result={code,data:{eventType:1,orderInfo:{
        channelOrderNo:u.id,orderNo:randomUUID(),qrCode:'LPA:other'}}}
      result.sign=signature(result,process.env.PROVIDER_SECRET)
      await api('/provider',result)
    }
    assert.equal((await api('/requests')).length,0)
    const refund={unitId:first.id,buyerSen:500,reason:'USED'}
    await api('/refunds',refund)
    await api('/refunds',refund)
    await api('/provider',event)
    await api('/delivery?id='+first.id,null,404)
    assert.ok((await api('/delivery?id='+second.id)).unit.lpa)
    await api('/admin/credit',{unitId:first.id,creditUsd:1})
    const dashboard=await api('/dashboard')
    assert.ok(!JSON.stringify(dashboard).includes('LPA:'))
    const report=dashboard.orders.find(o=>o.channel===channel)
    assert.equal(report.refund,500)
    assert.equal(report.provisional,false)
    assert.equal(report.profit,report.settlement-report.cost-500+report.credit)
    await api('/admin/price',{channel,sku,sen:null})
    console.log(channel,'HTTP lifecycle passed')
  }
  await (await import('./frontend-smoke.js')).exercise(url,process.env.API_TOKEN)
  const beforeReset=await api('/dashboard')
  assert.equal(beforeReset.sales.length,3)
  assert.equal((await api('/demo/dashboard')).sales.length,15)
  await api('/demo/reset',{})
  assert.equal((await api('/demo/dashboard')).sales.length,12)
  assert.deepEqual(await api('/dashboard'),beforeReset)
  console.log('Live isolation and demo reset passed')
  if(process.argv.includes('--browser')) await (await import('./browser-smoke.js')).browserSmoke(url,process.env.API_TOKEN)
} finally {
  if(app){
    await new Promise(resolve=>app.server.close(resolve))
    await app.disconnect()
  }
  unlinkSync(file)
}
