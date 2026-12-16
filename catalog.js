import {price,group} from './web/calculations.js'
export {price,group}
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
export const fx=Number(process.env.FX_BPS || 40000)
export const markup=Number(process.env.MARKUP_BPS || 15000)
for(const n of [fx,markup]) assert(Number.isInteger(n)&&n>0&&n<=1000000)
export function listings(items,channel){
  return group(items.map(p=>({...p,sen:p.override??price(p.usd,fx,markup)})),channel)
}
