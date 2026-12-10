import {describe,expect,it} from 'vitest';
import {completeProductImportRows,defaultImportExpiry,mergeImportCorrections} from '@/lib/product-import-defaults';
import {validateEntries} from '@/lib/entry-model';
import type {EntryRow} from '@/lib/entry-model';

describe('product import defaults and live corrections',()=>{
  const imported = new Date('2026-12-08T10:00:00+03:00');
  it('defaults only blank expiry and display fields while retaining prices, quantities and supplied dates',()=>{
    const rows: EntryRow[]=[{name:'Zinc sulfate 20 mg',sku:'Z1',unit_of_measurement:'Dispersible tablet',expiry_date:'',cost_price:'',selling_price:'0',quantity:''},
      {name:'Zinc sulfate 20 mg',sku:'Z2',brand_name:'Source brand',expiry_date:'2028-04-30'}];
    const before=structuredClone(rows);
    const result=completeProductImportRows(rows,imported);
    expect(result[0]).toMatchObject({name:'Zinc sulfate 20 mg',generic_name:'Zinc sulfate 20 mg',brand_name:'Zinc sulfate 20 mg',unit_of_measurement:'tablet',dosage_form:'Dispersible tablet',expiry_date:'2029-12-08',cost_price:'',selling_price:'0',quantity:''});
    expect(result[1]).toMatchObject({brand_name:'Source brand',expiry_date:'2028-04-30'});
    expect(rows).toEqual(before);
    expect(validateEntries('products',result).filter(e=>e.reason.includes('Duplicate'))).toEqual([]);
  });
  it('clamps leap day and uses the Nairobi import calendar date',()=>{
    expect(defaultImportExpiry(new Date('2028-02-29T12:00:00+03:00'))).toBe('2031-02-28');
    expect(defaultImportExpiry(new Date('2026-12-08T22:00:00Z'))).toBe('2029-12-09');
  });
  it('merges late corrections without undoing entered values or a renamed product',()=>{
    const before=[{name:'Zinc',sku:'Z1',category_name:'',unit_of_measurement:'bad',quantity:'3'}];
    const current=[{...before[0]!,unit_of_measurement:'tablet',quantity:'8'}];
    const after=[{...before[0]!,category_name:'Supplements',unit_of_measurement:'bad',quantity:'3'}];
    expect(mergeImportCorrections(current,before,after)[0]).toEqual({...current[0],category_name:'Supplements'});
    const renamed=[{...current[0]!,name:'Other medicine'}];
    expect(mergeImportCorrections(renamed,before,after)).toEqual(renamed);
  });
});
