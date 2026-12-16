import {products,channels,listings} from './catalog.js'
const items=products()
for(const channel of channels){
  const groups=listings(items,channel)
  console.log(channel,items.length,'SKUs in',groups.length,'listings')
  for(const {key,min,max,cells,combined} of groups){
    const tier=k=>[...new Set(cells.map(p=>p[k]))].join(',')
    console.log(key,tier('allowance'),'x',tier('days'),'days |',cells.length,'SKUs | MYR',min/100,'-',max/100)
  }
}
