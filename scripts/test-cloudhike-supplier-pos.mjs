import postgres from 'postgres';
import {readFile} from 'node:fs/promises';
if(process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1')throw Error('Development target required');
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:30000},onnotice(n){if(n.message.startsWith('CLOUDHIKE_SUPPLIER_POS_CHECKS_PASSED:'))console.log(n.message);}});
try{await db.unsafe(await readFile('cloudhike/tests/cloudhike-supplier-pos.sql','utf8')).simple();console.log('All supplier POS fixtures rolled back.');}
catch(e){await db.unsafe('ROLLBACK').catch(()=>{});console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1;}
finally{await db.end({timeout:2});}
