import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {isAbsolute} from 'node:path'
const url=process.env.DATABASE_URL
if(!url?.startsWith('file:')||!isAbsolute(url.slice(5))||url.includes('?'))
  throw Error('Set DATABASE_URL to file: followed by an absolute SQLite path')
if(process.env.HOSTED_API!=='1'||!process.env.API_TOKEN||!process.env.PROVIDER_SECRET||!process.env.FRONTEND_ORIGIN)
  throw Error('Set HOSTED_API=1, API_TOKEN, PROVIDER_SECRET and FRONTEND_ORIGIN before startup')
const db=new DatabaseSync(url.slice(5))
try {
  db.exec('BEGIN IMMEDIATE')
  const {user_version}=db.prepare('PRAGMA user_version').get()
  if(user_version===0){
    db.exec(readFileSync(new URL('001-init.sql',import.meta.url),'utf8'))
    db.exec('PRAGMA user_version=1')
  }else if(user_version!==1)throw Error('Unknown schema version. Check the mounted volume.')
  db.exec('COMMIT')
}finally{db.close()}
