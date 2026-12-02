vi.mock('@/lib/public-product-images.functions',()=>({detectPublicProductImages:vi.fn()}));
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImportsTab } from '@/components/workspace/ImportsTab';
import type { Workspace } from '@/lib/pharmacy-types';
const suggest=vi.hoisted(()=>vi.fn(async()=>({category:{id:'category-1',name:'Analgesics'},reason:'Matches pain relief products.',error:null})));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
vi.mock('@/lib/import-suggestions.functions',()=>({suggestImportCategory:suggest,resolveImportReferences:vi.fn(),aiMapImportColumns:vi.fn()}));
vi.mock('@/lib/import-photos.functions',()=>({aiMatchProductPhoto:vi.fn()}));
const extractImg=vi.hoisted(()=>vi.fn(async()=>({supplier_name:'AfyaDist',headers:['Product Name','SKU','Unit','Selling Price','Quantity','Batch No','Expiry Date'],rows:[['Cetirizine 10mg','CET-10','tablet','300','10','B-1','2030-05-31']],error:null})));
const enrichRows=vi.hoisted(()=>vi.fn(async()=>({patches:[],error:null})));
vi.mock('@/lib/datamap.functions',()=>({datamapExtractImage:extractImg,datamapEnrichRows:enrichRows}));

const service=vi.hoisted(()=>({
 references:vi.fn(async()=>({category_name:[{value:'Analgesics',label:'Analgesics'}],supplier_name:[]})),
 list:vi.fn(async()=>[]),history:vi.fn(async()=>[]),
 import:vi.fn(async()=>({status:'completed',successful_count:2,failed_count:0})),
}));
vi.mock('@/lib/pharmacy-service',()=>({EntryService:service,WorkspaceService:{getPlanFeatures:vi.fn(async()=>({status:'active',plan:{}})),getBranches:vi.fn(async()=>[
 {id:'branch-1',name:'Main branch',code:'001',is_active:true},
 {id:'branch-2',name:'Second branch',code:'002',is_active:true},
 {id:'branch-3',name:'Inactive branch',code:'003',is_active:false},
])}}));
const ws:Workspace={id:'test-pharmacy',name:'Test pharmacy',business_type:'pharmacy',city:null,role:'admin',status:'active',plan_name:'Essential',plan_slug:'essential',limits:{max_branches:1,max_employees:3},trial_ends_at:null,subscription_ends_at:null};
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe('import category resolution',()=>{
 it('only applies AI category matches after explicit approval',async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><ImportsTab ws={ws}/></QueryClientProvider>);
  await waitFor(()=>expect(screen.getByRole('option',{name:'Main branch (001)'})).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Product import branch'),{target:{value:'branch-1'}});
  const file=new File([''],'products.csv',{type:'text/csv'});
  Object.defineProperty(file,'text',{value:async()=> 'name,sku,unit_of_measurement,selling_price,category_name\nParacetamol,PCM500,tablet,100,Pain Relief'});
  fireEvent.change(screen.getByLabelText('Upload import file'),{target:{files:[file]}});
  fireEvent.click(await screen.findByRole('button',{name:'Preview and validate'}));
  fireEvent.click(await screen.findByRole('button',{name:'Suggest category'}));
  fireEvent.change(screen.getByLabelText('Unmatched row details'),{target:{value:'Paracetamol tablets for pain relief'}});
  fireEvent.click(screen.getByRole('button',{name:'Find matching category'}));
  await screen.findByText('Matches pain relief products.');
  expect(suggest).toHaveBeenCalledWith({data:{pharmacyId:ws.id,unmatchedCategory:'Pain Relief',details:'Paracetamol tablets for pain relief'}});
  expect(screen.getByLabelText('Row 2 category_name')).toHaveValue('Pain Relief');
  expect(screen.getByRole('button',{name:'Import 1 records'})).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Apply to 1 matching rows'}));
  expect(screen.getByLabelText('Row 2 category_name')).toHaveValue('Analgesics');
  expect(screen.getByRole('button',{name:'Import 1 records'})).toBeEnabled();
  expect(service.import).not.toHaveBeenCalled();
 });
 it('unblocks validation and submits all corrected rows through the import service',async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><ImportsTab ws={ws}/></QueryClientProvider>);
  await waitFor(()=>expect(screen.getByRole('option',{name:'Main branch (001)'})).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Product import branch'),{target:{value:'branch-1'}});
  const file=new File([''], 'products.csv',{type:'text/csv'});
  Object.defineProperty(file,'text',{value:async()=> 'name,sku,unit_of_measurement,selling_price,category_name\nParacetamol,PCM500,tablet,100,Pain Relief\nIbuprofen,IBU200,tablet,200,Pain Relief'});
  fireEvent.change(screen.getByLabelText('Upload import file'),{target:{files:[file]}});
  fireEvent.click(await screen.findByRole('button',{name:'Preview and validate'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Import 2 records'})).toBeDisabled());
  fireEvent.change(await screen.findByLabelText('Resolve category_name Pain Relief'),{target:{value:'Analgesics'}});
  await waitFor(()=>expect(screen.getByRole('button',{name:'Import 2 records'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'Import 2 records'}));
  fireEvent.click(screen.getByRole('button',{name:'Confirm import'}));
  await screen.findByText('2 records imported. No failed records.');
  expect(service.import).toHaveBeenCalledWith('test-pharmacy','products',[
   expect.objectContaining({sku:'PCM500',category_name:'Analgesics'}),
   expect.objectContaining({sku:'IBU200',category_name:'Analgesics'}),
  ],'products.csv');
 });
 it('blocks product upload until an active branch is selected and uses it in the transactional import',async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><ImportsTab ws={ws}/></QueryClientProvider>);
  await waitFor(()=>expect(screen.getByRole('option',{name:'Second branch (002)'})).toBeInTheDocument());
  expect(screen.getByLabelText('Upload import file')).toBeDisabled();
  expect(screen.queryByRole('option',{name:'Inactive branch (003)'})).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Product import branch'),{target:{value:'branch-2'}});
  expect(screen.getByLabelText('Upload import file')).toBeEnabled();
  const file=new File([''],'products.csv',{type:'text/csv'});
  Object.defineProperty(file,'text',{value:async()=> 'name,sku,unit_of_measurement,selling_price,quantity,branch_code,batch_number,expiry_date\nParacetamol,PCM500,tablet,100,5,001,BATCH1,2030-11-30'});
  fireEvent.change(screen.getByLabelText('Upload import file'),{target:{files:[file]}});
  fireEvent.click(await screen.findByRole('button',{name:'Preview and validate'}));
  expect(screen.getByLabelText('Row 2 branch_code')).toHaveValue('002');
  await waitFor(()=>expect(screen.getByRole('button',{name:'Import 1 records'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'Import 1 records'}));
  fireEvent.click(screen.getByRole('button',{name:'Confirm import'}));
  await waitFor(()=>expect(service.import).toHaveBeenCalledWith('test-pharmacy','products',[expect.objectContaining({branch_code:'002',quantity:'5',batch_number:'BATCH1'})],'products.csv'));
 });
 it('automatically processes product CSV upload without clicking Preview and validate',async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><ImportsTab ws={ws}/></QueryClientProvider>);
  await waitFor(()=>expect(screen.getByRole('option',{name:'Main branch (001)'})).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Product import branch'),{target:{value:'branch-1'}});
  const file=new File([''],'auto.csv',{type:'text/csv'});
  Object.defineProperty(file,'text',{value:async()=> 'name,sku,unit_of_measurement,selling_price,quantity\nAmoxicillin 500mg,AMX500,capsule,600,0'});
  fireEvent.change(screen.getByLabelText('Upload import file'),{target:{files:[file]}});
  await screen.findByText(/DataMap processed 1 rows automatically/i);
  expect(screen.getByLabelText('Row 2 quantity')).toHaveValue('0');
  expect(screen.getByLabelText('Row 2 branch_code')).toHaveValue('001');
 });
 it('automatically fills name evidence, renders AI suggestions separately, and recomputes on edit',async()=>{
  enrichRows.mockResolvedValueOnce({patches:[{rowIndex:0,fields:{generic_name:'Amoxicillin',unit_of_measurement:'capsule',quantity:'999'}}],error:null});
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><ImportsTab ws={ws}/></QueryClientProvider>);
  await waitFor(()=>expect(screen.getByRole('option',{name:'Main branch (001)'})).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Product import branch'),{target:{value:'branch-1'}});
  const file=new File([''],'context.csv',{type:'text/csv'});
  Object.defineProperty(file,'text',{value:async()=> 'name,sku,selling_price,quantity\nAmoxicillin 500 mg capsules,AMX500,600,0'});
  fireEvent.change(screen.getByLabelText('Upload import file'),{target:{files:[file]}});
  await screen.findByText(/DataMap processed 1 rows automatically/i);
  expect(screen.getByLabelText('Row 2 strength')).toHaveValue('500 mg');
  expect(screen.getByLabelText('Row 2 dosage_form')).toHaveValue('capsule');
  expect(screen.getByLabelText('Row 2 quantity')).toHaveValue('0');
  expect(screen.getByLabelText('Row 2 generic_name')).toHaveValue('');
  expect(screen.getByLabelText('Row 2 generic_name')).toHaveAttribute('placeholder','Suggestion: Amoxicillin');
  expect(screen.getAllByText('AI suggestion · not imported')).toHaveLength(2);
  expect(screen.queryByDisplayValue('999')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Use Row 2 generic_name suggestion'}));
  expect(screen.getByLabelText('Row 2 generic_name')).toHaveValue('Amoxicillin');
  fireEvent.change(screen.getByLabelText('Row 2 name'),{target:{value:'Ibuprofen 200mg tablets'}});
  expect(screen.getByLabelText('Row 2 strength')).toHaveValue('200 mg');
  expect(screen.getByLabelText('Row 2 dosage_form')).toHaveValue('tablet');
  expect(screen.getByLabelText('Row 2 quantity')).toHaveValue('0');
 });
});
