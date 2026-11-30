import { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Donut } from '@/components/workspace/PdfReportCanvas';
beforeAll(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(cleanup);
const rows = [{ id: 'large', name: 'Pharmaceuticals', value: 997 }, { id: 'small', name: 'A long category name that must remain readable', value: 3 }];
function Interactive() { const [selected, setSelected] = useState<string>(); return <Donut title="Category" rows={rows} colors={['#5749f5','#20ce99']} selected={selected} onSelect={id => setSelected(previous => previous === id ? undefined : id)} />; }
describe('readable and selectable doughnuts', () => {
 it('shows exact small-slice percentages in separate accessible rows', () => {
  render(<Interactive />);
  expect(screen.getByText('99.7%')).toBeInTheDocument();
  expect(screen.getByText('0.3%')).toBeInTheDocument();
  expect(screen.getByText(rows[1]!.name)).toBeInTheDocument();
  const button = screen.getByRole('button', { name: /A long category name/ });
  expect(button).toHaveAttribute('aria-pressed','false');
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-pressed','true');
  expect(screen.getByText('Selected')).toBeInTheDocument();
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-pressed','false');
  expect(screen.getByText('Total')).toBeInTheDocument();
 });
 it('does not round a nonzero tiny slice into a misleading zero', () => {
  render(<Donut title="Tiny" rows={[{id:'a',name:'Large',value:99999},{id:'b',name:'Tiny amount',value:1}]} colors={['blue','green']} onSelect={() => {}} />);
  expect(screen.getByText('<0.1%')).toBeInTheDocument();
 });
});
