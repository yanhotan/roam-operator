// Browser-only presentation sandbox. No operator data, credentials or external writes.
import {group,price,scenarios,summarize} from './calculations.js'

export function createPreview(rows){
  const fx=40000,markup=15000,channels=['WEB','SHOPEE','LAZADA']
  const normal=p=>price(p.usd,fx,markup)
  const overrides=new Map(),sales=[],pushes=[]
  const listing=(p,c)=>{
    const override=overrides.get(c+':'+p.sku)
    return {...p,override,sen:override??normal(p)}
  }
  function place({channel,items,external,settlement}){
    if(!external)throw Error('Enter an order reference.')
    const existing=sales.find(s=>s.channel===channel&&s.external===external)
    const fingerprint=JSON.stringify([items,settlement])
    if(existing){
      if(existing.fingerprint!==fingerprint)throw Error('Conflicting order replay')
      return existing.id
    }
    const lines=items.map(({sku,quantity})=>{
      const product=rows.find(p=>p.sku===sku)
      return {offer:{product},quantity,cost:product.usd,price:listing(product,channel).sen,
        units:Array.from({length:quantity},(_,position)=>({id:crypto.randomUUID(),position,state:'PENDING'}))}
    })
    const id=sales.length+1
    const gross=lines.reduce((a,l)=>a+l.price*l.quantity,0)
    sales.unshift({id,channel,external,fingerprint,fx,lines,settlement:settlement??gross,createdAt:new Date().toISOString()})
    return id
  }
  function change({channel,sku,sen}){
    overrides.set(channel+':'+sku,sen)
    if(channel==='WEB')return
    const p=listing(rows.find(r=>r.sku===sku),channel)
    const id=pushes.length+1
    pushes.unshift({id,offer:{channel,sku},sen:p.sen,createdAt:new Date().toISOString(),
      payload:JSON.stringify({channel,sku,priceMYR:p.sen/100,simulated:true})})
  }
  function reset(){
    sales.length=pushes.length=0
    overrides.clear()
    ;['SHOPEE','LAZADA','SHOPEE'].forEach((channel,i)=>{
      const p=rows[10+i]
      change({channel,sku:p.sku,sen:normal(p)+50})
    })
    scenarios.forEach((scenario,i)=>{
      const channel=channels[i%3],p=rows[20+i],q=rows[40+i]
      const items=[{sku:p.sku,quantity:scenario==='partial'?3:1}]
      if(scenario==='mixed') items.push({sku:q.sku,quantity:2})
      const gross=normal(p)*items[0].quantity+(items.length>1?2*normal(q):0)
      place({channel,external:'DEMO-'+(1021+i),items,settlement:Math.round(gross*[1,.91,.93][i%3])})
      sales[0].createdAt=new Date(Date.now()-(11-i)*14400000).toISOString()
      sales[0].lines.flatMap(l=>l.units).forEach((u,j)=>{
        if(scenario==='pending'||scenario==='mixed'&&j===2)return
        const failed=scenario==='failed'||scenario==='mixed'&&j===1
        u.state=failed?'FAILED':'ISSUED'
        if(j||!['used','unused','partial','credit due','failed'].includes(scenario))return
        const used=scenario==='used'
        u.refund={buyerSen:used?Math.floor(normal(p)/2):normal(p),reason:used?'USED':'UNUSED',
          creditUsd:scenario==='credit due'?null:failed?0:used?Math.floor(p.usd/4):p.usd}
      })
    })
  }
  reset()
  return function request(path,body={}){
    const {pathname,searchParams}=new URL(path,'https://example.invalid')
    if(pathname==='/reset')return reset()
    if(pathname==='/orders')return place(body)
    if(pathname==='/admin/price')return change(body)
    if(pathname==='/dashboard'){
      const orders=sales.map(summarize)
      const byChannel=Object.fromEntries(channels.map(c=>[c,orders.filter(o=>o.channel===c).reduce((a,o)=>a+o.profit,0)]))
      return structuredClone({sales,orders,byChannel,fx,markup,demo:true,products:rows.length,pushes:pushes.slice(0,50)})
    }
    if(pathname==='/listings'){
      const c=searchParams.get('channel')
      return group(rows.map(p=>listing(p,c)),c)
    }
    const unitId=body.unitId||searchParams.get('id')
    const line=sales.flatMap(s=>s.lines).find(l=>l.units.some(u=>u.id===unitId))
    const unit=line?.units.find(u=>u.id===unitId)
    if(!unit)throw Error('Unknown eSIM')
    if(pathname==='/simulate'){
      if(unit.state==='PENDING')unit.state=body.success?'ISSUED':'FAILED'
      return
    }
    if(pathname==='/delivery'&&unit.state==='ISSUED'&&!unit.refund)
      return {unit:{lpa:'LPA:1$demo.invalid$'+unit.id}}
    if(pathname==='/refunds'&&!unit.refund&&body.buyerSen>=0&&body.buyerSen<=line.price){
      unit.refund={buyerSen:body.buyerSen,reason:body.reason,creditUsd:null}
      return
    }
    if(pathname==='/admin/credit'&&unit.refund?.creditUsd===null&&unit.state!=='PENDING'&&
        body.creditUsd>=0&&body.creditUsd<=(unit.state==='ISSUED'?line.cost:0)){
      unit.refund.creditUsd=body.creditUsd
      return
    }
    throw Error('This action is unavailable for this eSIM.')
  }
}
