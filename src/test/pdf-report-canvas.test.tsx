import { describe, expect, it, afterEach, beforeAll, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
afterEach(cleanup);
beforeAll(() => vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}}));
import { renderToStaticMarkup } from 'react-dom/server';
import { PdfReportCanvas } from '@/components/workspace/PdfReportCanvas';
import { calculateIntelligence, REPORT_THEMES, type IntelligenceSource } from '@/lib/sales-intelligence';
import type { IntelligenceDocument } from '@/lib/sales-intelligence.functions';
const source: IntelligenceSource = { business: { id: 'test', name: 'QA business', business_type: 'pharmacy', currency: 'TZS' }, timezone: 'Africa/Dar_es_Salaam', as_of: '2026-11-30T12:00:00Z', scope: { branch_id: null, branch_ids: [], organization: true, profit: false }, sales: [], shifts: [], staff: [], targets: [], expenses: [], coverage: {} };
const filters = { starts_on: '2026-11-30', ends_on: '2026-11-30' };
const document: IntelligenceDocument = { id: 'qa', theme: 'light-navy', kind: 'sales-ranking', source, filters, report: calculateIntelligence(source, filters) };
describe('PDF-derived report views', () => {
 it('opens presentation, locks background scrolling, exits with Escape and restores focus', async () => {
  render(<PdfReportCanvas document={document} changed={false} />);
  const previous = window.document.body.style.overflow;
  const trigger = screen.getByRole('button', {name:'Presentation mode'});
  trigger.focus(); fireEvent.click(trigger);
  expect(screen.getByRole('dialog', {name:'Generated Sales and Ranking Report'})).toHaveAttribute('aria-modal','true');
  expect(window.document.body.style.overflow).toBe('hidden');
  expect(screen.getByRole('dialog',{name:'Generated Sales and Ranking Report'})).toHaveFocus();
  fireEvent.keyDown(window.document,{key:'Escape'});
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(window.document.body.style.overflow).toBe(previous);
  await waitFor(() => expect(screen.getByRole('button',{name:'Presentation mode'})).toHaveFocus());
 });
 it('also exits using the visible presentation button', () => {
  render(<PdfReportCanvas document={document} changed={false} />);
  fireEvent.click(screen.getByRole('button',{name:'Presentation mode'}));
  fireEvent.click(screen.getByRole('button',{name:/Exit presentation/}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Presentation mode'})).toBeInTheDocument();
 });
 it('applies Summary dates through the report callback only after submission', async () => {
  const calls: string[][] = [];
  render(<PdfReportCanvas document={document} changed={false} onApplyDates={async (from,to) => { calls.push([from,to]); return true; }} />);
  fireEvent.change(screen.getByLabelText('Summary start date'),{target:{value:'2026-11-01'}});
  expect(calls).toHaveLength(0);
  fireEvent.click(screen.getByRole('button',{name:'Apply dates'}));
  await waitFor(() => expect(calls).toEqual([['2026-11-01','2026-11-30']]));
 });
 it('shows an error on a failed refresh and leaves the saved metrics intact', async () => {
  render(<PdfReportCanvas document={document} changed={false} onApplyDates={async () => false} />);
  fireEvent.click(screen.getByRole('button',{name:'Apply dates'}));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('could not be updated'));
  expect(screen.getByText('TZS 0')).toBeInTheDocument();
 });
 it('cross-filters the report from employee names and ranking photos and resets', () => {
  const sales: IntelligenceSource['sales'] = ['Alice','Bob'].map((name,index) => ({
    id: `sale-${name}`, branch_id:'branch', branch_name:'Main', employee_id:name, employee_name:name, avatar_url:null, shift_id:`shift-${name}`,
    created_at:'2026-11-30T09:00:00Z', local_at:'2026-11-30T12:00:00', channel:'pos', status:'paid', subtotal:(index+1)*100, discount:0,tax:0,total:(index+1)*100,
    items:[{id:`item-${name}`,product_id:name,name:'Item',quantity:1,unit_price:(index+1)*100,total:(index+1)*100,unit_cost:null,classification:'unknown',unit_multiplier:null,base_unit:null,category_id:'category',category:'Medicine',group:'Tablets',historical_attributes:true}],
  }));
  const data={...source,sales};
  const doc={...document,source:data,report:calculateIntelligence(data,filters)};
  render(<PdfReportCanvas document={doc} initialView="revenue" changed={false} />);
  fireEvent.click(screen.getByRole('button',{name:'Filter by employee Alice'}));
  expect(screen.getByRole('status')).toHaveTextContent('Selected employee');
  expect(screen.queryByRole('button',{name:'Filter by employee Bob'})).not.toBeInTheDocument();
  expect(screen.getAllByText('TZS 100').length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button',{name:'Clear chart filters'}));
  expect(screen.getByRole('button',{name:'Filter by employee Bob'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'ranking'}));
  fireEvent.click(screen.getByRole('button',{name:'Filter report by Bob'}));
  expect(screen.queryByRole('button',{name:'Filter report by Alice'})).not.toBeInTheDocument();
  expect(screen.getAllByText('TZS 200').length).toBeGreaterThan(0);
 });
 it('uses the original cover image and all three report navigation labels', () => {
  const html = renderToStaticMarkup(<PdfReportCanvas document={document} changed={false} />);
  expect(html).toContain('sales-summary-city.png');
  for (const label of ['SUMMARY','Home','Revenue','Ranking','Analyze Report']) expect(html).toContain(label);
  expect(html).toContain('N/A');
 });
 it('does not fabricate a podium when no actual shift sales qualify', () => {
  const html = renderToStaticMarkup(<PdfReportCanvas document={document} initialView="ranking" changed={false} />);
  expect(html).toContain('No actual shift-linked sales qualify');
  expect(html).not.toContain('pdf-podium-block');
  expect(html).toContain('REVENUE');
 });
 it('renders each PDF theme with the expandable matrix and both doughnut slots', () => {
  for (const theme of REPORT_THEMES) {
   const html = renderToStaticMarkup(<PdfReportCanvas document={{...document,theme}} initialView="revenue" changed={false} />);
   for (const text of ['SALES DASHBOARD','Revenue by ProductGroup','Revenue by Channel','Orders by ProductCategory','Branch / Employee / Shift']) expect(html).toContain(text);
   expect(html).toContain(`pdf-theme-${theme}`);
  }
 });
});
