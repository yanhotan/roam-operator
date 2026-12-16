import {mkdir,writeFile,readFile,copyFile,rm} from 'node:fs/promises'
import {products} from './catalog.js'
import {topics} from './web/guide.js'
import {createPreview} from './web/preview.js'
import assert from 'node:assert/strict'

const origin=process.env.ROAM_API_ORIGIN?.trim().replace(/\/$/,'')||''
if(origin && (new URL(origin).origin!==origin||!origin.startsWith('https://')))
  throw Error('ROAM_API_ORIGIN must be an HTTPS origin without a path, credentials or query.')
const rows=products(true)
const preview=createPreview(rows)
assert.equal(preview('/dashboard').sales.length,12)
for(const channel of ['WEB','SHOPEE','LAZADA']){
  const list=preview('/listings?channel='+channel)
  assert.equal(new Set(list.flatMap(g=>g.cells.map(p=>p.sku))).size,rows.length)
}
// Publish only explicitly selected frontend assets and the bundled sample.
await rm(new URL('./dist/',import.meta.url),{recursive:true,force:true})
await mkdir('dist/flow',{recursive:true})
for(const file of ['app.js','style.css','guide.js','preview.js','calculations.js',...topics.map(s=>'flow/'+s.id+'.svg')])
  await copyFile('web/'+file,'dist/'+file)
const html=await readFile('web/index.html','utf8')
await copyFile('web/landing.html','dist/index.html')
await writeFile('dist/workspace.html',html.replace('src="/app.js"','src="/entry.js"'))
await writeFile('dist/entry.js',`import {createPreview} from './preview.js'
globalThis.roamPreview=createPreview(${JSON.stringify(rows)})
globalThis.roamOrigin=${JSON.stringify(origin)}
await import('./app.js')
`)
console.log('Built dist · '+rows.length+' sample SKUs · '+topics.length+' diagrams · '+(origin?'Live endpoint configured':'Demo only'))
