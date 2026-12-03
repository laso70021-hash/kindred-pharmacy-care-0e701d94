import { isAllowedShiftPushEndpoint, SHIFT_PUSH_UNSUPPORTED } from "../../supabase/functions/_shared/shift-push-endpoint";
import { allocateReportCents, reportMoney, reportAmount } from './sales-intelligence';
import { businessHoursDraftSchema, businessHoursSnapshotSchema, businessHoursStatusSchema, type BusinessHoursDraft } from './business-hours-contract';
import { z } from 'zod';
import { SMART_MEMORY_TITLE } from './smart-import-transforms';
import { businessProfileValues } from './business-profile';
import type { BusinessDayReport } from './business-hours';
import type { RecordedSubscription, RecordedAIRequest } from './admin-dashboard-metrics';
import { dailyCapabilities, type DashboardPeriod, type DailyDashboardData, type DailySale, type DailyPayment } from './daily-dashboard';
import {readOfflineCache,writeOfflineCache} from './offline-store';
import {readOfflineIdentity} from './offline-auth';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendRecordEmail } from './management.functions';
import { toast } from 'sonner';
import { supabase as typedSupabase } from '@/integrations/supabase/client';
import { localStockEnabled, localStockRpc } from './local-stock-client';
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
import type { WorkspaceRole, StaffRole } from './workspace';
import { formatDateDeterministic } from './utils';
import { effectiveStatus, yearlyPrice } from './billing';
import type { EntryModule, EntryRow, EntryReferences } from './entry-model';
import { inventoryProducts } from './inventory-scope';
import type { AdminRoleContext, BusinessRoleAssignment } from './dashboard-roles';

// Rows are mapped defensively below (the source app tolerated several schema
// versions), so this layer reads through an untyped client.
const supabase = typedSupabase as unknown as SupabaseClient;

export class PharmacyService {
  static async checkoutSettings(): Promise<import('./subscription-checkout').CheckoutSettings> {
    const {data,error}=await (typedSupabase as SupabaseClient).rpc('get_subscription_checkout_settings');
    if(error)throw new Error(error.message); return data;
  }
  static async saveCheckoutSettings(s: import('./subscription-checkout').CheckoutSettings): Promise<void> {
    const {error}=await (typedSupabase as SupabaseClient).rpc('admin_save_checkout_settings',{_accounts:s.accounts,_qr_path:s.qr_path,_instructions:s.instructions});
    if(error)throw new Error(error.message);
  }
  static async uploadBillingQR(file:File): Promise<string> {
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Choose PNG, JPG or WebP up to 5 MB');
    const path=`qr-${crypto.randomUUID()}.${file.type==='image/jpeg'?'jpg':file.type.split('/')[1]}`;
    const {error}=await supabase.storage.from('billing-assets').upload(path,file,{contentType:file.type});
    if(error)throw new Error(error.message); return path;
  }
  static async billingQR(path:string): Promise<string> {
    const {data,error}=await supabase.storage.from('billing-assets').createSignedUrl(path,300);
    if(error)throw new Error(error.message);return data.signedUrl;
  }
  static async checkoutQuote(id:string,plan:string,months:number):Promise<import('./subscription-checkout').CheckoutQuote> {
    const args={_pharmacy:id,_plan_slug:plan,_months:months};
    const {data,error}=await (localStockEnabled?localStockRpc('subscription_checkout_quote',args):(typedSupabase as SupabaseClient).rpc('subscription_checkout_quote',args));
    if(error)throw new Error(error.message);return data;
  }
  static async ownerBilling(id:string):Promise<BusinessRegistration> {
    const {data,error}=await supabase.from('pharmacies').select(this.registrationSelect).eq('id',id).single();
    if(error)throw new Error(error.message);
    const {data:auth,error:authError}=await supabase.auth.getUser();
    if(authError||data.owner_id!==auth.user?.id)throw new Error('Business owner required');
    return this.mapRegistration(data);
  }
  static async getAdminProductSales(): Promise<{ id: string; productId: string; name: string; amount: number; createdAt: string }[]> {
    const { data, error } = await allRows((from, to) => supabase.from('sale_items')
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
    const { data, error } = await supabase.from('system_health_checks').select('service_name,status,last_checked_at').order('service_name');
    if (error) throw new Error(error.message);
    return (data ?? []).map(row => ({ service: row.service_name, status: String(row.status ?? 'Unknown'), checkedAt: row.last_checked_at }));
  }
  static async getPendingRecommendationCounts(): Promise<{ safety: number; restock: number }> {
    const [safety, inventory] = await Promise.all([
      supabase.from('ai_recommendations').select('id', { count: 'exact', head: true }).eq('status', 'pending').in('category', ['safety','expiry']),
      supabase.from('ai_recommendations').select('id', { count: 'exact', head: true }).eq('status', 'pending').eq('category', 'inventory'),
    ]);
    if (safety.error || inventory.error) throw new Error(safety.error?.message ?? inventory.error?.message);
    if (safety.count === null || inventory.count === null) throw new Error('Recommendation counts unavailable');
    return { safety: safety.count, restock: inventory.count };
  }
  static async getConfirmedSubscriptionRevenue(): Promise<RecordedSubscription[]> {
    const { data, error } = await allRows((from, to) => supabase.from('subscription_payments')
      .select('id,amount_tzs,reviewed_at').eq('status', 'confirmed').order('id').range(from, to));
    if (error) throw new Error(error.message);
    return data.map(row => {
      const amount = Number(row.amount_tzs);
      if (row.amount_tzs == null || row.amount_tzs === '' || !Number.isFinite(amount) || amount < 0 || !row.reviewed_at || !Number.isFinite(Date.parse(row.reviewed_at))) throw new Error('Confirmed payment data is incomplete');
      return { id: row.id, amount, confirmedAt: row.reviewed_at };
    });
  }
  static async getRecordedCovloRequests(): Promise<RecordedAIRequest[]> {
    const { data, error } = await allRows((from, to) => supabase.from('covlo_usage_audits')
      .select('id,created_at').eq('status', 'completed').order('id').range(from, to));
    if (error) throw new Error(error.message);
    return data.map(row => ({ id: row.id, createdAt: row.created_at }));
  }
  /** One review per processed upload, independent of the number of extraction sections. No document contents are fetched. */
  static async getRecordedOCRDocuments(): Promise<RecordedAIRequest[]> {
    const { data, error } = await allRows((from, to) => supabase.from('covlo_document_reviews')
      .select('id,created_at').neq('chunks','{}').order('id').range(from,to));
    if (error) throw new Error(error.message);
    return data.map(row => ({id:row.id,createdAt:row.created_at}));
  }
  // ==========================================
  // 1. PLANS & ENTITLEMENTS
  // ==========================================
  static async getPlans(): Promise<SubscriptionPlan[]> {
    try {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('*')
        .order('display_order', { ascending: true });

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
      console.warn('Failed to load plans from Supabase:', e);
    }
    return [];
  }

  // ==========================================
  // 2. PHARMACIES (TENANTS)
  // ==========================================
  static async getPharmacies(): Promise<Pharmacy[]> {
    try {
      const { data, error } = await supabase
        .from('pharmacies')
        .select('*, subscription_plans!pharmacies_plan_id_fkey(name, slug)')
        .order('created_at', { ascending: false });

      if (!error && data) {
        return data.map((d: any) => ({
          id: d.id,
          name: d.name || d.display_name || d.legal_name || 'Pharmacy',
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
    } catch (e) {
      console.warn('Failed to fetch pharmacies:', e);
    }
    return [];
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

      const { data, error } = await supabase.from('pharmacies').insert(payload).select().single();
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
      const { error } = await supabase.from('pharmacies').update({ status: nextStatus }).eq('id', id);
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
      const { data, error } = await supabase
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

      const { data, error } = await supabase.from('customers').insert(payload).select().single();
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
      const { error } = await supabase.from('customers').delete().eq('id', id);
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
      const { data, error } = await supabase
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

      const { data, error } = await supabase.from('branches').insert(payload).select().single();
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
      const { data, error } = await allRows((from,to)=>supabase.from('products').select('*').order('id').range(from,to));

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

      const { data, error } = await supabase.from('products').insert(payload).select().single();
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
      const { data, error } = await supabase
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
      const { data, error } = await supabase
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
      const { data, error } = await supabase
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
      const { data, error } = await supabase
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
        is_active: true
      };
      if (supplier.pharmacy_id) {
        payload.pharmacy_id = supplier.pharmacy_id;
      }

      const { data, error } = await supabase.from('suppliers').insert(payload).select().single();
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
      const { data, error } = await supabase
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

      const { data, error } = await supabase.from('expenses').insert(payload).select().single();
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
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('user_roles').select('user_id, role'),
        supabase.from('pharmacies').select('id,name,business_type,owner_id'),
        supabase.from('pharmacy_memberships').select('user_id,pharmacy_id,role,is_active,employment_status,pharmacy_access_roles(name)')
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
            system_role: (isAdmin ? 'super_admin' : roles[0] || 'pharmacist') as UserProfile['system_role'],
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

  static async setUserRole(userId: string, role: UserProfile['system_role']): Promise<void> {
    const { error } = await supabase.rpc('admin_set_user_role', { _user_id: userId, _role: role as any });
    if (error) throw new Error(error.message);
  }
  static async businessRoleContext(userId: string): Promise<AdminRoleContext[]> {
    const {data,error}=await supabase.rpc('admin_business_role_context',{_user:userId});fail(error);return data ?? [];
  }
  static async assignBusinessRole(input: BusinessRoleAssignment): Promise<void> {
    const {error}=await supabase.rpc('admin_assign_business_role',{_user:input.userId,_pharmacy:input.pharmacyId,_role:input.role,_branches:input.branchIds,
      _organization:input.organization,_active:input.active,_replacement_owner:input.replacementOwnerId || null,_remove_platform_admin:input.removePlatformAdmin});fail(error);
  }
  static async dashboardRoleStamp(): Promise<string> {
    const {data,error}=await supabase.rpc('my_dashboard_roles');fail(error);return JSON.stringify(data);
  }

  // ==========================================
  // 12. AI FEATURES
  // ==========================================
  static async getAIFeatures(): Promise<AIFeatureState[]> {
    try {
      const { data, error } = await supabase.from('ai_features').select('*').order('created_at', { ascending: true });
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
      const { error } = await supabase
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
      const { data, error } = await supabase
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
      const { error } = await supabase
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
      const { data, error } = await supabase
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
      const { data, error } = await supabase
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
      const { data, error } = await supabase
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

      const { data, error } = await supabase.from('support_tickets').insert(payload).select().single();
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
      business_type: d.business_type === 'supplier' ? 'supplier' : 'pharmacy',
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
      billing_choice: d.billing_choice === 'annual' ? 'annual' : 'trial',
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
    const { data, error } = await supabase
      .from('pharmacies')
      .select(this.registrationSelect)
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if(data&&localStockEnabled){const local=await localStockRpc('local_subscription_payments',{_pharmacy:data.id});fail(local.error);data.subscription_payments=[...(data.subscription_payments??[]),...local.data.filter((row:{id:string})=>!(data.subscription_payments??[]).some((original:{id:string})=>original.id===row.id))];}
    return data ? this.mapRegistration(data) : null;
  }

  static async getRegistrations(): Promise<BusinessRegistration[]> {
    const { data, error } = await supabase
      .from('pharmacies')
      .select(this.registrationSelect)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((d: any) => this.mapRegistration(d));
  }

  static async submitRegistration(input: RegistrationInput): Promise<string> {
    const { data, error } = await supabase.rpc('submit_registration', { _payload: input });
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
      if(localStockEnabled){
        const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]??'');reader.onerror=()=>reject(new Error('Could not read receipt'));reader.readAsDataURL(args.file!);});
        const uploaded=await localStockRpc('upload_subscription_receipt',{_pharmacy:args.pharmacyId,_name:args.file.name,_mime:args.file.type,_base64:base64});fail(uploaded.error);receiptPath=uploaded.data;
      }else{
      const safe = args.file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
      receiptPath = `${args.userId}/${Date.now()}-${safe}`;
      const { error: upErr } = await supabase.storage
        .from('payment-receipts')
        .upload(receiptPath, args.file, { contentType: args.file.type || 'application/octet-stream' });
      if (upErr) throw new Error(`Receipt upload failed: ${upErr.message}`);
      }
    }
    const quote = args.expectedAmount ?? (await this.checkoutQuote(args.pharmacyId,args.planSlug,args.months??12)).amount;
    const proofArgs = {
      _pharmacy: args.pharmacyId,
      _plan_slug: args.planSlug,
      _months: args.months??12,
      _expected_amount: quote,
      _method: args.method,
      _reference: args.reference,
      _receipt_path: receiptPath,
    };
    const {error}=await (localStockEnabled?localStockRpc('submit_subscription_checkout',proofArgs):(typedSupabase as SupabaseClient).rpc('submit_subscription_checkout',proofArgs));
    if (error) throw new Error(error.message);
  }

  static async reviewRegistration(pharmacyId: string, decision: 'approve' | 'reject', note?: string): Promise<void> {
    const { error } = await supabase.rpc('review_registration', {
      _pharmacy_id: pharmacyId,
      _decision: decision,
      _note: note || null,
    });
    if (error) throw new Error(error.message);
  }

  static async reviewPayment(paymentId: string, decision: 'confirm' | 'reject', note?: string): Promise<void> {
    const { error } = await supabase.rpc('review_subscription_payment', {
      _payment_id: paymentId,
      _decision: decision,
      _note: note || null,
    });
    if (error) throw new Error(error.message);
  }

  static async setSubscription(args: ReturnType<typeof import('./admin-subscription').subscriptionChange>): Promise<void> {
    const {error} = await (typedSupabase as SupabaseClient).rpc('admin_set_subscription',args);
    if(error)throw new Error(error.message);
  }

  static async extendTrial(pharmacyId: string, days: number): Promise<void> {
    const { error } = await supabase.rpc('extend_trial', { _pharmacy_id: pharmacyId, _days: days });
    if (error) throw new Error(error.message);
  }

  static async getReceiptUrl(path: string): Promise<string> {
    if(localStockEnabled&&/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(pdf|png|jpg|webp)$/.test(path)){
      const receipt=await localStockRpc('download_subscription_receipt',{_receipt_path:path});fail(receipt.error);
      const bytes=Uint8Array.from(atob(receipt.data.base64),(value)=>value.charCodeAt(0));
      return URL.createObjectURL(new Blob([bytes],{type:receipt.data.mime}));
    }
    const { data, error } = await supabase.storage.from('payment-receipts').createSignedUrl(path, 600);
    if (error || !data) throw new Error(error?.message || 'Receipt not available');
    return data.signedUrl;
  }
}

export class EntryService {
  static async registerBusiness(row: Record<string,string>) {
    const {data,error}=await supabase.rpc('admin_register_business',{_payload:row});fail(error);if(row['email'])try{await sendRecordEmail({data:{kind:'pharmacies',id:String(data),invite:false}});}catch(e){toast.error(e instanceof Error?e.message:'Business saved; confirmation email failed.');}return String(data);
  }
  static workspaceProduct(row:EntryRow):WsProduct {
    return {id:row['id']??'',name:row['name']??'',generic_name:row['generic_name']??'',category:row['category_name']??'',sku:row['sku']??'',barcode:row['barcode']??'',dosage_form:row['dosage_form']??'',strength:row['strength']??'',cost_price:Number(row['cost_price']||0),selling_price:Number(row['selling_price']||0),min_stock_level:Number(row['min_stock_level']||0),is_active:row['is_active']!=='false',is_prescription_required:row['is_prescription_required']==='true',image_path:row['image_url']||null,image_src:null,stock:0,stock_by_branch:{},branch_ids:[],nearest_expiry:null,created_at:row['created_at']??new Date().toISOString()};
  }
  static async staffDetails(pid:string) {
    const {data,error}=await supabase.from('pharmacy_memberships').select('*').eq('pharmacy_id',pid);fail(error);return data ?? [];
  }
  static async updateStaff(pid:string,id:string,row:EntryRow) {
    const {error}=await supabase.rpc('update_staff_details',{_pharmacy:pid,_membership:id,_row:row});fail(error);
  }
  static async list(pid: string, module: EntryModule): Promise<(EntryRow & { id: string })[]> {
    const tables = { products: 'products', batches: 'inventory_batches', branches: 'branches', categories: 'categories', suppliers: 'suppliers', staff: 'pharmacy_invites', settings: 'pharmacies' };
    const { data, error } = module === 'products' ? await allRows((a,b)=>supabase.rpc('workspace_products',{_pharmacy:pid,_branches:null,_catalogue:true,_from:a,_to:b})) : module === 'settings' ? await supabase.from(tables[module]).select('*').eq('id', pid) : await allRows((a, b) => supabase.from(tables[module]).select('*').eq('pharmacy_id', pid).order('id').range(a, b));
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
  private static async referenceRows(pid: string) {
    const [categories,suppliers,branches,products] = await Promise.all(['categories','suppliers','branches','products'].map(async table => {
      const { data,error } = table==='products' ? await allRows((a,b)=>supabase.rpc('workspace_products',{_pharmacy:pid,_branches:null,_catalogue:true,_from:a,_to:b})) : await allRows((a,b)=>supabase.from(table).select('*').eq('pharmacy_id',pid).order('id').range(a,b)); fail(error); return (data ?? []) as EntryRow[];
    }));
    return { categories: categories ?? [], suppliers: suppliers ?? [], branches: branches ?? [], products: products ?? [] };
  }
  static async references(pid: string,module?:EntryModule): Promise<EntryReferences> {
    if(module==='staff'){
      const branches=await WorkspaceService.getBranches(pid);
      return {branch_codes:branches.filter(b=>b.code).map(b=>({value:b.code,label:`${b.name} (${b.code})`}))};
    }
    const r = await this.referenceRows(pid);
    const staff = await WorkspaceService.getStaff(pid);
    return {
      category_name: r.categories.filter(x=>String(x['is_active'])!=='false').map(x=>({value:x['name'] ?? '',label:x['name'] ?? ''})),
      supplier_name: r.suppliers.filter(x=>String(x['is_active'])!=='false').map(x=>({value:x['name'] ?? '',label:x['name'] ?? ''})),
      product_sku: r.products.filter(x=>x['sku']).map(x=>({value:x['sku'] ?? '',label:`${x['name']} (${x['sku']})`})),
      branch_code: r.branches.filter(x=>String(x['is_active'])!=='false' && x['code']).map(x=>({value:x['code'] ?? '',label:`${x['name']} (${x['code']})`})),
      branch_codes: r.branches.filter(x=>x['code']).map(x=>({value:x['code'] ?? '',label:`${x['name']} (${x['code']})`})),
      manager_id: staff.filter(x=>x.role==='manager' && x['is_active']).map(x=>({value:x.user_id,label:x.full_name})),
    };
  }
  static async save(pid: string,module: EntryModule,row: EntryRow,id?: string): Promise<string> {
    const { data,error } = await supabase.rpc('save_business_entry',{_pharmacy:pid,_module:module,_row:row,_id:id ?? null}); fail(error);
    if(!id&&row['email']&&(module==='staff'||module==='suppliers'))try{await sendRecordEmail({data:{kind:module==='staff'?'pharmacy_invites':'suppliers',id:String(data),invite:module==='staff'}});}catch(e){toast.error(e instanceof Error?e.message:'Record saved; email failed. Use Send email to retry.');}
    return String(data);
  }
  private static validatePhoto(file:File) {
    if(file.size>5*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPG, PNG or WebP under 5 MB');
  }
  private static async uploadPhoto(pid:string,file:File) {
    this.validatePhoto(file);
    const path=`${pid}/${crypto.randomUUID()}`;const {error}=await supabase.storage.from('product-images').upload(path,file);fail(error);
    return path;
  }
  static async photo(pid:string,id:string,file:File) {
    const path=await this.uploadPhoto(pid,file);
    const {error:update}=await supabase.from('products').update({image_url:path}).eq('id',id).eq('pharmacy_id',pid);fail(update);
  }
  static async photoIfMissing(pid:string,id:string,file:File) {
    const path=await this.uploadPhoto(pid,file);
    const {data,error}=await supabase.from('products').update({image_url:path}).eq('id',id).eq('pharmacy_id',pid).or('image_url.is.null,image_url.eq.').select('id').maybeSingle();
    if(error){
      const {error:removeError}=await supabase.storage.from('product-images').remove([path]);
      if(removeError)throw new Error(`Could not attach product photo: ${error.message}. Temporary upload cleanup failed: ${removeError.message}`);
      fail(error);
    }
    if(!data){
      const {error:removeError}=await supabase.storage.from('product-images').remove([path]);
      if(removeError)throw new Error(`This product already has a photo or is no longer available. Cleanup failed: ${removeError.message}`);
      throw new Error('This product already has a photo or is no longer available. No existing photo was changed.');
    }
  }
  static async import(pid: string,module: EntryModule,rows: EntryRow[],fileName: string) {
    if(module==='products'||module==='batches'){
      for(const code of new Set(rows.map(row=>row['branch_code']?.trim()||''))){
        let branchId:string|null=null;
        if(code){const {data:branch,error}=await supabase.from('branches').select('id').eq('pharmacy_id',pid).eq('code',code).maybeSingle();fail(error);if(!branch)throw new Error('The import branch code is unavailable in your assigned business.');branchId=branch.id;}
        const {data:decision,error}=await supabase.rpc('authorize_document_action',{_pharmacy:pid,_branch:branchId,_action:'import',_review:null});fail(error);
        if(!decision?.allowed)throw new Error(decision?.reason||'Missing permission: documents.import for the import branch.');
      }
    }
    const bytes = new TextEncoder().encode(JSON.stringify({module,rows}));
    const digest = await crypto.subtle.digest('SHA-256',bytes);
    const fingerprint = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    const {data,error}=await supabase.rpc('import_business_rows',{_pharmacy:pid,_module:module,_rows:rows,_fingerprint:fingerprint,_file_name:fileName}); fail(error);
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
    const {data,error}=await supabase.from('import_history').select('*').eq('pharmacy_id',pid).order('created_at',{ascending:false}); fail(error); return data ?? [];
  }
}

// ==========================================
// PHARMACY WORKSPACE (owner + staff) — every call is scoped to one pharmacy id
// ==========================================
/** Supabase returns at most 1000 rows per request; read every page. */
/** Sign product photo paths in chunks so large catalogues all get photos. */
async function signProductImages(paths: string[]): Promise<{ path: string; signedUrl: string }[]> {
  const unique = [...new Set(paths)]; const out: { path: string; signedUrl: string }[] = [];
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await supabase.storage.from('product-images').createSignedUrls(unique.slice(i, i + 200), 3600);
    for (const u of data || []) if (u.path && u.signedUrl) out.push({ path: u.path, signedUrl: u.signedUrl });
  }
  return out;
}
async function allRows<T = any>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<{ data: T[]; error: { message: string } | null }> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) return { data: out, error };
    out.push(...(data || []));
    if (!data || data.length < 1000) return { data: out, error: null };
  }
}

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

function daysUntil(dateStr: string): number {
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86_400_000);
}

export class BusinessHoursService {
  static async load(pharmacyId:string){
    const {data,error}=await (typedSupabase as SupabaseClient).rpc('business_hours_configuration',{_pharmacy:pharmacyId});if(error)throw new Error(error.message);return businessHoursSnapshotSchema.parse(data);
  }
  static async preview(pharmacyId:string,draft:BusinessHoursDraft){
    const configuration=businessHoursDraftSchema.parse(draft);
    const {data,error}=await (typedSupabase as SupabaseClient).rpc('preview_business_hours',{_pharmacy:pharmacyId,_configuration:configuration});if(error)throw new Error(error.message);return businessHoursStatusSchema.parse(data);
  }
  static async save(pharmacyId:string,draft:BusinessHoursDraft){
    const configuration=businessHoursDraftSchema.parse(draft);
    const {error}=await (typedSupabase as SupabaseClient).rpc('save_business_hours',{_pharmacy:pharmacyId,_configuration:configuration});if(error)throw new Error(error.message);
  }
}

/** Read-only product sales from the caller-authenticated report source. */
export class ProductSalesService {
  static async load(input: { pharmacyId: string; branchId: string | null; date: string; period: import('./product-sales').SalesPeriod; shiftId: string | null; export?: boolean; search?: string; top?: 5 | 10 | 20 | null; compare?: boolean; employeeId?: string | null; selectedBranchId?: string | null; selectedProductIds?: string[]; selectedBucket?: string | null }) {
    const { loadProductSales } = await import('./product-sales.functions');
    return loadProductSales({ data: input });
  }
}
/** Caller-authenticated DataMap originals and historical documents; never an inventory writer. */
export class DataMapBusinessService {
  static async reviews(pharmacyId:string,branchId:string) {
    const {data,error}=await (typedSupabase as SupabaseClient).from('covlo_document_reviews').select('*').eq('pharmacy_id',pharmacyId).eq('branch_id',branchId).not('business_status','is',null).order('created_at',{ascending:false}).limit(50);fail(error);
    return (data??[]) as import('./datamap-business.functions').BusinessReview[];
  }
  static async archives(pharmacyId:string,branchId:string|null=null,from=0) {
    let query=(typedSupabase as SupabaseClient).from('datamap_business_reports').select('*').eq('pharmacy_id',pharmacyId);
    if(branchId)query=query.eq('branch_id',branchId);
    const {data,error}=await query.order('created_at',{ascending:false}).range(from,from+49);fail(error);
    return (data??[]) as {id:string;review_id:string;file_name:string;document_type:string;branch_id:string;starts_on:string|null;ends_on:string|null;payload:import('./datamap-business').BusinessDocumentAnalysis;original_path:string;created_at:string}[];
  }
  static async uploadOriginal(review:import('./datamap-business.functions').BusinessReview,file:File) {
    const {error}=await typedSupabase.storage.from('datamap-originals').upload(review.original_path,file,{upsert:false,contentType:file.type||'application/octet-stream'});
    // Identical upload retries reuse immutable originals. Analysis verifies their SHA-256.
    if(error&&String(error.statusCode)!=='409')fail(error);
  }
  static async originalUrl(path:string,name:string) {
    const {data,error}=await typedSupabase.storage.from('datamap-originals').createSignedUrl(path,120,{download:name});fail(error);if(!data)throw new Error('Original document unavailable');return data.signedUrl;
  }
  static async versions(reviewId:string) {
    const {data,error}=await (typedSupabase as SupabaseClient).from('datamap_business_versions').select('*').eq('review_id',reviewId).order('revision',{ascending:false});fail(error);return data??[];
  }
}
/** Daily, caller-scoped reads. RLS and permission RPCs remain authoritative. */
export class DailyDashboardService {
  static async load(ws: Workspace, userId: string, branch: string | null, branches: string[] | null, period: DashboardPeriod): Promise<DailyDashboardData> {
    const auth = await typedSupabase.auth.getUser();
    if (auth.error || auth.data.user?.id !== userId) throw new Error('Your session changed; reload the dashboard');
    const policy = dailyCapabilities(ws, branch);
    const supplier = ws.business_type === 'supplier';
    let salesAllowed = false, team = false, profitAllowed = false;
    let posAllowed = false, wholesaleAllowed = false, posTeam = false, wholesaleTeam = false, posProfit = false, wholesaleProfit = false;
    if (policy.sales) {
      const check = async (permission: string, at: string | null) => {
        const { data, error } = await supabase.rpc('has_business_permission', { _pharmacy: ws.id, _branch: at, _permission: permission, _write: false });
        fail(error); return data === true;
      };
      if (policy.posSales) {
        const [read, price, finance, buying] = await Promise.all(['sales.history','prices.selling','reports.finance','prices.buying'].map(p=>check(p,branch)));
        posAllowed=!!read&&!!price;posTeam=posAllowed&&!!finance;posProfit=posTeam&&!!buying;
      }
      if (policy.wholesaleSales) {
        const [read, price, finance, buying] = await Promise.all(['procurement.view','prices.selling','reports.finance','prices.buying'].map(p=>check(p,null)));
        wholesaleAllowed=!!read&&!!price;wholesaleTeam=wholesaleAllowed&&!!finance;wholesaleProfit=wholesaleTeam&&!!buying;
      }
      salesAllowed=posAllowed||wholesaleAllowed;team=posTeam||wholesaleTeam;profitAllowed=posProfit||wholesaleProfit;
    }
    const recordedCost = (row: object, field: string): number | null => { const value = (row as Record<string, unknown>)[field]; return value == null || value === '' ? null : Number(value); };
    const recordedName = (row: object): { name?: string } => { const name = (row as Record<string, unknown>)['report_product_name']; return typeof name === 'string' && name ? { name } : {}; };
    const sales: DailySale[] = [], payments: DailyPayment[] = [];
    if (salesAllowed && (supplier || branches === null || branches.length > 0)) {
      if (supplier && wholesaleAllowed) {
        // branch_id belongs to the buyer, never to a supplier warehouse.
        const result = await allRows((from, to) => {
          let query = supabase.from('wholesale_orders').select('id,order_number,total_amount,reviewed_at,reviewed_by,buyer_pharmacy_id,payment_method,status,wholesale_order_items(id,supplier_product_id,product_name,total_price,quantity)')
            .eq('supplier_id', ws.id).in('status', ['confirmed','preparing','dispatched','in_transit','delivered','completed']).gte('reviewed_at', period.start).lt('reviewed_at', period.end);
          if (!wholesaleTeam) query = query.eq('reviewed_by', userId);
          return query.order('id').range(from, to);
        });
        fail(result.error);
        const costArgs = { _pharmacy: ws.id, _starts_at: period.start, _ends_at: period.end };
        const costRows = wholesaleProfit && result.data.length ? await (localStockEnabled ? localStockRpc('wholesale_product_profit_costs',costArgs) : supabase.rpc('wholesale_product_profit_costs',costArgs)) : { data: [], error: null };
        if (costRows.error && (costRows.error.code === '42501' || costRows.error.message === 'Supplier profit access denied')) {
          // A restricted optional metric must not discard independently authorized activity.
          wholesaleProfit = false; profitAllowed = posProfit;
        } else fail(costRows.error);
        const costs = new Map<string, number | null>(((costRows.data ?? []) as { item_id: string; total_cost: number | string | null }[]).map(row => [row.item_id, row.total_cost === null ? null : Number(row.total_cost)]));
        for (const row of result.data) sales.push({ source: 'wholesale', id: row.id, number: row.order_number, total: Number(row.total_amount), at: row.reviewed_at, userId: row.reviewed_by, customerId: row.buyer_pharmacy_id, method: row.payment_method ?? 'Unrecorded', status: row.status, shiftId: null, items: (row.wholesale_order_items ?? []).map(item => ({ productId: item.supplier_product_id, name: item.product_name, amount: Number(item.total_price), quantity: Number(item.quantity), ...(wholesaleProfit ? { totalCost: costs.get(item.id) ?? null } : {}) })) });
      }
      if (posAllowed && (branches === null || branches.length > 0)) {
        const [saleRows, paymentRows] = await Promise.all([
          allRows((from, to) => {
            let query = supabase.from('sales').select(`id,invoice_number,total,tax,created_at,cashier_id,customer_id,payment_method,payment_status,shift_id,sale_items(product_id,total_price,quantity,report_product_name${posProfit ? ',report_unit_cost' : ''})`).eq('pharmacy_id', ws.id).neq('payment_status','refunded').gte('created_at', period.start).lt('created_at', period.end);
            if (branches) query = query.in('branch_id', branches);
            if (!posTeam) query = query.eq('cashier_id', userId);
            return query.order('id').range(from, to);
          }),
          allRows((from, to) => {
            let query = supabase.from('sale_payments').select('id,sale_id,amount,payment_method,paid_at,sales!inner(pharmacy_id,branch_id,cashier_id,invoice_number,payment_status)').eq('sales.pharmacy_id', ws.id).gte('paid_at', period.start).lt('paid_at', period.end);
            if (branches) query = query.in('sales.branch_id', branches);
            if (!posTeam) query = query.eq('sales.cashier_id', userId);
            return query.order('id').range(from, to);
          }),
        ]);
        fail(saleRows.error); fail(paymentRows.error);
        for (const row of saleRows.data) sales.push({ source: 'pos', id: row.id, number: row.invoice_number, total: Number(row.total), tax: Number(row.tax ?? 0), at: row.created_at, userId: row.cashier_id, customerId: row.customer_id, method: row.payment_method ?? 'Unrecorded', status: row.payment_status, shiftId: row.shift_id, items: (row.sale_items ?? []).map(item => ({ productId: item.product_id, amount: Number(item.total_price), quantity: Number(item.quantity), ...recordedName(item), ...(posProfit ? { unitCost: recordedCost(item, 'report_unit_cost') } : {}) })) });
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
        let query = supabase.from('prescriptions').select('id', { count: 'exact', head: true }).eq('pharmacy_id', ws.id).eq('status',status);
        if (branches) query = query.in('branch_id',branches);
        if (status === 'dispensed') { query = query.gte('dispensed_at',period.start).lt('dispensed_at',period.end); if (!team) query = query.eq('dispensed_by',userId); }
        return query;
      }));
      for (const result of results) fail(result.error);
      prescriptions.pending = results[0]?.count ?? 0; prescriptions.dispensed = results[1]?.count ?? 0;
    }
    let deliveries: DailyDashboardData['deliveries'] = [];
    if (policy.rider) {
      const result = await allRows((from,to) => supabase.from('deliveries').select('id,destination_address,status,created_at,updated_at').eq('pharmacy_id',ws.id).eq('rider_id',userId).order('id').range(from,to)); fail(result.error);
      deliveries = result.data.map(row => ({ id:row.id,label:row.destination_address,status:row.status,createdAt:row.created_at,updatedAt:row.updated_at }));
    }
    profitAllowed = !supplier ? posProfit : wholesaleProfit || (posProfit && (sales.some(row=>row.source==='pos') || !wholesaleAllowed));
    const scopeNote = supplier ? `POS: ${posAllowed ? (posTeam ? 'authorized warehouses' : 'your recorded sales only') : 'not authorized'}; wholesale: ${wholesaleAllowed ? (wholesaleTeam ? 'business-wide confirmed orders' : 'your confirmed orders only') : 'not authorized'}. Warehouse filters apply to POS and stock; buyer branches are never treated as supplier warehouses.` : undefined;
    return { sales, payments, salesAllowed, team, profitAllowed, prescriptions, deliveries, posAllowed, wholesaleAllowed, ...(scopeNote ? { scopeNote } : {}) };
  }
}
export interface BusinessShelf {id:string;name:string;code:string;description:string;branch_id:string;is_active:boolean;created_at:string;updated_at:string}
const shelfSchema=z.object({id:z.string().uuid(),name:z.string(),code:z.string(),description:z.string(),branch_id:z.string().uuid(),is_active:z.boolean(),created_at:z.string(),updated_at:z.string()});
export class WorkspaceService {
  static async getShelves(pharmacyId:string):Promise<BusinessShelf[]> {
    const {data,error}=await typedSupabase.from('pharmacies').select('settings').eq('id',pharmacyId).single();if(error)throw new Error(error.message);
    const settings=data.settings as Record<string,unknown>|null;
    return z.array(shelfSchema).parse(settings?.['shelves']??[]);
  }
  static async saveShelf(pharmacyId:string,row:Omit<BusinessShelf,'id'|'created_at'|'updated_at'>,id?:string):Promise<string>{
    const {data,error}=await (typedSupabase as SupabaseClient).rpc('save_business_shelf',{_pharmacy:pharmacyId,_row:row,_id:id??null});if(error)throw new Error(error.message);return String(data);
  }

  static async businessDaySummary(pharmacyId:string,day:string|null,branch:string|null,calendar=false):Promise<BusinessDayReport> {
    const {data,error}=await (typedSupabase as SupabaseClient).rpc('business_day_summary',{_pharmacy:pharmacyId,_day:day,_branch:branch,_calendar:calendar});
    if(error)throw new Error(error.message);
    if(!data)throw new Error('Business-day report unavailable');
    return data as BusinessDayReport;
  }
  static async getPlanFeatures(pharmacyId: string) {
    const { data: business, error } = await supabase.from('pharmacies').select('status,trial_ends_at,subscription_ends_at,subscription_plans!pharmacies_plan_id_fkey(has_ai_insights,has_prescription_stt_ttt,has_advanced_ai_forecasting,has_bulk_import_ocr,has_delivery_management)').eq('id', pharmacyId).single();
    fail(error);
    if (!business) throw new Error('Business not found.');
    return { status: effectiveStatus(business), plan: business.subscription_plans as import('./plan-features').PlanFeatureFlags | null };
  }
  static async listWorkspaces(userId: string, isAdmin: boolean): Promise<Workspace[]> {
    const [{ data: rows, error }, { data: memberships }] = await Promise.all([
      supabase
        .from('pharmacies')
        .select('id, name, business_type, city, owner_id, status, trial_ends_at, subscription_ends_at, created_at, subscription_plans!pharmacies_plan_id_fkey(name, slug, max_branches, max_employees)')
        .order('created_at', { ascending: true }),
      supabase.from('pharmacy_memberships').select('pharmacy_id, role, is_active, employment_status, branch_id, branch_ids').eq('user_id', userId),
    ]);
    fail(error);
    const roleByPharmacy = new Map<string, string>();
    const branchesByPharmacy = new Map<string, string[] | null>();
    for (const m of memberships || []) if (m.is_active !== false && m.employment_status !== 'inactive') {
      roleByPharmacy.set(m.pharmacy_id, m.role);
      const assigned = Array.isArray(m.branch_ids) && m.branch_ids.length ? m.branch_ids : m.branch_id ? [m.branch_id] : null;
      const previous = branchesByPharmacy.get(m.pharmacy_id);
      branchesByPharmacy.set(m.pharmacy_id, previous === null || assigned === null ? null : [...new Set([...(previous ?? []), ...assigned])]);
    }

    const workspaces = (rows || [])
      .map((d: any): Workspace | null => {
        let role: WorkspaceRole | null = null;
        if (d.owner_id === userId) role = 'owner';
        else if (roleByPharmacy.has(d.id)) role = roleByPharmacy.get(d.id) as StaffRole;
        else if (isAdmin) role = 'admin';
        if (!role) return null;
        const plan = d.subscription_plans || {};
        return {
          id: d.id,
          name: d.name,
          business_type: d.business_type === 'supplier' ? 'supplier' : 'pharmacy',
          city: d.city ?? null,
          role,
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
    return Promise.all(workspaces.map(async ws=>{
      const {data,error}=await supabase.rpc('business_access_snapshot',{_pharmacy:ws.id});
      fail(error);
      return {...ws,access:data as import('./access').BusinessAccess};
    }));
  }

  // ---------- branches ----------
  static async getBranches(pharmacyId: string): Promise<WsBranch[]> {
    const { data, error } = await supabase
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
      ? await supabase.from('branches').update(row).eq('id', input.id)
      : await supabase.from('branches').insert({ ...row, pharmacy_id: pharmacyId, is_active: true });
    fail(error);
  }

  static async setBranchActive(branchId: string, isActive: boolean): Promise<void> {
    const { error } = await supabase.from('branches').update({ is_active: isActive }).eq('id', branchId);
    fail(error);
  }

  static async setMainBranch(pharmacyId: string, branchId: string): Promise<void> {
    const { error: e1 } = await supabase.from('branches').update({ is_main: false }).eq('pharmacy_id', pharmacyId).neq('id', branchId);
    fail(e1);
    const { error: e2 } = await supabase.from('branches').update({ is_main: true, is_active: true }).eq('id', branchId);
    fail(e2);
  }

  // ---------- staff ----------
  static async getStaff(pharmacyId: string): Promise<WsStaff[]> {
    const [{ data, error }, {data: assignments, error: assignmentError}] = await Promise.all([
      supabase.rpc('pharmacy_staff', { _pharmacy_id: pharmacyId }),
      supabase.from('pharmacy_memberships').select('id,branch_id,branch_ids,employment_status').eq('pharmacy_id',pharmacyId),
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
    const { data, error } = await supabase
      .from('pharmacy_invites')
      .select('*')
      .eq('pharmacy_id', pharmacyId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    fail(error);
    return (data || []) as WsInvite[];
  }

  static async inviteStaff(pharmacyId: string, input: { email: string; full_name: string; role: StaffRole; branch_id: string | null }): Promise<void> {
    const { error } = await supabase.from('pharmacy_invites').insert({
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
    const { error } = await supabase.from('pharmacy_invites').update({ status: 'revoked' }).eq('id', inviteId);
    fail(error);
  }

  static async updateMembership(membershipId: string, patch: { role?: StaffRole; branch_id?: string | null; is_active?: boolean }): Promise<void> {
    const { error } = await supabase.from('pharmacy_memberships').update('branch_id' in patch ? {...patch,branch_ids:patch.branch_id?[patch.branch_id]:[]} : patch).eq('id', membershipId);
    fail(error);
  }

  static async myInvitations(): Promise<MyInvitation[]> {
    const { data, error } = await supabase.rpc('my_invitations');
    fail(error);
    return (data || []) as MyInvitation[];
  }

  static async acceptInvitation(inviteId: string): Promise<string> {
    const { data, error } = await supabase.rpc('accept_invitation', { _invite_id: inviteId });
    fail(error);
    return data as string;
  }

  // ---------- products & stock ----------
  static async getProducts(pharmacyId: string, branchIds: string[] | null = null): Promise<WsProduct[]> {
    if (branchIds?.length === 0) return [];
    const [{ data: rows, error }, { data: batches, error: bErr }, { data: reservations, error: rErr }] = await Promise.all([
      allRows((a,b)=>(localStockEnabled?localStockRpc('workspace_products',{_pharmacy:pharmacyId,_branches:branchIds,_catalogue:false,_from:a,_to:b}):supabase.rpc('workspace_products',{_pharmacy:pharmacyId,_branches:branchIds,_catalogue:false,_from:a,_to:b}))),
      allRows((a,b)=>(localStockEnabled?localStockRpc('workspace_batches',{_pharmacy:pharmacyId,_branches:branchIds,_from:a,_to:b}):supabase.rpc('workspace_batches',{_pharmacy:pharmacyId,_branches:branchIds,_from:a,_to:b}))),
      (localStockEnabled?localStockRpc('inventory_reservations',{_pharmacy:pharmacyId,_branches:branchIds}):supabase.rpc('inventory_reservations', { _pharmacy: pharmacyId, _branches: branchIds })),
    ]);
    fail(error);
    fail(bErr);
    fail(rErr);

    const paths = (rows || []).map((p: any) => p.image_url).filter(Boolean) as string[];
    const signed = new Map<string, string>();
    if (paths.length) {
      for (const u of await signProductImages(paths)) signed.set(u.path, u.signedUrl);
    }

    // Supabase inventory RPCs use CURRENT_DATE (UTC); keep availability identical.
    const today = new Date().toISOString().slice(0,10);
    return (rows || []).map((p: any) => {
      const assigned = (batches || []).filter((b: any) => b.product_id === p.id);
      const branchIds = [...new Set(assigned.map((b: any) => b.branch_id).filter(Boolean))] as string[];
      const own = assigned.filter((b: any) => (b.quantity || 0) > 0 && b.expiry_date >= today);
      const byBranch: Record<string, number> = {};
      for (const b of own) byBranch[b.branch_id || 'none'] = (byBranch[b.branch_id || 'none'] || 0) + (b.quantity || 0);
      const reserved: Record<string, number> = {};
      for (const r of reservations || []) if (r.product_id === p.id) reserved[r.branch_id] = Number(r.quantity);
      for (const id of Object.keys(byBranch)) byBranch[id] = Math.max(0, (byBranch[id] ?? 0) - (reserved[id] ?? 0));
      const expiries = own.map((b: any) => b.expiry_date as string).sort();
      return {
        id: p.id,
        name: p.name,
        generic_name: p.generic_name || '',
        category: p.categories?.name || 'Uncategorised',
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
    const { error } = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type || 'image/jpeg' });
    if (error) throw new Error(`Photo upload failed: ${error.message}`);
    return path;
  }

  static async saveProduct(pharmacyId: string, input: WsProductInput & { id?: string }, photo?: File | null): Promise<void> {
    const row: Record<string, unknown> = {
      name: input.name,
      generic_name: input.generic_name || null,
      sku: input.sku || null,
      barcode: input.barcode || null,
      dosage_form: input.dosage_form || null,
      strength: input.strength || null,
      cost_price: input.cost_price || 0,
      selling_price: input.selling_price,
      min_stock_level: input.min_stock_level,
      is_prescription_required: input.is_prescription_required,
      updated_at: new Date().toISOString(),
    };
    if (photo) row['image_url'] = await this.uploadProductPhoto(pharmacyId, photo);
    const { error } = input.id
      ? await supabase.from('products').update(row).eq('id', input.id)
      : await supabase.from('products').insert({ ...row, pharmacy_id: pharmacyId, is_active: true });
    fail(error);
  }

  static async setProductActive(productId: string, isActive: boolean): Promise<void> {
    const { error } = await supabase.from('products').update({ is_active: isActive }).eq('id', productId);
    fail(error);
  }

  static async getBatches(pharmacyId: string, branchIds: string[] | null = null): Promise<WsBatch[]> {
    if (branchIds?.length === 0) return [];
    const { data, error } = await allRows((a,b)=>(localStockEnabled?localStockRpc('workspace_batches',{_pharmacy:pharmacyId,_branches:branchIds,_from:a,_to:b}):supabase.rpc('workspace_batches',{_pharmacy:pharmacyId,_branches:branchIds,_from:a,_to:b})));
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
      supabase.from('products').select('sku').eq('id',input.product_id).eq('pharmacy_id',pharmacyId).single(),
      supabase.from('branches').select('code').eq('id',input.branch_id).eq('pharmacy_id',pharmacyId).single(),
    ]);
    fail(pErr); fail(bErr);
    await EntryService.save(pharmacyId,'batches',{product_sku:product?.sku ?? '',branch_code:branch?.code ?? '',batch_number:input.batch_number,quantity:String(input.quantity),cost_per_unit:String(input.cost_per_unit),expiry_date:input.expiry_date});
  }

  static async adjustBatch(pharmacyId: string, userId: string, batch: WsBatch, newQuantity: number, reason: string): Promise<void> {
    const {error}=await supabase.rpc('correct_batch_stock',{_pharmacy:pharmacyId,_batch:batch.id,_quantity:newQuantity,_reason:reason}); fail(error);
  }

  // ---------- money ----------
  static async getSales(pharmacyId: string, branchIds: string[] | null = null): Promise<WsSale[]> {
    if (branchIds?.length === 0) return [];
    const { data, error } = await allRows((a,b) => { let query = supabase
      .from('sales')
      .select('id, invoice_number, total, tax, branch_id, payment_method, created_at, sale_items(quantity, product_id, total_price, report_unit_cost), cashier_id')
      .eq('pharmacy_id', pharmacyId).in('payment_status',['paid','completed']); if (branchIds) query = query.in('branch_id',branchIds);
      return query.order('created_at', { ascending: false }).order('id').range(a,b); });
    fail(error);
    return (data || []).map((s: any) => {
      const allocated=allocateReportCents(reportMoney(Number(s.total)-Number(s.tax??0)),(s.sale_items??[]).map((i:any)=>reportMoney(Number(i.total_price??0))));
      return ({
      id: s.id,
      tax: Number(s.tax??0),
      invoice_number: s.invoice_number,
      total: Number(s.total || 0),
      branch_id: s.branch_id,
      payment_method: s.payment_method || 'cash',
      created_at: s.created_at,
      items: (s.sale_items || []).map((i: any,index:number) => ({
        quantity: i.quantity || 0,
        unit_cost: i.report_unit_cost == null ? null : Number(i.report_unit_cost),
        product_id: i.product_id,
        line_total: reportAmount(allocated[index]??0n),
      })),
      cashier_id: s.cashier_id ?? null,
    }); });
  }

  static async getExpenses(pharmacyId: string): Promise<WsExpense[]> {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('pharmacy_id', pharmacyId)
      .order('expense_date', { ascending: false });
    fail(error);
    return (data || []).map((e: any) => ({
      id: e.id,
      category: e.category,
      amount: Number(e.amount || 0),
      description: e.description || '',
      expense_date: e.expense_date || e.created_at?.slice(0, 10),
      created_at: e.created_at,
    }));
  }

  static async addExpense(pharmacyId: string, userId: string, input: { category: string; amount: number; description: string; expense_date: string }): Promise<void> {
    const { error } = await supabase.from('expenses').insert({ ...input, pharmacy_id: pharmacyId, recorded_by: userId });
    fail(error);
  }

  /** Deletes products permanently (batches/movements cascade). Products with sales or purchase history are kept to protect records. */
  static async deleteProducts(pharmacyId: string, ids: string[]): Promise<{ deleted: number; kept: number; keptProducts: {id:string;reasons:string[]}[] }> {
    ids=[...new Set(ids)];
    const used = new Set<string>();
    const reasons=new Map<string,Set<string>>();
    const keep=(id:string,reason:string)=>{used.add(id);reasons.set(id,new Set([...(reasons.get(id)??[]),reason]));};
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const [a, b, stock] = await Promise.all([
        supabase.from('sale_items').select('product_id').in('product_id', chunk),
        supabase.from('purchase_order_items').select('product_id').in('product_id', chunk),
        allRows((from,to) => supabase.from('inventory_batches').select('product_id').eq('pharmacy_id',pharmacyId).in('product_id',chunk).gt('quantity',0).order('id').range(from,to)),
      ]);
      fail(a.error); fail(b.error); fail(stock.error);
      for(const row of a.data??[])if(row.product_id)keep(row.product_id as string,'Recorded sales history');
      for(const row of b.data??[])if(row.product_id)keep(row.product_id as string,'Recorded purchase-order history');
      for(const row of stock.data)if(row.product_id)keep(row.product_id as string,'Remaining quantity in inventory batches (including expired stock)');
    }
    const free = ids.filter((id) => !used.has(id));
    let deleted = 0;
    const deletedIds=new Set<string>();
    for (let i = 0; i < free.length; i += 200) {
      const { data, error } = await supabase.from('products').delete().eq('pharmacy_id', pharmacyId).in('id', free.slice(i, i + 200)).select('id');
      fail(error);
      deleted += data?.length ?? 0;
      for(const row of data??[])deletedIds.add(row.id);
    }
    return { deleted, kept: ids.length - deleted, keptProducts:ids.filter(id=>!deletedIds.has(id)).map(id=>({id,reasons:[...(reasons.get(id)??['Not deleted by the database: access or linked-record restriction'])]})) };
  }

  /** Reversible catalogue status update; stock and history are not modified. RLS controls each affected row. */
  static async deactivateProducts(pharmacyId:string,ids:string[]):Promise<{deactivated:number;kept:number}>{
    const unique=[...new Set(ids)];let deactivated=0;
    for(let start=0;start<unique.length;start+=200){
      const {data,error}=await supabase.from('products').update({is_active:false}).eq('pharmacy_id',pharmacyId).in('id',unique.slice(start,start+200)).select('id');
      fail(error);deactivated+=data?.length??0;
    }
    return {deactivated,kept:unique.length-deactivated};
  }

  static async deleteExpense(id: string): Promise<void> {
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    fail(error);
  }
}

// ---------- wholesale marketplace (pharmacy ⇄ supplier) ----------
export interface CatalogItem {
  unit_of_measurement?: string; packaging?: string;
  buyer_stock?: { product_id:string; available:number; minimum:number|null; incoming:number } | null;
  product_id: string; supplier_id: string; supplier_name: string; supplier_city: string;
  name: string; generic_name: string; dosage_form: string; strength: string;
  unit_price: number; image_src: string | null; is_prescription_required: boolean; stock: number;
}
export interface WholesaleOrder {
  receipt_discrepancy?: {note:string;reported_by:string;resolved_at:string|null;resolution_note:string|null}|null;
  id: string; order_number: string; buyer_pharmacy_id: string; buyer_name: string; supplier_id: string; supplier_name: string;
  branch_id: string | null; branch_name: string; status: 'quote_requested' | 'quoted' | 'cancelled' | 'payment_submitted' | 'confirmed' | 'preparing' | 'dispatched' | 'in_transit' | 'delivered' | 'completed' | 'rejected';
  revision?: number; total_amount: number; payment_method: string; payment_reference: string | null; receipt_path: string | null;
  supplier_note: string | null; created_at: string; reviewed_at: string | null;
  contact_name: string | null; contact_phone: string | null; delivery_address: string | null; delivery_note: string | null;
  items: { product_name: string; supplier_product_id?: string; quantity: number; unit_price: number; total_price: number }[];
}

export interface SupplierContact { id: string; name: string; city: string; phone: string; email: string; address: string }
export interface WholesaleMessage { id: string; buyer_pharmacy_id: string; supplier_id: string; sender_id: string; sender_side: 'buyer' | 'supplier'; sender_name: string | null; body: string; created_at: string }

export interface OrderResolutionCase {state:'open'|'proposed'|'agreed'|'escalated';note:string;proposal_note:string|null;revision:number;item_issues:{item_id:string;condition:string;note:string}[];}
export interface ReceivedOrderEntry {
 id:string;number:string;status:string;createdAt:string;branchId?:string;branchName?:string;partnerName?:string;
 canManage?:boolean;canAdvance?:boolean;canReceive?:boolean;
 discrepancy?:{note:string;resolution:string|null;resolved:boolean}|null;
 items:{id:string;name:string;quantity:number;batches?:{number:string;expiry:string;quantity:number}[]}[];
}
const marketplaceReceipts = new WeakMap<File, Map<string,string>>();
export class WholesaleService {
  static async createMarketplaceOrder(a:{userId:string;buyerId:string;supplierId:string;branchId:string;items:{product_id:string;quantity:number}[];mode:'pay'|'quote';method:string;reference:string;file?:File|null;contact:{name:string;phone:string;address:string;note:string};requestId:string}):Promise<string>{
    let receipt:string|null=null;
    if(a.file){
      const cacheKey=`${a.userId}:${a.buyerId}:${a.requestId}`;
      receipt=marketplaceReceipts.get(a.file)?.get(cacheKey)??null;
      if(!receipt){
      if(localStockEnabled){const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]??'');reader.onerror=()=>reject(new Error('Could not read receipt'));reader.readAsDataURL(a.file!);});const uploaded=await localStockRpc('upload_order_receipt',{_buyer:a.buyerId,_branch:a.branchId,_mime:a.file.type,_base64:base64});fail(uploaded.error);receipt=uploaded.data;}
      else receipt=await this.uploadReceipt(a.userId,a.file);
      const cached=marketplaceReceipts.get(a.file)??new Map<string,string>();cached.set(cacheKey,receipt!);marketplaceReceipts.set(a.file,cached);
      }
    }
    const args={_buyer:a.buyerId,_supplier:a.supplierId,_branch:a.branchId,_items:a.items,_mode:a.mode,_method:a.method,_reference:a.reference,_receipt_path:receipt,_contact:a.contact,_request:a.requestId};
    const {data,error}=await (localStockEnabled?localStockRpc('submit_marketplace_order',args):supabase.rpc('submit_marketplace_order',args));fail(error);return data as string;
  }
  static async receivedOrderLedger(pharmacyId:string,side:'buyer'|'supplier',branch:string|null):Promise<ReceivedOrderEntry[]>{
    const args={_pharmacy:pharmacyId,_side:side,_branch:side==='supplier'?null:branch,_order:null};
    const {data,error}=await(localStockEnabled?localStockRpc('order_fulfillment',args):supabase.rpc('order_fulfillment',args));fail(error);
    return (data??[]) as ReceivedOrderEntry[];
  }

  static async exportOrder(order:string):Promise<{buyer:string;supplier:string;branch:string;reference:string;status:string;note:string;items:import('./restock-order').OrderCartLine[]}> {
    const {data,error}=await (localStockEnabled?localStockRpc('wholesale_order_export',{_order:order}):(supabase.rpc as any)('wholesale_order_export',{_order:order}));fail(error);return data;
  }

  static async submitCart(input:{buyer:string;supplier:string;branch:string;items:{product_id:string;quantity:number;unit_price:number}[];note:string;target:string|null;revision:number|null;key:string}) {
    const args={_buyer:input.buyer,_supplier:input.supplier,_branch:input.branch,_items:input.items,_note:input.note,_target:input.target,_revision:input.revision,_key:input.key};
    const {data,error}=await (localStockEnabled ? localStockRpc('submit_restock_order',args) : (supabase.rpc as any)('submit_restock_order',args));fail(error);return data as string;
  }
  static async requestCatalogue(buyer: string, branch: string): Promise<CatalogItem[]> {
    const args={_buyer:buyer,_branch:branch};
    const {data,error}=await (localStockEnabled ? localStockRpc('stock_order_catalogue',args) : (supabase.rpc as any)('stock_order_catalogue',args));fail(error);
    return (data??[]).map((r:any)=>({...r,image_src:null,stock:Number(r.stock),unit_price:Number(r.unit_price)}));
  }
  static async shareStock(source: string,buyer: string,enabled:boolean) {
    const args={_source:source,_buyer:buyer,_enabled:enabled};
    const {error}=await (localStockEnabled ? localStockRpc('share_business_stock',args) : (supabase.rpc as any)('share_business_stock',args)); fail(error);
  }
  static async readers(order:string,mark=false):Promise<{name:string;seenAt:string;revision:number;current:boolean}[]> {
    const args={_order:order,_mark:mark};
    const {data,error}=await (localStockEnabled?localStockRpc('wholesale_order_readers',args):(supabase.rpc as any)('wholesale_order_readers',args));fail(error);return data??[];
  }

  static async catalog(): Promise<CatalogItem[]> {
    const { data, error } = await supabase.rpc('supplier_catalog');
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
      const { error: upErr } = await supabase.storage.from('payment-receipts')
        .upload(receiptPath, args.file, { contentType: args.file.type || 'application/octet-stream' });
      if (upErr) throw new Error(`Receipt upload failed: ${upErr.message}`);
    }
    const { data, error } = await supabase.rpc('place_wholesale_order', {
      _buyer: args.buyerId, _supplier: args.supplierId, _branch: args.branchId, _items: args.items as any,
      _method: args.method, _reference: args.reference, _receipt_path: receiptPath as any,
    });
    fail(error);
    return data as string;
  }

  static async orders(pharmacyId: string, side: 'buyer' | 'supplier', branch: string | null = null): Promise<WholesaleOrder[]> {
    const col = side === 'buyer' ? 'buyer_pharmacy_id' : 'supplier_id';
    let query = supabase.from('wholesale_orders').select('*, wholesale_order_items(id, supplier_product_id, product_name, quantity, unit_price, total_price)').eq(col, pharmacyId);
    if (side === 'buyer' && branch) query=query.eq('branch_id',branch);
    const {data,error}=await (localStockEnabled ? localStockRpc('orders',{_pharmacy:pharmacyId,_side:side,_branch:branch}) : query.order('created_at',{ascending:false}));
    fail(error);
    const rows = (data || []) as any[];
    const ids = [...new Set(rows.flatMap((r) => [r.buyer_pharmacy_id, r.supplier_id]))];
    const branchIds = [...new Set(rows.map((r) => r.branch_id).filter(Boolean))];
    const names = new Map<string, string>();
    if (ids.length) {
      const { data: ph } = await supabase.from('pharmacies').select('id, name').in('id', ids);
      for (const p of ph || []) names.set(p.id, p.name);
    }
    const branches = new Map<string, string>();
    if (branchIds.length) {
      const { data: br } = await supabase.from('branches').select('id, name').in('id', branchIds);
      for (const b of br || []) branches.set(b.id, b.name);
    }
    return rows.map((r) => ({
      receipt_discrepancy:r.receipt_discrepancy??null, revision: Number(r.revision ?? 1), id: r.id, order_number: r.order_number, buyer_pharmacy_id: r.buyer_pharmacy_id,
      buyer_name: names.get(r.buyer_pharmacy_id) || 'Pharmacy', supplier_id: r.supplier_id,
      supplier_name: names.get(r.supplier_id) || 'Supplier', branch_id: r.branch_id,
      branch_name: r.branch_id ? branches.get(r.branch_id) || 'Branch' : '—', status: r.status,
      total_amount: Number(r.total_amount || 0), payment_method: r.payment_method, payment_reference: r.payment_reference,
      receipt_path: r.receipt_path, supplier_note: r.supplier_note, created_at: r.created_at, reviewed_at: r.reviewed_at,
      contact_name: r.contact_name ?? null, contact_phone: r.contact_phone ?? null, delivery_address: r.delivery_address ?? null, delivery_note: r.delivery_note ?? null,
      items: (r.wholesale_order_items || []).map((i: any) => ({ ...i, unit_price: Number(i.unit_price), total_price: Number(i.total_price) })),
    }));
  }

  static async review(orderId: string, decision: 'accept' | 'reject', note: string): Promise<void> {
    const args={ _order: orderId, _decision: decision, _note: note };
    const { error } = await (localStockEnabled ? localStockRpc('review_wholesale_order',args) : supabase.rpc('review_wholesale_order',args));
    fail(error);
  }

  static async uploadReceipt(userId: string, file: File): Promise<string> {
    if(localStockEnabled) throw new Error('Receipt file uploads are disabled in the local stock sandbox. No file was sent to live storage.');
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
    const path = `${userId}/wholesale-${Date.now()}-${safe}`;
    const { error } = await supabase.storage.from('payment-receipts').upload(path, file, { contentType: file.type || 'application/octet-stream' });
    if (error) throw new Error(`Receipt upload failed: ${error.message}`);
    return path;
  }

  static async requestQuote(a: { buyerId: string; supplierId: string; branchId: string; items: { product_id: string; quantity: number }[]; note: string }): Promise<string> {
    const { data, error } = await (supabase.rpc as any)('request_wholesale_quote', { _buyer: a.buyerId, _supplier: a.supplierId, _branch: a.branchId, _items: a.items, _note: a.note });
    fail(error);
    return data as string;
  }

  static async sendQuote(orderId: string, prices: { item_id: string; unit_price: number }[], note: string, decline = false): Promise<void> {
    const args={ _order: orderId, _prices: prices, _note: note, _decline: decline };
    const { error } = await (localStockEnabled ? localStockRpc('send_wholesale_quote',args) : (supabase.rpc as any)('send_wholesale_quote',args));
    fail(error);
  }

  static async respondQuote(orderId: string, accept: boolean, pay?: { userId: string; method: string; reference: string; file?: File | null }): Promise<void> {
    const receipt = pay?.file ? await WholesaleService.uploadReceipt(pay.userId, pay.file) : null;
    const args={ _order: orderId, _accept: accept, _method: pay?.method ?? 'pending', _reference: pay?.reference ?? '', _receipt_path: receipt };
    const { error } = await (localStockEnabled ? localStockRpc('respond_wholesale_quote',args) : (supabase.rpc as any)('respond_wholesale_quote',args));
    fail(error);
  }

  static async advance(orderId: string, status: string, note: string): Promise<void> {
    const args={ _order: orderId, _status: status, _note: note };
    const { error } = await (localStockEnabled ? localStockRpc('advance_wholesale_order',args) : (supabase.rpc as any)('advance_wholesale_order',args));
    fail(error);
  }

  static async receive(orderId: string, note: string): Promise<void> {
    const args={ _order: orderId, _note: note };
    const { error } = await (localStockEnabled ? localStockRpc('receive_wholesale_order',args) : (supabase.rpc as any)('receive_wholesale_order',args));
    fail(error);
  }
  static async reportReceiptDiscrepancy(orderId:string,note:string):Promise<void> {
    const args={_order:orderId,_note:note};
    const {error}=await (localStockEnabled?localStockRpc('report_order_receipt_discrepancy',args):(supabase.rpc as any)('report_order_receipt_discrepancy',args)); fail(error);
  }
  static async resolveReceiptDiscrepancy(orderId:string,note:string):Promise<void> {
    const args={_order:orderId,_note:note};
    const {error}=await (localStockEnabled?localStockRpc('resolve_order_receipt_discrepancy',args):(supabase.rpc as any)('resolve_order_receipt_discrepancy',args)); fail(error);
  }

  static async timeline(orderIds: string[], pharmacyId?:string,side?:string): Promise<{ order_id: string; status: string; note: string | null; created_at: string }[]> {
    if (!orderIds.length) return [];
    const { data, error } = await (localStockEnabled ? localStockRpc('order_events',{_pharmacy:pharmacyId,_side:side}) : (supabase.from as any)('wholesale_order_events').select('order_id, status, note, created_at').in('order_id', orderIds).order('created_at'));
    fail(error);
    return data || [];
  }

  static async suppliers(): Promise<SupplierContact[]> {
    const { data, error } = await (supabase.rpc as any)('supplier_directory');
    fail(error);
    return ((data || []) as any[]).map((r) => ({ id: r.id, name: r.name, city: r.city || '', phone: r.phone || '', email: r.email || '', address: r.address || '' }));
  }

  static async setDelivery(orderId: string, d: { name: string; phone: string; address: string; note: string }): Promise<void> {
    const { error } = await (supabase.rpc as any)('set_wholesale_order_delivery', { _order: orderId, _contact_name: d.name, _contact_phone: d.phone, _address: d.address, _note: d.note });
    fail(error);
  }

  static async messages(buyerId:string,supplierId:string,side:'buyer'|'supplier'):Promise<WholesaleMessage[]> {
    const args={_buyer:buyerId,_supplier:supplierId,_side:side};
    const {data,error}=await(localStockEnabled?localStockRpc('business_chat_messages',args):supabase.rpc('business_chat_messages',args));fail(error);return data??[];
  }
  static async sendMessage(m:{buyerId:string;supplierId:string;side:'buyer'|'supplier';senderId:string;senderName:string;body:string;requestId?:string}):Promise<void>{
    const args={_buyer:m.buyerId,_supplier:m.supplierId,_side:m.side,_body:m.body,_request:m.requestId??crypto.randomUUID()};
    const {error}=await(localStockEnabled?localStockRpc('send_business_message',args):supabase.rpc('send_business_message',args));fail(error);
  }
  static async conversations(pharmacy:string):Promise<{buyerId:string;supplierId:string;side:'buyer'|'supplier';name:string;last:string;at:string|null}[]>{
    const args={_pharmacy:pharmacy};const {data,error}=await(localStockEnabled?localStockRpc('business_conversations',args):supabase.rpc('business_conversations',args));fail(error);return data??[];
  }
  static async heartbeat(pharmacy:string,client:string,active=true){const args={_pharmacy:pharmacy,_client:client,_active:active};const {error}=await(localStockEnabled?localStockRpc('business_chat_heartbeat',args):supabase.rpc('business_chat_heartbeat',args));fail(error);}
  static async partnerOnline(buyer:string,supplier:string,side:'buyer'|'supplier'):Promise<boolean>{const args={_buyer:buyer,_supplier:supplier,_side:side};const {data,error}=await(localStockEnabled?localStockRpc('business_partner_online',args):supabase.rpc('business_partner_online',args));fail(error);return data===true;}
  static async confirmReceipt(order:string,review:{item_id:string;condition:string}[],note:string){const args={_order:order,_review:review,_note:note};const {error}=await(localStockEnabled?localStockRpc('confirm_order_receipt',args):supabase.rpc('confirm_order_receipt',args));fail(error);}
  static async reportItemIssues(order:string,items:{item_id:string;condition:string;note:string}[],note:string){const args={_order:order,_items:items,_note:note};const {error}=await(localStockEnabled?localStockRpc('report_order_item_issues',args):supabase.rpc('report_order_item_issues',args));fail(error);}
  static async resolutionDetails(order:string):Promise<{case:OrderResolutionCase|null;events:{id:string;action:string;note:string;created_at:string}[]}>{const args={_order:order};const {data,error}=await(localStockEnabled?localStockRpc('order_resolution_details',args):supabase.rpc('order_resolution_details',args));fail(error);return data;}
  static async resolutionAction(order:string,action:string,note:string,expected:number){const args={_order:order,_action:action,_note:note,_expected:expected};const {error}=await(localStockEnabled?localStockRpc('order_resolution_action',args):supabase.rpc('order_resolution_action',args));fail(error);}
  static async resolutionCases(pharmacy:string,branch:string|null):Promise<{id:string;number:string;state:string;note:string;branchId:string;side:'buyer'|'supplier'}[]>{const args={_pharmacy:pharmacy,_branch:branch};const {data,error}=await(localStockEnabled?localStockRpc('order_resolution_cases',args):supabase.rpc('order_resolution_cases',args));fail(error);return data??[];}

  static async receiptUrl(path: string): Promise<string> {
    if(localStockEnabled){const result=await localStockRpc('download_order_receipt',{_receipt_path:path});fail(result.error);const bytes=Uint8Array.from(atob(result.data.base64),(c)=>c.charCodeAt(0));return URL.createObjectURL(new Blob([bytes],{type:result.data.mime}));}
    const { data, error } = await supabase.storage.from('payment-receipts').createSignedUrl(path, 600);
    if (error || !data) throw new Error(error?.message || 'Receipt not available');
    return data.signedUrl;
  }
}

export class PosService {
  static async createSale(args: { pharmacyId: string; branchId: string; items: { product_id: string; quantity: number }[]; method: string; discount: number; reference: string }): Promise<string> {
    const { data, error } = await supabase.rpc('create_sale', {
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
    const {data,error}=await allRows((from,to)=>(supabase.rpc as any)('list_supplier_prescription_ledger',{_pharmacy:pharmacyId,_branch:branchId,_from:from,_to:to}));
    fail(error);
    return (data??[]).map((row:any)=>({id:String(row.id),branch_id:row.branch_id??null,patient_name:String(row.patient_name??''),patient_phone:String(row.patient_phone??''),prescriber:String(row.prescriber??''),notes:String(row.notes??''),items:Array.isArray(row.items)?row.items:[],status:row.status,review_note:row.review_note??null,created_at:row.created_at,dispensed_at:row.dispensed_at??null}));
  }
  static async list(pharmacyId: string, branchIds: string[] | null = null): Promise<Prescription[]> {
    if (branchIds?.length === 0) return [];
    let query = supabase.from('prescriptions').select('*').eq('pharmacy_id', pharmacyId);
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
    const { error } = await supabase.from('prescriptions').insert({ pharmacy_id: pharmacyId, created_by: userId, ...input, items: input.items as any });
    fail(error);
  }
  static async review(id: string, decision: 'dispense' | 'reject', method: string, note: string): Promise<void> {
    const { error } = await supabase.rpc('review_prescription', { _id: id, _decision: decision, _method: method, _note: note });
    fail(error);
  }
}

export interface AppNotification { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }

export class NotificationService {
  static async list(): Promise<AppNotification[]> {
    const { data, error } = await supabase.from('notifications').select('id, kind, title, body, link, read_at, created_at').order('created_at', { ascending: false }).limit(40);
    fail(error);
    return (data || []) as AppNotification[];
  }
  static async markAllRead(): Promise<void> {
    const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
    fail(error);
  }
  static async markRead(id: string): Promise<void> {
    const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    fail(error);
  }
}

export class BrandingService {
  static async getLogoUrl(pharmacyId: string): Promise<string | null> {
    const { data } = await supabase.from('pharmacies').select('settings').eq('id', pharmacyId).maybeSingle();
    const path = (data?.settings as any)?.logo_path as string | undefined;
    if (!path) return null;
    const { data: s } = await supabase.storage.from('product-images').createSignedUrl(path, 3600);
    return s?.signedUrl ?? null;
  }
  /** Main logo plus per-branch logos (branch falls back to the main logo). */
  static async getLogoUrls(pharmacyId: string): Promise<{ main: string | null; branches: Record<string, string> }> {
    const { data } = await supabase.from('pharmacies').select('settings').eq('id', pharmacyId).maybeSingle();
    const st = (data?.settings as any) || {};
    const sign = async (p?: string) => (p ? (await supabase.storage.from('product-images').createSignedUrl(p, 3600)).data?.signedUrl ?? null : null);
    const branches: Record<string, string> = {};
    for (const [id, p] of Object.entries((st.branch_logos || {}) as Record<string, string>)) { const u = await sign(p); if (u) branches[id] = u; }
    return { main: await sign(st.logo_path), branches };
  }
  static async uploadLogo(pharmacyId: string, file: File, branchId?: string): Promise<void> {
    if (file.size > 2 * 1024 * 1024) throw new Error('Logo must be under 2 MB');
    const path = `${pharmacyId}/logo-${Date.now()}.${(file.name.split('.').pop() || 'png').toLowerCase()}`;
    const { error: up } = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type || 'image/png' });
    if (up) throw new Error(`Logo upload failed: ${up.message}`);
    const { data } = await supabase.from('pharmacies').select('settings').eq('id', pharmacyId).maybeSingle();
    const cur = (data?.settings as Record<string, any>) || {};
    const settings = branchId ? { ...cur, branch_logos: { ...(cur['branch_logos'] || {}), [branchId]: path } } : { ...cur, logo_path: path };
    const { error } = await supabase.from('pharmacies').update({ settings: settings as any }).eq('id', pharmacyId);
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
      let query=supabase.from('sales').select('total,payment_method').eq('pharmacy_id', pid).eq('cashier_id', userId).gte('created_at', today.toISOString());
      if(branchIds) query=query.in('branch_id',branchIds);
      const {data,error}=await query;
      fail(error);
      out["mySalesCount"] = data?.length ?? 0;
      out["mySalesTotal"] = (data ?? []).reduce((a, s) => a + Number(s.total || 0), 0);
      for (const s of data ?? []) byMethod[s.payment_method || 'cash'] = (byMethod[s.payment_method || 'cash'] ?? 0) + Number(s.total || 0);
    }
    if (kind === 'pharmacist') {
      const [{ count: pending, error: e1 }, { count: done, error: e2 }] = await Promise.all([
        (()=>{const q=supabase.from('prescriptions').select('id', { count: 'exact', head: true }).eq('pharmacy_id', pid).eq('status', 'pending');return branchIds?q.in('branch_id',branchIds):q;})(),
        (()=>{const q=supabase.from('prescriptions').select('id', { count: 'exact', head: true }).eq('pharmacy_id', pid).eq('status', 'dispensed').gte('dispensed_at', today.toISOString());return branchIds?q.in('branch_id',branchIds):q;})(),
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
      let query=supabase.from('wholesale_orders').select('id', { count: 'exact', head: true }).eq('buyer_pharmacy_id', pid).in('status', ['quote_requested','quoted','payment_submitted']);
      if(branchIds) query=query.in('branch_id',branchIds);
      const {count,error}=await query;
      fail(error); out["ordersPending"] = count ?? 0;
    }
    if (kind === 'accountant') {
      const [{ data: s, error: e1 }, { data: x, error: e2 }] = await Promise.all([
        branchIds ? supabase.from('sales').select('total').eq('pharmacy_id', pid).in('branch_id',branchIds).gte('created_at', monthStart.toISOString()) : supabase.from('sales').select('total').eq('pharmacy_id', pid).gte('created_at', monthStart.toISOString()),
        branchIds ? Promise.resolve({data:[],error:null}) : supabase.from('expenses').select('amount').eq('pharmacy_id', pid).gte('expense_date', monthStart.toISOString().slice(0, 10)),
      ]);
      fail(e1); fail(e2);
      out["monthSales"] = (s ?? []).reduce((a, r) => a + Number(r.total || 0), 0);
      out["monthSalesCount"] = s?.length ?? 0;
      out["monthExpenses"] = (x ?? []).reduce((a, r) => a + Number(r.amount || 0), 0);
      out["monthNet"] = out["monthSales"] - out["monthExpenses"];
    }
    if (kind === 'rider') {
      const { data, error } = await supabase.from('deliveries').select('destination_address,status,created_at').eq('pharmacy_id', pid).eq('rider_id', userId).order('created_at', { ascending: false }).limit(50);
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
    const { data, error } = await allRows((a,b)=>supabase.rpc('workspace_batches',{_pharmacy:pid,_branches:branchIds,_from:a,_to:b}));
    fail(error);
    return (data ?? []).map((b: any) => ({
      id: b.id as string, product_id: b.product_id as string, batch: b.batch_number as string, qty: Number(b.quantity || 0), expiry: b.expiry_date as string,
      name: b.products?.name ?? 'Product', detail: [b.products?.strength, b.products?.dosage_form].filter(Boolean).join(' · '),
      min: Number(b.products?.min_stock_level || 0), price: Number(b.products?.selling_price || 0), warehouse: b.branches?.name ?? 'Main',
    }));
  }
  static async conversations(supplierId: string) {
    const { data, error } = await (supabase.from as any)('wholesale_messages').select('buyer_pharmacy_id,body,created_at,sender_side')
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
    if (ids.length) { const { data: ph } = await supabase.from('pharmacies').select('id,name').in('id', ids); for (const p of ph ?? []) names.set(p.id, p.name); }
    return [...map.values()].map((c) => ({ ...c, name: names.get(c.buyerId) ?? 'Pharmacy' }));
  }
  static async notifications(pid: string) {
    const { data, error } = await supabase.from('notifications').select('id,kind,title,body,link,read_at,created_at')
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
    let query = typedSupabase.from('covlo_threads').select('id,title,updated_at').eq('pharmacy_id', pharmacyId).eq('user_id', userId).neq('title', SMART_MEMORY_TITLE).order('updated_at', { ascending: false }).limit(50);
    query = branchId ? query.eq('branch_id', branchId) : query.is('branch_id', null);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(t => ({ ...t, title: t.title.replace(/^\[(all|[a-f0-9-]{36})\] /, '') }));
  }
  static async messages(pharmacyId: string, userId: string, branchId: string | null, threadId: string) {
    let query = typedSupabase.from('covlo_messages').select('role,content').eq('pharmacy_id', pharmacyId).eq('user_id', userId).eq('thread_id', threadId).order('created_at');
    query = branchId ? query.eq('branch_id', branchId) : query.is('branch_id', null);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));
  }
  static async remove(pharmacyId: string, userId: string, threadId: string) {
    const { error } = await typedSupabase.from('covlo_threads').delete().eq('id', threadId).eq('user_id', userId).eq('pharmacy_id', pharmacyId);
    if (error) throw error;
  }
}


/** Browser push registration is bound to auth.uid() by the database RPCs. */
export class ShiftPushService {
  static async publicKey(): Promise<string> {
    const { data, error } = await supabase.rpc('shift_push_public_key', {}); fail(error);
    if (typeof data !== 'string' || !data) throw new Error('Shift push delivery is not configured.');
    return data;
  }
  static async save(subscription: PushSubscriptionJSON) {
    if (!subscription.endpoint || !subscription.keys?.['p256dh'] || !subscription.keys?.['auth']) throw new Error('Browser returned an incomplete push subscription.');
    if (!isAllowedShiftPushEndpoint(subscription.endpoint)) throw new Error(SHIFT_PUSH_UNSUPPORTED);
    const { error } = await supabase.rpc('save_shift_push_subscription', { _endpoint: subscription.endpoint, _p256dh: subscription.keys['p256dh'], _auth: subscription.keys['auth'] }); fail(error);
  }
  static async remove(endpoint: string) { const { error } = await supabase.rpc('remove_shift_push_subscription', { _endpoint: endpoint }); fail(error); }
}

/** Fresh authorized valuation, independent of UI pagination or cached product costs. */
export class StockValueService {
  static async load(pharmacy:string,branch:string|null,search:string):Promise<import('./restock-order').StockValueSnapshot> {
    const {data,error}=await (supabase.rpc as any)('inventory_stock_value',{_pharmacy:pharmacy,_branch:branch,_search:search});fail(error);return data;
  }
}
