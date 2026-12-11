/**
 * Afyadawa brand + public contact details — one source for the site, emails and receipts.
 * Logos are real files in /public/brand so they load on every host (Lovable, Vercel, GitHub clones).
 */
export const BRAND = {
  name: 'Afyadawa',
  website: 'https://www.afyadawa.co.tz',
  logoUrl: '/brand/afyadawa_logo.png?v=d4cd1cb320696024',
  /** White logo for the dark dashboard sidebars. */
  logoWhiteUrl: '/brand/afyadawa_logo_white.png?v=b04f8089268bba3e',
  markUrl: '/brand/afyadawa_mark.png',
  email: 'info@swahivo.com',
  enterpriseEmail: 'info@swahivo.com',
  supportEmail: 'info@swahivo.com',
  phones: ['0771 888 881', '0674 766 586'],
} as const;

export const telHref = (phone: string) => `tel:+255${phone.replace(/\D/g, '').replace(/^0/, '')}`;
