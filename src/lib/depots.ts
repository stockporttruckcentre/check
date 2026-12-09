/* From the business: where a check is done is picked on each check, Carrington first, then
   Dukinfield and Bredbury. Any depot the office adds later comes after these, by name. */
import type { Site } from '../data/types';

const ORDER = ['Carrington', 'Dukinfield', 'Bredbury', 'Hyde', 'Haydock', 'Atherton', 'Birkenhead'];
export const DEFAULT_DEPOT = 'Carrington';

export function depots(sites: Site[]): Site[] {
  const rank = (n: string) => { const i = ORDER.findIndex((o) => o.toLowerCase() === n.trim().toLowerCase()); return i < 0 ? 99 : i; };
  const list = sites.length ? sites : ORDER.map((name) => ({ id: '', name }) as Site);
  return [...list].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}
