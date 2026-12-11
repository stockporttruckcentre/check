/* The words the office receives, worked out once so the PDF, Details.csv and the
   email body cannot disagree. Wording follows source/08 S_output. */
import type { Check, Config, DamagePin, OldPin, PhotoMeta, ItemAnswer, ItemDef } from '../../data/types';
import type { View } from '../../kit/drawings';
import { VIEW_NAMES, damageName, typeName, stcLabel, tyreKeys, noStc, isNewStock } from '../check';
import { dayMon, dayMonYear, time } from '../format';

/** The order the pack draws the views in on page 1: NS, OS, rear, front. Roof last. */
export const VIEW_ORDER: View[] = ['ns', 'os', 'rear', 'front', 'roof'];

export const when = (c: Check) => c.signedAt || c.createdAt;
/** "07 Oct 2026 09:58" */
export const dateTime = (d: string) => dayMonYear(d) + ' ' + time(d);

/** "tri", "tandem", "single" for the details grid: "Curtainsider, tri axle". */
export function axleWord(n: number | null): string {
  if (!n) return '';
  return n === 1 ? 'single' : n === 2 ? 'tandem' : n === 3 ? 'tri' : String(n);
}
export function typeLine(c: Check, config: Config): string {
  const w = axleWord(c.axles);
  return typeName(c.trailerType, config) + (w ? ', ' + w + ' axle' : '');
}

/** "£145" from "145" or "£145". Empty stays empty. */
export function pounds(rate: string): string {
  const r = (rate || '').trim();
  if (!r) return '';
  return r.startsWith('£') ? r : '£' + r;
}
/** "£145 / week" on the PDF. */
export const rateShort = (c: Check) => (pounds(c.ratePerWeek) ? pounds(c.ratePerWeek) + ' / week' : '');
/** "£145 per week" in the email. */
export const rateLong = (c: Check) => (pounds(c.ratePerWeek) ? pounds(c.ratePerWeek) + ' per week' : '');

/** Check in: "Returning from customer" or "Newly purchased". Empty on a check out. */
export const inReasonText = (c: Check) => (c.direction !== 'IN' ? '' : c.inReason === 'new' ? 'Newly purchased' : c.inReason === 'return' ? 'Returning from customer' : '');
/** Who it came from or goes to: a newly purchased trailer comes from its supplier. */
export const partyLabel = (c: Check) => (c.direction === 'IN' && c.inReason === 'new' ? 'Supplier' : 'Customer');
/** The collecting reg, or that it was dropped off and nobody collected it. */
export const regText = (c: Check) => {
  /* Checks from before the tick boxes: the reg as typed, or that it was dropped off. */
  if (c.regBy === undefined) return c.direction === 'IN' && c.droppedOff ? (c.inReason === 'new' ? 'Supplier dropped off' : 'Customer dropped off') : c.collectingReg;
  if (!c.regBy) return '';
  const who = c.regBy === 'stc' ? 'STC' : c.direction === 'IN' && c.inReason === 'new' ? 'Supplier' : 'Customer';
  return [who, c.collectingReg.trim()].filter(Boolean).join(', ');
};

/** "STC 4418 / C10772": the stock number first, from the business. */
export const assetShort = (c: Check) => noStc(c)
  /* No STC number yet: just the C number and the chassis, from the business. The notice under the details says it's needed. */
  ? [c.cNo, chassisOf(c)].filter(Boolean).join(' / ') || 'No STC number yet'
  : stcLabel(c.stcNo) + (c.cNo ? ' / ' + c.cNo : '');
export const chassisOf = (c: Check) => c.chassisNo || c.trailer?.chassis_no || '';
/** "BOR001 / 4471" */
export const accountOrder = (c: Check) => [c.accountNo, c.orderNo].filter((x) => x && x.trim()).join(' / ');

export const livePins = (c: Check): DamagePin[] => c.pins.filter((p) => !p.removedAt).sort((a, b) => a.number - b.number);
export const newPins = (c: Check): DamagePin[] => livePins(c).filter((p) => p.status === 'new');

/** "D Dent" */
export function typeCell(code: string | null, config: Config): string {
  if (!code) return '';
  const n = damageName(code, config);
  return code + (n ? ' ' + n : '');
}

/** "D01_1, D01_2", or "D03_1 to D03_3" when there are three or more in a row. */
export function photoRefs(pin: DamagePin, photos?: PhotoMeta[]): string {
  let shots: number[];
  if (photos) {
    shots = [...new Set(photos.filter((p) => p.section === 'D' && p.refId === pin.id && !p.removedAt).map((p) => p.shot))].sort((a, b) => a - b);
  } else {
    /* No photo list given: the close-up, which every pin must have. */
    shots = [1];
  }
  /* In the same words as the photo's file name in the zip, so the office can match them. */
  const word = (n: number) => (n === 1 ? 'Close-up' : n === 2 ? 'Wide shot' : 'Photo ' + n);
  return shots.map((n, i) => (i ? word(n).toLowerCase() : word(n))).join(', ');
}

/** "On record since 12 Sep. Still there." or "Repaired." */
export function oldNote(o: OldPin): string {
  if (o.verdict === 'repaired') return 'Repaired.';
  return 'On record since ' + dayMon(o.since) + '.' + (o.verdict === 'still_there' ? ' Still there.' : '');
}

/* The email lists sides in the order the pack writes them: nearside, offside, rear. */
const VIEW_ORDER_EMAIL: View[] = ['ns', 'os', 'front', 'rear', 'roof'];
/** "2 nearside, 1 offside, 1 rear" */
export function damageByView(pins: DamagePin[]): string {
  return VIEW_ORDER_EMAIL.map((v) => {
    const n = pins.filter((p) => p.view === v).length;
    return n ? n + ' ' + VIEW_NAMES[v].toLowerCase() : '';
  }).filter(Boolean).join(', ');
}

/* ---------------- Tyres ---------------- */

/** "Nearside axle 2" from "ns_2" */
export function tyreName(key: string): string {
  const [side, axle] = key.split('_');
  return (side === 'ns' ? 'Nearside' : 'Offside') + ' axle ' + axle;
}
export const isLow = (depth: number | null | undefined, config: Config) => depth != null && depth <= config.limits.lowTread;
export function lowTyres(c: Check, config: Config): { key: string; depth: number }[] {
  return tyreKeys(c).map((k) => ({ key: k, depth: c.tyres[k]?.depth as number })).filter((t) => isLow(t.depth, config));
}
/** "1 low (offside axle 2, 2mm)" */
export function tyreSummary(c: Check, config: Config): string {
  const low = lowTyres(c, config);
  if (!low.length) return 'None low';
  return low.length + ' low (' + low.map((t) => tyreName(t.key).toLowerCase() + ', ' + t.depth + 'mm').join('; ') + ')';
}

/* ---------------- General items ---------------- */

export function answerWord(item: ItemDef, a: ItemAnswer | undefined): string {
  if (!a) return '';
  if (a === 'ok') return 'OK';
  if (a === 'na') return 'Not fitted';
  return item.answer === 'ok_fault_na' ? 'Fault' : 'Damaged';
}

/* ---------------- Head office to do ---------------- */

/** What the office has to do on its side because of something this check raised: the stock
    sheet to put right, a number to add, an MOT to book. Only things they must act on; empty
    when there are none, and then there is no list at all. From the business. */
export function officeTodo(c: Check): string[] {
  const f = c.flags || {};
  const stc = stcLabel(c.stcNo), site = c.siteName, out = c.direction === 'OUT';
  const todo: string[] = [];
  const ids = [c.cNo ? 'C number ' + c.cNo : '', chassisOf(c) ? 'chassis ' + chassisOf(c) : ''].filter(Boolean).join(', ');
  /* From the business: newly-purchased stock has no STC number yet, and may not be on the stock sheet. */
  const r = c.rebought;
  if (r) {
    /* From the business: bought back. The old STC number is kept, or a new one is given. */
    const sold = 'It was sold' + (r.soldTo ? ' to ' + r.soldTo : '') + (r.soldOn ? ' on ' + dayMonYear(r.soldOn) : '') + ' and has been bought back.';
    if (r.keep) todo.push('Move ' + stcLabel(r.oldStc) + ' back into stock on the stock sheet, keeping the same STC number. ' + sold);
    else if (r.newStc) todo.push('Add this trailer (' + (ids || stc) + ') to the stock sheet as ' + stcLabel(r.newStc) + '. ' + sold.replace('It was sold', 'It was ' + stcLabel(r.oldStc) + ', sold') + ' ' + stcLabel(r.oldStc) + ' isn\u2019t being used again.');
    else todo.push('Give this trailer (' + (ids || stc) + ') a new STC number and add it to the stock sheet. ' + sold.replace('It was sold', 'It was ' + stcLabel(r.oldStc) + ', sold') + ' ' + stcLabel(r.oldStc) + ' isn\u2019t being used again.');
  } else if (isNewStock(c) && f.notOnSheet) todo.push('Add the new trailer (' + (ids || stc) + ') to the stock sheet and give it an STC number. It was bought' + (c.customer ? ' from ' + c.customer : '') + ' and checked in at ' + site + '.');
  else {
    if (f.notOnSheet) todo.push('Add ' + stc + ' to the stock sheet. It was checked ' + (out ? 'out' : 'in') + ' at ' + site + ' but isn\u2019t on it.');
    if (noStc(c)) todo.push('Give ' + (ids || stc) + ' an STC number on the stock sheet.');
  }
  if (c.photosLater) todo.push('Photos of ' + (c.cNo || ids || stc) + ' weren\u2019t taken at check in and are still needed' + (c.photosMissing?.length ? ': ' + c.photosMissing.join(', ') : '') + '.');
  if (f.delivery) todo.push('Update the stock sheet location for ' + stc + ' from Supplier to ' + site + '. It has been delivered.');
  if (f.wrongSite) todo.push(out
    ? 'Correct the stock sheet location for ' + stc + '. It said ' + f.wrongSite + ', but the trailer was checked out at ' + site + '.'
    : 'Update the stock sheet location for ' + stc + ' from ' + f.wrongSite + ' to ' + site + '.');
  if (f.atSupplier) todo.push('Correct the stock sheet for ' + stc + '. It still had the trailer with the supplier, but it was checked out at ' + site + '.');
  if (f.unexpected) todo.push('Update the stock sheet for ' + stc + '. It was checked out but isn\u2019t on a sales order, the Sold List or on hire.');
  if (f.motExpired && out) todo.push('Arrange an MOT for ' + stc + '. It went out with its MOT run out' + (/^\d{4}-/.test(f.motExpired) ? ' on ' + dayMonYear(f.motExpired) : '') + '.');
  if (f.repeat) todo.push('Check the records for ' + stc + '. It was checked ' + (out ? 'out' : 'in') + ' twice in a row, so a check ' + (out ? 'in' : 'out') + ' may be missing (last one ' + f.repeat + ').');
  return todo;
}
