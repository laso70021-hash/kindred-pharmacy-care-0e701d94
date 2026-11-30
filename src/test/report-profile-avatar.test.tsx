import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { EmployeeReportAvatar } from '@/components/workspace/PdfReportCanvas';
afterEach(cleanup);
it('uses the profile URL and falls back safely if it cannot load', () => {
 const {rerender}=render(<EmployeeReportAvatar name="Rehema Abdullah" source="https://example.test/avatar.png" />);
 const image=screen.getByRole('img',{name:'Rehema Abdullah profile photo'});
 expect(image).toHaveAttribute('src','https://example.test/avatar.png');
 fireEvent.error(image);
 expect(screen.queryByRole('img')).not.toBeInTheDocument();
 expect(screen.getByLabelText('Rehema Abdullah initials')).toHaveTextContent('RA');
 rerender(<EmployeeReportAvatar name="Rehema Abdullah" source="https://example.test/new-photo.png" small />);
 expect(screen.getByRole('img')).toHaveAttribute('src','https://example.test/new-photo.png');
});
it('shows initials when the profile has no photo or an unsupported URL', () => {
 const {rerender}=render(<EmployeeReportAvatar name="Khadija Issa" source={null} />);
 expect(screen.getByLabelText('Khadija Issa initials')).toHaveTextContent('KI');
 rerender(<EmployeeReportAvatar name="Khadija Issa" source="javascript:alert(1)" />);
 expect(screen.queryByRole('img')).not.toBeInTheDocument();
});
