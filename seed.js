import {PrismaClient} from '@prisma/client'
import {products,channels} from './catalog.js'
const db=new PrismaClient(process.env.TEST_DB ? {datasourceUrl:process.env.TEST_DB} : {})
const rows=products()
try {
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
} finally {await db.$disconnect()}
