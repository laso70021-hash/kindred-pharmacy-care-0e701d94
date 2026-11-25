import { describe, expect, it } from 'vitest';
import { inventoryProducts, resolveInventoryBranch, workspaceBranchIds } from '@/lib/inventory-scope';
import { canvasKpis, canvasRows } from '@/lib/product-canvas';
import { stockState } from '@/lib/workspace';
import type { Workspace, WsBatch, WsProduct } from '@/lib/pharmacy-types';

const ws: Workspace = { id:'tenant', name:'Fixture', role:'cashier', business_type:'pharmacy',city:null,status:'active',plan_name:'Plan',plan_slug:'plan',limits:{max_branches:4,max_employees:10},trial_ends_at:null,subscription_ends_at:null,assigned_branch_ids:['a'] };
const product: WsProduct = {id:'p',name:'Medicine',generic_name:'',sku:'P',barcode:'',dosage_form:'Tablet',strength:'',cost_price:50,selling_price:100,min_stock_level:0,is_active:true,is_prescription_required:false,image_path:null,image_src:null,stock:100,stock_by_branch:{a:10,b:90},branch_ids:['a','b'],nearest_expiry:null,created_at:'2026-11-23'};
const batch = (id:string,branch_id:string,quantity:number,days:number,cost=50):WsBatch => ({id,product_id:'p',product_name:'Medicine',branch_id,batch_number:id,quantity,cost_per_unit:cost,expiry_date:days<0?'2020-01-01':'2030-01-01',received_date:'2026-11-23',days_to_expiry:days,created_at:'2026-11-23'});

describe('authorized inventory scope',() => {
  it('single-branch cashier resolves only the assigned branch even with a tampered selection',() => {
    expect(workspaceBranchIds(ws)).toEqual(['a']);
    expect(resolveInventoryBranch(['a'],[{id:'a'},{id:'b'}],'b')).toBe('a');
  });
  it.each(['inventory_manager','manager'] as const)('single-branch %s cannot resolve another branch',role => {
    expect(workspaceBranchIds({...ws,role})).toEqual(['a']);
    expect(resolveInventoryBranch(workspaceBranchIds({...ws,role}),[{id:'a'},{id:'b'}],'b')).toBe('a');
  });
  it('multi-branch staff are limited to explicit assignments',() => {
    expect(workspaceBranchIds({...ws,role:'manager',assigned_branch_ids:['b','a','a']})).toEqual(['a','b']);
    expect(resolveInventoryBranch(['a','b'],[{id:'a'},{id:'b'},{id:'c'}],'c')).toBe('a');
  });
  it('owner has business-wide access while unknown staff assignment fails closed',() => {
    expect(workspaceBranchIds({...ws,role:'owner'})).toBeNull();
    const {assigned_branch_ids,...unassigned}=ws;
    expect(workspaceBranchIds(unassigned)).toEqual([]);
  });
  it('a catalogue product stocked only in another branch is absent, not out of stock',() => {
    const products=inventoryProducts([product],[batch('other','b',90,100)],'a');
    expect(products).toHaveLength(0);
    expect(canvasRows(products,[],'out')).toHaveLength(0);
    expect(canvasKpis(products,[]).outOfStock).toBe(0);
  });
  it('HQ, Pongwe and Mikocheni calculate out-of-stock from their own retained batches',() => {
    const batches=[batch('hq','hq',0,100),batch('pongwe','pongwe',50,100),batch('mikocheni','mikocheni',20,100)];
    for (const [branch,quantity,out] of [['hq',0,1],['pongwe',50,0],['mikocheni',20,0]] as const) {
      const own=batches.filter(b=>b.branch_id===branch);
      const products=inventoryProducts([product],batches,branch);
      expect(products).toHaveLength(1);
      expect(products[0]?.stock).toBe(quantity);
      expect(canvasKpis(products,own).outOfStock).toBe(out);
    }
  });
  it('empty branches and an empty organization inventory never invent catalogue inventory',() => {
    expect(inventoryProducts([product],[],'empty')).toEqual([]);
    expect(inventoryProducts([product],[])).toEqual([]);
  });
  it('defaults to HQ and requires an explicit organization-wide selection',() => {
    const branches=[{id:'pongwe'},{id:'hq',is_main:true}];
    expect(resolveInventoryBranch(null,branches,null)).toBe('hq');
    expect(resolveInventoryBranch(null,branches,'')).toBe('');
    expect(resolveInventoryBranch(['hq','pongwe'],branches,'')).toBe('hq');
  });
  it('expired units are unavailable and approved reservations reduce available units',() => {
    const products=inventoryProducts([{...product,reserved_by_branch:{a:4}}],[batch('one','a',10,100),batch('expired','a',20,-1)],'a');
    expect(products[0]?.stock).toBe(6);
    expect(products[0]?.stock_by_branch['a']).toBe(6);
  });
  it('in-stock and expiry views aggregate multiple batches to one stable product row',() => {
    const batches=[batch('one','a',10,10),batch('two','a',5,20)];
    const products=inventoryProducts([product],batches,'a');
    expect(canvasRows(products,batches,'instock').map(r => [r.key,r.quantity])).toEqual([['p',15]]);
    expect(canvasRows(products,batches,'expiring').map(r => [r.key,r.quantity])).toEqual([['p',15]]);
    expect(canvasKpis(products,batches).expiringSoon).toBe(1);
  });
  it('batch valuation is counted exactly once with weighted cost',() => {
    const batches=[batch('one','a',10,100,50),batch('two','a',5,100,80)];
    const products=inventoryProducts([product],batches,'a');
    expect(canvasKpis(products,batches).buyingValue).toBe(900);
    expect(canvasKpis(products,batches).sellingValue).toBe(1500);
    expect(canvasRows(products,batches,'all')[0]?.cost).toBe(60);
  });
  it('zero minimum is never low stock and positive minimum includes its boundary',() => {
    expect(stockState(1,0)).toBe('ok'); expect(stockState(5,5)).toBe('low'); expect(stockState(0,0)).toBe('out');
  });
});
