import {topics} from './web/guide.js'
import http from 'node:http'
import {PrismaClient} from '@prisma/client'
import {signature,check} from './domain.js'
import * as service from './service.js'

import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {fx,markup} from './catalog.js'
import {sandbox,seedDemo} from './demo.js'
const origin=process.env.FRONTEND_ORIGIN?.replace(/\/$/,'')
const hosted=process.env.HOSTED_API==='1'
if(hosted&&!/^https:\/\/[^/]+$/.test(origin||''))throw Error('Set FRONTEND_ORIGIN to the exact Vercel HTTPS origin')
const launcher=process.argv.includes('--demo')
const API_TOKEN=process.env.API_TOKEN || (launcher && randomUUID())
const PROVIDER_SECRET=process.env.PROVIDER_SECRET || (launcher && randomUUID())
const assets=new Map([['/',['landing.html','text/html']],['/workspace.html',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]])
assets.set('/guide.js',['guide.js','text/javascript'])
for(const {id} of topics){
  const name='flow/'+id+'.svg'
  assets.set('/'+name,[name,'image/svg+xml'])
}
if(!API_TOKEN||!PROVIDER_SECRET) throw Error('Set API_TOKEN and PROVIDER_SECRET')
const dbUrl=process.env.TEST_DB||process.env.DATABASE_URL
const db=new PrismaClient(dbUrl?{datasourceUrl:dbUrl}:{})
const demoDb=sandbox(db)
const routes=new Map([
  ['GET /delivery',(tx,_,url)=>tx.delivery.findUniqueOrThrow({
    where:{unitId:url.searchParams.get('id')},select:{unit:{select:{lpa:true}}}
  })],
  ['GET /dashboard',async (tx,body,url,demo)=>{
    const [orders,pushes,products]=await Promise.all([
      tx.sale.findMany({orderBy:{id:'desc'},include:{lines:{include:{
        offer:{include:{product:true}},
        units:{select:{id:true,state:true,refund:true,position:true,providerRef:true},orderBy:{position:'asc'}}
      }}}}),
      tx.pricePush.findMany({orderBy:{id:'desc'},take:50,include:{offer:true}}),
      tx.product.count()
    ])
    return {sales:orders,pushes,products,fx,markup,demo,...await service.report(tx)}
  }],
  ['POST /orders',service.place],['POST /refunds',service.cancel],
  ['POST /admin/credit',service.credit],['POST /admin/price',service.change],
  ['POST /provider',service.callback],['GET /requests',service.requests],
  ['GET /report',service.report],
  ['GET /listings',(tx,_,url)=>service.catalog(tx,url.searchParams.get('channel'))],
  ['GET /deliveries',tx=>tx.delivery.findMany({include:{unit:{select:{lpa:true,line:{select:{saleId:true}}}}}})],
  ['GET /pushes',tx=>tx.pricePush.findMany()]
])
const demoOnly=new Map([['POST /reset',seedDemo]])
demoOnly.set('POST /simulate',async(tx,{unitId,success})=>{
  check(typeof unitId==='string' && typeof success==='boolean')
  await tx.unit.findUniqueOrThrow({where:{id:unitId}})
  return service.callback(tx,{code:success?'0000':'5044',data:{eventType:1,
    orderInfo:{channelOrderNo:unitId,orderNo:'SIM-'+unitId,qrCode:'LPA:1$demo.invalid$'+unitId}}})
})
export const server=http.createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','no-store')
  try{
    const url=new URL(req.url,'http://localhost')
    if(hosted){
      if(url.pathname==='/health' && req.method==='GET'){
        await db.product.count()
        return res.end('{"ok":true}')
      }
      if(req.headers.origin){
        if(req.headers.origin!==origin)return res.writeHead(403).end('{}')
        res.setHeader('Access-Control-Allow-Origin',origin)
        res.setHeader('Vary','Origin')
        res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
        if(req.method==='OPTIONS')return res.writeHead(204).end()
      }
      if(url.pathname.startsWith('/demo/'))return res.writeHead(404).end('{}')
    }
    if(!hosted && req.method==='GET' && assets.has(url.pathname)){
      const [file,mime]=assets.get(url.pathname)
      res.setHeader('Content-Type',mime+'; charset=utf-8')
      res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
      res.setHeader('Referrer-Policy','no-referrer')
      return res.end(await readFile(new URL('./web/'+file,import.meta.url)))
    }
    const demo=url.pathname.startsWith('/demo/')
    const key=req.method+' '+(demo?url.pathname.slice(5):url.pathname)
    const route=demo ? (demoOnly.get(key)??routes.get(key)) : routes.get(key)
    if(demo && route===service.callback) return res.writeHead(404).end('{}')
    if(!route) return res.writeHead(404).end('{}')
    if(demo && req.headers.origin && req.headers.origin!=='http://'+req.headers.host)
      return res.writeHead(403).end('{}')
    if(!demo && route!==service.callback && req.headers.authorization!=='Bearer '+API_TOKEN)
      return res.writeHead(401).end('{}')
    let raw=''
    req.setEncoding('utf8')
    for await(const part of req){ raw+=part; check(raw.length<=65536) }
    const body=JSON.parse(raw||'{}')
    if(route===service.callback && signature(body,PROVIDER_SECRET)!==body.sign)
      return res.writeHead(403).end('{}')
    const store=demo?await demoDb.get():db
    // Read-only dashboard requests must not compete for SQLite write locks.
    // Never automatically replay writes, including provider callbacks.
    let result
    if(req.method==='GET'){
      for(let attempt=0;attempt<3;attempt++){
        try{
          result=await route(store,body,url,demo)
          break
        }catch(err){
          if(attempt===2||!['P1008','P2034'].includes(err.code))throw err
          await new Promise(done=>setTimeout(done,150*(attempt+1)))
        }
      }
    }else{
      result=await store.$transaction(tx=>route(tx,body,url,demo),{timeout:30000,maxWait:10000})
    }
    res.end(JSON.stringify(result))
  } catch(e){
    if(e.code)console.warn('Request error',req.method,req.url.split('?')[0],e.code)
    if(['P1008','P2034'].includes(e.code))
      return res.writeHead(503).end(JSON.stringify({error:'Database busy. Refresh before trying again.'}))
    const status=e.status || (e instanceof SyntaxError ? 400 : e.code==='P2025'?404:
      e.code==='P2002'?409:500)
    res.writeHead(status).end(JSON.stringify({error:e.status?e.message:'Request failed',status}))
  }
})
export const disconnect=()=>Promise.all([db.$disconnect(),demoDb.close()])
server.listen(Number(process.env.PORT??3000),hosted?'0.0.0.0':'127.0.0.1',()=>{
  if(hosted)return console.log('Live API ready on port '+server.address().port)
  const url='http://127.0.0.1:'+server.address().port
  console.log('Open '+url+' for Demo. Select Live to sign in.')
  if(launcher&&!process.env.API_TOKEN)console.log('Private Live token (valid until restart): '+API_TOKEN)
})
