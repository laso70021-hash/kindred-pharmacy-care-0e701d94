import postgres from 'postgres';
import { readFile } from 'node:fs/promises';
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:60000},onnotice(n){if(n.message.startsWith('CLOUDHIKE_FEATURE_CHECKS_PASSED:'))console.log(n.message);}});
try { await db.unsafe(await readFile('cloudhike/tests/cloudhike-receiving-orders.sql','utf8')).simple(); console.log('All receiving/order fixtures rolled back.'); }
catch(error){await db.unsafe('ROLLBACK').catch(()=>{});console.error(JSON.stringify({code:error.code,message:error.message,where:error.where}));process.exitCode=1;}
finally{await db.end({timeout:2});}
