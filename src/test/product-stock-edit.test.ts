import { describe, it, expect } from 'vitest';
import { productStockEdit } from '@/lib/product-stock-edit';
import { stockState } from '@/lib/workspace';
import type { WsBatch } from '@/lib/pharmacy-types';
const batch: WsBatch = { id:'batch', product_id:'product', product_name:'Medicine', branch_id:'branch', batch_number:'B1', quantity:0, cost_per_unit:10, expiry_date:'2030-01-01', received_date:null, days_to_expiry:100, created_at:'2026-01-01' };
const branches = [{id:'branch',code:'HQ'}];
const row = {sku:'MED',quantity:'1',branch_code:'HQ',batch_number:'B1',expiry_date:'2030-01-01'};
const plan = (r = row, bs = [batch]) => productStockEdit(r,'product',bs,branches,'2026-11-28');
describe('product stock quantity editing', () => {
 it('moves zero stock to low stock when counted quantity is one', () => {
  const result=plan(); expect(result.kind).toBe('correct');
  if(result.kind==='correct') { expect(result.quantity).toBe(1); expect(stockState(result.quantity,5)).toBe('low'); }
 });
 it('moves low stock to available above reorder level', () => {
  const result=plan({...row,quantity:'12'},[{...batch,quantity:1}]);
  if(result.kind!=='correct') throw new Error('Expected stock correction');
  expect(stockState(result.quantity,5)).toBe('ok');
 });
 it('supports zero and treats the edited value as a total rather than adding it', () => {
  expect(plan({...row,quantity:'0'},[{...batch,quantity:8}])).toMatchObject({kind:'correct',quantity:0});
  expect(plan({...row,quantity:'9'},[{...batch,quantity:8}])).toMatchObject({kind:'correct',quantity:9});
 });
 it('does not write unchanged or blank quantities', () => {
  expect(plan({...row,quantity:'0'}).kind).toBe('none');
  expect(plan({...row,quantity:''}).kind).toBe('none');
 });
 it('receives new deliveries through a new batch', () => {
  expect(plan({...row,batch_number:'B2',quantity:'20'})).toMatchObject({kind:'receive',row:{quantity:'20',product_sku:'MED',batch_number:'B2'}});
 });
 it('does not correct another branch or revive an expired batch', () => {
  expect(plan(row,[{...batch,branch_id:'other'}]).kind).toBe('receive');
  expect(()=>plan(row,[{...batch,expiry_date:'2025-01-01'}])).toThrow('expired');
  expect(()=>plan({...row,expiry_date:'2031-01-01'})).toThrow('different expiry');
 });
 it('requires valid quantities and receipt scope', () => {
  for(const quantity of ['-1','1.5','NaN']) expect(()=>plan({...row,quantity})).toThrow('whole number');
  expect(()=>plan({...row,branch_code:'other'})).toThrow('branch');
  expect(()=>plan({...row,batch_number:''})).toThrow('batch number');
  expect(()=>plan({...row,batch_number:'NEW',expiry_date:'2025-01-01'})).toThrow('expiry');
 });
});
