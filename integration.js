import {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import * as s from './service.js'
const db=new PrismaClient(process.env.TEST_DB ? {datasourceUrl:process.env.TEST_DB} : {})
const rollback=new Error('Test complete')
try{
  await db.$transaction(async tx=>{
    const [a,b]=await tx.product.findMany({take:2})
    for(const channel of ['WEB','LAZADA','SHOPEE']){
      const input={channel,external:randomUUID(),settlement:3000,
        items:[{sku:a.sku,quantity:2},{sku:b.sku,quantity:1}]}
      const id=await s.place(tx,input)
      assert.equal(await s.place(tx,input),id)
      const units=await tx.unit.findMany({where:{line:{saleId:id}}})
      assert.equal(units.length,3)
      for(const u of units){
        const body={code:'0000',data:{eventType:1,orderInfo:{
          channelOrderNo:u.id,orderNo:randomUUID(),qrCode:'LPA:demo'}}}
        await s.callback(tx,body)
        await s.callback(tx,body)
      }
      const unitId=units[0].id
      await s.cancel(tx,{unitId,buyerSen:1,reason:'USED'})
      await s.credit(tx,{unitId,creditUsd:0})
      assert.equal(await tx.delivery.count({where:{unit:{line:{saleId:id}}}}),2)
      await s.change(tx,{channel,sku:a.sku,sen:500})
      assert.equal((await s.report(tx)).orders.find(o=>o.external===input.external).refund,1)
    }
    throw rollback
  },{timeout:30000})
} catch(e){
  if(e!==rollback) throw e
  console.log('All channels passed. Test changes rolled back.')
} finally {await db.$disconnect()}
