import fs from 'node:fs'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'

export const channels = ['WEB', 'SHOPEE', 'LAZADA']
export function products(sampleOnly=false) {
  const file = sampleOnly ? undefined : [process.env.CATALOG, 'provider-products.json', 'plan/provider-products.json',
    path.join(os.homedir(),'Downloads','provider-products.json')].find(f => f && fs.existsSync(f))
  const raw = JSON.parse(fs.readFileSync(file || 'sample.json','utf8').replace(/^\uFEFF/,''))
  const rows = file ? raw.data.list : raw
  if (file) assert.equal(rows.length,570)
  else if(!sampleOnly) console.warn('Sample catalogue only. Supply provider-products.json for all 570.')
  assert.equal(new Set(rows.map(p=>p.productCode)).size, rows.length)
  return rows.map(p=>({
    sku:p.productCode, region:[...p.countryCodeList].sort().join('+'), kind:p.productType,
    allowance:p.productType==='DATA_PACK' ? p.dataTotal+p.dataUnit : p.highSpeed || 'Unlimited',
    days:p.usagePeriod, usd:Math.round(p.netPrice*100)
  }))
}
export function price(usd,fx,markup) {
  return Number((BigInt(usd)*BigInt(fx)*BigInt(markup)+50000000n)/100000000n)
}

// Each leaf is a complete Cartesian grid. Search all horizontal and vertical
// cuts, minimizing listing count, then the sum of squared sizes for balance.
export function group(rows,channel) {
  const cap = {WEB:Infinity,SHOPEE:50,LAZADA:60}[channel]
  const result=[]
  const buckets=Map.groupBy(rows,p=>[p.region,p.kind].join(':'))
  for(const key of [...buckets.keys()].sort()){
    const items=buckets.get(key)
    const labels=[...new Set(items.map(p=>p.allowance))].sort((a,b)=>
      (parseFloat(a)||Infinity)-(parseFloat(b)||Infinity)||a.localeCompare(b))
    const days=[...new Set(items.map(p=>p.days))].sort((a,b)=>a-b)
    const grid=new Map(items.map(p=>[p.allowance+':'+p.days,p]))
    assert.equal(grid.size,items.length,'Duplicate tier combination in '+key)
    if(grid.size < labels.length*days.length){
      // Sparse catalogue: use a single combined tier to avoid phantom SKUs.
      let current
      for(const p of items.sort((a,b)=>a.sen-b.sen||a.sku.localeCompare(b.sku))){
        if(!current || current.cells.length===cap || channel==='SHOPEE' && p.sen>7*current.min){
          current={key,channel,min:p.sen,max:p.sen,cells:[],combined:true}
          result.push(current)
        }
        current.cells.push(p)
        current.max=p.sen
      }
      continue
    }
    const memo=new Map()
    function split(x,X,y,Y){
      const id=[x,X,y,Y].join(',')
      if(memo.has(id)) return memo.get(id)
      const cells=[]
      for(let i=x;i<X;i++) for(let j=y;j<Y;j++){
        const p=grid.get(labels[i]+':'+days[j])
        if(p) cells.push(p)
      }
      const prices=cells.map(p=>p.sen)
      const min=Math.min(...prices), max=Math.max(...prices)
      let best
      if(!cells.length) best={groups:[],score:0}
      else if(cells.length===(X-x)*(Y-y) && cells.length<=cap &&
          (channel!=='SHOPEE'||max<=7*min)){
        best={groups:[{key,channel,min,max,cells}],score:cells.length**2}
      } else {
        function consider(a,b){
          const count=a.groups.length+b.groups.length, score=a.score+b.score
          if(!best || count<best.groups.length || count===best.groups.length && score<best.score)
            best={groups:a.groups.concat(b.groups),score}
        }
        for(let i=x+1;i<X;i++) consider(split(x,i,y,Y),split(i,X,y,Y))
        for(let j=y+1;j<Y;j++) consider(split(x,X,y,j),split(x,X,j,Y))
      }
      memo.set(id,best)
      return best
    }
    result.push(...split(0,labels.length,0,days.length).groups)
  }
  return result
}
export const fx=Number(process.env.FX_BPS || 40000)
export const markup=Number(process.env.MARKUP_BPS || 15000)
for(const n of [fx,markup]) assert(Number.isInteger(n)&&n>0&&n<=1000000)
export function listings(items,channel){
  return group(items.map(p=>({...p,sen:p.override??price(p.usd,fx,markup)})),channel)
}
