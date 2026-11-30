import { afterEach,expect,it,vi } from 'vitest';
import { cleanup,fireEvent,render,screen,waitFor,within } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
const mocks=vi.hoisted(()=>({save:vi.fn(async()=>{}),receipt:vi.fn()}));
vi.mock('@/lib/pharmacy-service',()=>({PharmacyService:{setSubscription:mocks.save,getReceiptUrl:mocks.receipt,checkoutSettings:async()=>({accounts:[],qr_path:'',instructions:''})}}));
import { AdminSubscriptions } from '@/components/dashboard/AdminSubscriptions';
import { billingDay,billingYears,draftExpiry,matchesBillingBusiness,subscriptionChange,subscriptionDraft } from '@/lib/admin-subscription';
import type { BusinessRegistration,SubscriptionPlan } from '@/lib/pharmacy-types';
const business={id:'b',name:'Example Pharmacy',business_type:'pharmacy',owner_id:'owner',owner_name:'Example Owner',email:'owner@example.test',phone:'+255 700 123456',city:'Dar es Salaam',address:'Example Street',registration_number:'REG-1',tax_number:'TIN-1',plan_id:'starter',plan_name:'Starter',plan_slug:'starter',yearly_price:100,billing_choice:'trial',status:'trial',effective_status:'trial',trial_ends_at:'2027-01-01T12:00:00Z',subscription_ends_at:null,approved_at:null,review_note:null,created_at:'2026-01-01T00:00:00Z',payments:[]} as BusinessRegistration;
const plans=[{id:'starter',name:'Starter',price_tzs_annual:100,price_tzs_monthly:0},{id:'network',name:'Network',price_tzs_annual:500,price_tzs_monthly:0}] as SubscriptionPlan[];
const mount=(r=business)=>render(<QueryClientProvider client={new QueryClient()}><AdminSubscriptions registrations={[r]} plans={plans} onApprovals={()=>{}}/></QueryClientProvider>);
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('preserves existing expiry instants and uses inclusive EAT dates for custom multi-year grants',()=>{
 const d=subscriptionDraft(business);expect(draftExpiry(business,d)).toBe(business.trial_ends_at);
 const change=subscriptionChange(business,{...d,plan:'network',status:'active',ends:'2030-11-30',reason:'Multi-year grant'},Date.parse('2026-11-30T10:00:00Z'));
 expect(change._ends).toBe('2030-11-30T21:00:00Z');expect(change._expected.status).toBe('trial');
 expect(billingDay(change._ends)).toBe('2030-11-30');
 expect(billingYears(2,Date.parse('2028-02-29T08:00:00Z'))).toBe('2030-02-28');
});
it('requires a reason and rejects past activation or future expiry',()=>{
 const d=subscriptionDraft(business);
 expect(()=>subscriptionChange(business,d)).toThrow('reason');
 expect(()=>subscriptionChange(business,{...d,status:'active',reason:'test',ends:'2000-01-01'})).toThrow('future');
 expect(()=>subscriptionChange(business,{...d,status:'expired',reason:'test',ends:'2099-01-01'})).toThrow('past');
});
it('saves plan, active status and custom end together without confirming a payment',async()=>{
 mount();fireEvent.change(screen.getByLabelText('Plan for Example Pharmacy'),{target:{value:'network'}});
 fireEvent.change(screen.getByLabelText('Billing status for Example Pharmacy'),{target:{value:'active'}});
 fireEvent.change(screen.getByLabelText('End date for Example Pharmacy'),{target:{value:'2030-11-30'}});
 fireEvent.change(screen.getByLabelText('Change reason for Example Pharmacy'),{target:{value:'Long-term access grant'}});
 fireEvent.click(screen.getByRole('button',{name:'Save'}));
 await waitFor(()=>expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({_pharmacy:'b',_plan:'network',_status:'active',_ends:'2030-11-30T21:00:00Z',_reason:'Long-term access grant'})));
});
it('lets administrators find contacts even when a business has no payments',()=>{
 expect(matchesBillingBusiness(business,'123456')).toBe(true);mount();
 fireEvent.click(screen.getAllByRole('button',{name:'Full contact details'})[0]!);
 const dialog=screen.getByRole('dialog');expect(within(dialog).getByRole('link',{name:'+255 700 123456'})).toHaveAttribute('href','tel:+255700123456');
 expect(within(dialog).getByRole('link',{name:'owner@example.test'})).toHaveAttribute('href','mailto:owner@example.test');
 expect(within(dialog).getByText('REG-1')).toBeTruthy();
});
