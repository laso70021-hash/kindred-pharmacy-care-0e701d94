import { cloudhike as typedClient } from '@/lib/cloudhike-browser-client';
import type { CloudHikeClient } from '@/lib/cloudhike-client.types';
const cloudhike = typedClient as unknown as CloudHikeClient;
const fail = (error: {message:string}|null) => { if(error)throw new Error(error.message); };
export interface SupplierOperationalOrder {
  id:string;order_number:string;status:string;created_at:string;supplier_id:string;buyer_pharmacy_id:string;branch_id:string;
  supplier_name:string;buyer_name:string;branch_name:string;contact_name:string|null;contact_phone:string|null;delivery_address:string|null;delivery_note:string|null;
  items:{id:string;product_name:string;quantity:number}[];
  allocations:{id:string;product_name:string;batch_number:string;expiry_date:string;quantity:number;source_batch_id?:string|null;warehouse_status?:string;quality_status?:string;quality_note?:string|null;source_quality_status?:string|null;can_fulfill?:boolean;can_review_quality?:boolean}[];
}

export interface SupplierQualityBatch {id:string;product_id:string;product_name:string;branch_id:string;branch_name:string;batch_number:string;expiry_date:string;quantity:number;quality_status:string;quality_reason:string|null;quality_reviewed_at:string|null}

export const SupplierOperationsService={
 async setTrackingNumber(job:string,expectedNumber:string,trackingNumber:string){const {error}=await cloudhike.rpc('set_delivery_tracking_number',{_job:job,_expected_number:expectedNumber,_tracking_number:trackingNumber});fail(error);},
 async correctDeliveryStatus(job:string,expectedStatus:string,status:string,reason:string){const {error}=await cloudhike.rpc('correct_external_delivery_status',{_job:job,_expected_status:expectedStatus,_status:status,_reason:reason});fail(error);},
 async confirmPacking(order:string){const {error}=await cloudhike.rpc('confirm_wholesale_packing',{_order:order});fail(error);},
 async metrics(pharmacy:string,branch:string|null):Promise<{key:string;label:string;value:number;tab:string}[]>{const {data,error}=await cloudhike.rpc('supplier_responsibility_metrics',{_pharmacy:pharmacy,_branch:branch});fail(error);return data??[];},
 async riders(pharmacy:string,branch:string):Promise<{id:string;name:string}[]>{const {data,error}=await cloudhike.rpc('supplier_dispatch_riders',{_pharmacy:pharmacy,_branch:branch});fail(error);return data??[];},
 async dispatch(order:string,branch:string,rider:string,note:string,packages=1,instructions=''){const {data,error}=await cloudhike.rpc('dispatch_supplier_shipment',{_order:order,_pickup_branch:branch,_rider:rider,_note:note,_packages:packages,_instructions:instructions});fail(error);return data as string;},
 async dispatchExternal(order:string,branch:string,kind:'external_driver'|'transport_company',name:string,phone:string,note:string,packages=1,instructions=''){const {data,error}=await cloudhike.rpc('dispatch_external_supplier_shipment',{_order:order,_pickup_branch:branch,_kind:kind,_name:name,_phone:phone,_note:note,_packages:packages,_instructions:instructions});fail(error);return data as string;},
 async updateExternal(job:string,status:string,note:string,recipient='',proof=''){const {error}=await cloudhike.rpc('update_external_shipment',{_job:job,_status:status,_note:note,_recipient:recipient,_proof:proof});fail(error);},
 async reviewAllocation(allocation:string,action:'pick'|'pack'|'approve_quality'|'block_quality',note=''){
  const {error}=await cloudhike.rpc('review_supplier_allocation',{_allocation:allocation,_action:action,_note:note});fail(error);
 },
 async qualityBatches(pharmacy:string,branch:string|null,search:string,offset:number):Promise<SupplierQualityBatch[]>{
  const {data,error}=await cloudhike.rpc('supplier_quality_batches',{_pharmacy:pharmacy,_branch:branch,_search:search,_offset:offset});fail(error);return data??[];
 },
 async reviewBatch(batch:string,status:string,reason:string){
  const {error}=await cloudhike.rpc('review_batch_quality',{_batch:batch,_status:status,_reason:reason});fail(error);
 },
 async orders(pharmacy:string,branch:string|null,search:string,offset:number):Promise<SupplierOperationalOrder[]>{
  const {data,error}=await cloudhike.rpc('supplier_operational_orders',{_pharmacy:pharmacy,_branch:branch,_search:search,_offset:offset});fail(error);return data??[];
 },
};
