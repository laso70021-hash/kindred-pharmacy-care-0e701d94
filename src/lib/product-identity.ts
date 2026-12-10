import { normalizeProductUnit } from './import-normalize';
type Identity = { name?: string | null; strength?: string | null; unit_of_measurement?: string | null; dosage_form?: string | null; packaging?: string | null; brand_name?: string | null; generic_name?: string | null };
/** Wording normalization only. Never converts doses, package sizes or stock. */
export const productIdentityText = (value: string | null | undefined) => {
 const text=(value ?? '').normalize('NFKC').toLowerCase().trim();
 return ['unknown','not specified','n/a','null','-','—'].includes(text) ? '' : text.replace(/\s+/g,' ').replace(/(\d) (mg|mcg|ml|g|kg|iu)\b/g,'$1$2');
};
export function sameProductIdentity(a: Identity, b: Identity) {
  return productIdentityText(a.name) === productIdentityText(b.name)
    && productIdentityText(a.strength).replaceAll(' ','') === productIdentityText(b.strength).replaceAll(' ','')
    && normalizeProductUnit(a.unit_of_measurement ?? '') === normalizeProductUnit(b.unit_of_measurement ?? '')
    && (['dosage_form','packaging','brand_name','generic_name'] as const).every(field => !a[field]?.trim() || !b[field]?.trim()
      || (['brand_name','generic_name'].includes(field) && (productIdentityText(a[field])===productIdentityText(a.name) || productIdentityText(b[field])===productIdentityText(b.name)))
      || productIdentityText(a[field]) === productIdentityText(b[field]));
}
