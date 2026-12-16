import {createHash} from 'node:crypto'
export {summarize} from './web/calculations.js'

export function check(ok,message='Invalid request'){
  if(!ok) throw Object.assign(new Error(message),{status:400})
}
export function amount(n,max=100000000){
  check(Number.isSafeInteger(n)&&n>=0&&n<=max,'Invalid amount')
  return n
}
export function signature(body,secret){
  const fields=[]
  function visit(obj,prefix=''){
    for(const [key,v] of Object.entries(obj)){
      if(!prefix && key==='sign'||v==null||v==='') continue
      const path=prefix+key
      if(typeof v==='object') visit(v,path+'.')
      else fields.push(path+v)
    }
  }
  visit(body)
  return createHash('md5').update(secret+fields.sort().join('')+secret).digest('hex')
}
export function outcome({code,data}){
  check(data?.eventType===1 && typeof code==='string')
  const info=data.orderInfo
  check(typeof info?.channelOrderNo==='string')
  const issued=code==='0000'
  if(issued) check(info.qrCode?.startsWith('LPA:') && !!info.orderNo)
  return {id:info.channelOrderNo,state:issued?'ISSUED':'FAILED',
    providerRef:info.orderNo??null,lpa:issued?info.qrCode:null}
}
