import { describe, expect, it } from 'vitest';
import { trackingUrl, whatsappDigits, whatsappTrackingUrl } from './delivery-links';

describe('delivery links', () => {
  it('builds the public tracking page link for a delivery', () => {
    expect(trackingUrl('abc', 'https://www.afyadawa.co.tz')).toBe('https://www.afyadawa.co.tz/track/abc');
  });
  it('turns a local 07 number into a 255 WhatsApp number', () => {
    expect(whatsappDigits('0771 888 881')).toBe('255771888881');
  });
  it('sends the tracking link straight to the customer chat', () => {
    const u = whatsappTrackingUrl('Paman', 'PAP16112026', 'https://www.afyadawa.co.tz/track/abc', '+255 674 766 586');
    expect(u.startsWith('https://wa.me/255674766586?text=')).toBe(true);
    expect(decodeURIComponent(u)).toContain('https://www.afyadawa.co.tz/track/abc');
  });
});
