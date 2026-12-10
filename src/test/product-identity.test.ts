import { expect,it } from 'vitest';
import { sameProductIdentity } from '@/lib/product-identity';
import { matchBulkProduct, type BulkProduct } from '@/lib/bulk-import-matching';
import { emptyBulkValues } from '@/lib/bulk-import';
import { validateEntries } from '@/lib/entry-model';
const product:BulkProduct={id:'canonical',name:'Amoxy disp 250mg (100)',strength:'250 mg',dosage_form:'Dispersible tablet',unit_of_measurement:'box',packaging:'Box of 100',sku:'AMOXY-001',barcode:'',cost_price:6500,selling_price:8125};
it('reuses the same stock identity despite strength spacing, case and a new import SKU',()=>{
 const row={...emptyBulkValues(),name:product.name,strength:'250mg',unit_of_measurement:'boxes',sku:'IMPORTED-OTHER-SKU'};
 expect(sameProductIdentity(row,product)).toBe(true);
 expect(matchBulkProduct(row,[product])).toMatchObject({kind:'name',product:{id:'canonical'}});
});
it('keeps strengths, selling units, dosage forms and pack sizes separate',()=>{
 for(const change of [{strength:'500mg'},{unit_of_measurement:'tablet'},{dosage_form:'capsule'},{packaging:'Box of 20'}]) expect(sameProductIdentity(product,{...product,...change})).toBe(false);
});
it('treats legacy missing-value placeholders consistently without guessing a strength',()=>{
 expect(sameProductIdentity({...product,strength:'Not specified'},{...product,strength:''})).toBe(true);
 expect(sameProductIdentity({...product,strength:'Not specified'},product)).toBe(false);
});
it('never trusts a SKU or barcode that conflicts with the medicine variant',()=>{
 expect(matchBulkProduct({...emptyBulkValues(),name:product.name,sku:product.sku!,strength:'500mg',unit_of_measurement:'box',barcode:''},[product]).kind).toBe('ambiguous');
});
it('requires review when incomplete details could refer to two different packs',()=>{
 const row={...emptyBulkValues(),name:product.name,strength:'250mg',unit_of_measurement:'box'};
 expect(matchBulkProduct(row,[product,{...product,id:'other-pack',packaging:'Box of 20'}]).kind).toBe('ambiguous');
});
it('allows an import receipt against a verified existing SKU while rejecting a conflicting strength',()=>{
 const known={name:product.name,sku:'AMOXY-001',strength:'250 mg',unit_of_measurement:'box',selling_price:'8125'};
 const row={...known,strength:'250mg'};
 expect(validateEntries('products',[row],[known]).filter(e=>e.reason==='Duplicate record')).toEqual([]);
 expect(validateEntries('products',[{...row,strength:'500mg'}],[known]).some(e=>e.reason==='Duplicate record')).toBe(true);
});
