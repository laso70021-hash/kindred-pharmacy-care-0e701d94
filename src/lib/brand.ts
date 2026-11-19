import logo from '@/assets/brand/afyadawa_logo.png.asset.json';
import logoWhite from '@/assets/brand/afyadawa_logo_white.png.asset.json';
import mark from '@/assets/brand/afyadawa_mark.png.asset.json';

/** Afyadawa brand + public contact details — one source for the site, emails and receipts. */
export const BRAND = {
  name: 'Afyadawa',
  website: 'https://www.afyadawa.co.tz',
  logoUrl: logo.url,
  /** White logo for the dark dashboard sidebars. */
  logoWhiteUrl: logoWhite.url,
  markUrl: mark.url,
  email: 'info@afyadawa.co.tz',
  enterpriseEmail: 'hello@afyadawa.co.tz',
  supportEmail: 'support@afyadawa.co.tz',
  phones: ['0771 888 881', '0674 766 586'],
} as const;

export const telHref = (phone: string) => `tel:+255${phone.replace(/\D/g, '').replace(/^0/, '')}`;
