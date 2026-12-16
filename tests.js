import test from 'node:test'
import assert from 'node:assert/strict'
import {channels,products,group,listings,price} from './catalog.js'
import {summarize,signature,outcome} from './domain.js'
import {callback,cancel,credit} from './service.js'

const sample=products()
const dense=Array.from({length:120},(_,i)=>({
  sku:String(i),region:'HK+MO',kind:'DAILY_PACK',days:i%30+1,
  allowance:Math.floor(i/30)+1+'GB',usd:(i+1)*10
}))
for(const dataset of [sample,dense]) for(const channel of channels){
  test(channel+' covers every SKU once, '+dataset.length+' rows',()=>{
    const groups=listings(dataset,channel)
    assert.deepEqual(groups.flatMap(g=>g.cells.map(p=>p.sku)).sort(),dataset.map(p=>p.sku).sort())
    for(const g of groups){
      assert.ok(g.cells.length<=({SHOPEE:50,LAZADA:60,WEB:Infinity})[channel])
      if(channel==='SHOPEE') assert.ok(g.max<=7*g.min)
      assert.equal(new Set(g.cells.map(p=>p.region+p.kind)).size,1)
      if(!g.combined) assert.equal(g.cells.length,
        new Set(g.cells.map(p=>p.days)).size*new Set(g.cells.map(p=>p.allowance)).size)
    }
    assert.deepEqual(groups,listings([...dataset].reverse(),channel))
  })
}
test('inclusive 7x boundary and integer rounding',()=>{
  const pair=[{...dense[0],sen:100},{...dense[1],sen:700}]
  assert.equal(group(pair,'SHOPEE').length,1)
  pair[1].sen++
  assert.equal(group(pair,'SHOPEE').length,2)
  assert.equal(price(1,10000,15000),2)
  assert.equal(price(672,40000,15000),4032)
})
test('signature ignores empty fields and object ordering',()=>{
  assert.equal(signature({sign:'x',a:null,data:{b:1,c:2}},'s'),signature({data:{c:2,b:1}},'s'))
  assert.notEqual(signature({a:1},'s'),signature({a:2},'s'))
})
const success={code:'0000',data:{eventType:1,orderInfo:{channelOrderNo:'u',orderNo:'p',qrCode:'LPA:test'}}}
test('failure cannot deliver',()=>{
  assert.equal(outcome({...success,code:'5044'}).lpa,null)
  assert.throws(()=>outcome({code:'0000',data:{eventType:1}}))
})
test('partial refund, issued costs and manual credit',()=>{
  const issued={state:'ISSUED'}
  const r={buyerSen:500,creditUsd:25}
  const sale={settlement:1800,fx:40000,lines:[{cost:100,units:[issued,issued,{...issued,refund:r}]}]}
  assert.equal(summarize(sale).profit,200)
  r.creditUsd=0
  assert.equal(summarize(sale).profit,100)
})
for(const early of [true,false]) test('replays and suppression, refund first='+early,async()=>{
  const u={state:'PENDING',line:{cost:100,price:600}}
  let deliveries=0,visible=false
  const tx={
    unit:{findUnique:async()=>u,findUniqueOrThrow:async()=>u,
      update:async({data})=>Object.assign(u,data),
      updateMany:async({where,data})=>{
        if(u.state!==where.state) return {count:0}
        Object.assign(u,data)
        return {count:1}
      }},
    delivery:{create:async()=>{deliveries++; visible=true},deleteMany:async()=>{visible=false}},
    refund:{create:async({data})=>u.refund={...data,creditUsd:null},
      update:async({data})=>Object.assign(u.refund,data)}
  }
  const refund=()=>cancel(tx,{unitId:'u',reason:'UNUSED',buyerSen:600})
  if(early) await refund()
  await callback(tx,success)
  await callback(tx,success)
  await refund()
  await callback(tx,success)
  assert.equal(deliveries,early?0:1)
  assert.equal(visible,false)
  assert.equal(u.lpa,null)
  await credit(tx,{unitId:'u',creditUsd:0})
  await assert.rejects(credit(tx,{unitId:'u',creditUsd:10}))
})
