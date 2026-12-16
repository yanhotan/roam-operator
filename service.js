import {createHash} from 'node:crypto'
import {price,fx,markup,channels,listings} from './catalog.js'
import {check,amount,outcome,summarize} from './domain.js'

const include={lines:{include:{units:{include:{refund:true}}}}}
export async function place(tx,{channel,external,items,settlement}){
  check(channels.includes(channel)&&typeof external==='string'&&external.trim())
  check(Array.isArray(items)&&items.length>0&&items.length<=50)
  const fingerprint=createHash('sha256').update(JSON.stringify([items,settlement])).digest('hex')
  const where={channel_external:{channel,external}}
  const old=await tx.sale.findUnique({where})
  if(old){
    check(old.fingerprint===fingerprint,'Conflicting order replay')
    return old.id
  }
  let gross=0
  const lines=[]
  for(const {sku,quantity} of items){
    check(typeof sku==='string'&&amount(quantity,50)>0)
    const offer=await tx.offer.findUniqueOrThrow({
      where:{channel_sku:{channel,sku}},include:{product:true}})
    const cost=offer.product.usd
    const sen=offer.override??price(cost,fx,markup)
    gross+=quantity*sen
    lines.push({offer:{connect:{id:offer.id}},cost,price:sen,quantity,
      units:{create:Array.from({length:quantity},(_,position)=>({position}))}})
  }
  if(channel!=='WEB') amount(settlement)
  const sale=await tx.sale.create({data:{channel,external,fx,fingerprint,
    settlement:amount(settlement??gross),lines:{create:lines}}})
  return sale.id
}

// Each committed unit doubles as a durable mock provider request.
export async function requests(tx){
  const rows=await tx.unit.findMany({where:{state:'PENDING'},include:{line:{include:{offer:true}}}})
  return rows.map(u=>({productCode:u.line.offer.sku,channelOrderNo:u.id,idempotencyKey:u.id}))
}
export async function callback(tx,body){
  const {id,...values}=outcome(body)
  const unit=await tx.unit.findUnique({where:{id},include:{refund:true}})
  if(!unit){ console.warn('Unmatched callback',id); return {code:'0000',msg:'success'} }
  if(unit.refund) values.lpa=null
  const changed=await tx.unit.updateMany({where:{id,state:'PENDING'},data:values})
  if(changed.count && values.lpa) await tx.delivery.create({data:{unitId:id}})
  return {code:'0000',msg:'success'}
}
export async function cancel(tx,{unitId,buyerSen,reason}){
  check(['UNUSED','USED'].includes(reason))
  const u=await tx.unit.findUniqueOrThrow({where:{id:unitId},include:{line:true,refund:true}})
  amount(buyerSen,u.line.price)
  if(u.refund){
    check(u.refund.buyerSen===buyerSen&&u.refund.reason===reason,'Conflicting refund')
    return u.refund
  }
  await tx.unit.update({where:{id:unitId},data:{lpa:null}})
  await tx.delivery.deleteMany({where:{unitId}})
  return tx.refund.create({data:{unitId,buyerSen,reason}})
}
export async function credit(tx,{unitId,creditUsd}){
  const u=await tx.unit.findUniqueOrThrow({where:{id:unitId},include:{line:true,refund:true}})
  check(u.refund && u.state!=='PENDING')
  amount(creditUsd,u.state==='ISSUED'?u.line.cost:0)
  check(u.refund.creditUsd===null||u.refund.creditUsd===creditUsd)
  return tx.refund.update({where:{unitId},data:{creditUsd}})
}
export async function change(tx,{channel,sku,sen}){
  check(channels.includes(channel)&&typeof sku==='string')
  if(sen!==null) check(amount(sen)>0)
  const offer=await tx.offer.update({where:{channel_sku:{channel,sku}},data:{override:sen},include:{product:true}})
  const value=sen??price(offer.product.usd,fx,markup)
  if(channel!=='WEB'){
    const payload=channel==='SHOPEE'
      ? {path:'/api/v2/product/update_price',item_id:offer.id,price_list:[{model_id:offer.id,original_price:value/100}]}
      : {path:'/product/price_quantity/update',SellerSku:sku,Price:(value/100).toFixed(2)}
    await tx.pricePush.create({data:{offerId:offer.id,sen:value,payload:JSON.stringify(payload)}})
  }
  return {channel,sku,sen:value}
}
export async function catalog(tx,channel){
  check(channels.includes(channel))
  const offers=await tx.offer.findMany({where:{channel},include:{product:true}})
  return listings(offers.map(o=>({...o.product,override:o.override})),channel)
}
export async function report(tx){
  const orders=(await tx.sale.findMany({include,orderBy:[{createdAt:'asc'},{id:'asc'}]})).map(summarize)
  const byChannel=Object.fromEntries(channels.map(c=>[c,orders.filter(o=>o.channel===c).reduce((s,o)=>s+o.profit,0)]))
  return {orders,byChannel}
}
