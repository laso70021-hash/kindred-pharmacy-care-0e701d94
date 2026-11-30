import { cleanup,fireEvent,render,screen,waitFor } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { afterEach,expect,it,vi } from 'vitest';
import { AccountMenu } from '@/components/account/AccountMenu';
const mocks=vi.hoisted(()=>({list:vi.fn()}));
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>({user:{id:'u',email:'fixture@example.test'},profile:{full_name:'Employee',system_role:'pharmacy_owner'},signOut:vi.fn()})}));
vi.mock('@/lib/pharmacy-service',()=>({WorkspaceService:{listWorkspaces:mocks.list}}));
vi.mock('@tanstack/react-router',()=>({Link:({children,to,hash,...props}:any)=><a href={`${to}${hash?'#'+hash:''}`} {...props}>{children}</a>}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('does not show upgrade for a cashier with a stale global owner label',async()=>{
 const workspaces=[{id:'p',role:'cashier'}];mocks.list.mockResolvedValue(workspaces);const client=new QueryClient();
 render(<QueryClientProvider client={client}><AccountMenu onDashboard={()=>{}}/></QueryClientProvider>);
 await waitFor(()=>expect(client.getQueryData(['workspaces','u',false])).toEqual(workspaces));
 fireEvent.keyDown(screen.getByRole('button',{name:'Open account menu'}),{key:'Enter'});await screen.findByRole('menu');
 expect(screen.queryByText('Subscription & upgrade')).not.toBeInTheDocument();
});
it('shows billing only for a business owner',async()=>{
 const workspaces=[{id:'p',role:'owner'}];mocks.list.mockResolvedValue(workspaces);const client=new QueryClient();
 render(<QueryClientProvider client={client}><AccountMenu onDashboard={()=>{}}/></QueryClientProvider>);
 await waitFor(()=>expect(client.getQueryData(['workspaces','u',false])).toEqual(workspaces));
 fireEvent.keyDown(screen.getByRole('button',{name:'Open account menu'}),{key:'Enter'});
 expect(await screen.findByText('Subscription & upgrade')).toHaveAttribute('href','/account#subscription');
});

it('does not show billing for a staff manager',async()=>{
 const workspaces=[{id:'p',role:'manager'}];mocks.list.mockResolvedValue(workspaces);const client=new QueryClient();
 render(<QueryClientProvider client={client}><AccountMenu onDashboard={()=>{}}/></QueryClientProvider>);
 await waitFor(()=>expect(client.getQueryData(['workspaces','u',false])).toEqual(workspaces));
 fireEvent.keyDown(screen.getByRole('button',{name:'Open account menu'}),{key:'Enter'});await screen.findByRole('menu');
 expect(screen.queryByText('Subscription & upgrade')).not.toBeInTheDocument();
});
