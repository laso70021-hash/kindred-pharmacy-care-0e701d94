/**
 * Afyadawa brand + public contact details — one source for the site, emails and receipts.
 * Logos are real files in /public/brand so they load on every host (Lovable, Vercel, GitHub clones).
 */
export const BRAND = {
  name: 'Afyadawa',
  website: 'https://www.afyadawa.co.tz',
  logoUrl: '/brand/afyadawa_logo.png',
  /** White logo for the dark dashboard sidebars. */
  logoWhiteUrl: '/brand/afyadawa_logo_white.png',
  markUrl: '/brand/afyadawa_mark.png',
  email: 'info@afyadawa.co.tz',
  enterpriseEmail: 'hello@afyadawa.co.tz',
  supportEmail: 'support@afyadawa.co.tz',
  phones: ['0771 888 881', '0674 766 586'],
} as const;

export const telHref = (phone: string) => `tel:+255${phone.replace(/\D/g, '').replace(/^0/, '')}`;
