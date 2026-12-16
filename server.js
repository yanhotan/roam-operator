import http from 'node:http'
import {PrismaClient} from '@prisma/client'
import {signature,check} from './domain.js'
import * as service from './service.js'

const {API_TOKEN,PROVIDER_SECRET}=process.env
if(!API_TOKEN||!PROVIDER_SECRET) throw Error('Set API_TOKEN and PROVIDER_SECRET')
const db=new PrismaClient()
const routes=new Map([
  ['POST /orders',service.place],['POST /refunds',service.cancel],
  ['POST /admin/credit',service.credit],['POST /admin/price',service.change],
  ['POST /provider',service.callback],['GET /requests',service.requests],
  ['GET /report',service.report],
  ['GET /listings',(tx,_,url)=>service.catalog(tx,url.searchParams.get('channel'))],
  ['GET /deliveries',tx=>tx.delivery.findMany({include:{unit:{select:{lpa:true,line:{select:{saleId:true}}}}}})],
  ['GET /pushes',tx=>tx.pricePush.findMany()]
])
http.createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','no-store')
  try{
    const url=new URL(req.url,'http://localhost')
    const route=routes.get(req.method+' '+url.pathname)
    if(!route) return res.writeHead(404).end('{}')
    if(route!==service.callback && req.headers.authorization!=='Bearer '+API_TOKEN)
      return res.writeHead(401).end('{}')
    let raw=''
    req.setEncoding('utf8')
    for await(const part of req){ raw+=part; check(raw.length<=65536) }
    const body=JSON.parse(raw||'{}')
    if(route===service.callback && signature(body,PROVIDER_SECRET)!==body.sign)
      return res.writeHead(403).end('{}')
    const result=await db.$transaction(tx=>route(tx,body,url),{timeout:15000})
    res.end(JSON.stringify(result))
  } catch(e){
    const status=e.status || (e instanceof SyntaxError ? 400 : e.code==='P2025'?404:
      ['P2002','P2034','P1008'].includes(e.code)?409:500)
    res.writeHead(status).end(JSON.stringify({error:e.status?e.message:'Request failed',status}))
  }
}).listen(3000,'127.0.0.1',()=>console.log('Listening at http://127.0.0.1:3000'))
