/** Opt-in provider verification. Reads only the explicitly supplied PDF; writes no business records. */
import fs from 'node:fs/promises';
import { z } from 'zod';
import { generateResponse, responseText, AI_MODEL } from '../src/lib/openrouter.server';
import { covloDocumentInstructions } from '../src/lib/covlo-scope.server';
import { chunkDocument, documentAnalysisSchema, validateDocumentAnalysis, type DocumentAnalysis } from '../src/lib/covlo-documents';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

process.loadEnvFile('.env');
const filename=process.argv[2];if(!filename)throw new Error('Pass the absolute PDF path to verify.');
const task=getDocument({data:new Uint8Array(await fs.readFile(filename))});const pdf=await task.promise;
const sources:{ref:string;text:string}[]=[];
try {for(let n=1;n<=pdf.numPages;n++) {const page=await pdf.getPage(n);const content=await page.getTextContent();const lines=new Map<number,{x:number;text:string}[]>();for(const item of content.items)if('str' in item&&item.str.trim()){const y=Math.round(item.transform[5]/2)*2;lines.set(y,[...(lines.get(y)??[]),{x:item.transform[4],text:item.str}]);}for(const [i,[,cells]] of [...lines].sort((a,b)=>b[0]-a[0]).entries())sources.push({ref:`page-${n}:${i+1}`,text:cells.sort((a,b)=>a.x-b.x).map(c=>c.text).join('\t')});}}finally{await task.destroy();}
const context='Header context only: '+sources.slice(0,10).map(s=>s.text).join('\n');
const results:DocumentAnalysis[]=[];
for(const [i,chunk] of chunkDocument(sources,context).entries()) {
  const response=await generateResponse({instructions:covloDocumentInstructions('inventory',[])+' existing_product_id must be null.',maxOutputTokens:12000,text:{format:{type:'json_schema',name:'document_review',strict:true,schema:z.toJSONSchema(documentAnalysisSchema)}},input:JSON.stringify(chunk)});
  results.push(validateDocumentAnalysis(JSON.parse(responseText(response)),new Set(chunk.sources.map(s=>s.ref)),'inventory'));
  console.log(JSON.stringify({section:i+1,model:AI_MODEL,rows:results.at(-1)!.rows.length,usage:response.usage}));
}
const rows=results.flatMap(r=>r.rows);const costTotal=rows.reduce((sum,r)=>sum+(r.cost_price??0)*(r.quantity??0),0);
await fs.mkdir('tmp/covlo-qa',{recursive:true});await fs.writeFile('tmp/covlo-qa/document-analysis.json',JSON.stringify(results,null,2));
console.log(JSON.stringify({verifiedRows:rows.length,purchaseTotal:costTotal,missingSellingPrices:rows.filter(r=>r.selling_price===null).length,missingBatches:rows.filter(r=>!r.batch_number).length,missingExpiry:rows.filter(r=>!r.expiry_date).length,businessWrites:0}));
