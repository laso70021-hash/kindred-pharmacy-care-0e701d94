/** Synthetic multilingual image verification; no patient data or business writes. */
import { createCanvas } from '@napi-rs/canvas';
import { z } from 'zod';
import { generateResponse, responseText } from '../src/lib/openrouter.server';
import { covloDocumentInstructions } from '../src/lib/covlo-scope.server';
import { documentAnalysisSchema, validateDocumentAnalysis } from '../src/lib/covlo-documents';
process.loadEnvFile('.env');
const canvas=createCanvas(900,280),ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,900,280);ctx.fillStyle='black';ctx.font='20px Arial';
for(const [index,row] of [['Bidhaa','Idadi','Bei ya kununua (TZS)'],['Mfano A (100 tablets)','2','1000'],['Mfano B syrup 100 ml','3','2500'],['Mfano C cream 30 g','4','3000']].entries())for(const [col,text]of row.entries())ctx.fillText(text!,25+col*290,40+index*55);
const result=await generateResponse({instructions:covloDocumentInstructions('inventory',[])+' existing_product_id must be null.',maxOutputTokens:6000,text:{format:{type:'json_schema',name:'document_review',strict:true,schema:z.toJSONSchema(documentAnalysisSchema)}},input:[{role:'user',content:[{type:'input_text',text:'Image source: image-1. Account for every product row.'},{type:'input_image',image_url:canvas.toDataURL('image/png'),detail:'high'}]}]});
const parsed=validateDocumentAnalysis(JSON.parse(responseText(result)),new Set(['image-1']),'inventory');
if(parsed.rows.length!==3||parsed.rows.some(r=>r.selling_price!==null||r.batch_number!==null||r.expiry_date!==null)||parsed.rows.reduce((sum,r)=>sum+(r.cost_price??0)*(r.quantity??0),0)!==21500)throw new Error('Synthetic image extraction did not preserve the expected rows or unknown fields.');
console.log(JSON.stringify({syntheticImageRows:parsed.rows.length,purchaseTotal:21500,missingFieldsPreserved:true,businessWrites:0}));
