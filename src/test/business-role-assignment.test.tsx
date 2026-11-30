import { cleanup,fireEvent,render,screen,waitFor } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { afterEach,expect,it,vi } from 'vitest';
import { BusinessRoleAssignment,PlatformAdminAssignment } from '@/components/dashboard/BusinessRoleAssignment';
import type { UserProfile } from '@/lib/pharmacy-types';
const mocks=vi.hoisted(()=>({save:vi.fn(async()=>{}),platform:vi.fn(async()=>{}),context:vi.fn(async()=>[{id:'p',name:'Selected pharmacy',business_type:'pharmacy',owner_id:'previous-owner',owner_name:'Previous owner',current_role:'cashier',branch_ids:['b'],organization_access:false,active:true,branches:[{id:'b',name:'HQ'}]}])}));
vi.mock('@/lib/pharmacy-service',()=>({PharmacyService:{businessRoleContext:mocks.context,assignBusinessRole:mocks.save,setUserRole:mocks.platform}}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('requires business-specific ownership confirmation before saving',async()=>{
 const user={id:'target',full_name:'Target user',email:'target@example.test',is_super_admin:false} as UserProfile;
 render(<QueryClientProvider client={new QueryClient()}><BusinessRoleAssignment user={user} initialRole="pharmacy_owner" users={[user]} actorId="admin" onClose={()=>{}} onSaved={()=>{}}/></QueryClientProvider>);
 await screen.findByText(/Current dashboard role/);const save=screen.getByRole('button',{name:'Save business dashboard assignment'});
 expect(save).toBeDisabled();expect(mocks.save).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('checkbox',{name:/I confirm transferring ownership/}));
 await waitFor(()=>expect(save).toBeEnabled());fireEvent.click(save);
 await waitFor(()=>expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({userId:'target',pharmacyId:'p',role:'pharmacy_owner',active:true,removePlatformAdmin:false})));
});
it('does not grant platform access without explicit confirmation',async()=>{
 render(<PlatformAdminAssignment user={{id:'target',email:'target@example.test'} as UserProfile} onClose={()=>{}} onSaved={()=>{}}/>);
 const grant=screen.getByRole('button',{name:'Grant platform access'});expect(grant).toBeDisabled();expect(mocks.platform).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('checkbox',{name:/I confirm granting platform-wide/}));fireEvent.click(grant);
 await waitFor(()=>expect(mocks.platform).toHaveBeenCalledWith('target','super_admin'));
});
