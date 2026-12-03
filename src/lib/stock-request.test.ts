import { describe, expect, it } from 'vitest';
import { stockRequestNeed, filterStockRequests, receiptComments, type StockRequestRow } from './stock-request';
describe('stock requests', () => {
  it('subtracts confirmed incoming stock from replenishment needs', () => {
    expect(stockRequestNeed(12,100,50)).toBe(38);
    expect(stockRequestNeed(12,100,200)).toBe(0);
    expect(stockRequestNeed(0,null,0)).toBeNull();
    expect(stockRequestNeed(0,0,0)).toBeNull();
    expect(()=>stockRequestNeed(Number.NaN,10,0)).toThrow();
  });
  it('retains all matching rows rather than hiding products after the first 60', () => {
    const rows: StockRequestRow[] = Array.from({length:100},(_,i)=>({product_id:String(i),name:`Product ${i}`,generic_name:'',sku:'',barcode:'',strength:'',dosage_form:'',available:0,minimum:10,incoming:i===0?10:0,source_available:20}));
    expect(filterStockRequests(rows,'out','')).toHaveLength(100);
    expect(filterStockRequests(rows,'recommended','')).toHaveLength(99);
    expect(filterStockRequests(rows,'low','')).toHaveLength(0);
  });
  it('sends comments without receiver-controlled quantities', () => {
    expect(receiptComments([{id:'item'}],{item:' Missing one '})).toEqual([{item_id:'item',note:'Missing one'}]);
  });
});
