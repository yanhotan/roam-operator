import {strict as assert} from 'node:assert'
import {readFileSync,readdirSync} from 'node:fs'
import vm from 'node:vm'
import {createPreview} from './dist/preview.js'
import {topics} from './dist/guide.js'

const files=readdirSync('dist',{recursive:true})
assert.deepEqual(files.map(p=>p.replaceAll('\\','/')).sort(),[
  'index.html','workspace.html','entry.js','guide.js','app.js','calculations.js','preview.js','style.css',
  'flow',...topics.map(t=>'flow/'+t.id+'.svg')
].sort())
assert.match(readFileSync('dist/index.html','utf8'),/href="\/workspace\.html"/)
const html=readFileSync('dist/workspace.html','utf8')
assert.match(html,/href="\/"/)
assert.ok(html.includes('src="/entry.js"'))
const nodes={}
const context=vm.createContext({
  createPreview,topics,URL,crypto,console,
  document:{querySelector:key=>nodes[key]??={append(){},close(){},showModal(){},addEventListener(){}},
    body:{append(){}},addEventListener(){}},
  location:{hash:''},sessionStorage:{removeItem(){}},clearTimeout(){},setTimeout(){},
  FormData:class{constructor(form){return Object.entries(form.values)}},
  fetch(){throw Error('Static demo must not call a backend')}
})
const exec=source=>vm.runInContext(source,context)
exec(readFileSync('dist/entry.js','utf8').split('\n').slice(1,3).join('\n'))
exec(readFileSync('dist/app.js','utf8').replace("import {topics} from './guide.js'",""))
await exec('startup')
assert.equal(exec('data.sales.length'),12)
assert.equal(exec('data.products'),160)
assert.equal(exec('mode'),'demo')
assert.equal(nodes['#modes'].innerHTML.includes('disabled'),!context.roamOrigin)
for(const c of ['WEB','SHOPEE','LAZADA']){
  const action=(name,id='')=>exec('action('+JSON.stringify(name)+','+JSON.stringify(id)+')')
  await action('nav','Catalogue')
  await action('channel',c)
  await action('plans','0')
  await exec('savePrice(visible[0][0].sku,1000)')
  await action('add','0:0')
  await action('add','0:0')
  await action('cart')
  await exec("submit({dataset:{form:'checkout'},values:{external:'preview-'+channel,settlement:'15'}})")
  const [a,b]=exec('units.map(u=>u.id)')
  await action('issue',a)
  await action('lpa',a)
  assert.match(nodes['#drawer'].innerHTML,/LPA:1/)
  await exec("submit({dataset:{form:'refund',id:units[0].id},values:{reason:'USED',value:'0.01'}})")
  await exec("submit({dataset:{form:'credit',id:units[0].id},values:{value:'0'}})")
  await assert.rejects(action('lpa',a))
  await action('fail',b)
  await action('nav','Reports')
  assert.equal(exec('data.orders[0].refund'),1)
  assert.equal(exec('data.orders[0].provisional'),false)
}
await exec("api('/reset');refresh()")
assert.equal(exec('data.sales.length'),12)
console.log('Built frontend passed all three channel simulations, refunds and reset')
