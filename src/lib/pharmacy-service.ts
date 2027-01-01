export interface StockCorrection {
  id:string; batch_id:string; product_name:string; batch_number:string; previous_quantity:number;
  counted_quantity:number; reason:string; status:'pending'|'approved'|'rejected'; created_at:string;
  requester_name:string|null; can_review:boolean;
}
export interface PettyCashEntry { id:string;kind:'received'|'paid_out';amount:number;entry_date:string;description:string;reference:string;revision:number;history:{at:string;previous:unknown;updated:{kind:string;amount:number;entry_date:string;description:string;reference:string}}[] }
export interface PettyCashSnapshot {opening:number;received:number;paid_out:number;total:number;entries:PettyCashEntry[]}
import { newStockUntil } from './new-stock';
import { notifyRoleChange } from './role-refresh';
import { adminOverviewRecordsSchema, type AdminOverviewRecords } from './admin-overview-records';
import type { DateRange } from './date-range';
import { allocateSaleNet } from './sales-intelligence';
import { businessHoursDraftSchema, businessHoursSnapshotSchema, businessHoursStatusSchema, type BusinessHoursDraft } from './business-hours-contract';
import { z } from 'zod';
import { orderStockSchema } from './order-stock';
import type { SupplierCustomer, SupplierSaleProduct, SupplierSale, SupplierSaleSummary, SupplierSalePayload, SupplierSaleDraft } from './supplier-sales';
import { businessProfileValues } from './business-profile';
import type { BusinessDayReport } from './business-hours';
import type { RecordedSubscription, RecordedAIRequest } from './admin-dashboard-metrics';
import { dailyCapabilities, type DashboardPeriod, type DailyDashboardData, type DailySale, type DailyPayment } from './daily-dashboard';
import {readOfflineCache,writeOfflineCache} from './offline-store';
import {readOfflineIdentity} from './offline-auth';
import type { CloudHikeClient } from '@/lib/cloudhike-client.types';
import { sendRecordEmail } from './management.functions';
import { manageDemoBusinesses } from './demo-cleanup.functions';
import { toast } from 'sonner';
import { cloudhike as typedCloudHike, readActiveWorkspace } from '@/lib/cloudhike-browser-client';
import {
  Pharmacy,
  Branch,
  Customer,
  ProductItem,
  InventoryBatch,
  Supplier,
  SaleTransaction,
  PurchaseOrder,
  ExpenseRecord,
  UserProfile,
  SupportTicket,
  AIFeatureState,
  AIRecommendationItem,
  SystemHealthItem,
  ActivityLogItem,
  SalesDataPoint,
  SubscriptionPlan,
  BusinessRegistration,
  SubscriptionPayment,
  RegistrationInput,
  UserRole,
  Workspace,
  WsBranch,
  WsStaff,
  WsInvite,
  MyInvitation,
  WsProduct,
  WsProductInput,
  WsBatch,
  WsSale,
  WsExpense
} from '@/lib/pharmacy-types';
import type { StaffRole } from './workspace';
import { resolveWorkspaceRole, selectWorkspace } from './workspace';
import { formatDateDeterministic } from './utils';
import { effectiveStatus, yearlyPrice } from './billing';
import type { EntryModule, EntryRow, EntryReferences } from './entry-model';
import { inventoryProducts } from './inventory-scope';
import type { AdminRoleContext, BusinessRoleAssignment } from './dashboard-roles';

// Rows are mapped defensively below (the source app tolerated several schema
// versions), so this layer reads through an untyped client.
const cloudhike = typedCloudHike as unknown as CloudHikeClient;

export class SupplierPurchasingService {
 static async snapshot(business:string,branch:string):Promise<import('./supplier-purchasing').PurchasingSnapshot>{
  const {data,error}=await cloudhike.rpc('supplier_purchasing_snapshot',{_business:business,_branch:branch});
  if(error)throw new Error(error.message);return data;
 }
 static async action(business:string,branch:string,action:string,payload:Record<string,unknown>,request:string):Promise<string>{
  const {data,error}=await cloudhike.rpc('supplier_purchasing_action',{_business:business,_branch:branch,_action:action,_payload:payload,_request:request});
  if(error){if(error.code==='NATIVE_CONNECTION_FAILED')throw new TypeError(error.message);throw new Error(error.message);}return data;
 }
}

export class AdminDemoService {
 static async registry():Promise<import('./demo-cleanup').DemoRegistry>{return await manageDemoBusinesses({data:{action:'list'}}) as unknown as import('./demo-cleanup').DemoRegistry;}
 static async mark(id:string,demo:boolean,confirmation:string){await manageDemoBusinesses({data:{action:'mark',id,demo,confirmation}});}
 static async preview(ids:string[]):Promise<import('./demo-cleanup').DemoPreview>{return await manageDemoBusinesses({data:{action:'preview',ids}}) as unknown as import('./demo-cleanup').DemoPreview;}
 static async remove(ids:string[],hash:string,request:string):Promise<import('./demo-cleanup').DemoCleanupResult>{return await manageDemoBusinesses({data:{action:'delete',ids,hash,confirmation:'DELETE DEMOS',request}}) as unknown as import('./demo-cleanup').DemoCleanupResult;}
 static async cleanup(job:string):Promise<import('./demo-cleanup').DemoCleanupResult>{return await manageDemoBusinesses({data:{action:'cleanup',job}}) as unknown as import('./demo-cleanup').DemoCleanupResult;}
}

export class PharmacyService {
  static async changeBusinessType(business: string, expected: 'pharmacy' | 'supplier', type: 'pharmacy' | 'supplier', request: string): Promise<void> {
    const { error } = await cloudhike.rpc('admin_change_business_type', { _business: business, _expected_type: expected, _type: type, _request: request });
    fail(error);
    notifyRoleChange();
  }
  static async checkoutSettings(): Promise<import('./subscription-checkout').CheckoutSettings> {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('get_subscription_checkout_settings');
    if(error)throw new Error(error.message); return data;
  }
  static async saveCheckoutSettings(s: import('./subscription-checkout').CheckoutSettings): Promise<void> {
    const {error}=await (typedCloudHike as CloudHikeClient).rpc('admin_save_checkout_settings',{_accounts:s.accounts,_qr_path:s.qr_path,_instructions:s.instructions});
    if(error)throw new Error(error.message);
  }
  static async uploadBillingQR(file:File): Promise<string> {
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Choose PNG, JPG or WebP up to 5 MB');
    const path=`qr-${crypto.randomUUID()}.${file.type==='image/jpeg'?'jpg':file.type.split('/')[1]}`;
    const {error}=await cloudhike.storage.from('billing-assets').upload(path,file,{contentType:file.type});
    if(error)throw new Error(error.message); return path;
  }
  static async billingQR(path:string): Promise<string> {
    const {data,error}=await cloudhike.storage.from('billing-assets').createSignedUrl(path,300);
    if(error)throw new Error(error.message);return data.signedUrl;
  }
  static async checkoutQuote(id:string,plan:string,months:number):Promise<import('./subscription-checkout').CheckoutQuote> {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('subscription_checkout_quote',{_pharmacy:id,_plan_slug:plan,_months:months});
    if(error)throw new Error(error.message);return data;
  }
  static async ownerBilling(id:string):Promise<BusinessRegistration> {
    const {data,error}=await cloudhike.from('pharmacies').select(this.registrationSelect).eq('id',id).single();
    if(error)throw new Error(error.message);
    const {data:auth,error:authError}=await cloudhike.auth.getUser();
    if(authError||data.owner_id!==auth.user?.id)throw new Error('Business owner required');
    return this.mapRegistration(data);
  }
  static async getAdminOverviewRecords(range: DateRange | null): Promise<AdminOverviewRecords> {
    const {data,error}=await cloudhike.rpc('admin_dashboard_records',{_from:range?.from??null,_to:range?.to??null});
    if(error)throw new Error(error.message);
    return adminOverviewRecordsSchema.parse(data);
  }
  static async getAdminProductSales(): Promise<{ id: string; productId: string; name: string; amount: number; createdAt: string }[]> {
    const { data, error } = await allRows((from, to) => cloudhike.from('sale_items')
      .select('id,product_id,total_price,sales!inner(created_at),products(name)').order('id').range(from, to));
    if (error) throw new Error(error.message);
    return data.map(row => {
      const product = Array.isArray(row.products) ? row.products[0] : row.products;
      const sale = Array.isArray(row.sales) ? row.sales[0] : row.sales;
      const amount = Number(row.total_price);
      if (!sale?.created_at || row.total_price == null || !Number.isFinite(amount)) throw new Error('Product sales data is incomplete');
      return { id: row.id, productId: row.product_id, name: product?.name ?? 'Deleted product', amount, createdAt: sale.created_at };
    });
  }
  static async getAdminRecordedHealth(): Promise<{ service: string; status: string; checkedAt: string | null }[]> {
    const { data, error } = await cloudhike.from('system_health_checks').select('service_name,status,last_checked_at').order('service_name');
    if (error) throw new Error(error.message);
    return (data ?? []).map(row => ({ service: row.service_name, status: String(row.status ?? 'Unknown'), checkedAt: row.last_checked_at }));
  }
  static async getPendingRecommendationCounts(): Promise<{ safety: number; restock: number }> {
    const [safety, inventory] = await Promise.all([
      cloudhike.from('ai_recommendations').select('id', { count: 'exact', head: true }).eq('status', 'pending').eq('category', 'safety'),
      cloudhike.from('ai_recommendations').select('id', { count: 'exact', head: true }).eq('status', 'pending').eq('category', 'inventory'),
    ]);
    if (safety.error || inventory.error) throw new Error(safety.error?.message ?? inventory.error?.message);
    if (safety.count === null || inventory.count === null) throw new Error('Recommendation counts unavailable');
    return { safety: safety.count, restock: inventory.count };
  }
  static async getConfirmedSubscriptionRevenue(): Promise<RecordedSubscription[]> {
    const { data, error } = await allRows((from, to) => cloudhike.from('subscription_payments')
      .select('id,amount_tzs,reviewed_at').eq('status', 'confirmed').order('id').range(from, to));
    if (error) throw new Error(error.message);
    return data.map(row => {
      const amount = Number(row.amount_tzs);
      if (row.amount_tzs == null || row.amount_tzs === '' || !Number.isFinite(amount) || amount < 0 || !row.reviewed_at || !Number.isFinite(Date.parse(row.reviewed_at))) throw new Error('Confirmed payment data is incomplete');
      return { id: row.id, amount, confirmedAt: row.reviewed_at };
    });
  }
  static async getRecordedCovloRequests(): Promise<RecordedAIRequest[]> {
    const { data, error } = await allRows((from, to) => cloudhike.from('covlo_usage_audits')
      .select('id,created_at').eq('status', 'completed').order('id').range(from, to));
    if (error) throw new Error(error.message);
    return data.map(row => ({ id: row.id, createdAt: row.created_at }));
  }
  // ==========================================
  // 1. PLANS & ENTITLEMENTS
  // ==========================================
  static async getPlans(options?: { publicOnly?: boolean }): Promise<SubscriptionPlan[]> {
    try {
      const { data, error } = options?.publicOnly ? await (async () => {
        const response = await fetch('/api/public/plans', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
        const result = await response.json();
        if (!response.ok || result.error || !Array.isArray(result.data)) throw new Error('Plans could not be loaded. Please try again.');
        return { data: result.data, error: null };
      })() : await cloudhike
        .from('subscription_plans')
        .select('*')
        .order('display_order', { ascending: true });

      if (error) throw new Error(error.message);

      if (!error && data && data.length > 0) {
        return data.map((d: any) => {
          const planCode = d.plan_code || d.slug || 'starter';
          let featureList: string[] = [];

          if (Array.isArray(d.features)) {
            featureList = d.features;
          } else if (typeof d.features === 'object' && d.features !== null) {
            const fMap: Record<string, string> = {
              pos: 'Core POS & inventory',
              inventory: 'Smart stock control',
              expiry_alerts: 'Expiry & low-stock alerts',
              email_support: 'Email support',
              reports: 'Reports & exports',
              supplier_orders: 'Supplier orders',
              prescription_assistant: 'Prescription (TTT/STT)',
              ai_mapping: 'Bulk medicine import (AI mapping)',
              delivery: 'Delivery management',
              priority_support: 'Priority support',
              advanced_analytics: 'Full AI analytics & forecasting',
              custom_integrations: 'Custom integrations (e.g. HIS/EMR)',
              dedicated_account_manager: 'Dedicated account manager',
              sla: 'SLA & training'
            };
            featureList = Object.keys(d.features)
              .filter((k) => d.features[k])
              .map((k) => fMap[k] || k.replace(/_/g, ' '));

            if (d.max_branches) featureList.unshift(`Up to ${d.max_branches} branch${d.max_branches > 1 ? 'es' : ''}`);
            if (d.max_employees) featureList.splice(1, 0, `Up to ${d.max_employees} employees`);
          }

          return {
            id: d.id,
            slug: planCode,
            name: d.plan_name || d.name || 'Plan',
            price_tzs_monthly: Number(d.monthly_price ?? d.price_tzs_monthly ?? 0),
            price_tzs_annual: d.price_tzs_annual != null ? Number(d.price_tzs_annual) : d.annual_price ? Math.round(d.annual_price / 12) : (d.monthly_price ? Math.round(d.monthly_price * 0.8) : 0),
            max_branches: d.max_branches ?? 999,
            max_employees: d.max_employees ?? 999,
            has_ai_insights: Boolean(d.has_ai_insights || d.features?.prescription_assistant || d.features?.advanced_analytics),
            has_prescription_stt_ttt: Boolean(d.has_prescription_stt_ttt || d.features?.prescription_assistant),
            has_advanced_ai_forecasting: Boolean(d.has_advanced_ai_forecasting || d.features?.advanced_analytics),
            has_bulk_import_ocr: Boolean(d.has_bulk_import_ocr || d.features?.ai_mapping),
            has_delivery_management: Boolean(d.has_delivery_management || d.features?.delivery),
            support_tier: d.support_tier || (d.features?.priority_support ? 'Priority Support' : d.features?.dedicated_account_manager ? 'Dedicated Account Manager' : 'Email Support'),
            features: featureList.length > 0 ? featureList : ['Core POS', 'Expiry alerts', 'Standard support']
          };
        });
      }
    } catch (e) {
      console.warn('Failed to load plans from CloudHike:', e);
      throw new Error('Plans could not be loaded. Please try again.');
    }
    return [];
  }

  // ==========================================
  // 2. PHARMACIES (TENANTS)
  // ==========================================
  static async getPharmacies(): Promise<Pharmacy[]> {
    const { data, error } = await cloudhike
      .from('pharmacies')
      .select('*, subscription_plans!pharmacies_plan_id_fkey(name, slug)')
      .order('created_at', { ascending: false });

    fail(error);
    if (!Array.isArray(data)) throw new Error('The business registry returned an invalid response. Try again.');
    return data.map((d: any) => ({
        id: d.id,
        name: d.name || d.display_name || d.legal_name || 'Pharmacy',
        business_type: d.business_type === 'supplier' ? 'supplier' : 'pharmacy',
        registration_number: d.registration_number || '',
        tax_number: d.tax_number || '',
        owner_name: d.owner_name || 'Owner',
        owner_email: d.email || '',
        plan: (d.subscription_plans?.name || d.plan_name || 'Unassigned') as any,
        plan_slug: d.subscription_plans?.slug || d.plan_slug || 'starter',
        subscription_status: effectiveStatus(d),
        registered_at: formatDateDeterministic(d.created_at),
        status: (['active', 'trial'].includes(effectiveStatus(d))) ? 'Active' : (d.status === 'suspended' ? 'Suspended' : 'Pending'),
        sales_total: d.sales_total || 0,
        branches_count: d.branches_count || 1,
        employees_count: d.employees_count || 3,
        city: d.city || 'Dar es Salaam',
        phone: d.phone || '+255 700 000 000',
        address: d.address || ''
    }));
  }

  static async addPharmacy(pharmacy: Partial<Pharmacy>): Promise<{ data: Pharmacy | null; error: string | null }> {
    try {
      const payload: any = {
        name: pharmacy.name,
        email: pharmacy.owner_email,
        phone: pharmacy.phone,
        city: pharmacy.city || 'Dar es Salaam',
        status: 'active'
      };

      const { data, error } = await cloudhike.from('pharmacies').insert(payload).select().single();
      if (error) {
        return { data: null, error: error.message };
      }
      if(data.email)try{await sendRecordEmail({data:{kind:'pharmacies',id:data.id,invite:false}});}catch(e){toast.error(e instanceof Error?e.message:'Business saved; confirmation email failed.');}

      return {
        data: {
          id: data.id,
          name: data.name,
          owner_name: pharmacy.owner_name || 'Owner',
          owner_email: data.email,
          plan: 'Standard',
          plan_slug: 'starter',
          registered_at: formatDateDeterministic(data.created_at),
          status: 'Active',
          sales_total: 0,
          branches_count: 1,
          employees_count: 2,
          city: data.city,
          phone: data.phone
        },
        error: null
      };
    } catch (err: any) {
      return { data: null, error: err.message || 'Operation failed' };
    }
  }

  static async togglePharmacyStatus(id: string, currentStatus: string): Promise<boolean> {
    try {
      const nextStatus = currentStatus === 'Active' ? 'suspended' : 'active';
      const { error } = await cloudhike.from('pharmacies').update({ status: nextStatus }).eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }

  // ==========================================
  // 3. CUSTOMERS
  // ==========================================
  static async getCustomers(): Promise<Customer[]> {
    try {
      const { data, error } = await cloudhike
        .from('customers')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data.map((c: any) => ({
          id: c.id,
          pharmacy_id: c.pharmacy_id,
          full_name: c.full_name || 'Unnamed Customer',
          phone: c.phone || '—',
          email: c.email || '—',
          address: c.address || '—',
          allergies: c.allergies || 'None recorded',
          chronic_conditions: c.chronic_conditions || 'None recorded',
          purchases_count: c.purchases_count || 0,
          total_spent: c.total_spent || 0,
          created_at: formatDateDeterministic(c.created_at)
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch customers:', e);
    }
    return [];
  }

  static async addCustomer(customer: Partial<Customer>): Promise<{ data: Customer | null; error: string | null }> {
    try {
      const payload: any = {
        full_name: customer.full_name,
        phone: customer.phone,
        email: customer.email,
        address: customer.address,
        allergies: customer.allergies,
        chronic_conditions: customer.chronic_conditions
      };
      if (customer.pharmacy_id) {
        payload.pharmacy_id = customer.pharmacy_id;
      }

      const { data, error } = await cloudhike.from('customers').insert(payload).select().single();
      if (error) {
        return { data: null, error: error.message };
      }
      if(data.email)try{await sendRecordEmail({data:{kind:'customers',id:data.id,invite:false}});}catch(e){toast.error(e instanceof Error?e.message:'Customer saved; confirmation email failed.');}

      return {
        data: {
          id: data.id,
          pharmacy_id: data.pharmacy_id,
          full_name: data.full_name,
          phone: data.phone || '—',
          email: data.email || '—',
          address: data.address || '—',
          allergies: data.allergies || 'None recorded',
          chronic_conditions: data.chronic_conditions || 'None recorded',
          purchases_count: 0,
          total_spent: 0,
          created_at: formatDateDeterministic(data.created_at)
        },
        error: null
      };
    } catch (err: any) {
      return { data: null, error: err.message || 'Operation failed' };
    }
  }

  static async deleteCustomer(id: string): Promise<boolean> {
    try {
      const { error } = await cloudhike.from('customers').delete().eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }

  // ==========================================
  // 4. BRANCHES
  // ==========================================
  static async getBranches(): Promise<Branch[]> {
    try {
      const { data, error } = await cloudhike
        .from('branches')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data.map((b: any) => ({
          id: b.id,
          pharmacy_id: b.pharmacy_id,
          name: b.name,
          code: b.code || 'MAIN',
          address: b.address || '',
          phone: b.phone || '',
          manager_id: b.manager_id,
          is_main: Boolean(b.is_main),
          is_active: Boolean(b.is_active !== false),
          created_at: formatDateDeterministic(b.created_at)
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch branches:', e);
    }
    return [];
  }

  static async addBranch(branch: Partial<Branch>): Promise<{ data: Branch | null; error: string | null }> {
    try {
      const payload: any = {
        pharmacy_id: branch.pharmacy_id,
        name: branch.name,
        code: branch.code,
        address: branch.address,
        phone: branch.phone,
        is_main: branch.is_main || false,
        is_active: true
      };

      const { data, error } = await cloudhike.from('branches').insert(payload).select().single();
      if (error) {
        return { data: null, error: error.message };
      }
      return {
        data: {
          id: data.id,
          pharmacy_id: data.pharmacy_id,
          name: data.name,
          code: data.code,
          address: data.address,
          phone: data.phone,
          is_main: data.is_main,
          is_active: data.is_active,
          created_at: formatDateDeterministic(data.created_at)
        },
        error: null
      };
    } catch (err: any) {
      return { data: null, error: err.message };
    }
  }

  // ==========================================
  // 5. PRODUCTS & CATALOGUE
  // ==========================================
  static async getProducts(): Promise<ProductItem[]> {
    try {
      const { data, error } = await allRows((from,to)=>cloudhike.from('products').select('*').order('id').range(from,to));

      if (!error && data) {
        const images=await signProductImages(data.map(p=>p.image_url).filter((p):p is string=>!!p));
        const signed=new Map(images.map(p=>[p.path,p.signedUrl]));
        return data.map((p: any) => ({
          strength:p.strength??'',dosage_form:p.dosage_form??'',image_path:p.image_url??null,image_src:p.image_url?signed.get(p.image_url)??null:null,
          id: p.id,
          pharmacy_id: p.pharmacy_id,
          name: p.name,
          generic_name: p.generic_name || '',
          category: p.category_id ? 'General' : 'Prescription',
          dosage: p.dosage_form ? `${p.strength || ''} ${p.dosage_form}`.trim() : (p.dosage || '500mg'),
          sku: p.sku || 'SKU-001',
          barcode: p.barcode,
          units_sold: p.units_sold || 0,
          total_sales: p.total_sales || 0,
          stock_quantity: p.stock_quantity ?? 100,
          min_stock: p.min_stock_level ?? 10,
          cost_price: Number(p.cost_price || 0),
          selling_price: Number(p.selling_price || 0),
          is_prescription_required: Boolean(p.is_prescription_required),
          is_active: Boolean(p.is_active !== false),
          expiry_date: p.expiry_date || '2027-12-31'
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch products:', e);
    }
    return [];
  }

  static async addProduct(product: Partial<ProductItem>): Promise<{ data: ProductItem | null; error: string | null }> {
    try {
      const payload: any = {
        name: product.name,
        generic_name: product.generic_name,
        sku: product.sku || 'SKU-' + Math.floor(Math.random() * 9000 + 1000),
        dosage_form: product.dosage || 'Tablets',
        strength: product.dosage || '500mg',
        cost_price: product.cost_price || 0,
        selling_price: product.selling_price || 1000,
        min_stock_level: product.min_stock || 10,
        is_prescription_required: Boolean(product.is_prescription_required),
        is_active: true
      };
      if (product.pharmacy_id) {
        payload.pharmacy_id = product.pharmacy_id;
      }

      const { data, error } = await cloudhike.from('products').insert(payload).select().single();
      if (error) {
        return { data: null, error: error.message };
      }
      return {
        data: {
          id: data.id,
          pharmacy_id: data.pharmacy_id,
          name: data.name,
          generic_name: data.generic_name,
          category: 'General',
          dosage: data.dosage_form,
          sku: data.sku,
          units_sold: 0,
          total_sales: 0,
          stock_quantity: 0,
          min_stock: data.min_stock_level,
          cost_price: data.cost_price,
          selling_price: data.selling_price,
          is_active: data.is_active,
          expiry_date: '2027-12-31'
        },
        error: null
      };
    } catch (err: any) {
      return { data: null, error: err.message };
    }
  }

  // ==========================================
  // 6. INVENTORY BATCHES
  // ==========================================
  static async getInventoryBatches(): Promise<InventoryBatch[]> {
    try {
      const { data, error } = await cloudhike
        .from('inventory_batches')
        .select('*, products(name)')
        .order('expiry_date', { ascending: true });

      if (!error && data) {
        return data.map((b: any) => {
          const exp = new Date(b.expiry_date);
          const now = new Date();
          const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 3600 * 24));
          return {
            id: b.id,
            pharmacy_id: b.pharmacy_id,
            branch_id: b.branch_id,
            product_id: b.product_id,
            product_name: b.products?.name || b.product_name || 'Medicine Formulation',
            batch_number: b.batch_number,
            quantity: b.quantity || 0,
            cost_per_unit: Number(b.cost_per_unit || 0),
            expiry_date: b.expiry_date,
            received_date: b.received_date,
            days_to_expiry: diffDays
          };
        });
      }
    } catch (e) {
      console.warn('Failed to fetch batches:', e);
    }
    return [];
  }

  // ==========================================
  // 7. ORDERS & SALES (POS)
  // ==========================================
  static async getSales(): Promise<SaleTransaction[]> {
    try {
      const { data, error } = await cloudhike
        .from('sales')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data.map((s: any) => ({
          id: s.id,
          pharmacy_id: s.pharmacy_id,
          branch_id: s.branch_id,
          customer_id: s.customer_id,
          invoice_number: s.invoice_number || `INV-${s.id.slice(0, 6).toUpperCase()}`,
          subtotal: Number(s.subtotal || 0),
          discount: Number(s.discount || 0),
          tax: Number(s.tax || 0),
          total: Number(s.total || s.total_amount || 0),
          payment_status: s.payment_status || 'completed',
          payment_method: s.payment_method || 'cash',
          created_at: formatDateDeterministic(s.created_at)
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch sales:', e);
    }
    return [];
  }

  // ==========================================
  // 8. PURCHASES & SUPPLIER ORDERS
  // ==========================================
  static async getPurchases(): Promise<PurchaseOrder[]> {
    try {
      const { data, error } = await cloudhike
        .from('purchase_orders')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data.map((po: any) => ({
          id: po.id,
          pharmacy_id: po.pharmacy_id,
          supplier_id: po.supplier_id,
          supplier_name: po.supplier_name || 'Pharmaceutical Supplier',
          order_number: po.order_number || `PO-${po.id.slice(0, 6).toUpperCase()}`,
          status: po.status || 'ordered',
          total_amount: Number(po.total_amount || 0),
          order_date: po.order_date || '2026-11-01',
          expected_delivery_date: po.expected_delivery_date,
          received_date: po.received_date,
          created_at: formatDateDeterministic(po.created_at)
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch purchases:', e);
    }
    return [];
  }

  // ==========================================
  // 9. SUPPLIERS
  // ==========================================
  static async getSuppliers(): Promise<Supplier[]> {
    try {
      const { data, error } = await cloudhike
        .from('suppliers')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data.map((sup: any) => ({
          id: sup.id,
          pharmacy_id: sup.pharmacy_id,
          name: sup.name,
          contact_name: sup.contact_name || '—',
          email: sup.email || '—',
          phone: sup.phone || '—',
          address: sup.address || '—',
          tax_id: sup.tax_id || '—',
          is_active: Boolean(sup.is_active !== false),
          created_at: formatDateDeterministic(sup.created_at)
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch suppliers:', e);
    }
    return [];
  }

  static async addSupplier(supplier: Partial<Supplier>): Promise<{ data: Supplier | null; error: string | null }> {
    try {
      const payload: any = {
        name: supplier.name,
        contact_name: supplier.contact_name,
        email: supplier.email,
        phone: supplier.phone,
        address: supplier.address,
        tax_id: supplier.tax_id,
        is_active: supplier.is_active ?? true
      };
      if (supplier.pharmacy_id) {
        payload.pharmacy_id = supplier.pharmacy_id;
      }

      const { data, error } = await cloudhike.from('suppliers').insert(payload).select().single();
      if (error) {
        return { data: null, error: error.message };
      }
      if(data.email)try{await sendRecordEmail({data:{kind:'suppliers',id:data.id,invite:false}});}catch(e){toast.error(e instanceof Error?e.message:'Supplier saved; confirmation email failed.');}
      return {
        data: {
          id: data.id,
          pharmacy_id: data.pharmacy_id,
          name: data.name,
          contact_name: data.contact_name,
          email: data.email,
          phone: data.phone,
          address: data.address,
          tax_id: data.tax_id,
          is_active: data.is_active,
          created_at: formatDateDeterministic(data.created_at)
        },
        error: null
      };
    } catch (err: any) {
      return { data: null, error: err.message };
    }
  }

  // ==========================================
  // 10. EXPENSES
  // ==========================================
  static async getExpenses(): Promise<ExpenseRecord[]> {
    const identity=await readOfflineIdentity().catch(()=>null);
    const cacheKey=identity?`admin-expenses:${identity.user.id}`:null;
    if(typeof navigator!=='undefined'&&!navigator.onLine&&cacheKey)return await readOfflineCache<ExpenseRecord[]>(cacheKey)??[];
    try {
      const { data, error } = await cloudhike
        .from('expenses')
        .select('*')
        .order('expense_date', { ascending: false });

      if (!error && data) {
        const mapped:ExpenseRecord[]=data.map((exp: any) => ({
          id: exp.id,
          pharmacy_id: exp.pharmacy_id,
          category: exp.category || 'General',
          amount: Number(exp.amount || 0),
          description: exp.description || '—',
          expense_date: exp.expense_date || '2026-11-01',
          created_at: formatDateDeterministic(exp.created_at)
        }));
        if(cacheKey)await writeOfflineCache(cacheKey,mapped).catch(()=>{});
        return mapped;
      }
    } catch (e) {
      console.warn('Failed to fetch expenses:', e);
    }
    return [];
  }

  static async addExpense(expense: Partial<ExpenseRecord>): Promise<{ data: ExpenseRecord | null; error: string | null }> {
    try {
      const payload: any = {
        category: expense.category || 'General',
        amount: expense.amount || 0,
        description: expense.description || '',
        expense_date: expense.expense_date || new Date().toISOString().slice(0, 10)
      };
      if (expense.pharmacy_id) {
        payload.pharmacy_id = expense.pharmacy_id;
      }

      const { data, error } = await cloudhike.from('expenses').insert(payload).select().single();
      if (error) {
        return { data: null, error: error.message };
      }
      return {
        data: {
          id: data.id,
          pharmacy_id: data.pharmacy_id,
          category: data.category,
          amount: data.amount,
          description: data.description,
          expense_date: data.expense_date,
          created_at: formatDateDeterministic(data.created_at)
        },
        error: null
      };
    } catch (err: any) {
      return { data: null, error: err.message };
    }
  }

  // ==========================================
  // 11. USERS & ROLES
  // ==========================================
  static async getUsers(): Promise<UserProfile[]> {
    try {
      const [{ data, error }, { data: roleRows }, {data:businessRows,error:businessError}, {data:membershipRows,error:membershipError}] = await Promise.all([
        cloudhike.from('profiles').select('*').order('created_at', { ascending: false }),
        cloudhike.from('user_roles').select('user_id, role'),
        cloudhike.from('pharmacies').select('id,name,business_type,owner_id'),
        cloudhike.from('pharmacy_memberships').select('user_id,pharmacy_id,role,is_active,employment_status,pharmacy_access_roles(name)')
      ]);
      fail(businessError);fail(membershipError);

      if (!error && data) {
        const rolesByUser = new Map<string, string[]>();
        (roleRows || []).forEach((r: any) => {
          rolesByUser.set(r.user_id, [...(rolesByUser.get(r.user_id) || []), r.role]);
        });
        return data.map((u: any) => {
          const roles = rolesByUser.get(u.id) || [];
          const isAdmin = roles.includes('super_admin');
          return {
            id: u.id,
            email: u.email,
            full_name: u.full_name || 'Platform User',
            phone: u.phone || '—',
            avatar_url: u.avatar_url,
            system_role: (isAdmin ? 'super_admin' : roles[0] || null) as UserProfile['system_role'],
            business_assignments: [
              ...(businessRows??[]).filter(b=>b.owner_id===u.id).map(b=>({business_id:b.id,business_name:b.name,role:'owner',label:b.business_type==='supplier'?'Supplier Owner':'Business Owner',active:true})),
              ...(membershipRows??[]).filter(m=>m.user_id===u.id && !(businessRows??[]).some(b=>b.id===m.pharmacy_id&&b.owner_id===u.id)).map((m:any)=>({business_id:m.pharmacy_id,business_name:(businessRows??[]).find(b=>b.id===m.pharmacy_id)?.name??'Business unavailable',role:m.role,label:m.pharmacy_access_roles?.name??m.role,active:m.is_active!==false&&m.employment_status!=='inactive'})),
            ],
            is_super_admin: isAdmin,
            created_at: formatDateDeterministic(u.created_at)
          };
        });
      }
    } catch (e) {
      console.warn('Failed to fetch users:', e);
    }
    return [];
  }

  static async setUserRole(userId: string, role: UserRole): Promise<void> {
    const { error } = await cloudhike.rpc('admin_set_user_role', { _user_id: userId, _role: role as any });
    if (error) throw new Error(error.message);
    notifyRoleChange();
  }
  static async businessRoleContext(userId: string): Promise<AdminRoleContext[]> {
    const {data,error}=await cloudhike.rpc('admin_business_role_context',{_user:userId});fail(error);return data ?? [];
  }
  static async assignBusinessRole(input: BusinessRoleAssignment): Promise<void> {
    const {error}=await cloudhike.rpc('admin_assign_business_role',{_user:input.userId,_pharmacy:input.pharmacyId,_role:input.role,_branches:input.branchIds,
      _organization:input.organization,_active:input.active,_replacement_owner:input.replacementOwnerId || null,_remove_platform_admin:input.removePlatformAdmin});fail(error);
    notifyRoleChange();
  }
  static async dashboardRoleStamp(): Promise<string> {
    const {data,error}=await cloudhike.rpc('my_dashboard_roles');fail(error);return JSON.stringify(data);
  }

  // ==========================================
  // 12. AI FEATURES
  // ==========================================
  static async getAIFeatures(): Promise<AIFeatureState[]> {
    try {
      const { data, error } = await cloudhike.from('ai_features').select('*').order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        return data.map((d: any) => ({
          id: d.id,
          slug: d.slug,
          name: d.name,
          description: d.description,
          is_enabled: d.is_enabled ?? true,
          category: d.category || 'general'
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch AI features:', e);
    }
    return [];
  }

  static async toggleAIFeature(slug: string, currentVal: boolean): Promise<boolean> {
    try {
      const { error } = await cloudhike
        .from('ai_features')
        .update({ is_enabled: !currentVal, updated_at: new Date().toISOString() })
        .eq('slug', slug);
      return !error;
    } catch {
      return false;
    }
  }

  // ==========================================
  // 13. AI RECOMMENDATIONS
  // ==========================================
  static async getRecommendations(): Promise<AIRecommendationItem[]> {
    try {
      const { data, error } = await cloudhike
        .from('ai_recommendations')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        return data.map((r: any) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          category: r.category || 'inventory',
          severity: r.severity || 'action',
          badge_label: (r.severity || 'action').toUpperCase(),
          badge_color: r.severity || 'action',
          created_at: formatDateDeterministic(r.created_at),
          status: r.status || 'pending'
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch recommendations:', e);
    }
    return [];
  }

  static async resolveRecommendation(id: string): Promise<boolean> {
    try {
      const { error } = await cloudhike
        .from('ai_recommendations')
        .update({ status: 'resolved' })
        .eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }

  // ==========================================
  // 14. SYSTEM HEALTH
  // ==========================================
  static async getSystemHealth(): Promise<SystemHealthItem[]> {
    try {
      const { data, error } = await cloudhike
        .from('system_health_checks')
        .select('*');

      if (!error && data && data.length > 0) {
        return data.map((h: any) => ({
          service: h.service_name || 'Service',
          status: (h.status === 'operational' || h.status === 'Operational') ? 'Operational' : (h.status === 'degraded' ? 'Degraded' : 'Down'),
          latency: `${h.response_time_ms || 15}ms`,
          last_check: 'Just now'
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch system health:', e);
    }
    return [
      { service: 'Application', status: 'Operational', latency: '12ms', last_check: 'Just now' },
      { service: 'Database', status: 'Operational', latency: '18ms', last_check: 'Just now' },
      { service: 'Storage', status: 'Operational', latency: '24ms', last_check: 'Just now' },
      { service: 'Background Jobs', status: 'Operational', latency: '8ms', last_check: 'Just now' },
      { service: 'Email Service', status: 'Operational', latency: '45ms', last_check: 'Just now' },
      { service: 'Payment Gateway', status: 'Operational', latency: '32ms', last_check: 'Just now' }
    ];
  }

  // ==========================================
  // 15. AUDIT LOGS
  // ==========================================
  static async getAuditLogs(): Promise<ActivityLogItem[]> {
    try {
      const { data, error } = await cloudhike
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(25);

      if (!error && data && data.length > 0) {
        return data.map((a: any) => ({
          id: a.id,
          title: `${a.action}: ${a.entity} ${a.entity_id ? '#' + a.entity_id.slice(0, 8) : ''}`,
          time: formatDateDeterministic(a.created_at),
          type: 'system'
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch audit logs:', e);
    }
    return [];
  }

  // ==========================================
  // 16. SUPPORT TICKETS
  // ==========================================
  static async getSupportTickets(): Promise<SupportTicket[]> {
    try {
      const { data, error } = await cloudhike
        .from('support_tickets')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data.map((t: any) => ({
          id: t.id,
          pharmacy_id: t.pharmacy_id,
          ticket_number: t.ticket_number || `TICK-${t.id.slice(0, 6).toUpperCase()}`,
          subject: t.subject,
          description: t.description || '',
          category: t.category || 'technical',
          priority: t.priority || 'medium',
          status: t.status || 'open',
          created_at: formatDateDeterministic(t.created_at)
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch support tickets:', e);
    }
    return [];
  }

  static async createSupportTicket(ticket: Partial<SupportTicket>): Promise<{ data: SupportTicket | null; error: string | null }> {
    try {
      const payload: any = {
        ticket_number: `TICK-${Math.floor(Math.random() * 90000 + 10000)}`,
        subject: ticket.subject,
        description: ticket.description,
        category: ticket.category || 'technical',
        priority: ticket.priority || 'medium',
        status: 'open'
      };
      if (ticket.pharmacy_id) {
        payload.pharmacy_id = ticket.pharmacy_id;
      }

      const { data, error } = await cloudhike.from('support_tickets').insert(payload).select().single();
      if (error) {
        return { data: null, error: error.message };
      }
      return {
        data: {
          id: data.id,
          pharmacy_id: data.pharmacy_id,
          ticket_number: data.ticket_number,
          subject: data.subject,
          description: data.description,
          category: data.category,
          priority: data.priority,
          status: data.status,
          created_at: formatDateDeterministic(data.created_at)
        },
        error: null
      };
    } catch (err: any) {
      return { data: null, error: err.message };
    }
  }

  // ==========================================
  // REGISTRATIONS, APPROVALS & YEARLY BILLING
  // ==========================================
  private static readonly registrationSelect =
    '*, subscription_plans!pharmacies_plan_id_fkey(name, slug, price_tzs_monthly, price_tzs_annual), subscription_payments(*)';

  private static mapRegistration(d: any): BusinessRegistration {
    const plan = d.subscription_plans || {};
    const payments: SubscriptionPayment[] = (d.subscription_payments || [])
      .map((p: any) => ({
        id: p.id,
        pharmacy_id: p.pharmacy_id,
        plan_id: p.plan_id ?? null,
        amount_tzs: Number(p.amount_tzs) || 0,
        period_months: Number(p.period_months) || 12,
        checkout_details: p.checkout_details ?? null,
        method: p.method || 'mobile_money',
        reference: p.reference ?? null,
        receipt_path: p.receipt_path ?? null,
        status: p.status,
        review_note: p.review_note ?? null,
        created_at: p.created_at,
        reviewed_at: p.reviewed_at ?? null,
      }))
      .sort((a: SubscriptionPayment, b: SubscriptionPayment) => b.created_at.localeCompare(a.created_at));
    return {
      id: d.id,
      name: d.name,
      business_subdomain: d.business_subdomain,
      business_type: d.business_type === 'supplier' ? 'supplier' : 'pharmacy',
      account_type: d.settings?.account_type??d.business_type,
      business_category: d.settings?.business_category??'Medicine',
      owner_id: d.owner_id ?? null,
      owner_name: d.owner_name ?? null,
      email: d.email ?? null,
      phone: d.phone ?? null,
      city: d.city ?? null,
      address: d.address ?? null,
      registration_number: d.registration_number ?? null,
      tax_number: d.tax_number ?? null,
      plan_id: d.plan_id ?? null,
      plan_slug: plan.slug || 'starter',
      plan_name: plan.name || 'No plan',
      yearly_price: yearlyPrice({
        slug: plan.slug || '',
        price_tzs_monthly: Number(plan.price_tzs_monthly) || 0,
        price_tzs_annual: Number(plan.price_tzs_annual) || 0,
      }),
      billing_choice: d.billing_choice === 'annual' || d.billing_choice === 'monthly' ? d.billing_choice : 'trial',
      status: d.status,
      effective_status: effectiveStatus(d),
      trial_ends_at: d.trial_ends_at ?? null,
      subscription_ends_at: d.subscription_ends_at ?? null,
      approved_at: d.approved_at ?? null,
      review_note: d.review_note ?? null,
      created_at: d.created_at,
      payments,
    };
  }

  static async getMyBusiness(userId: string): Promise<BusinessRegistration | null> {
    const { data, error } = await cloudhike
      .from('pharmacies')
      .select(this.registrationSelect)
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? this.mapRegistration(data) : null;
  }

  static async getRegistrations(): Promise<BusinessRegistration[]> {
    const { data, error } = await cloudhike
      .from('pharmacies')
      .select(this.registrationSelect)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((d: any) => this.mapRegistration(d));
  }

  static async submitRegistration(input: RegistrationInput): Promise<string> {
    const { data, error } = await cloudhike.rpc('submit_registration', { _payload: input });
    if (error) throw new Error(error.message);
    return data as string;
  }

  static async submitPayment(args: {
    userId: string;
    pharmacyId: string;
    planSlug: string;
    method: string;
    reference: string;
    file?: File | null;
    months?: number;
    expectedAmount?: number;
  }): Promise<void> {
    let receiptPath = '';
    if (args.file) {
      const safe = args.file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
      receiptPath = `${args.userId}/${Date.now()}-${safe}`;
      const { error: upErr } = await cloudhike.storage
        .from('payment-receipts')
        .upload(receiptPath, args.file, { contentType: args.file.type || 'application/octet-stream' });
      if (upErr) throw new Error(`Receipt upload failed: ${upErr.message}`);
    }
    const quote = args.expectedAmount ?? (await this.checkoutQuote(args.pharmacyId,args.planSlug,args.months??12)).amount;
    const { error } = await (typedCloudHike as CloudHikeClient).rpc('submit_subscription_checkout', {
      _pharmacy: args.pharmacyId,
      _plan_slug: args.planSlug,
      _months: args.months??12,
      _expected_amount: quote,
      _method: args.method,
      _reference: args.reference,
      _receipt_path: receiptPath,
    });
    if (error) throw new Error(error.message);
  }

  static async reviewRegistration(pharmacyId: string, decision: 'approve' | 'reject', note?: string): Promise<void> {
    const { error } = await cloudhike.rpc('review_registration', {
      _pharmacy_id: pharmacyId,
      _decision: decision,
      _note: note || null,
    });
    if (error) throw new Error(error.message);
  }

  static async reviewPayment(paymentId: string, decision: 'confirm' | 'reject', note?: string): Promise<void> {
    const { error } = await cloudhike.rpc('review_subscription_payment', {
      _payment_id: paymentId,
      _decision: decision,
      _note: note || null,
    });
    if (error) throw new Error(error.message);
  }

  static async setSubscription(args: ReturnType<typeof import('./admin-subscription').subscriptionChange>): Promise<void> {
    const {error} = await (typedCloudHike as CloudHikeClient).rpc('admin_set_subscription',args);
    if(error)throw new Error(error.message);
  }

  static async extendTrial(pharmacyId: string, days: number): Promise<void> {
    const { error } = await cloudhike.rpc('extend_trial', { _pharmacy_id: pharmacyId, _days: days });
    if (error) throw new Error(error.message);
  }

  static async getReceiptUrl(path: string): Promise<string> {
    const { data, error } = await cloudhike.storage.from('payment-receipts').createSignedUrl(path, 600);
    if (error || !data) throw new Error(error?.message || 'Receipt not available');
    return data.signedUrl;
  }
}

export interface EnterprisePreviewRow {row:number;product_id:string|null;create_product?:boolean;sku:string|null;name:string;code:string;cost:number|null;retail:number|null;wholesale:number|null;quantity:number|null;total_cost:number|null;batch_number:string;expiry_date:string;barcode?:string|null;category?:string|null;min_stock?:number|null;errors:string[]}
export interface EnterprisePreview {revision:number;valid:boolean;rows:EnterprisePreviewRow[]}
export class EnterpriseService {
  static products(business:string,branch:string){return this.call<{id:string;name:string;sku:string|null;strength?:string;unit_of_measurement?:string;packaging?:string;barcode?:string;cost_price:number;selling_price:number;wholesale_price:number;quantity:number}[]>('enterprise_product_choices',{_business:business,_branch:branch});}
  private static async call<T>(name:string,args:Record<string,unknown>):Promise<T>{const {data,error}=await (typedCloudHike as CloudHikeClient).rpc(name,args);fail(error);return data as T;}
  static businesses(){return this.call<import('./enterprise-elite').EnterpriseBusiness[]>('enterprise_configuration',{_business:null});}
  static save(business:string,revision:number,input:object,request:string){
    const fields=['active','ends_at','features','max_branches','max_employees','ai_monthly_tokens','price_tzs','billing_period','retail_markup','wholesale_markup','allow_price_override','code_mode','note'];
    const payload=Object.fromEntries(Object.entries(input).filter(([key])=>fields.includes(key)));
    return this.call<import('./enterprise-elite').EnterpriseConfiguration>('admin_save_enterprise',{_business:business,_revision:revision,_payload:payload,_request:request});
  }
  static preview(business:string,branch:string,kind:'products'|'stock',rows:Record<string,string>[],defaults:Record<string,string>,feature='custom_imports'){
    return this.call<EnterprisePreview>('enterprise_import_preview',{_business:business,_branch:branch,_kind:kind,_rows:rows,_defaults:defaults,_feature:feature});
  }
  static commit(business:string,branch:string,kind:'products'|'stock',rows:Record<string,string>[],defaults:Record<string,string>,feature:string,revision:number,request:string){
    return this.call<{id:string;saved:number}>('enterprise_commit_import',{_business:business,_branch:branch,_kind:kind,_rows:rows,_defaults:defaults,_feature:feature,_revision:revision,_request:request});
  }
}

export class EntryService {
  static async categoryChoices(pid: string): Promise<EntryReferences['category_name']> {
    const { data, error } = await allRows((a,b) => cloudhike.from('categories').select('name,is_active').eq('pharmacy_id',pid).order('id').range(a,b));
    fail(error);
    return (data ?? []).filter((c: {is_active?: boolean | null}) => c.is_active !== false).map((c: {name: string}) => ({value:c.name,label:c.name}));
  }
  static async registerBusiness(row: Record<string,string>) {
    const {data,error}=await cloudhike.rpc('admin_register_business',{_payload:row});fail(error);if(row['email'])try{await sendRecordEmail({data:{kind:'pharmacies',id:String(data),invite:false}});}catch(e){toast.error(e instanceof Error?e.message:'Business saved; confirmation email failed.');}return String(data);
  }
  static workspaceProduct(row:EntryRow):WsProduct {
    return {product_type:row['product_type']==='Service'?'Service':'Stockable',branch_id:row['branch_id']||null,id:row['id']??'',name:row['name']??'',generic_name:row['generic_name']??'',category:row['category_name']??'',sku:row['sku']??'',barcode:row['barcode']??'',dosage_form:row['dosage_form']??'',strength:row['strength']??'',cost_price:Number(row['cost_price']||0),selling_price:Number(row['selling_price']||0),min_stock_level:Number(row['min_stock_level']||0),is_active:row['is_active']!=='false',is_prescription_required:row['is_prescription_required']==='true',image_path:row['image_url']||null,image_src:null,stock:0,stock_by_branch:{},branch_ids:[],nearest_expiry:null,created_at:row['created_at']??new Date().toISOString()};
  }
  static async staffDetails(pid:string) {
    const {data,error}=await cloudhike.from('pharmacy_memberships').select('*').eq('pharmacy_id',pid);fail(error);return data ?? [];
  }
  static async updateStaff(pid:string,id:string,row:EntryRow) {
    const {error}=await cloudhike.rpc('update_staff_details',{_pharmacy:pid,_membership:id,_row:row});fail(error);
  }
  static async list(pid: string, module: EntryModule, branchId?: string): Promise<(EntryRow & { id: string })[]> {
    const tables = { products: 'products', batches: 'inventory_batches', branches: 'branches', categories: 'categories', suppliers: 'suppliers', staff: 'pharmacy_invites', settings: 'pharmacies' };
    const { data, error } = module === 'products' ? await allRows((a,b)=>cloudhike.rpc('workspace_products',{_pharmacy:pid,_branches:branchId ? [branchId] : null,_catalogue:!branchId,_from:a,_to:b})) : module === 'settings' ? await cloudhike.from(tables[module]).select('*').eq('id', pid) : await allRows((a, b) => cloudhike.from(tables[module]).select('*').eq('pharmacy_id', pid).order('id').range(a, b));
    fail(error);
    const refs = module === 'products' || module === 'batches' || module === 'staff' ? await this.referenceRows(pid) : null;
    return (data ?? []).map((row: Record<string, unknown>) => {
      const mapped = Object.fromEntries(Object.entries(row).map(([k,v]) => [k, v == null ? '' : String(v)])) as EntryRow & { id: string };
      if (module === 'settings') Object.assign(mapped,businessProfileValues(row['settings']));
      if (module === 'products' && refs) {
        mapped['category_name'] = refs.categories.find(r => r['id'] === row['category_id'])?.['name'] ?? '';
        mapped['supplier_name'] = refs.suppliers.find(r => r['id'] === row['supplier_id'])?.['name'] ?? '';
      }
      if (module === 'batches' && refs) {
        mapped['product_sku'] = refs.products.find(r => r['id'] === row['product_id'])?.['sku'] ?? '';
        mapped['branch_code'] = refs.branches.find(r => r['id'] === row['branch_id'])?.['code'] ?? '';
      }
      if (module === 'staff' && refs) {
        const ids = Array.isArray(row['branch_ids']) && row['branch_ids'].length ? row['branch_ids'] : row['branch_id'] ? [row['branch_id']] : [];
        mapped['branch_codes'] = ids.map(id => refs.branches.find(r => r['id'] === id)?.['code'] ?? '').join(';');
      }
      return mapped;
    });
  }
  private static async referenceRows(pid: string, branchId?: string) {
    const [categories, suppliers, branches, products] = await Promise.all(
      ["categories", "suppliers", "branches", "products"].map(async (table) => {
        const { data, error } =
          table === "products"
            ? await allRows((a, b) =>
                cloudhike.rpc("workspace_products", {
                  _pharmacy: pid,
                  _branches: branchId === undefined ? null : branchId ? [branchId] : [],
                  _catalogue: branchId === undefined,
                  _from: a,
                  _to: b,
                }),
              )
            : await allRows((a, b) =>
                cloudhike.from(table).select("*").eq("pharmacy_id", pid).order("id").range(a, b),
              );
        fail(error);
        return (data ?? []) as EntryRow[];
      }),
    );
    return {
      categories: categories ?? [],
      suppliers: suppliers ?? [],
      branches: branches ?? [],
      products: products ?? [],
    };
  }
  static async references(
    pid: string,
    module?: EntryModule,
    branchId?: string,
  ): Promise<EntryReferences> {
    if (module === "branches") {
      const { data, error } = await cloudhike.rpc("branch_manager_choices", { _pharmacy: pid });
      fail(error);
      return { manager_id: data ?? [] };
    }
    if (module === "staff") {
      const branches = await WorkspaceService.getBranches(pid);
      return {
        branch_codes: branches
          .filter((b) => b.code)
          .map((b) => ({ value: b.code, label: `${b.name} (${b.code})` })),
      };
    }
    const r = await this.referenceRows(pid, branchId);
    const staff = branchId === undefined ? await WorkspaceService.getStaff(pid) : [];
    return {
      category_name: r.categories
        .filter((x) => String(x["is_active"]) !== "false")
        .map((x) => ({ value: x["name"] ?? "", label: x["name"] ?? "" })),
      supplier_name: r.suppliers
        .filter((x) => String(x["is_active"]) !== "false")
        .map((x) => ({ value: x["name"] ?? "", label: x["name"] ?? "" })),
      product_sku: r.products
        .filter((x) => x["sku"])
        .map((x) => ({ value: x["sku"] ?? "", label: `${x["name"]} (${x["sku"]})` })),
      branch_code: r.branches
        .filter(
          (x) =>
            String(x["is_active"]) !== "false" &&
            x["code"] &&
            (branchId === undefined || x["id"] === branchId),
        )
        .map((x) => ({ value: x["code"] ?? "", label: `${x["name"]} (${x["code"]})` })),
      branch_codes: r.branches
        .filter((x) => x["code"])
        .map((x) => ({ value: x["code"] ?? "", label: `${x["name"]} (${x["code"]})` })),
      manager_id: staff
        .filter((x) => x.role === "manager" && x["is_active"])
        .map((x) => ({ value: x.user_id, label: x.full_name })),
    };
  }
  static async save(pid: string,module: EntryModule,row: EntryRow,id?: string): Promise<string> {
    if(module==='branches'){
      const {data,error}=await cloudhike.rpc('save_branch_details',{_pharmacy:pid,_row:row,_id:id??null});fail(error);return String(data);
    }
    const { data,error } = await cloudhike.rpc('save_business_entry',{_pharmacy:pid,_module:module,_row:row,_id:id ?? null}); fail(error);
    if(!id&&row['email']&&(module==='staff'||module==='suppliers'))try{await sendRecordEmail({data:{kind:module==='staff'?'pharmacy_invites':'suppliers',id:String(data),invite:module==='staff'}});}catch(e){toast.error(e instanceof Error?e.message:'Record saved; email failed. Use Send email to retry.');}
    return String(data);
  }
  private static validatePhoto(file:File) {
    if(file.size>5*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPG, PNG or WebP under 5 MB');
  }
  private static async uploadPhoto(pid:string,file:File) {
    this.validatePhoto(file);
    const path=`${pid}/${crypto.randomUUID()}`;const {error}=await cloudhike.storage.from('product-images').upload(path,file);fail(error);
    return path;
  }
  static async photo(pid:string,id:string,file:File) {
    const path=await this.uploadPhoto(pid,file);
    const {error:update}=await cloudhike.rpc('attach_product_image',{_pharmacy:pid,_product:id,_path:path,_if_missing:false});fail(update);
  }
  static async photoIfMissing(pid:string,id:string,file:File) {
    const path=await this.uploadPhoto(pid,file);
    const {data,error}=await cloudhike.rpc('attach_product_image',{_pharmacy:pid,_product:id,_path:path,_if_missing:true});
    if(error){
      const {error:removeError}=await cloudhike.storage.from('product-images').remove([path]);
      if(removeError)throw new Error(`Could not attach product photo: ${error.message}. Temporary upload cleanup failed: ${removeError.message}`);
      fail(error);
    }
    if(!data){
      const {error:removeError}=await cloudhike.storage.from('product-images').remove([path]);
      if(removeError)throw new Error(`This product already has a photo or is no longer available. Cleanup failed: ${removeError.message}`);
      throw new Error('This product already has a photo or is no longer available. No existing photo was changed.');
    }
  }
  static async import(pid: string,module: EntryModule,rows: EntryRow[],fileName: string) {
    const bytes = new TextEncoder().encode(JSON.stringify({module,rows}));
    const digest = await crypto.subtle.digest('SHA-256',bytes);
    const fingerprint = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    const {data,error}=await cloudhike.rpc('import_business_rows',{_pharmacy:pid,_module:module,_rows:rows,_fingerprint:fingerprint,_file_name:fileName}); fail(error);
    if((module==='staff'||module==='suppliers')&&(data as {status?:string})?.status==='completed'){
      const saved=await this.list(pid,module);let failed=0;
      for(const row of rows){const email=row['email']?.trim().toLowerCase();if(!email)continue;const match=saved.find(r=>r['email']?.trim().toLowerCase()===email);if(!match){failed++;continue;}
        try{await sendRecordEmail({data:{kind:module==='staff'?'pharmacy_invites':'suppliers',id:match.id,invite:module==='staff'}});}catch{failed++;}
      }
      if(failed)toast.error(`${failed} imported contacts could not be emailed. Records are saved; use Send email in Staff or Suppliers to retry.`);
    }
    return data as {status:string;successful_count:number;failed_count:number;error?:string};
  }
  static async history(pid: string) {
    const {data,error}=await cloudhike.from('import_history').select('*').eq('pharmacy_id',pid).order('created_at',{ascending:false}); fail(error); return data ?? [];
  }
}

// ==========================================
// PHARMACY WORKSPACE (owner + staff) — every call is scoped to one pharmacy id
// ==========================================
/** CloudHike returns at most 1000 rows per request; read every page. */
/** Sign product photo paths in chunks so large catalogues all get photos. */
async function signProductImages(paths: string[]): Promise<{ path: string; signedUrl: string }[]> {
  const unique = [...new Set(paths)]; const out: { path: string; signedUrl: string }[] = [];
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await cloudhike.storage.from('product-images').createSignedUrls(unique.slice(i, i + 200), 3600);
    for (const u of data || []) if (u.path && u.signedUrl) out.push({ path: u.path, signedUrl: u.signedUrl });
  }
  return out;
}
async function allRows<T = any>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, pageSize = 1000): Promise<{ data: T[]; error: { message: string } | null }> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) return { data: out, error };
    out.push(...(data || []));
    if (!data || data.length < pageSize) return { data: out, error: null };
  }
}

function fail(error: { message: string; code?: string; reference?: string } | null): void {
  if (error) throw Object.assign(new Error(error.message), { code: error.code, reference: error.reference });
}

function daysUntil(dateStr: string): number {
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86_400_000);
}

export class BusinessHoursService {
  static async load(pharmacyId:string){
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('business_hours_configuration',{_pharmacy:pharmacyId});if(error)throw new Error(error.message);return businessHoursSnapshotSchema.parse(data);
  }
  static async preview(pharmacyId:string,draft:BusinessHoursDraft){
    const configuration=businessHoursDraftSchema.parse(draft);
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('preview_business_hours',{_pharmacy:pharmacyId,_configuration:configuration});if(error)throw new Error(error.message);return businessHoursStatusSchema.parse(data);
  }
  static async save(pharmacyId:string,draft:BusinessHoursDraft){
    const configuration=businessHoursDraftSchema.parse(draft);
    const {error}=await (typedCloudHike as CloudHikeClient).rpc('save_business_hours',{_pharmacy:pharmacyId,_configuration:configuration});if(error)throw new Error(error.message);
  }
}
/** Daily, caller-scoped reads. RLS and permission RPCs remain authoritative. */
export class DailyDashboardService {
  static async sellerNames(pharmacy:string,branches:string[]|null,actors:string[]):Promise<Record<string,string>> {
    const results=await Promise.all(Array.from({length:Math.ceil(actors.length/200)},async(_,index)=>{
      const {data,error}=await cloudhike.rpc('sales_ledger_employee_names',{_pharmacy:pharmacy,_branches:branches,_actors:actors.slice(index*200,(index+1)*200)});fail(error);
      return Object.fromEntries(Object.entries(data??{}).filter((entry):entry is [string,string]=>typeof entry[1]==='string'));
    }));return Object.assign({},...results);
  }

  static async load(ws: Workspace, userId: string, branch: string | null, branches: string[] | null, period: DashboardPeriod, options: {includeCosts?: boolean; includeCustomerNames?: boolean; includeSellerNames?: boolean} = {}): Promise<DailyDashboardData> {
    const auth = await typedCloudHike.auth.getUser();
    if (auth.error || auth.data.user?.id !== userId) throw new Error('Your session changed; reload the dashboard');
    const policy = dailyCapabilities(ws, branch);
    const supplier = ws.business_type === 'supplier';
    let salesAllowed = false, team = false, costAllowed = false, posAllowed = false, posCosts = false, wholesaleAllowed = false, wholesaleTeam = false;
    if (policy.sales) {
      const check = async (permission: string, at: string | null = supplier ? null : branch) => {
        const { data, error } = await cloudhike.rpc('has_business_permission', { _pharmacy: ws.id, _branch: at, _permission: permission, _write: false });
        fail(error); return data === true;
      };
      const [businessAccess, posAccess] = await Promise.all([
        Promise.all([check(supplier ? 'procurement.view' : 'sales.history'), check('prices.selling'), check('reports.finance'), check('prices.buying')]),
        supplier ? Promise.all([check('sales.history',branch),check('prices.selling',branch),check('reports.finance',branch),check('prices.buying',branch)]) : Promise.resolve(null),
      ]);
      const [read, price, finance, costs] = businessAccess;
      costAllowed = costs && options.includeCosts !== false;
      wholesaleAllowed = supplier && read && price;
      const [posRead, posPrice, posFinance, posCost] = posAccess ?? businessAccess;
      posAllowed=posRead && posPrice; posCosts=posCost && options.includeCosts !== false;
      wholesaleTeam = wholesaleAllowed && finance;
      salesAllowed = wholesaleAllowed || posAllowed;
      team = policy.team && (!wholesaleAllowed || wholesaleTeam) && (!posAllowed || posFinance);
    }
    const sales: DailySale[] = [], payments: DailyPayment[] = [];
    if (salesAllowed && (supplier || branches === null || branches.length > 0)) {
      if (wholesaleAllowed) {
        // branch_id belongs to the buyer, never to a supplier warehouse.
        const [result, costResult, finance] = await Promise.all([allRows((from, to) => {
          let query = cloudhike.from('wholesale_orders').select('id,order_number,total_amount,reviewed_at,reviewed_by,buyer_pharmacy_id,supplier_customer_id,contact_name,payment_method,status,wholesale_order_items(id,supplier_product_id,product_name,total_price,unit_price,quantity)')
            .eq('supplier_id', ws.id).in('status', ['confirmed','preparing','dispatched','in_transit','delivered','completed']).gte('reviewed_at', period.start).lt('reviewed_at', period.end);
          if (!wholesaleTeam) query = query.eq('reviewed_by', userId);
          return query.order('id').range(from, to);
        }, 50),
          costAllowed && wholesaleTeam
            ? cloudhike.rpc('wholesale_product_profit_costs',{_pharmacy:ws.id,_starts_at:period.start,_ends_at:period.end})
            : Promise.resolve({data:[],error:null}),
          SupplierSalesService.finance(ws.id,period.start,period.end,wholesaleTeam?null:userId),
        ]);
        fail(result.error);
        fail(costResult.error);
        const costs = new Map<string, number>();
        for(const item of (costResult.data??[]) as {item_id:string;total_cost:number}[]) costs.set(item.item_id,Number(item.total_cost));
        const manualInvoices=new Map(finance.invoices.map(i=>[i.order_id,i]));
        for (const row of result.data) if(!row.supplier_customer_id) payments.push({id:row.id,saleId:row.id,number:row.order_number,amount:Number(row.total_amount),method:row.payment_method??'Unrecorded',at:row.reviewed_at,status:row.status});
        payments.push(...finance.payments);
        for (const row of result.data) {
          const manual=manualInvoices.get(row.id);const items=row.wholesale_order_items??[];
          const net=manual?allocateSaleNet(Number(row.total_amount),Number(manual.tax),items.map((item:{total_price:number})=>Number(item.total_price))):null;
          sales.push({ channel: 'wholesale', id: row.id, number: row.order_number, total: Number(row.total_amount), at: row.reviewed_at, userId: row.reviewed_by, customerId: row.buyer_pharmacy_id??row.supplier_customer_id, customerName: row.contact_name || null, method: row.payment_method ?? 'Unrecorded', status: row.status, shiftId: null, items: items.map((item: { supplier_product_id: string; product_name: string; total_price: number; unit_price?:number; quantity: number; id: string },index:number) => ({ productId: item.supplier_product_id, name: item.product_name, ...(item.unit_price!=null?{unitPrice:Number(item.unit_price)}:{}), amount: Number(item.total_price), netAmount:net?.[index]??Number(item.total_price), quantity: Number(item.quantity),cost:costs.get(item.id)??null })) });
        }
      }
      if(posAllowed && (branches === null || branches.length > 0)) {
        const {data:posData,error:posError}=await (typedCloudHike as CloudHikeClient).rpc('dashboard_pos_records',{_pharmacy:ws.id,_branches:branches,_starts_at:period.start,_ends_at:period.end,_include_costs:posCosts});
        fail(posError);
        const saleRows={data:(posData?.sales??[]) as {id:string;invoice_number:string;total:number;tax:number;created_at:string;cashier_id:string;customer_id:string|null;payment_method:string|null;payment_status:string;shift_id:string|null;sale_items:{product_id:string;total_price:number;unit_price?:number;quantity:number;report_product_name:string|null;report_unit_cost?:number|null}[]}[]};
        const paymentRows={data:(posData?.payments??[]) as {id:string;sale_id:string;amount:number;payment_method:string|null;paid_at:string;sales:{invoice_number:string;payment_status:string}}[]};
        for (const row of saleRows.data) {
          const net = allocateSaleNet(Number(row.total), Number(row.tax ?? 0), (row.sale_items ?? []).map(item => Number(item.total_price)));
          sales.push({ channel: 'pos', id: row.id, number: row.invoice_number, total: Number(row.total), at: row.created_at, userId: row.cashier_id, customerId: row.customer_id, method: row.payment_method ?? 'Unrecorded', status: row.payment_status, shiftId: row.shift_id, items: (row.sale_items ?? []).map((item, index) => ({ productId: item.product_id, ...(item.report_product_name ? {name:item.report_product_name} : {}), ...(item.unit_price!=null?{unitPrice:Number(item.unit_price)}:{}), amount: Number(item.total_price), netAmount: net[index] ?? 0, quantity: Number(item.quantity), cost: !posCosts || !('report_unit_cost' in item) || item.report_unit_cost == null ? null : Number(item.report_unit_cost) * Number(item.quantity) })) });
        }
        for (const row of paymentRows.data) {
          const sale = Array.isArray(row.sales) ? row.sales[0] : row.sales;
          if (!sale) throw new Error('Payment sale reference unavailable');
          payments.push({ id: row.id, saleId: row.sale_id, number: sale.invoice_number, amount: Number(row.amount), method: row.payment_method ?? 'Unrecorded', at: row.paid_at, status: sale.payment_status });
        }
      }
    }
    const prescriptions = { pending: 0, dispensed: 0 };
    if (policy.prescriptions && (branches === null || branches.length > 0)) {
      const results = await Promise.all(['pending','dispensed'].map(status => {
        let query = cloudhike.from('prescriptions').select('id', { count: 'exact', head: true }).eq('pharmacy_id', ws.id).eq('status',status);
        if (branches) query = query.in('branch_id',branches);
        if (status === 'dispensed') { query = query.gte('dispensed_at',period.start).lt('dispensed_at',period.end); if (!team) query = query.eq('dispensed_by',userId); }
        return query;
      }));
      for (const result of results) fail(result.error);
      prescriptions.pending = results[0]?.count ?? 0; prescriptions.dispensed = results[1]?.count ?? 0;
    }
    let deliveries: DailyDashboardData['deliveries'] = [];
    if (policy.rider) {
      const result = await allRows((from,to) => cloudhike.from('deliveries').select('id,destination_address,status,created_at,updated_at').eq('pharmacy_id',ws.id).eq('rider_id',userId).order('id').range(from,to)); fail(result.error);
      deliveries = result.data.map(row => ({ id:row.id,label:row.destination_address,status:row.status,createdAt:row.created_at,updatedAt:row.updated_at }));
    }
    if (options.includeCustomerNames && salesAllowed) {
      const customerIds = [...new Set(sales.filter(row=>row.customerId).map(row=>row.customerId!))];
      const buyerIds = new Set(sales.filter(row=>row.channel==='wholesale' && row.customerId).map(row=>row.customerId!));
      const customerNames = new Map<string,string>(), businessNames = new Map<string,string>();
      for(let i=0;i<customerIds.length;i+=200){
        const ids=customerIds.slice(i,i+200);
        const {data,error}=await cloudhike.from('customers').select('id,full_name').eq('pharmacy_id',ws.id).in('id',ids).range(0,199);fail(error);
        for(const row of data??[]) customerNames.set(row.id,row.full_name);
        const businesses=ids.filter(id=>buyerIds.has(id));
        if(businesses.length){
          const {data,error}=await cloudhike.from('pharmacies').select('id,name').in('id',businesses).range(0,199);fail(error);
          for(const row of data??[]) businessNames.set(row.id,row.name);
        }
      }
      for(const row of sales) row.customerName=(row.customerId ? (row.channel==='wholesale'?businessNames.get(row.customerId):undefined)??customerNames.get(row.customerId):null)??row.customerName??(row.customerId?'Customer unavailable':row.channel==='pos'?'Walk-in customer':'Customer not recorded');
    }
    if(options.includeSellerNames && sales.length){
      const names=await this.sellerNames(ws.id,branches,[...new Set(sales.flatMap(s=>s.userId?[s.userId]:[]))]);
      for(const sale of sales)sale.sellerName=sale.userId?names[sale.userId]??null:null;
    }
    const profitAllowed = salesAllowed && (!wholesaleAllowed || (costAllowed && wholesaleTeam)) && (!posAllowed || posCosts);
    return { sales, payments, salesAllowed, profitAllowed, team, prescriptions, deliveries };
  }
}
export interface BusinessShelf {id:string;name:string;code:string;description:string;branch_id:string;is_active:boolean;created_at:string;updated_at:string}
const shelfSchema=z.object({id:z.string().uuid(),name:z.string(),code:z.string(),description:z.string(),branch_id:z.string().uuid(),is_active:z.boolean(),created_at:z.string(),updated_at:z.string()});
export class WorkspaceService {
  static async enterprise(pharmacyId:string) {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('enterprise_configuration',{_business:pharmacyId});fail(error);
    return data as import('./enterprise-elite').EnterpriseConfiguration|null;
  }
  static async getShelves(pharmacyId:string):Promise<BusinessShelf[]> {
    const {data,error}=await typedCloudHike.from('pharmacies').select('settings').eq('id',pharmacyId).single();if(error)throw new Error(error.message);
    const settings=data.settings as Record<string,unknown>|null;
    return z.array(shelfSchema).parse(settings?.['shelves']??[]);
  }
  static async saveShelf(pharmacyId:string,row:Omit<BusinessShelf,'id'|'created_at'|'updated_at'>,id?:string):Promise<string>{
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('save_business_shelf',{_pharmacy:pharmacyId,_row:row,_id:id??null});if(error)throw new Error(error.message);return String(data);
  }

  static async businessDaySummary(pharmacyId:string,day:string|null,branch:string|null,calendar=false):Promise<BusinessDayReport> {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('business_day_summary',{_pharmacy:pharmacyId,_day:day,_branch:branch,_calendar:calendar});
    if(error)throw new Error(error.message);
    if(!data)throw new Error('Business-day report unavailable');
    return data as BusinessDayReport;
  }
  static async getPlanFeatures(pharmacyId: string) {
    const { data: business, error } = await cloudhike.from('pharmacies').select('status,trial_ends_at,subscription_ends_at,subscription_plans!pharmacies_plan_id_fkey(has_ai_insights,has_prescription_stt_ttt,has_advanced_ai_forecasting,has_bulk_import_ocr,has_delivery_management)').eq('id', pharmacyId).single();
    fail(error);
    if (!business) throw new Error('Business not found.');
    const enterprise=await this.enterprise(pharmacyId);
    const plan={...(business.subscription_plans??{})} as import('./plan-features').PlanFeatureFlags;
    const {enterpriseEnabled}=await import('./enterprise-elite');
    const {FEATURE_COLUMNS}=await import('./plan-features');
    for(const feature of ['ai','forecasting','import_ai','delivery'] as const) if(enterpriseEnabled(enterprise,feature))plan[FEATURE_COLUMNS[feature]]=true;
    return { status: effectiveStatus(business), plan };
  }
  /** For the sign-in redirect and switcher only. Load permissions before rendering a workspace. */
  static async workspaceDirectory(userId: string, isAdmin: boolean, hostSlug?: string | null): Promise<Workspace[]> {
    const businesses = cloudhike.from('pharmacies')
      .select('id, name, business_subdomain, business_type, settings, city, owner_id, status, trial_ends_at, subscription_ends_at, created_at, subscription_plans!pharmacies_plan_id_fkey(name, slug, max_branches, max_employees)');
    if (hostSlug) businesses.eq('business_subdomain', hostSlug);
    const [{ data: rows, error }, { data: memberships, error: membershipError }] = await Promise.all([
      businesses.order('created_at', { ascending: true }),
      isAdmin ? { data: [], error: null } :
        cloudhike.from('pharmacy_memberships').select('pharmacy_id, role, is_active, employment_status, branch_id, branch_ids').eq('user_id', userId),
    ]);
    fail(error);
    fail(membershipError);
    return this.mapDirectory(userId, isAdmin, rows ?? [], memberships ?? []);
  }

  private static mapDirectory(userId: string, isAdmin: boolean, rows: any[], memberships: any[]): Workspace[] {
    const roleByPharmacy = new Map<string, string>();
    const branchesByPharmacy = new Map<string, string[] | null>();
    for (const m of memberships || []) if (m.is_active !== false && m.employment_status !== 'inactive') {
      roleByPharmacy.set(m.pharmacy_id, m.role);
      const assigned = Array.isArray(m.branch_ids) && m.branch_ids.length ? m.branch_ids : m.branch_id ? [m.branch_id] : null;
      const previous = branchesByPharmacy.get(m.pharmacy_id);
      branchesByPharmacy.set(m.pharmacy_id, previous === null || assigned === null ? null : [...new Set([...(previous ?? []), ...assigned])]);
    }

    return (rows || [])
      .map((d: any): Workspace | null => {
        const role = resolveWorkspaceRole(userId,d.owner_id,isAdmin,roleByPharmacy.get(d.id) as StaffRole|undefined);
        if (!role) return null;
        const plan = d.subscription_plans || {};
        return {
          id: d.id,
          name: d.name,
          business_type: d.business_type === 'supplier' ? 'supplier' : 'pharmacy',
          account_type: d.settings?.account_type??d.business_type,
          business_category: d.settings?.business_category??'Medicine',
          city: d.city ?? null,
          role,
          business_subdomain: d.business_subdomain,
          assigned_branch_ids: role === 'owner' || role === 'admin' ? null : branchesByPharmacy.get(d.id) ?? null,
          status: effectiveStatus(d),
          plan_name: plan.name || 'Starter',
          plan_slug: plan.slug || 'starter',
          limits: { max_branches: plan.max_branches ?? 1, max_employees: plan.max_employees ?? 3 },
          trial_ends_at: d.trial_ends_at ?? null,
          subscription_ends_at: d.subscription_ends_at ?? null,
        };
      })
      .filter((w): w is Workspace => w !== null);
  }

  private static async withWorkspaceAccess(ws: Workspace): Promise<Workspace> {
    const [{ data, error }, enterprise] = await Promise.all([
      cloudhike.rpc('business_access_snapshot', { _pharmacy: ws.id }),
      this.enterprise(ws.id),
    ]);
    fail(error);
    return { ...ws, enterprise, access: data as import('./access').BusinessAccess };
  }

  static async openWorkspace(userId: string, isAdmin: boolean, id: string | undefined, hostSlug: string | null) {
    if (id && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
      const { data, error } = await readActiveWorkspace(id, hostSlug);
      fail(error);
      if (!data || data.uid !== userId) throw new Error('Your session changed. Sign in again.');
      const directory = this.mapDirectory(userId, isAdmin && data.admin, data.businesses, data.memberships);
      const { ws, choices } = selectWorkspace(directory, id, hostSlug);
      if (ws && !data.access) throw new Error('Business access could not be verified.');
      return { ws: ws ? { ...ws, enterprise: data.enterprise, access: data.access } as Workspace : undefined, choices };
    }
    const directory = await this.workspaceDirectory(userId, isAdmin, hostSlug);
    const { ws, choices } = selectWorkspace(directory, id, hostSlug);
    return { ws: ws ? await this.withWorkspaceAccess(ws) : undefined, choices };
  }

  static async listWorkspaces(userId: string, isAdmin: boolean): Promise<Workspace[]> {
    const workspaces = await this.workspaceDirectory(userId, isAdmin);
    return Promise.all(workspaces.map((ws) => this.withWorkspaceAccess(ws)));
  }

  // ---------- branches ----------
  static async getBranches(pharmacyId: string): Promise<WsBranch[]> {
    const { data, error } = await cloudhike
      .from('branches')
      .select('*')
      .eq('pharmacy_id', pharmacyId)
      .order('is_main', { ascending: false })
      .order('created_at', { ascending: true });
    fail(error);
    return (data || []).map((b: any) => ({
      id: b.id,
      name: b.name,
      code: b.code || '',
      address: b.address || '',
      phone: b.phone || '',
      is_main: Boolean(b.is_main),
      is_active: b.is_active !== false,
      created_at: b.created_at,
    }));
  }

  static async saveBranch(pharmacyId: string, input: { id?: string; name: string; code: string; address: string; phone: string }): Promise<void> {
    const row = { name: input.name, code: input.code || null, address: input.address || null, phone: input.phone || null, updated_at: new Date().toISOString() };
    const { error } = input.id
      ? await cloudhike.from('branches').update(row).eq('id', input.id)
      : await cloudhike.from('branches').insert({ ...row, pharmacy_id: pharmacyId, is_active: true });
    fail(error);
  }

  static async setBranchActive(branchId: string, isActive: boolean): Promise<void> {
    const { error } = await cloudhike.from('branches').update({ is_active: isActive }).eq('id', branchId);
    fail(error);
  }

  static async setMainBranch(pharmacyId: string, branchId: string): Promise<void> {
    const { error: e1 } = await cloudhike.from('branches').update({ is_main: false }).eq('pharmacy_id', pharmacyId).neq('id', branchId);
    fail(e1);
    const { error: e2 } = await cloudhike.from('branches').update({ is_main: true, is_active: true }).eq('id', branchId);
    fail(e2);
  }

  // ---------- staff ----------
  static async getStaff(pharmacyId: string): Promise<WsStaff[]> {
    const [{ data, error }, {data: assignments, error: assignmentError}] = await Promise.all([
      cloudhike.rpc('pharmacy_staff', { _pharmacy_id: pharmacyId }),
      cloudhike.from('pharmacy_memberships').select('id,branch_id,branch_ids,employment_status').eq('pharmacy_id',pharmacyId),
    ]);
    fail(error);
    fail(assignmentError);
    const byId=new Map((assignments ?? []).map(m=>[m.id,m]));
    return (data || []).map((s: any) => ({
      membership_id: s.membership_id,
      user_id: s.user_id,
      full_name: s.full_name || s.email,
      email: s.email,
      role: s.role,
      branch_id: s.branch_id,
      branch_ids: byId.get(s.membership_id)?.branch_ids?.length ? byId.get(s.membership_id)!.branch_ids : s.branch_id ? [s.branch_id] : [],
      is_active: s.is_active !== false && byId.get(s.membership_id)?.employment_status !== 'inactive',
      created_at: s.created_at,
    }));
  }

  static async getInvites(pharmacyId: string): Promise<WsInvite[]> {
    const { data, error } = await cloudhike
      .from('pharmacy_invites')
      .select('*')
      .eq('pharmacy_id', pharmacyId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    fail(error);
    return (data || []) as WsInvite[];
  }

  static async inviteStaff(pharmacyId: string, input: { email: string; full_name: string; role: StaffRole; branch_id: string | null }): Promise<void> {
    const { error } = await cloudhike.from('pharmacy_invites').insert({
      pharmacy_id: pharmacyId,
      email: input.email.trim().toLowerCase(),
      full_name: input.full_name || null,
      role: input.role,
      branch_id: input.branch_id,
    });
    if (error?.code === '23505') throw new Error('This person already has a pending invitation.');
    fail(error);
  }

  static async revokeInvite(inviteId: string): Promise<void> {
    const { error } = await cloudhike.from('pharmacy_invites').update({ status: 'revoked' }).eq('id', inviteId);
    fail(error);
  }

  static async updateMembership(membershipId: string, patch: { role?: StaffRole; branch_id?: string | null; is_active?: boolean }): Promise<void> {
    const {data:member,error}=await cloudhike.from('pharmacy_memberships').select('pharmacy_id,role,access_role_id,branch_id,branch_ids,organization_access,branch_permissions,is_active').eq('id',membershipId).single();fail(error);
    if(!member)throw new Error('Staff membership not found');
    let profile=member.access_role_id;
    if(patch.role || !profile){
      const {data:role,error:roleError}=await cloudhike.from('pharmacy_access_roles').select('id').eq('pharmacy_id',member.pharmacy_id).eq('legacy_role',patch.role??member.role).eq('is_default',true).limit(1).single();fail(roleError);profile=role?.id;
    }
    if(!profile)throw new Error('Select an existing staff access profile');
    const branches='branch_id' in patch ? (patch.branch_id?[patch.branch_id]:[]) : member.branch_ids?.length?member.branch_ids:member.branch_id?[member.branch_id]:[];
    const {error:saveError}=await cloudhike.rpc('set_staff_access',{_pharmacy:member.pharmacy_id,_membership:membershipId,_profile:profile,_branches:branches,_organization:branches.length?false:member.organization_access,_overrides:'branch_id' in patch?{}:member.branch_permissions??{},_active:patch.is_active??member.is_active});fail(saveError);
    notifyRoleChange();
  }

  static async myInvitations(): Promise<MyInvitation[]> {
    const { data, error } = await cloudhike.rpc('my_invitations');
    fail(error);
    return (data || []) as MyInvitation[];
  }

  static async acceptInvitation(inviteId: string): Promise<string> {
    const { data, error } = await cloudhike.rpc('accept_invitation', { _invite_id: inviteId });
    fail(error);
    return data as string;
  }

  // ---------- products & stock ----------
  static async getProducts(pharmacyId: string, branchIds: string[] | null = null, batchSnapshot?: () => Promise<WsBatch[]>): Promise<WsProduct[]> {
    if (branchIds?.length === 0) return [];
    const [{ data: rows, error }, { data: batches, error: bErr }, { data: reservations, error: rErr }] = await Promise.all([
      allRows((a,b)=>cloudhike.rpc('workspace_products',{_pharmacy:pharmacyId,_branches:branchIds,_catalogue:false,_from:a,_to:b})),
      batchSnapshot ? batchSnapshot().then(data=>({data,error:null})) : allRows((a,b)=>cloudhike.rpc('workspace_batches',{_pharmacy:pharmacyId,_branches:branchIds,_from:a,_to:b})),
      cloudhike.rpc('inventory_reservations', { _pharmacy: pharmacyId, _branches: branchIds }),
    ]);
    fail(error);
    fail(bErr);
    fail(rErr);

    const paths = (rows || []).map((p: any) => p.image_url).filter(Boolean) as string[];
    const signed = new Map<string, string>();
    if (paths.length) {
      for (const u of await signProductImages(paths)) signed.set(u.path, u.signedUrl);
    }

    const batchesByProduct = new Map<string, any[]>();
    for (const batch of batches || []) {
      const own = batchesByProduct.get(batch.product_id);
      if (own) own.push(batch); else batchesByProduct.set(batch.product_id,[batch]);
    }
    const reservationsByProduct = new Map<string, Record<string,number>>();
    for (const reservation of reservations || []) {
      const own = reservationsByProduct.get(reservation.product_id) ?? {};
      own[reservation.branch_id] = Number(reservation.quantity);
      reservationsByProduct.set(reservation.product_id,own);
    }
    // Native inventory RPCs use CURRENT_DATE (UTC); keep availability identical.
    const today = new Date().toISOString().slice(0,10);
    return (rows || []).map((p: any) => {
      const assigned = batchesByProduct.get(p.id) ?? [];
      const branchIds = [...new Set(assigned.map((b: any) => b.branch_id).filter(Boolean))] as string[];
      const own = assigned.filter((b: any) => (b.quantity || 0) > 0 && b.expiry_date >= today);
      const byBranch: Record<string, number> = {};
      for (const b of own) byBranch[b.branch_id || 'none'] = (byBranch[b.branch_id || 'none'] || 0) + (b.quantity || 0);
      const reserved = {...(reservationsByProduct.get(p.id) ?? {})};
      for (const id of Object.keys(byBranch)) byBranch[id] = Math.max(0, (byBranch[id] ?? 0) - (reserved[id] ?? 0));
      const expiries = own.map((b: any) => b.expiry_date as string).sort();
      return {
        id: p.id,
        branch_id: p.branch_id ?? null,
        name: p.name,
        product_type: p.product_type === 'Service' ? 'Service' as const : 'Stockable' as const,
        generic_name: p.generic_name || '',
        category: p.categories?.name || 'Uncategorised',
        unit_of_measurement: p.unit_of_measurement || '',
        packaging: p.packaging || '',
        sku: p.sku || '',
        barcode: p.barcode || '',
        dosage_form: p.dosage_form || '',
        strength: p.strength || '',
        cost_price: Number(p.cost_price || 0),
        selling_price: Number(p.selling_price || 0),
        min_stock_level: p.min_stock_level ?? 10,
        is_prescription_required: Boolean(p.is_prescription_required),
        is_active: p.is_active !== false,
        image_path: p.image_url || null,
        image_src: p.image_url ? signed.get(p.image_url) ?? null : null,
        stock: Object.values(byBranch).reduce((a, b) => a + b, 0),
        stock_by_branch: byBranch,
        new_stock_until: newStockUntil(own, p.created_at),
        reserved_by_branch: reserved,
        branch_ids: branchIds,
        nearest_expiry: expiries[0] ?? null,
        created_at: p.created_at,
      };
    });
  }

  private static async uploadProductPhoto(pharmacyId: string, file: File): Promise<string> {
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
    const path = `${pharmacyId}/${Date.now()}-${safe}`;
    const { error } = await cloudhike.storage.from('product-images').upload(path, file, { contentType: file.type || 'image/jpeg' });
    if (error) throw new Error(`Photo upload failed: ${error.message}`);
    return path;
  }

  static async saveProduct(pharmacyId: string, branchId: string, input: WsProductInput & { id?: string }, photo?: File | null): Promise<void> {
    const row: Record<string, unknown> = {
      name: input.name,
      generic_name: input.generic_name || null,
      sku: input.sku || null,
      barcode: input.barcode || null,
      dosage_form: input.dosage_form || null,
      strength: input.strength || null,
      cost_price: input.cost_price || 0,
      selling_price: input.selling_price,
      branch_id: branchId,
      min_stock_level: input.min_stock_level,
      is_prescription_required: input.is_prescription_required,
      updated_at: new Date().toISOString(),
    };
    if (photo) row['image_url'] = await this.uploadProductPhoto(pharmacyId, photo);
    const { error } = input.id
      ? await cloudhike.from('products').update(row).eq('id', input.id)
      : await cloudhike.from('products').insert({ ...row, pharmacy_id: pharmacyId, is_active: true });
    fail(error);
  }

  static async setProductActive(productId: string, isActive: boolean): Promise<void> {
    const { error } = await cloudhike.from('products').update({ is_active: isActive }).eq('id', productId);
    fail(error);
  }

  static async getBatches(pharmacyId: string, branchIds: string[] | null = null): Promise<WsBatch[]> {
    if (branchIds?.length === 0) return [];
    const { data, error } = await allRows((a,b)=>cloudhike.rpc('workspace_batches',{_pharmacy:pharmacyId,_branches:branchIds,_from:a,_to:b}));
    fail(error);
    return (data || []).map((b: any) => ({
      id: b.id,
      product_id: b.product_id,
      product_name: b.products?.name || 'Product',
      branch_id: b.branch_id,
      batch_number: b.batch_number,
      quantity: b.quantity || 0,
      cost_per_unit: Number(b.cost_per_unit || 0),
      expiry_date: b.expiry_date,
      received_date: b.received_date,
      days_to_expiry: daysUntil(b.expiry_date),
      created_at: b.created_at,
    }));
  }

  static async receiveStock(
    pharmacyId: string,
    userId: string,
    input: { product_id: string; branch_id: string; batch_number: string; quantity: number; cost_per_unit: number; expiry_date: string }
  ): Promise<void> {
    const [{data:product,error:pErr},{data:branch,error:bErr}] = await Promise.all([
      cloudhike.from('products').select('sku').eq('id',input.product_id).eq('pharmacy_id',pharmacyId).single(),
      cloudhike.from('branches').select('code').eq('id',input.branch_id).eq('pharmacy_id',pharmacyId).single(),
    ]);
    fail(pErr); fail(bErr);
    await EntryService.save(pharmacyId,'batches',{product_sku:product?.sku ?? '',branch_code:branch?.code ?? '',batch_number:input.batch_number,quantity:String(input.quantity),cost_per_unit:String(input.cost_per_unit),expiry_date:input.expiry_date});
  }

  static async adjustBatch(pharmacyId: string, userId: string, batch: WsBatch, newQuantity: number, reason: string): Promise<void> {
    const {error}=await cloudhike.rpc('correct_batch_stock',{_pharmacy:pharmacyId,_batch:batch.id,_quantity:newQuantity,_reason:reason}); fail(error);
  }

  // ---------- money ----------
  static async historicalValuation(
    pharmacyId: string,
    branch: string | null,
    at: string,
  ): Promise<import("./workspace-history").HistoricalValuation> {
    const { data, error } = await cloudhike.rpc("inventory_valuation_at", {
      _pharmacy: pharmacyId,
      _branch: branch,
      _at: at,
    });
    fail(error);
    return {
      ...data,
      total: data.total == null ? null : Number(data.total),
      rows: data.rows.map((r: import("./workspace-history").ValuationRow) => ({
        ...r,
        quantity: Number(r.quantity),
        unit_cost: Number(r.unit_cost),
        value: Number(r.value),
      })),
    };
  }
  static async priceHistory(
    pharmacyId: string,
    branch: string | null,
    product: string | null,
    from: string | null,
    to: string | null,
    offset = 0,
  ): Promise<import("./workspace-history").PriceHistory> {
    const { data, error } = await cloudhike.rpc("product_price_history", {
      _pharmacy: pharmacyId,
      _branch: branch,
      _product: product,
      _from: from,
      _to: to,
      _offset: offset,
    });
    fail(error);
    return data;
  }
  static async changePrices(
    pharmacyId: string,
    product: string,
    expected: import("./workspace-history").ProductPrices,
    prices: import("./workspace-history").ProductPrices,
    reason: string,
    request: string,
  ): Promise<string> {
    const { data, error } = await cloudhike.rpc("update_workspace_prices", {
      _pharmacy: pharmacyId,
      _product: product,
      _expected: expected,
      _prices: prices,
      _reason: reason,
      _request: request,
    });
    fail(error);
    return data;
  }
  static async vendorPayables(
    pharmacyId: string,
    branch: string | null,
    vendor: string | null = null,
  ): Promise<import("./workspace-history").VendorPayables> {
    const { data, error } = await cloudhike.rpc("vendor_payables_workspace", {
      _pharmacy: pharmacyId,
      _branch: branch,
      _vendor: vendor,
    });
    fail(error);
    return {
      ...data,
      invoices: data.invoices.map((r: import("./workspace-history").VendorInvoice) => ({
        ...r,
        amount: Number(r.amount),
        paid_before: Number(r.paid_before),
        source_credit: Number(r.source_credit),
        balance: Number(r.balance),
        settlements: r.settlements.map((e) => ({ ...e, amount: Number(e.amount) })),
      })),
      sources: data.sources.map((r: import("./workspace-history").VendorSource) => ({
        ...r,
        amount: Number(r.amount),
      })),
      platform: (data.platform ?? []).map((r: import("./workspace-history").PlatformPayable) => ({
        ...r,
        amount: Number(r.amount),
        paid: Number(r.paid),
        credit: Number(r.credit),
        refunded: Number(r.refunded),
        balance: Number(r.balance),
      })),
    };
  }
  static async vendorAction(
    pharmacyId: string,
    branch: string,
    action: string,
    payload: Record<string, unknown>,
    request: string,
  ): Promise<string> {
    const { data, error } = await cloudhike.rpc("vendor_payable_action", {
      _pharmacy: pharmacyId,
      _branch: branch,
      _action: action,
      _payload: payload,
      _request: request,
    });
    fail(error);
    return data;
  }
  static async operationalReport(
    pharmacyId: string,
    branch: string | null,
    report: string,
    from: string,
    to: string,
    options: { subject?: string; threshold?: number } = {},
  ): Promise<import("./operational-reports").OperationalReport> {
    const { data, error } = await cloudhike.rpc("operational_report_facts", {
      _pharmacy: pharmacyId,
      _branch: branch,
      _report: report,
      _from: from,
      _to: to,
    });
    fail(error);
    const { buildOperationalReport } = await import("./operational-reports");
    return buildOperationalReport(report, data, options);
  }
  static async reportFacts(
    pharmacyId: string,
    branch: string | null,
    report: string,
    from: string,
    to: string,
  ): Promise<import("./operational-reports").ReportFacts> {
    const { data, error } = await cloudhike.rpc("operational_report_facts", {
      _pharmacy: pharmacyId,
      _branch: branch,
      _report: report,
      _from: from,
      _to: to,
    });
    fail(error);
    return data;
  }
  static async pettyCash(pharmacyId:string,branchId:string,from:string|null,to:string|null,offset=0):Promise<PettyCashSnapshot> {
    const {data,error}=await cloudhike.rpc('business_petty_cash',{_pharmacy:pharmacyId,_branch:branchId,_from:from,_to:to,_offset:offset});fail(error);
    return {...data,opening:Number(data.opening),received:Number(data.received),paid_out:Number(data.paid_out),total:Number(data.total),entries:data.entries.map((e:PettyCashEntry)=>({...e,amount:Number(e.amount)}))};
  }

  static async savePettyCash(pharmacyId:string,branchId:string,entry:PettyCashEntry|null,payload:{kind:'received'|'paid_out';amount:number;entry_date:string;description:string;reference:string},request:string):Promise<string> {
    const {data,error}=await cloudhike.rpc('save_business_petty_cash',{_pharmacy:pharmacyId,_branch:branchId,_id:entry?.id??null,_revision:entry?.revision??null,_payload:payload,_request:request});fail(error);return data;
  }
  static async stockCorrections(pharmacyId: string, branchId: string | null, offset = 0): Promise<StockCorrection[]> {
    const {data,error}=await cloudhike.rpc('supplier_stock_corrections',{_pharmacy:pharmacyId,_branch:branchId,_offset:offset});fail(error);return data??[];
  }

  static async requestStockCorrection(batchId:string,quantity:number,reason:string,request:string):Promise<string> {
    const {data,error}=await cloudhike.rpc('request_supplier_stock_correction',{_batch:batchId,_quantity:quantity,_reason:reason,_key:request});fail(error);return data;
  }

  static async submitStockCount(pharmacyId:string,batch:WsBatch,quantity:number,reason:string,request:string):Promise<string> {
    const {data,error}=await cloudhike.rpc('submit_workspace_stock_count',{_pharmacy:pharmacyId,_batch:batch.id,_expected:batch.quantity,_quantity:quantity,_reason:reason,_request:request});fail(error);return data;
  }

  static async reviewStockCorrection(id:string,approve:boolean,note:string):Promise<void> {
    const {error}=await cloudhike.rpc('review_supplier_stock_correction',{_id:id,_approve:approve,_note:note});fail(error);
  }

  static async updateExpense(pharmacyId:string,id:string,input:{category:string;amount:number;description:string;expense_date:string;payment_method?:string}):Promise<void> {
    const {data,error}=await cloudhike.from('expenses').update(input).eq('pharmacy_id',pharmacyId).eq('id',id).select('id').single();fail(error);if(!data)throw new Error('Expense unavailable.');
  }

  static async getSales(pharmacyId: string, branchIds: string[] | null = null): Promise<WsSale[]> {
    if (branchIds?.length === 0) return [];
    const { data, error } = await allRows((a,b) => { let query = cloudhike
      .from('sales')
      .select('id, invoice_number, total, branch_id, payment_method, created_at, sale_items(quantity, product_id, total_price, products(cost_price), inventory_batches(cost_per_unit)), cashier_id')
      .eq('pharmacy_id', pharmacyId); if (branchIds) query = query.in('branch_id',branchIds);
      return query.order('created_at', { ascending: false }).order('id').range(a,b); }, 50);
    fail(error);
    return (data || []).map((s: any) => ({
      id: s.id,
      invoice_number: s.invoice_number,
      total: Number(s.total || 0),
      branch_id: s.branch_id,
      payment_method: s.payment_method || 'cash',
      created_at: s.created_at,
      items: (s.sale_items || []).map((i: any) => ({
        quantity: i.quantity || 0,
        unit_cost: Number(i.inventory_batches?.cost_per_unit ?? i.products?.cost_price ?? 0),
        product_id: i.product_id,
        line_total: Number(i.total_price || 0),
      })),
      cashier_id: s.cashier_id ?? null,
    }));
  }

  static async getExpenses(pharmacyId: string): Promise<WsExpense[]> {
    const { data, error } = await cloudhike
      .from('expenses')
      .select('*')
      .eq('pharmacy_id', pharmacyId)
      .order('expense_date', { ascending: false });
    fail(error);
    return (data || []).map((e: any) => ({
      id: e.id,
      category: e.category,
      payment_method: e.payment_method ?? null,
      amount: Number(e.amount || 0),
      description: e.description || '',
      expense_date: e.expense_date || e.created_at?.slice(0, 10),
      created_at: e.created_at,
    }));
  }

  static async addExpense(pharmacyId: string, userId: string, input: { category: string; amount: number; description: string; expense_date: string }): Promise<void> {
    const { error } = await cloudhike.from('expenses').insert({ ...input, pharmacy_id: pharmacyId, recorded_by: userId });
    fail(error);
  }

  /** Server-validated deletion; unused imported opening stock requires explicit confirmation. */
  static async previewProductDeletion(
    pharmacyId: string, ids: string[], branch: string | null, removeUnusedStock: boolean,
  ): Promise<{ deleted: number; archived: number; kept: number; reasons?: Record<string, number> }> {
    const { data, error } = await (typedCloudHike as CloudHikeClient).rpc('delete_inventory_products', {
      _business: pharmacyId, _branch: branch, _ids: [...new Set(ids)],
      _remove_unused_stock: removeUnusedStock, _confirmation: 'PREVIEW', _request: crypto.randomUUID(),
    });
    fail(error);
    return data as { deleted: number; archived: number; kept: number; reasons?: Record<string, number> };
  }
  static async deleteProducts(
    pharmacyId: string, ids: string[], options: { branch: string | null; removeUnusedStock: boolean; request: string },
  ): Promise<{ deleted: number; archived: number; kept: number; reasons?: Record<string, number>; job: string }> {
    const { data, error } = await (typedCloudHike as CloudHikeClient).rpc('delete_inventory_products', {
      _business: pharmacyId, _branch: options.branch, _ids: [...new Set(ids)],
      _remove_unused_stock: options.removeUnusedStock, _confirmation: 'DELETE', _request: options.request,
    });
    fail(error);
    return data as { deleted: number; archived: number; kept: number; reasons?: Record<string, number>; job: string };
  }

  static async deleteExpense(id: string): Promise<void> {
    const { error } = await cloudhike.from('expenses').delete().eq('id', id);
    fail(error);
  }
}

// ---------- wholesale marketplace (pharmacy ⇄ supplier) ----------
export interface CatalogItem {
  product_id: string; supplier_id: string; supplier_name: string; supplier_city: string;
  name: string; generic_name: string; dosage_form: string; strength: string;
  unit_price: number; image_src: string | null; is_prescription_required: boolean; stock: number;
}
/** All supplier sales mapping stays here alongside the existing order service. */
export class SalesReturnsService {
 private static async call<T>(name:string,args:Record<string,unknown>):Promise<T>{const {data,error}=await cloudhike.rpc(name,args);fail(error);return data as T;}
 static async snapshot(business:string,branch:string|null,start='1900-01-01T00:00:00Z',end='2100-01-01T00:00:00Z'):Promise<import('./sales-returns').SalesReturnWorkspace>{
  const data=await this.call<import('./sales-returns').SalesReturnWorkspace>('sales_return_workspace',{_business:business,_branch:branch,_starts_at:start,_ends_at:end});
  return {...data,sources:data.sources.map(s=>({...s,subtotal:Number(s.subtotal),tax:Number(s.tax),discount:Number(s.discount),total:Number(s.total),paid:Number(s.paid),credited:Number(s.credited),items:s.items.map(i=>({...i,quantity:Number(i.quantity),unit_price:Number(i.unit_price),amount:Number(i.amount),credited_total:Number(i.credited_total),batches:i.batches.map(b=>({...b,quantity:Number(b.quantity)}))}))})),returns:data.returns.map(r=>({...r,quantity:Number(r.quantity),credit:Number(r.credit),bought_quantity:Number(r.bought_quantity),refund_due:Number(r.refund_due),refund_paid:Number(r.refund_paid)}))};
 }
 static request(business:string,source:import('./sales-returns').ReturnSourceLink,item:string,batch:string,quantity:number,reason:string,request:string){return this.call<string>('request_sales_return',{_business:business,_channel:source.channel,_source:source.id,_item:item,_batch:batch,_quantity:quantity,_reason:reason,_request:request});}
 static update(business:string,id:string,action:'accept'|'decline'|'approve'|'reject'|'cancel'|'ship'|'receive',note:string){return this.call<void>('update_sales_return',{_business:business,_return:id,_action:action,_note:note});}
 static refund(business:string,id:string,amount:number,method:string,reference:string,request:string){return this.call<string>('record_sales_return_refund',{_business:business,_return:id,_amount:amount,_method:method,_reference:reference,_request:request});}
}

export class SupplierSalesService {
 static async statement(pharmacy:string,customer:string,from:string|null,to:string|null){
  const data=await this.call<unknown>('supplier_customer_statement',{_pharmacy:pharmacy,_customer:customer,_from:from,_to:to});
  return (await import('./customer-statement')).customerStatementSchema.parse(data);
 }
 static posCustomers(supplier:string,warehouse:string){return this.call<{id:string;name:string;phone:string|null;address:string|null;connected:boolean}[]>('supplier_pos_customers',{_supplier:supplier,_warehouse:warehouse});}
 private static async call<T>(name:string,args:Record<string,unknown>):Promise<T>{
  const {data,error}=await (typedCloudHike as CloudHikeClient).rpc(name,args);if(error)throw Object.assign(new Error(error.message),{code:error.code});return data as T;
 }
 static async customers(pharmacy:string){
  const rows=await this.call<SupplierCustomer[]>('supplier_customer_snapshot',{_pharmacy:pharmacy});
  return rows.map(c=>({...c,credit_limit:Number(c.credit_limit),outstanding:Number(c.outstanding),committed:Number(c.committed),overdue:Number(c.overdue)}));
 }
 static saveCustomer(pharmacy:string,id:string|null,payload:object){return this.call<string>('save_supplier_customer',{_pharmacy:pharmacy,_customer:id,_payload:payload})}
 static async catalog(pharmacy:string,branch:string){
  const rows=await this.call<SupplierSaleProduct[]>('supplier_sale_catalog',{_pharmacy:pharmacy,_branch:branch});
  const paths=new Map<string,string>();
  const productCategories=new Map<string,string>();
  for(let i=0;i<rows.length;i+=200){
   const {data,error}=await cloudhike.from('products').select('id,image_url,category_id').eq('pharmacy_id',pharmacy).in('id',rows.slice(i,i+200).map(p=>p.id));
   fail(error);
   for(const p of data??[]) {
    if(p.image_url) paths.set(p.id,p.image_url);
    if(p.category_id) productCategories.set(p.id,p.category_id);
   }
  }
  const categories=new Map<string,string>();
  const ids=[...new Set(productCategories.values())];
  for(let i=0;i<ids.length;i+=200){
   const {data,error}=await cloudhike.from('categories').select('id,name').eq('pharmacy_id',pharmacy).in('id',ids.slice(i,i+200));
   fail(error);
   for(const c of data??[]) categories.set(c.id,c.name);
  }
  const signed=new Map((await signProductImages([...paths.values()])).map(p=>[p.path,p.signedUrl]));
  return rows.map(p=>({...p,category:categories.get(productCategories.get(p.id)??'')??null,image_src:signed.get(paths.get(p.id)??'')??null}));
 }
 static configureProduct(pharmacy:string,branch:string,product:string,retail:number,wholesale:number,tax:number,inclusive:boolean){return this.call<void>('configure_supplier_sale_product',{_pharmacy:pharmacy,_branch:branch,_product:product,_retail:retail,_wholesale:wholesale,_tax:tax,_inclusive:inclusive})}
 static sales(pharmacy:string,branch:string|null){return this.call<SupplierSale[]>('supplier_sales_snapshot',{_pharmacy:pharmacy,_branch:branch})}
 static finance(pharmacy:string,start:string,end:string,actor:string|null){return this.call<{payments:DailyPayment[];invoices:{order_id:string;tax:number;discount:number;customer_id:string}[]}>('supplier_sales_finance_records',{_pharmacy:pharmacy,_starts_at:start,_ends_at:end,_actor:actor})}
 static summary(order:string){return this.call<SupplierSaleSummary|null>('supplier_sale_order_summary',{_order:order})}
 static receipt(payment:string){return this.call<{payment:import('./supplier-sales').SupplierInvoicePayment;invoice:import('./document-service').BizDoc;issuer:string;order_number:string;status:string;paid:number}>('supplier_payment_receipt',{_payment:payment})}
 static create(pharmacy:string,branch:string,payload:SupplierSalePayload,request:string){return this.call<string>('create_supplier_sale',{_pharmacy:pharmacy,_branch:branch,_payload:payload,_request:request})}
 static respond(order:string,accept:boolean){return this.call<void>('respond_supplier_sale',{_order:order,_accept:accept})}
 static counterHandover(order:string){return this.call<void>('complete_supplier_counter_sale',{_order:order})}
 static payment(order:string,amount:number,method:string,reference:string,paidAt:string,request:string){return this.call<string>('record_supplier_invoice_payment',{_order:order,_amount:amount,_method:method,_reference:reference,_paid_at:paidAt,_request:request})}
 static drafts(pharmacy:string,branch:string){return this.call<SupplierSaleDraft[]>('supplier_sale_draft',{_pharmacy:pharmacy,_branch:branch,_id:null,_revision:null,_payload:null})}
 static hold(pharmacy:string,branch:string,payload:SupplierSalePayload,draft?:SupplierSaleDraft){return this.call<SupplierSaleDraft>('supplier_sale_draft',{_pharmacy:pharmacy,_branch:branch,_id:draft?.id??null,_revision:draft?.revision??null,_payload:payload})}
 static removeDraft(pharmacy:string,branch:string,draft:SupplierSaleDraft){return this.call<void>('supplier_sale_draft',{_pharmacy:pharmacy,_branch:branch,_id:draft.id,_revision:draft.revision,_payload:null})}
}

export interface WholesaleOrder {
  supplier_customer_id?: string | null;
  revision?: number;
  order_origin?: 'buyer' | 'supplier';
  id: string; order_number: string; buyer_pharmacy_id: string; buyer_name: string; supplier_id: string; supplier_name: string;
  branch_id: string | null; branch_name: string; status: 'quote_requested' | 'quoted' | 'cancelled' | 'payment_submitted' | 'confirmed' | 'preparing' | 'dispatched' | 'in_transit' | 'delivered' | 'completed' | 'rejected';
  total_amount: number; payment_method: string; payment_reference: string | null; receipt_path: string | null;
  supplier_note: string | null; created_at: string; reviewed_at: string | null;
  contact_name: string | null; contact_phone: string | null; delivery_address: string | null; delivery_note: string | null;
  buyer_location?: string | null; buyer_phone?: string | null;
  buyer_address?: string | null; buyer_city?: string | null; buyer_email?: string | null; buyer_contact?: string | null;
  supplier_address?: string | null; supplier_city?: string | null; supplier_phone?: string | null; supplier_email?: string | null; supplier_contact?: string | null;
  items: { id: string; supplier_product_id?: string | null; product_name: string; quantity: number; unit_price: number; total_price: number }[];
}

export interface SupplierContact { id: string; name: string; city: string; phone: string; email: string; address: string }
export interface ReceivingProduct {
  item_id: string; product_id: string | null; name: string; generic_name: string; strength: string; dosage_form: string; unit: string; packaging: string; selling_price: number | null; is_new: boolean; can_set_price: boolean;
}
export interface WholesaleMessage { id: string; buyer_pharmacy_id: string; supplier_id: string; sender_id: string; sender_side: 'buyer' | 'supplier'; sender_name: string | null; body: string; created_at: string; client_request?: string | null; reply_to?:string|null; reply?:{id:string;body:string;sender_name:string|null}|null; seen?:boolean }
export interface BusinessChatSnapshot { messages: WholesaleMessage[]; online:boolean; typing:boolean }
export interface BusinessConversation { buyerId:string; supplierId:string; side:'buyer'|'supplier'; name:string; last:string; at:string|null }
export interface BusinessChatUnread { total:number; conversations:{buyerId:string;supplierId:string;side:'buyer'|'supplier';unread:number}[] }

export class WholesaleService {
  static async posInbox(supplier:string,warehouse:string):Promise<{id:string;revision:number;status:string;assigned_to:string|null;eligible:boolean;opened:boolean}[]> {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('supplier_pos_order_inbox',{_supplier:supplier,_warehouse:warehouse});fail(error);return data as {id:string;revision:number;status:string;assigned_to:string|null;eligible:boolean;opened:boolean}[];
  }
  static async posHandlers(supplier:string,warehouse:string,order:string):Promise<{assigned_to:string|null;staff:{id:string;name:string}[]}> {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('supplier_pos_order_handlers',{_supplier:supplier,_warehouse:warehouse,_order:order});fail(error);return data as {assigned_to:string|null;staff:{id:string;name:string}[]};
  }
  static async assignPosOrder(supplier:string,warehouse:string,order:string,user:string|null):Promise<void> {
    const {error}=await (typedCloudHike as CloudHikeClient).rpc('assign_supplier_pos_order',{_supplier:supplier,_warehouse:warehouse,_order:order,_user:user});fail(error);
  }
  static async posCheckout(supplier:string,warehouse:string,order:WholesaleOrder,request:string):Promise<string>{
    const {data,error}=await cloudhike.rpc('checkout_supplier_pos_order',{_supplier:supplier,_warehouse:warehouse,_order:order.id,_revision:order.revision??1,_request:request});fail(error);return String(data);
  }
  static async incomingCount(supplierId: string): Promise<number> {
    const { data, error } = await cloudhike.rpc('incoming_supplier_order_count', { _supplier: supplierId });
    fail(error);
    return Number(data ?? 0);
  }
  static async acknowledgeOrders(supplierId: string, orders: WholesaleOrder[] | null = null): Promise<void> {
    const { error } = await cloudhike.rpc('acknowledge_supplier_orders', { _supplier: supplierId, ...(orders ? {_orders:orders.map(o=>({id:o.id,revision:o.revision??1,status:o.status}))} : {}) });
    fail(error);
  }
  static async amendments(pharmacyId:string,side:'buyer'|'supplier',branch:string|null=null):Promise<import('./order-amendments').OrderAmendment[]> {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('wholesale_amendment_snapshot',{_pharmacy:pharmacyId,_side:side,_branch:branch});fail(error);
    return z.array((await import('./order-amendments')).orderAmendmentSchema).parse(data);
  }
  static async requestAmendment(order:WholesaleOrder,items:import('./order-amendments').OrderAmendmentLine[],note:string,request:string) {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('request_wholesale_amendment',{_order:order.id,_revision:order.revision??1,_items:items,_note:note,_request:request});fail(error);
    return (await import('./order-amendments')).orderAmendmentSchema.parse(data);
  }
  static async reviewAmendment(id:string,decision:'accept'|'reject'|'withdraw',note:string,request:string) {
    const {error}=await (typedCloudHike as CloudHikeClient).rpc('review_wholesale_amendment',{_id:id,_decision:decision,_note:note,_request:request});fail(error);
  }
  static async customers(supplierId: string): Promise<{ business_id: string; business_name: string; branch_id: string; branch_name: string }[]> {
    const { data, error } = await cloudhike.rpc('supplier_order_customers', { _supplier: supplierId }); fail(error); return data ?? [];
  }
  static async createCustomerOrder(args: { supplierId: string; buyerId: string; branchId: string; items: { product_id: string; quantity: number }[]; note: string; request: string }): Promise<string> {
    const { data, error } = await cloudhike.rpc('create_supplier_customer_order', { _supplier: args.supplierId, _buyer: args.buyerId, _branch: args.branchId, _items: args.items, _note: args.note, _request: args.request }); fail(error); return String(data);
  }
  static async catalog(): Promise<CatalogItem[]> {
    const { data, error } = await cloudhike.rpc('supplier_catalog');
    fail(error);
    const rows = (data || []) as any[];
    const paths = rows.map((r) => r.image_url).filter(Boolean) as string[];
    const signed = new Map<string, string>();
    if (paths.length) {
      for (const u of await signProductImages(paths)) signed.set(u.path, u.signedUrl);
    }
    return rows.map((r) => ({
      product_id: r.product_id, supplier_id: r.supplier_id, supplier_name: r.supplier_name, supplier_city: r.supplier_city || '',
      name: r.name, generic_name: r.generic_name || '', dosage_form: r.dosage_form || '', strength: r.strength || '',
      unit_price: Number(r.unit_price || 0), image_src: r.image_url ? signed.get(r.image_url) ?? null : null,
      is_prescription_required: Boolean(r.is_prescription_required), stock: Number(r.stock || 0),
    }));
  }

  static async placeOrder(args: {
    userId: string; buyerId: string; supplierId: string; branchId: string;
    items: { product_id: string; quantity: number }[]; method: string; reference: string; file?: File | null;
  }): Promise<string> {
    let receiptPath: string | null = null;
    if (args.file) {
      const safe = args.file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
      receiptPath = `${args.userId}/wholesale-${Date.now()}-${safe}`;
      const { error: upErr } = await cloudhike.storage.from('payment-receipts')
        .upload(receiptPath, args.file, { contentType: args.file.type || 'application/octet-stream' });
      if (upErr) throw new Error(`Receipt upload failed: ${upErr.message}`);
    }
    const { data, error } = await cloudhike.rpc('place_wholesale_order', {
      _buyer: args.buyerId, _supplier: args.supplierId, _branch: args.branchId, _items: args.items as any,
      _method: args.method, _reference: args.reference, _receipt_path: receiptPath as any,
    });
    fail(error);
    return data as string;
  }

  static async orders(pharmacyId: string, side: 'buyer' | 'supplier', branch: string | null = null): Promise<WholesaleOrder[]> {
    const col = side === 'buyer' ? 'buyer_pharmacy_id' : 'supplier_id';
    // Branches belong to the buyer. Never filter a supplier's inbox by the buyer's branch.
    // Fetch optional contacts with the order under the same RLS snapshot.
    let query = cloudhike.from('wholesale_orders').select([
      '*', 'wholesale_order_items(id, supplier_product_id, product_name, quantity, unit_price, total_price)',
      'buyer:pharmacies!wholesale_orders_buyer_pharmacy_id_fkey(name, owner_name, city, address, phone, email)',
      'supplier:pharmacies!wholesale_orders_supplier_id_fkey(name, owner_name, city, address, phone, email)',
      'branches!wholesale_orders_branch_id_fkey(name)',
    ].join(',')).eq(col, pharmacyId);
    if (side === 'buyer' && branch) query=query.eq('branch_id',branch);
    const {data,error}=await query.order('created_at',{ascending:false});
    fail(error);
    const rows = (data || []) as any[];
    return rows.map((r) => ({
      id: r.id, supplier_customer_id:r.supplier_customer_id??null, revision:Number(r.revision), order_origin: r.order_origin ?? 'buyer', order_number: r.order_number, buyer_pharmacy_id: r.buyer_pharmacy_id??'',
      buyer_name: r.buyer?.name || r.contact_name || 'Customer', supplier_id: r.supplier_id,
      buyer_location: r.buyer?.city || r.buyer?.address || r.delivery_address || null,
      buyer_phone: r.buyer?.phone || r.contact_phone || null,
      buyer_address: r.buyer?.address ?? null, buyer_city: r.buyer?.city ?? null,
      buyer_email: r.buyer?.email ?? null, buyer_contact: r.buyer?.owner_name ?? null,
      supplier_name: r.supplier?.name || 'Supplier',
      supplier_address: r.supplier?.address ?? null, supplier_city: r.supplier?.city ?? null,
      supplier_phone: r.supplier?.phone ?? null, supplier_email: r.supplier?.email ?? null,
      supplier_contact: r.supplier?.owner_name ?? null, branch_id: r.branch_id,
      branch_name: r.branch_id ? r.branches?.name || 'Branch' : '—', status: r.status,
      total_amount: Number(r.total_amount || 0), payment_method: r.payment_method, payment_reference: r.payment_reference,
      receipt_path: r.receipt_path, supplier_note: r.supplier_note, created_at: r.created_at, reviewed_at: r.reviewed_at,
      contact_name: r.contact_name ?? null, contact_phone: r.contact_phone ?? null, delivery_address: r.delivery_address ?? null, delivery_note: r.delivery_note ?? null,
      items: (r.wholesale_order_items || []).map((i: any) => ({ ...i, unit_price: Number(i.unit_price), total_price: Number(i.total_price) })),
    }));
  }

  static async review(orderId: string, decision: 'accept' | 'reject', note: string): Promise<void> {
    const { error } = await cloudhike.rpc('review_wholesale_order', { _order: orderId, _decision: decision, _note: note });
    fail(error);
  }

  static async stockCheck(orderId:string) {
    const {data,error}=await cloudhike.rpc('wholesale_order_stock_check',{_order:orderId});
    fail(error); return orderStockSchema.parse(data);
  }

  static async uploadReceipt(userId: string, file: File): Promise<string> {
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
    const path = `${userId}/wholesale-${Date.now()}-${safe}`;
    const { error } = await cloudhike.storage.from('payment-receipts').upload(path, file, { contentType: file.type || 'application/octet-stream' });
    if (error) throw new Error(`Receipt upload failed: ${error.message}`);
    return path;
  }

  static async requestQuote(a: { buyerId: string; supplierId: string; branchId: string; items: { product_id: string; quantity: number }[]; note: string }): Promise<string> {
    const { data, error } = await (cloudhike.rpc as any)('request_wholesale_quote', { _buyer: a.buyerId, _supplier: a.supplierId, _branch: a.branchId, _items: a.items, _note: a.note });
    fail(error);
    return data as string;
  }

  static async sendQuote(orderId: string, prices: { item_id: string; unit_price: number }[], note: string, decline = false): Promise<void> {
    const { error } = await (cloudhike.rpc as any)('send_wholesale_quote', { _order: orderId, _prices: prices, _note: note, _decline: decline });
    fail(error);
  }

  static async respondQuote(orderId: string, accept: boolean, pay?: { userId: string; method: string; reference: string; file?: File | null }): Promise<void> {
    const receipt = pay?.file ? await WholesaleService.uploadReceipt(pay.userId, pay.file) : null;
    const { error } = await (cloudhike.rpc as any)('respond_wholesale_quote', { _order: orderId, _accept: accept, _method: pay?.method ?? 'pending', _reference: pay?.reference ?? '', _receipt_path: receipt });
    fail(error);
  }

  static async advance(orderId: string, status: string, note: string): Promise<void> {
    const { error } = await (cloudhike.rpc as any)('advance_wholesale_order', { _order: orderId, _status: status, _note: note });
    fail(error);
  }

  static async receive(orderId: string, note: string): Promise<void> {
    const { error } = await (cloudhike.rpc as any)('receive_wholesale_order', { _order: orderId, _note: note });
    fail(error);
  }

  static async receivingProducts(orderId: string): Promise<ReceivingProduct[]> {
    const { data, error } = await (cloudhike.rpc as any)('order_receiving_products', { _order: orderId });
    fail(error);
    return (data ?? []).map((p: ReceivingProduct) => ({ ...p, selling_price: p.selling_price == null ? null : Number(p.selling_price) }));
  }
  static async confirmReceipt(orderId: string, review: { item_id: string; condition: 'good'; selling_price?: number }[], note: string): Promise<void> {
    const { error } = await (cloudhike.rpc as any)('receive_order_products', { _order: orderId, _review: review, _note: note });
    fail(error);
  }

  static async reportReceiptIssues(orderId: string, items: { item_id: string; condition: string; note: string }[], note: string): Promise<void> {
    const { error } = await (cloudhike.rpc as any)('report_order_item_issues', { _order: orderId, _items: items, _note: note });
    fail(error);
  }

  static async timeline(orderIds: string[]): Promise<{ order_id: string; status: string; note: string | null; created_at: string }[]> {
    if (!orderIds.length) return [];
    const { data, error } = await (cloudhike.from as any)('wholesale_order_events').select('order_id, status, note, created_at').in('order_id', orderIds).order('created_at');
    fail(error);
    return data || [];
  }

  static async suppliers(): Promise<SupplierContact[]> {
    const { data, error } = await (cloudhike.rpc as any)('supplier_directory');
    fail(error);
    return ((data || []) as any[]).map((r) => ({ id: r.id, name: r.name, city: r.city || '', phone: r.phone || '', email: r.email || '', address: r.address || '' }));
  }

  static async setDelivery(orderId: string, d: { name: string; phone: string; address: string; note: string }): Promise<void> {
    const { error } = await (cloudhike.rpc as any)('set_wholesale_order_delivery', { _order: orderId, _contact_name: d.name, _contact_phone: d.phone, _address: d.address, _note: d.note });
    fail(error);
  }

  static async messages(buyerId: string, supplierId: string, side:'buyer'|'supplier'='buyer'): Promise<WholesaleMessage[]> {
    return (await WholesaleService.chatSnapshot(buyerId,supplierId,side)).messages;
  }
  static async chatSnapshot(buyer:string,supplier:string,side:'buyer'|'supplier'):Promise<BusinessChatSnapshot> {
    const {data,error}=await cloudhike.rpc('business_chat_snapshot',{_buyer:buyer,_supplier:supplier,_side:side});fail(error);
    const snapshot=data as unknown as BusinessChatSnapshot;
    if(!snapshot||!Array.isArray(snapshot.messages)||typeof snapshot.online!=='boolean'||typeof snapshot.typing!=='boolean')throw new Error('Invalid conversation response');
    return snapshot;
  }
  static async conversations(pharmacy:string):Promise<BusinessConversation[]> {
    const {data,error}=await cloudhike.rpc('business_conversations',{_pharmacy:pharmacy});fail(error);
    return z.array(z.object({buyerId:z.string(),supplierId:z.string(),side:z.enum(['buyer','supplier']),name:z.string(),last:z.string(),at:z.string().nullable()})).parse(data);
  }
  static async unreadMessages(pharmacy:string):Promise<BusinessChatUnread> {
    const {data,error}=await cloudhike.rpc('business_chat_unread',{_pharmacy:pharmacy});fail(error);
    return z.object({total:z.number().int().nonnegative(),conversations:z.array(z.object({buyerId:z.string(),supplierId:z.string(),side:z.enum(['buyer','supplier']),unread:z.number().int().nonnegative()}))}).parse(data);
  }
  static async chatActivity(buyer:string,supplier:string,side:'buyer'|'supplier',client:string,typing:boolean,seen:string[]=[]):Promise<void> {
    const {error}=await cloudhike.rpc('update_business_chat_activity',{_buyer:buyer,_supplier:supplier,_side:side,_client:client,_typing:typing,_seen:seen});fail(error);
  }
  static async chatHeartbeat(pharmacy:string,client:string,active=true):Promise<void> {
    const {error}=await cloudhike.rpc('business_chat_heartbeat',{_pharmacy:pharmacy,_client:client,_active:active});fail(error);
  }
  static async partnerOnline(buyer:string,supplier:string,side:'buyer'|'supplier'):Promise<boolean> {
    const {data,error}=await cloudhike.rpc('business_partner_online',{_buyer:buyer,_supplier:supplier,_side:side});fail(error);return data===true;
  }
  static async sendChatMessage(buyer:string,supplier:string,side:'buyer'|'supplier',body:string,request:string,reply:string|null):Promise<string> {
    const {data,error}=await cloudhike.rpc('send_business_chat_message',{_buyer:buyer,_supplier:supplier,_side:side,_body:body,_request:request,...(reply?{_reply:reply}:{})});fail(error);return String(data);
  }

  static async sendMessage(m: { buyerId: string; supplierId: string; side: 'buyer' | 'supplier'; senderId: string; senderName: string; body: string }): Promise<void> {
    await WholesaleService.sendChatMessage(m.buyerId,m.supplierId,m.side,m.body,crypto.randomUUID(),null);
  }

  static async receiptUrl(path: string): Promise<string> {
    const { data, error } = await cloudhike.storage.from('payment-receipts').createSignedUrl(path, 600);
    if (error || !data) throw new Error(error?.message || 'Receipt not available');
    return data.signedUrl;
  }
}

/** New procurement workflow uses caller-authenticated transactional RPCs; no direct table writes. */
export class ProcurementService {
  static async submitOrder(id:string,revision:number,request:string) {
    const {data,error}=await (typedCloudHike as CloudHikeClient).rpc('submit_procurement_order',{_id:id,_expected_revision:revision,_request:request});fail(error);
    return (await import('./procurement')).procurementRequestSchema.parse(data);
  }
  static async snapshot(pharmacyId: string, branchId: string | null): Promise<import('./procurement').ProcurementSnapshot> {
    const { data, error } = await (typedCloudHike as CloudHikeClient).rpc('procurement_snapshot', { _pharmacy: pharmacyId, _branch: branchId });
    fail(error);
    return (await import('./procurement')).procurementSnapshotSchema.parse(data);
  }
  static async save(pharmacyId: string, branchId: string, payload: import('./procurement').ProcurementPayload, request: string, existing?: { id: string; revision: number }) {
    if (!(await import('./procurement')).PROCUREMENT_APPROVALS_VERIFIED) throw new Error('Purchase approvals are awaiting a verified database correction.');
    const { data, error } = await (typedCloudHike as CloudHikeClient).rpc('save_procurement_draft', { _pharmacy: pharmacyId, _branch: branchId, _id: existing?.id ?? null, _expected_revision: existing?.revision ?? null, _request: request, _payload: payload });
    fail(error);
    return (await import('./procurement')).procurementRequestSchema.parse(data);
  }
  static async submit(id: string, revision: number, request: string) {
    if (!(await import('./procurement')).PROCUREMENT_APPROVALS_VERIFIED) throw new Error('Purchase approvals are awaiting a verified database correction.');
    const { data, error } = await (typedCloudHike as CloudHikeClient).rpc('submit_procurement_request', { _id: id, _expected_revision: revision, _request: request });
    fail(error);
    return (await import('./procurement')).procurementRequestSchema.parse(data);
  }
  static async review(id: string, revision: number, request: string, decision: 'approve' | 'reject' | 'changes', note: string) {
    if (!(await import('./procurement')).PROCUREMENT_APPROVALS_VERIFIED) throw new Error('Purchase approvals are awaiting a verified database correction.');
    const { data, error } = await (typedCloudHike as CloudHikeClient).rpc('review_procurement_request', { _id: id, _expected_revision: revision, _request: request, _decision: decision, _note: note });
    fail(error);
    return (await import('./procurement')).procurementRequestSchema.parse(data);
  }
  static async send(id: string, supplierId: string, request: string): Promise<string> {
    if (!(await import('./procurement')).PROCUREMENT_APPROVALS_VERIFIED) throw new Error('Purchase approvals are awaiting a verified database correction.');
    const { data, error } = await (typedCloudHike as CloudHikeClient).rpc('send_procurement_supplier', { _id: id, _supplier: supplierId, _request: request });
    fail(error);
    return String(data);
  }
}

export class PosService {
  static async saleNumber(pharmacyId: string, id: string): Promise<string> {
    const { data, error } = await typedCloudHike.from('sales').select('invoice_number').eq('pharmacy_id', pharmacyId).eq('id', id).single();
    fail(error);
    if (!data) throw new Error('Saved sale reference is unavailable.');
    return data.invoice_number;
  }
  static async recordCashMovement(kind: 'paid_out' | 'drop', amount: number, note: string): Promise<void> {
    const { error } = await typedCloudHike.rpc('record_shift_cash', { _kind: kind, _amount: amount, _note: note });
    fail(error);
  }
  static async createSale(args: { pharmacyId: string; branchId: string; items: { product_id: string; quantity: number }[]; method: string; discount: number; reference: string }): Promise<string> {
    const { data, error } = await cloudhike.rpc('create_sale', {
      _pharmacy: args.pharmacyId, _branch: args.branchId, _items: args.items as any,
      _method: args.method, _discount: args.discount, _reference: args.reference,
    });
    fail(error);
    return data as string;
  }
}

export interface RxItem { product_id: string; name: string; quantity: number; instructions: string }
export interface Prescription {
  id: string; branch_id: string | null; patient_name: string; patient_phone: string; prescriber: string; notes: string;
  items: RxItem[]; status: 'pending' | 'dispensed' | 'rejected'; review_note: string | null; created_at: string; dispensed_at: string | null;
}

export class PrescriptionService {
  static async supplierLedger(pharmacyId: string, branchId: string | null): Promise<Prescription[]> {
    const {data,error}=await allRows((from,to)=>(cloudhike.rpc as any)('list_supplier_prescription_ledger',{_pharmacy:pharmacyId,_branch:branchId,_from:from,_to:to}));
    fail(error);
    return (data??[]).map((row:any)=>({id:String(row.id),branch_id:row.branch_id??null,patient_name:String(row.patient_name??''),patient_phone:String(row.patient_phone??''),prescriber:String(row.prescriber??''),notes:String(row.notes??''),items:Array.isArray(row.items)?row.items:[],status:row.status,review_note:row.review_note??null,created_at:row.created_at,dispensed_at:row.dispensed_at??null}));
  }
  static async list(pharmacyId: string, branchIds: string[] | null = null): Promise<Prescription[]> {
    if (branchIds?.length === 0) return [];
    let query = cloudhike.from('prescriptions').select('*').eq('pharmacy_id', pharmacyId);
    if (branchIds) query = query.in('branch_id', branchIds);
    const { data, error } = await query.order('created_at', { ascending: false });
    fail(error);
    return (data || []).map((r: any) => ({
      id: r.id, branch_id: r.branch_id, patient_name: r.patient_name, patient_phone: r.patient_phone || '', prescriber: r.prescriber || '',
      notes: r.notes || '', items: Array.isArray(r.items) ? r.items : [], status: r.status, review_note: r.review_note,
      created_at: r.created_at, dispensed_at: r.dispensed_at,
    }));
  }
  static async add(pharmacyId: string, userId: string, input: { branch_id: string; patient_name: string; patient_phone: string; prescriber: string; notes: string; items: RxItem[] }): Promise<void> {
    const { error } = await cloudhike.from('prescriptions').insert({ pharmacy_id: pharmacyId, created_by: userId, ...input, items: input.items as any });
    fail(error);
  }
  static async review(id: string, decision: 'dispense' | 'reject', method: string, note: string): Promise<void> {
    const { error } = await cloudhike.rpc('review_prescription', { _id: id, _decision: decision, _method: method, _note: note });
    fail(error);
  }
}

export interface AppNotification { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }

export class NotificationService {
  static async list(): Promise<AppNotification[]> {
    const { data, error } = await cloudhike.from('notifications').select('id, kind, title, body, link, read_at, created_at').is('read_at',null).order('created_at', { ascending: false }).limit(40);
    fail(error);
    return (data || []) as AppNotification[];
  }
  static async markAllRead(): Promise<void> {
    const { error } = await cloudhike.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
    fail(error);
  }
  static async markRead(id: string): Promise<void> {
    const { error } = await cloudhike.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    fail(error);
  }
}

export class BrandingService {
  static async getLogoUrl(pharmacyId: string): Promise<string | null> {
    const { data } = await cloudhike.from('pharmacies').select('settings').eq('id', pharmacyId).maybeSingle();
    const path = (data?.settings as any)?.logo_path as string | undefined;
    if (!path) return null;
    const { data: s } = await cloudhike.storage.from('product-images').createSignedUrl(path, 3600);
    return s?.signedUrl ?? null;
  }
  /** Main logo plus per-branch logos (branch falls back to the main logo). */
  static async getLogoUrls(pharmacyId: string): Promise<{ main: string | null; branches: Record<string, string> }> {
    const { data } = await cloudhike.from('pharmacies').select('settings').eq('id', pharmacyId).maybeSingle();
    const st = (data?.settings as any) || {};
    const sign = async (p?: string) => (p ? (await cloudhike.storage.from('product-images').createSignedUrl(p, 3600)).data?.signedUrl ?? null : null);
    const branches: Record<string, string> = {};
    for (const [id, p] of Object.entries((st.branch_logos || {}) as Record<string, string>)) { const u = await sign(p); if (u) branches[id] = u; }
    return { main: await sign(st.logo_path), branches };
  }
  static async uploadLogo(pharmacyId: string, file: File, branchId?: string): Promise<void> {
    if (file.size > 2 * 1024 * 1024) throw new Error('Logo must be under 2 MB');
    const path = `${pharmacyId}/logo-${Date.now()}.${(file.name.split('.').pop() || 'png').toLowerCase()}`;
    const { error: up } = await cloudhike.storage.from('product-images').upload(path, file, { contentType: file.type || 'image/png' });
    if (up) throw new Error(`Logo upload failed: ${up.message}`);
    const { data } = await cloudhike.from('pharmacies').select('settings').eq('id', pharmacyId).maybeSingle();
    const cur = (data?.settings as Record<string, any>) || {};
    const settings = branchId ? { ...cur, branch_logos: { ...(cur['branch_logos'] || {}), [branchId]: path } } : { ...cur, logo_path: path };
    const { error } = await cloudhike.from('pharmacies').update({ settings: settings as any }).eq('id', pharmacyId);
    fail(error);
  }
}

/** Figures for the per-role home screens; every query is scoped to one pharmacy (RLS applies). */
export class RoleHomeService {
  static async load(pid: string, userId: string, kind: string, branchIds: string[] | null = null) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const soon = new Date(today.getTime() + 90 * 86400000).toISOString().slice(0, 10);
    const out: Record<string, number> = {};
    const byMethod: Record<string, number> = {};
    let rows: { label: string; sub: string; badge: string }[] = [];
    if (kind === 'cashier' || kind === 'pharmacist') {
      let query=cloudhike.from('sales').select('total,payment_method').eq('pharmacy_id', pid).eq('cashier_id', userId).gte('created_at', today.toISOString());
      if(branchIds) query=query.in('branch_id',branchIds);
      const {data,error}=await query;
      fail(error);
      out["mySalesCount"] = data?.length ?? 0;
      out["mySalesTotal"] = (data ?? []).reduce((a, s) => a + Number(s.total || 0), 0);
      for (const s of data ?? []) byMethod[s.payment_method || 'cash'] = (byMethod[s.payment_method || 'cash'] ?? 0) + Number(s.total || 0);
    }
    if (kind === 'pharmacist') {
      const [{ count: pending, error: e1 }, { count: done, error: e2 }] = await Promise.all([
        (()=>{let q=cloudhike.from('prescriptions').select('id', { count: 'exact', head: true }).eq('pharmacy_id', pid).eq('status', 'pending');return branchIds?q.in('branch_id',branchIds):q;})(),
        (()=>{let q=cloudhike.from('prescriptions').select('id', { count: 'exact', head: true }).eq('pharmacy_id', pid).eq('status', 'dispensed').gte('dispensed_at', today.toISOString());return branchIds?q.in('branch_id',branchIds):q;})(),
      ]);
      fail(e1); fail(e2); out["rxPending"] = pending ?? 0; out["rxDispensed"] = done ?? 0;
    }
    if (kind === 'pharmacist' || kind === 'inventory') {
      const [products,batches] = await Promise.all([WorkspaceService.getProducts(pid,branchIds),WorkspaceService.getBatches(pid,branchIds)]);
      const active = inventoryProducts(products,batches).filter(p => p.is_active);
      out["outOfStock"] = active.filter(p => p.stock<=0).length;
      out["lowStock"] = active.filter(p => p.stock>0 && p.min_stock_level>0 && p.stock<=p.min_stock_level).length;
      const expiring = batches.filter(b => b.quantity>0 && b.days_to_expiry>=0 && b.expiry_date<=soon).sort((a,b) => a.expiry_date.localeCompare(b.expiry_date));
      out["expiring"] = expiring.length;
      rows = expiring.slice(0, 6).map((b) => ({ label: b.product_name, sub: `Batch ${b.batch_number} · ${b.quantity} units`, badge: b.expiry_date }));
    }
    if (kind === 'inventory') {
      let query=cloudhike.from('wholesale_orders').select('id', { count: 'exact', head: true }).eq('buyer_pharmacy_id', pid).in('status', ['quote_requested','quoted','payment_submitted']);
      if(branchIds) query=query.in('branch_id',branchIds);
      const {count,error}=await query;
      fail(error); out["ordersPending"] = count ?? 0;
    }
    if (kind === 'accountant') {
      const [{ data: s, error: e1 }, { data: x, error: e2 }] = await Promise.all([
        branchIds ? cloudhike.from('sales').select('total').eq('pharmacy_id', pid).in('branch_id',branchIds).gte('created_at', monthStart.toISOString()) : cloudhike.from('sales').select('total').eq('pharmacy_id', pid).gte('created_at', monthStart.toISOString()),
        branchIds ? Promise.resolve({data:[],error:null}) : cloudhike.from('expenses').select('amount').eq('pharmacy_id', pid).gte('expense_date', monthStart.toISOString().slice(0, 10)),
      ]);
      fail(e1); fail(e2);
      out["monthSales"] = (s ?? []).reduce((a, r) => a + Number(r.total || 0), 0);
      out["monthSalesCount"] = s?.length ?? 0;
      out["monthExpenses"] = (x ?? []).reduce((a, r) => a + Number(r.amount || 0), 0);
      out["monthNet"] = (out["monthSales"] ?? 0) - (out["monthExpenses"] ?? 0);
    }
    if (kind === 'rider') {
      const { data, error } = await cloudhike.from('deliveries').select('destination_address,status,created_at').eq('pharmacy_id', pid).eq('rider_id', userId).order('created_at', { ascending: false }).limit(50);
      fail(error);
      out["assigned"] = (data ?? []).filter((d) => d.status !== 'delivered' && d.status !== 'cancelled').length;
      out["delivered"] = (data ?? []).filter((d) => d.status === 'delivered').length;
      rows = (data ?? []).slice(0, 8).map((d) => ({ label: d.destination_address, sub: new Date(d.created_at).toLocaleString(), badge: d.status ?? 'pending' }));
    }
    return { stats: out, byMethod, rows };
  }
}

/** Supplier-portal reads; scoped to the supplier's own pharmacy id (RLS applies). */
export class SupplierPortalService {
  static async batches(pid: string, branchIds: string[] | null = null) {
    if (branchIds?.length === 0) return [];
    const { data, error } = await allRows((a,b)=>cloudhike.rpc('workspace_batches',{_pharmacy:pid,_branches:branchIds,_from:a,_to:b}));
    fail(error);
    return (data ?? []).map((b: any) => ({
      id: b.id as string, product_id: b.product_id as string, batch: b.batch_number as string, qty: Number(b.quantity || 0), expiry: b.expiry_date as string,
      name: b.products?.name ?? 'Product', detail: [b.products?.strength, b.products?.dosage_form].filter(Boolean).join(' · '),
      min: Number(b.products?.min_stock_level || 0), price: Number(b.products?.selling_price || 0), warehouse: b.branches?.name ?? 'Main',
    }));
  }
  static async conversations(supplierId: string) {
    const { data, error } = await (cloudhike.from as any)('wholesale_messages').select('buyer_pharmacy_id,body,created_at,sender_side')
      .eq('supplier_id', supplierId).order('created_at', { ascending: false }).limit(500);
    fail(error);
    const map = new Map<string, { buyerId: string; last: string; at: string; fromBuyer: number }>();
    for (const m of (data ?? []) as any[]) {
      const c = map.get(m.buyer_pharmacy_id) ?? { buyerId: m.buyer_pharmacy_id, last: m.body, at: m.created_at, fromBuyer: 0 };
      if (m.sender_side === 'buyer') c.fromBuyer++;
      map.set(m.buyer_pharmacy_id, c);
    }
    const ids = [...map.keys()];
    const names = new Map<string, string>();
    if (ids.length) { const { data: ph } = await cloudhike.from('pharmacies').select('id,name').in('id', ids); for (const p of ph ?? []) names.set(p.id, p.name); }
    return [...map.values()].map((c) => ({ ...c, name: names.get(c.buyerId) ?? 'Pharmacy' }));
  }
  static async notifications(pid: string) {
    const { data, error } = await cloudhike.from('notifications').select('id,kind,title,body,link,read_at,created_at')
      .or(`pharmacy_id.eq.${pid},pharmacy_id.is.null`).order('created_at', { ascending: false }).limit(500);
    fail(error);
    return (data ?? []) as AppNotification[];
  }
}
export class ProfileService {
  static async update(values: { full_name: string; phone: string }): Promise<void> {
    const { updateOwnProfile } = await import('./profile.functions');
    await updateOwnProfile({ data: values });
  }
}

/** Caller-owned chat history. Database fields and RLS enforce immutable scope. */
/** Private staging uses the same authenticated client and tenant-scoped document rows. */
export class CovloService {
  static async threads(pharmacyId: string, userId: string, branchId: string | null) {
    let query = typedCloudHike.from('covlo_threads').select('id,title,updated_at').eq('pharmacy_id', pharmacyId).eq('user_id', userId).order('updated_at', { ascending: false }).limit(50);
    query = branchId ? query.eq('branch_id', branchId) : query.is('branch_id', null);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(t => ({ ...t, title: t.title.replace(/^\[(all|[a-f0-9-]{36})\] /, '') }));
  }
  static async messages(pharmacyId: string, userId: string, branchId: string | null, threadId: string) {
    let query = typedCloudHike.from('covlo_messages').select('role,content').eq('pharmacy_id', pharmacyId).eq('user_id', userId).eq('thread_id', threadId).order('created_at');
    query = branchId ? query.eq('branch_id', branchId) : query.is('branch_id', null);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));
  }
  static async remove(pharmacyId: string, userId: string, threadId: string) {
    const { error } = await typedCloudHike.from('covlo_threads').delete().eq('id', threadId).eq('user_id', userId).eq('pharmacy_id', pharmacyId);
    if (error) throw error;
  }
}
// One mapping boundary for public shipment evidence and authenticated rider contact.
export class DeliveryTrackingService {
 static async shipment(id:string):Promise<import('./delivery-tracking').TrackingShipment|null>{
  const {data,error}=await cloudhike.rpc('get_public_delivery_tracking',{_job:id});if(error)throw error;
  return data as unknown as import('./delivery-tracking').TrackingShipment|null;
 }
 static async details(id:string):Promise<import('./delivery-tracking').TrackingDetails>{
  const {data,error}=await cloudhike.rpc('delivery_tracking_details',{_job:id});if(error)throw error;
  return data as unknown as import('./delivery-tracking').TrackingDetails;
 }
 static async interact(id:string,kind:'message'|'help'|'rating',body:string,rating:number|null,request:string){
  const {data,error}=await cloudhike.rpc('record_delivery_interaction',{_job:id,_kind:kind,_body:body,_rating:rating as number,_request:request});if(error)throw error;return data;
 }
 static async configure(id:string,eta:string|null,vehicle:string,registration:string,verifiedPhone:string|null,coordinates:{pickup_lat:number|null;pickup_lng:number|null;dropoff_lat:number|null;dropoff_lng:number|null}){
  const {error}=await cloudhike.rpc('configure_delivery_tracking_locations',{_job:id,_eta:eta as string,_vehicle:vehicle,_registration:registration,_verified_phone:verifiedPhone as string,_pickup_lat:coordinates.pickup_lat,_pickup_lng:coordinates.pickup_lng,_dropoff_lat:coordinates.dropoff_lat,_dropoff_lng:coordinates.dropoff_lng});if(error)throw error;
 }
}
