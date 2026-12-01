import { describe, expect, it, vi } from 'vitest';
import { autofillInventoryRows, createInventorySkuAllocator, prepareInventoryImport } from '@/lib/inventory-import';
import { afyadawaBarcode } from '@/lib/entry-model';
import { productProposalSchema } from '@/lib/covlo-documents';
const proposal=(patch:Record<string,unknown>={})=>productProposalSchema.parse({existing_product_id:null,source_name:'Example medicine',name:'Example medicine',sku:null,generic_name:null,brand_name:null,dosage_form:null,strength:null,unit_of_measurement:null,packaging:null,category_name:null,quantity:null,cost_price:null,selling_price:null,batch_number:null,expiry_date:null,source_refs:['page1:1'],suggested_fields:[],issues:[],...patch});
describe('Bulk inventory document preparation',()=>{
 it('reuses one verified inventory identity even when a document SKU is absent or different, retaining protected values',()=>{
  const result=autofillInventoryRows([{name:'Current item',sku:'DOCUMENT',generic_name:'',cost_price:'15',selling_price:'',quantity:'2'}],[{id:'verified',name:'Current item',sku:'REGISTERED',generic_name:'Verified ingredient',unit_of_measurement:'box',selling_price:'99'}],{},()=> 'UNUSED');
  expect(result.rows[0]).toMatchObject({sku:'REGISTERED',generic_name:'Verified ingredient',unit_of_measurement:'box',cost_price:'15',selling_price:'',quantity:'2'});
 });
 it('uses first product words for unique SKUs and fills source-supported details and internal barcodes',()=>{
  const originals=[{name:'Muscle plus (100)',sku:'CV-abc123-0-0',cost_price:'750',selling_price:'28',expiry_date:'',quantity:'20'}, {name:'Muscle gel (30g)',sku:'AFY-'+'a'.repeat(32),barcode:'MANUFACTURER-CODE'}, {name:'Flagyl coated tabs (100)',sku:'',strength:''}];
  const known=[{sku:'MUSCLE',barcode:afyadawaBarcode(()=>0.1)}];
  const codes=vi.fn().mockReturnValueOnce(known[0]!.barcode).mockReturnValueOnce(afyadawaBarcode(()=>0.2)).mockReturnValueOnce(afyadawaBarcode(()=>0.3));
  const result=autofillInventoryRows(originals,known,{},createInventorySkuAllocator([...known,...originals]),codes);
  expect(result.rows[0]).toMatchObject({sku:'MUSCLE-2',description:'Muscle plus (100). Pack text: 100',packaging:'100',cost_price:'750',selling_price:'28',expiry_date:'',quantity:'20',barcode:afyadawaBarcode(()=>0.2)});
  expect(result.rows[1]).toMatchObject({sku:'MUSCLE-3',dosage_form:'Gel',packaging:'30g',barcode:'MANUFACTURER-CODE'});
  expect(result.rows[2]).toMatchObject({sku:'FLAGYL',dosage_form:'Tablet',packaging:'100',strength:'',barcode:afyadawaBarcode(()=>0.3)});
  expect(result.evidence.find(change=>change.field==='barcode')?.source).toContain('internal store barcode');
 });
 it('leaves unsupported medicine facts unknown instead of inventing strengths, suppliers or prescription status',()=>{
  const result=autofillInventoryRows([{name:'Telmisartan 80H (30s)',sku:'',strength:'',supplier_name:'',is_prescription_required:'',batch_number:'',quantity:''}],[],{},createInventorySkuAllocator([]));
  expect(result.rows[0]).toMatchObject({sku:'TELMISARTAN',strength:'',supplier_name:'',is_prescription_required:'',batch_number:'',quantity:'',packaging:'30s'});
 });
 it('preserves the original name without inserting fallback brand or generic identities',()=>{
  const result=prepareInventoryImport([proposal({source_name:'Muscle plus (100)',name:'Muscle plus',sku:'SOURCE1',unit_of_measurement:'Outer',quantity:20,cost_price:750,selling_price:28,expiry_date:'2030-01-01'})],[],{},()=> 'UNUSED');
  expect(result.rows[0]).toMatchObject({name:'Muscle plus (100)',brand_name:'',generic_name:'',unit_of_measurement:'outer',quantity:'20',cost_price:'750',selling_price:'28',expiry_date:'2030-01-01'});
  expect(result.evidence.some(change=>['generic_name','brand_name'].includes(change.field))).toBe(false);
  const fixed=autofillInventoryRows([{name:'Flagyl coated tabs (100)',brand_name:'',generic_name:'',cost_price:'18',selling_price:'',expiry_date:''}],[],{},()=> 'AFY-NEW');
  expect(fixed.rows[0]).toMatchObject({name:'Flagyl coated tabs (100)',brand_name:'',generic_name:'',cost_price:'18',selling_price:'',expiry_date:''});
 });
 it('Fix & Autofill preserves financial and receipt fields, even when blank, while filling verified descriptions',()=>{
  const source={name:'Example medicine',sku:'EXISTING',cost_price:'0',selling_price:'',expiry_date:'',quantity:'',batch_number:'B1',description:'Original notes',is_prescription_required:'false'};
  const before=structuredClone(source);
  const result=autofillInventoryRows([source],[{id:'p1',name:'Example medicine',sku:'EXISTING',cost_price:'500',selling_price:'700',expiry_date:'2030-01-01',quantity:'99',generic_name:'Verified generic',description:'Other notes',unit_of_measurement:'tablet',is_prescription_required:'true'}],{},()=> 'NEW');
  expect(result.rows[0]).toMatchObject({cost_price:'0',selling_price:'',expiry_date:'',quantity:'',batch_number:'B1',description:'Original notes',is_prescription_required:'false',generic_name:'Verified generic',unit_of_measurement:'tablet'});
  expect(source).toEqual(before);
  expect(result.evidence.some(change=>['cost_price','selling_price','expiry_date','quantity','batch_number','description'].includes(change.field))).toBe(false);
 });
 it('fills missing verified fields while preserving source zero, quantities and batch evidence',()=>{
  const source=proposal({sku:'KNOWN',cost_price:0,quantity:4,batch_number:'ACTUAL',expiry_date:'2030-01-01'});
  const original=structuredClone(source);
  const result=prepareInventoryImport([source],[{id:'p1',name:'Approved medicine',sku:'KNOWN',generic_name:'Verified generic',description:'Verified description',unit_of_measurement:'tablet',selling_price:'500',cost_price:'80',is_prescription_required:'false',quantity:'900',batch_number:'UNRELATED',expiry_date:'2032-01-01'}],{},()=>{throw new Error('must not generate existing SKU');});
  expect(result.rows[0]).toMatchObject({name:'Example medicine',generic_name:'Verified generic',description:'Verified description',cost_price:'0',selling_price:'500',quantity:'4',batch_number:'ACTUAL',expiry_date:'2030-01-01',is_prescription_required:'false'});
  expect(source).toEqual(original);
  expect(result.evidence.some(item=>item.field==='selling_price'&&item.source==='Inventory p1')).toBe(true);
 });
 it('retains unknown receipt and medical attributes, allocating only an internal SKU and configured defaults',()=>{
  const result=prepareInventoryImport([proposal({unit_of_measurement:'BOX'})],[],{},()=> 'AFY-NEW');
  expect(result.rows[0]).toMatchObject({sku:'AFY-NEW',unit_of_measurement:'box',cost_price:'',selling_price:'',quantity:'',expiry_date:'',batch_number:'',barcode:'',strength:'',is_prescription_required:'',min_stock_level:'0',is_active:'true'});
 });
 it('does not select conflicting or ambiguous variants',()=>{
  const result=prepareInventoryImport([proposal({strength:'20 mg'})],[{name:'Example medicine',sku:'EXISTING',strength:'40 mg',selling_price:'300'}],{},vi.fn());
  expect(result.rows[0]?.['sku']).toBe('');
  expect(result.rows[0]?.['selling_price']).toBe('');
  expect(result.warnings[0]).toContain('conflicts');
 });
});
