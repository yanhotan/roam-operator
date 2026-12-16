import {PrismaClient} from '@prisma/client'
import {products,channels} from './catalog.js'
const url=process.env.TEST_DB||process.env.DATABASE_URL
const db=new PrismaClient(url?{datasourceUrl:url}:{})
try {
  if(process.argv.includes('--if-empty') && await db.product.count()){
    console.log('Keeping existing catalogue')
  }else{
    const rows=products()
    await db.$transaction(async tx=>{
      for(const p of rows){
        await tx.product.upsert({where:{sku:p.sku},create:p,update:p})
        for(const channel of channels){
          const key={channel,sku:p.sku}
          await tx.offer.upsert({where:{channel_sku:key},create:key,update:{}})
        }
      }
    },{timeout:120000})
    console.log('Products seeded:',rows.length)
  }
} finally {await db.$disconnect()}
