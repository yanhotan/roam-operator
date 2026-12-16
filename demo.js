import {PrismaClient} from '@prisma/client'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {unlinkSync} from 'node:fs'
import {channels,products,price,fx,markup} from './catalog.js'
import {place,callback,cancel,credit,change} from './service.js'

// A fresh file per server. Only schema definitions cross the database boundary.
export function sandbox(live){
  const file=resolve('demo-'+randomUUID()+'.db')
  const db=new PrismaClient({datasourceUrl:'file:'+file})
  let ready
  async function init(){
    const schema=await live.$queryRaw`SELECT sql FROM sqlite_master
      WHERE type IN ('table','index') AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%'
      ORDER BY type DESC`
    for(const {sql} of schema) await db.$executeRawUnsafe(sql)
    await db.$transaction(seedDemo,{timeout:30000})
    return db
  }
  function cleanup(){
    try{unlinkSync(file)}catch(e){if(e.code!=='ENOENT')console.warn('Could not remove demo file',file)}
  }
  process.once('exit',cleanup)
  return {
    get(){return ready??=init()},
    async close(){await db.$disconnect();cleanup();process.off('exit',cleanup)}
  }
}

export async function seedDemo(tx){
  for(const model of ['delivery','refund','unit','line','sale','pricePush','offer','product'])
    await tx[model].deleteMany()
  const rows=products(true) // Anonymous sessions only see the bundled sample.
  await tx.product.createMany({data:rows})
  await tx.offer.createMany({data:rows.flatMap(({sku})=>channels.map(channel=>({channel,sku})))})
  const normal=p=>price(p.usd,fx,markup)
  for(const [i,channel] of ['SHOPEE','LAZADA','SHOPEE'].entries()){
    const p=rows[i+10]
    await change(tx,{channel,sku:p.sku,sen:normal(p)+50})
  }
  // Oldest first. Every example goes through the normal order and refund services.
  const scenarios=['issued','issued','used','unused','issued','issued',
    'failed','partial','issued','credit due','pending','mixed']
  for(const [i,scenario] of scenarios.entries()){
    const channel=channels[i%3],p=rows[20+i],q=rows[40+i]
    const items=[{sku:p.sku,quantity:scenario==='partial'?3:1}]
    if(scenario==='mixed') items.push({sku:q.sku,quantity:2})
    const gross=normal(p)*items[0].quantity+(items.length>1?2*normal(q):0)
    const id=await place(tx,{channel,external:'DEMO-'+(1021+i),items,
      settlement:Math.round(gross*[1,.91,.93][i%3])})
    await tx.sale.update({where:{id},data:{createdAt:new Date(Date.now()-(11-i)*14400000)}})
    const units=await tx.unit.findMany({where:{line:{saleId:id}},include:{line:true},orderBy:[{lineId:'asc'},{position:'asc'}]})
    for(const [j,unit] of units.entries()){
      if(scenario==='pending'||scenario==='mixed'&&j===2)continue
      const failed=scenario==='failed'||scenario==='mixed'&&j===1
      const unitId=unit.id
      await callback(tx,{code:failed?'5044':'0000',data:{eventType:1,orderInfo:{
        channelOrderNo:unitId,orderNo:'DEMO-'+unitId,qrCode:'LPA:1$demo.invalid$'+unitId}}})
      if(j||!['used','unused','partial','credit due','failed'].includes(scenario))continue
      const used=scenario==='used'
      await cancel(tx,{unitId,buyerSen:used?Math.floor(unit.line.price/2):unit.line.price,reason:used?'USED':'UNUSED'})
      if(scenario!=='credit due') await credit(tx,{unitId,creditUsd:failed?0:used?Math.floor(unit.line.cost/4):unit.line.cost})
    }
  }
  return {orders:scenarios.length}
}
