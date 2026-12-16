import {topics} from './web/guide.js'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
// Minimal DOM stand-in. Run actual view logic with the real HTTP endpoints.
 // Browser layout, default form validation and native events require a browser.
export async function exercise(url,token){
 const nodes={}
 function element(selector){
   return nodes[selector]??={innerHTML:'',textContent:'',append(){},addEventListener(){},showModal(){this.open=true},close(){this.open=false}}
 }
 let offline=true
 const context=vm.createContext({AbortSignal,document:{querySelector:element,body:element('body'),addEventListener(){}},
 location:{hash:''},sessionStorage:{getItem(){},setItem(){},removeItem(){}},crypto,console,
 setTimeout(){},clearTimeout(){},FormData:class{constructor(f){return Object.entries(f.values)}},
 fetch:(path,options)=>{
   if(path.startsWith('/demo/'))assert.equal(options.headers.Authorization,undefined)
   if(offline)return Promise.reject(Error('Offline'))
   return fetch(url+path,options)
 }})
 const exec=code=>vm.runInContext(code,context)
 context.topics=topics
 exec(readFileSync('web/app.js','utf8').replace("import {topics} from './guide.js'",""))
 context.testToken=token
 await exec('startup')
 assert.equal(nodes['#loadError'].hidden,false)
 assert.equal(nodes['#loading'].hidden,true)
 offline=false
 const retry=exec("run(()=>action('refresh',''),document.querySelector('#loadError button'))")
 assert.equal(nodes['#loading'].hidden,false)
 assert.equal(nodes['#loadError'].hidden,true)
 assert.equal(nodes['#loadError button'].ariaBusy,'true')
 await retry
 assert.equal(nodes['#loadError button'].ariaBusy,null)
 assert.equal(nodes['#starting'].hidden,true)
 assert.equal(exec('token'), '')
 assert.equal(nodes['#login'].hidden,true)
 const signIn=async()=>{
   assert.equal(nodes['#login'].hidden,false)
   nodes['#token'].value=token
   await exec("submit({dataset:{},values:{}})")
   assert.equal(nodes['#login'].hidden,true)
 }
 assert.match(nodes['#results'].innerHTML,/China/)
 const menu=Array.from(nodes['#nav'].innerHTML.matchAll(/data-id="([^"]+)"/g),m=>m[1])
 assert.deepEqual(menu,['Catalogue','Orders','Refunds','Reports','Price sync','How it works'])
 assert.match(nodes['#nav'].innerHTML,/data-id="Catalogue" aria-current="page"/)
 await exec("action('nav','How it works')")
 for(const [index,slide] of topics.entries()){
  await exec("action('slide','"+index+"')")
  assert.ok(nodes['#guide'].innerHTML.includes('/flow/'+slide.id+'.svg'))
  assert.ok(nodes['#guide'].innerHTML.includes(slide.title))
 }
 await exec("action('slide','3')")
 assert.match(nodes['#guide'].innerHTML,/Demo · .* products/)
 await exec("action('mode','live')")
 nodes['#token'].value='bad'
 await assert.rejects(exec("submit({dataset:{},values:{}})"),/token rejected/)
 assert.equal(exec('mode'),'demo')
 await exec("action('cancelLogin','')")
 assert.equal(nodes['#login'].hidden,true)
 await exec("action('mode','live')")
 await signIn()
 assert.match(nodes['#guide'].innerHTML,/Live · .* products/)
 await exec("action('mode','demo')")
 console.log('Guide navigation and mode switching passed')
 for(const c of ['WEB','SHOPEE','LAZADA']){
  await exec("action('nav','Catalogue')")
  await exec("action('channel','"+c+"')")
  await exec("action('plans','0')")
  assert.match(nodes['#drawer'].innerHTML,/Edit price/)
  await exec("action('price','0:0')")
  await exec("submit({dataset:{form:'price',sku:visible[0][0].sku},values:{sen:'10'}})")
  await exec("action('add','0:0')")
  await exec("action('add','0:0')")
  assert.equal(exec('token'),'')
  await exec("action('mode','live')")
  await signIn()
  assert.equal(exec('cart.length'),0)
  assert.equal(exec('data.demo'),false)
  assert.ok(!nodes['#source'].innerHTML.includes('Reset demo'))
  await exec("action('mode','demo')")
  assert.equal(exec('cart[0].quantity'),2)
  await exec("action('cart','')")
  assert.match(nodes['#drawer'].innerHTML,/Place order/)
  await exec("submit({dataset:{form:'checkout'},values:{external:'ui-'+channel,settlement:'19'}})")
  assert.match(nodes['#drawer'].innerHTML,/Simulate issue/)
  await exec("action('issue',units[0].id)")
  await exec("action('lpa',units[0].id)")
  assert.match(nodes['#drawer'].innerHTML,/LPA:/)
  await exec("action('refund',units[0].id)")
  await exec("submit({dataset:{form:'refund',id:units[0].id},values:{value:'5',reason:'USED'}})")
  await exec("action('credit',units[0].id)")
  await exec("submit({dataset:{form:'credit',id:units[0].id},values:{value:'0'}})")
  await exec("action('fail',units[1].id)")
  assert.match(nodes['#drawer'].innerHTML,/FAILED/)
  for(const p of ['Orders','Refunds','Reports','Price sync']) await exec("action('nav','"+p+"')")
  console.log(c,'frontend handlers passed')
 }
}
