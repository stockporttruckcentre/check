/* The rules of a check, in one place: what applies to a trailer, what is done,
   what is missing, what everything is called. Screens, the PDF, the zip and the
   office all read these functions, so they cannot disagree. */
import type { Check, Config, Direction, Trailer, TrailerTypeId, ShotDef, ItemDef, ReadingDef, StepId, PhotoMeta, Zone } from '../data/types';
import type { View, Drawing } from '../kit/drawings';
import { applies, fill } from '../data/defaults';
import { isoDate, dayMonYear } from './format';

/* ---------------- What the trailer is ---------------- */

export function detectType(t: Trailer | null, config: Config): TrailerTypeId {
  if (!t) return 'curtainsider';
  const known = (t as Trailer & { trailer_type?: string | null }).trailer_type;
  if (known && config.trailerTypes.some((x) => x.id === known)) return known as TrailerTypeId;
  const text = ((t.model || '') + ' ' + (t.description || '')).toLowerCase();
  for (const tt of config.trailerTypes) {
    try { if (new RegExp(tt.match, 'i').test(text)) return tt.id; } catch { /* a bad pattern typed in the office is skipped */ }
  }
  return 'curtainsider';
}
export function drawingFor(type: TrailerTypeId, config: Config): Drawing {
  return config.trailerTypes.find((x) => x.id === type)?.drawing || 'trailer';
}
export function typeName(type: TrailerTypeId, config: Config): string {
  return config.trailerTypes.find((x) => x.id === type)?.name || type;
}
export function tailLiftFitted(t: Trailer | null): boolean {
  return !!t && /tail ?lift|\bt\/l\b/i.test((t.model || '') + ' ' + (t.description || ''));
}
export function rearDoorsFitted(t: Trailer | null): boolean {
  if (!t) return true;
  const d = (t.door_type || '').trim().toLowerCase();
  if (!d) return true;
  return !/^(none|no doors|n\/a|na)$/.test(d) && !/no doors/i.test(t.description || '');
}
export const motExpired = (t: Trailer | null, now = new Date()) =>
  !!t && ((t.mot_date && new Date(t.mot_date + 'T23:59:59') < now) || /expired/i.test(t.mot_text || ''));

/* ---------------- Names ---------------- */

/** "STC 145746", the way the pack writes an STC number on screen. A trailer with no STC number yet shows the number it has. */
export const stcLabel = (stcNo: string) => (/^\d+$/.test(stcNo) ? 'STC ' + stcNo : stcNo.replace(/^NOSTC-/, ''));
/** "STC145746", the way it starts every file name. */
export const stcFile = (stcNo: string) => (/^\d+$/.test(stcNo) ? 'STC' + stcNo : stcNo.replace(/^NOSTC-/, '').replace(/\s+/g, ''));
/** The number painted on the trailer that the yard reads first: the C number where there is one. */
export const fleetTag = (c: Pick<Check, 'cNo' | 'stcNo'>) => c.cNo || stcLabel(c.stcNo);
export const dirWord = (d: 'OUT' | 'IN') => (d === 'OUT' ? 'Check out' : 'Check in');

const hyph = (s: string) => s.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function baseName(c: Check, at?: string) {
  return stcFile(c.stcNo) + '_' + c.direction + '_' + isoDate(at || c.signedAt || c.createdAt);
}
/** {STCNo}_{OUT|IN}_{YYYY-MM-DD}_{Section}{nn}_{Label}_{shot}.jpg (README, File naming). */
export function photoFileName(c: Check, section: 'P' | 'D' | 'T' | 'R', nn: number, label: string, shot: number | null) {
  return baseName(c) + '_' + section + String(nn).padStart(2, '0') + '_' + label.split('_').map(hyph).filter(Boolean).join('_') + (shot ? '_' + shot : '') + '.jpg';
}
/* From the business: the files people see are named in plain words, "STC 145139 - check in",
   with no codes or underscores. Characters Windows won't take in a file name are dropped. */
const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
/** What a check is named by: the STC number, or the C number while it hasn't got one. */
export const trailerTag = (c: Pick<Check, 'stcNo' | 'cNo' | 'flags'>) => (noStc(c) && c.cNo ? c.cNo : stcLabel(c.stcNo));
const plainBase = (c: Check) => safe(trailerTag(c)) + ' - check ' + (c.direction === 'OUT' ? 'out' : 'in') + (c.version > 1 ? ' (version ' + c.version + ')' : '') + (c.signLater === 'waiting' ? ' (signatures only)' : '');
export const reportName = (c: Check) => plainBase(c) + (isSaleOut(c) ? ' report and release note.pdf' : ' report.pdf');
export const detailsName = (c: Check) => plainBase(c) + ' details.csv';
export const todoName = (c: Check) => plainBase(c) + ' head office to do.txt';
export const zipName = (c: Check) => plainBase(c) + '.zip';
/** A photo's name in the zip: "Front.jpg", "Nearside tyre, axle 2.jpg", "Damage 1, Nearside, middle, close-up.jpg". */
export function plainPhotoName(c: Check, config: Config, p: { section: string; refId: string | null; shot: number }): string {
  const sideWord = (s: string) => s.replace(/^NS\b/, 'Nearside').replace(/^OS\b/, 'Offside');
  let name: string;
  if (p.section === 'D') {
    const pin = c.pins.find((x) => x.id === p.refId);
    const shot = p.shot === 1 ? 'close-up' : p.shot === 2 ? 'wide shot' : 'photo ' + p.shot;
    name = 'Damage ' + (pin ? pin.number + ', ' + pin.zone : '') + ', ' + shot;
  } else if (p.section === 'T') {
    const m = /^tyre_(ns|os)_(\d+)$/.exec(p.refId || '');
    name = m ? (m[1] === 'ns' ? 'Nearside' : 'Offside') + ' tyre, axle ' + m[2] : 'Tyre';
  } else if (p.section === 'R') {
    name = config.readings.find((r) => r.id === p.refId)?.name || 'Reading';
  } else {
    name = sideWord(shotLabel(config, p.refId) || c.extraPhotos?.find((e) => e.id === p.refId)?.name || 'Photo');
  }
  return safe(name + (p.section !== 'D' && p.shot > 1 ? ' ' + p.shot : '')) + '.jpg';
}

/* ---------------- Where a pin is ---------------- */

export const VIEW_NAMES: Record<View, string> = { ns: 'Nearside', os: 'Offside', front: 'Front', rear: 'Rear', roof: 'Roof' };
export const VIEW_SHORT: Record<View, string> = { ns: 'NS', os: 'OS', front: 'Front', rear: 'Rear', roof: 'Roof' };
export function zoneOf(view: View, x: number, y: number, config: Config): string {
  const z: Zone | undefined = (config.zones[view] || []).find((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
  return z ? VIEW_NAMES[view] + ', ' + z.name : VIEW_NAMES[view];
}
/** "NS-rear-axles" for file names. */
export function zoneFileLabel(view: View, zone: string) {
  const rest = zone.includes(',') ? zone.split(',').slice(1).join(',') : '';
  return hyph(VIEW_SHORT[view] + (rest ? ' ' + rest : ''));
}
export function damageName(code: string | null, config: Config) {
  return config.damageTypes.find((d) => d.code === code)?.name || '';
}

/* ---------------- What applies ---------------- */

export interface Shot { id: string; label: string; title: string; guide: string; frame?: string; section: 'P' | 'T'; nn: number }
/* From the business: a sale is toned down to four photos, front, both sides and the back. */
export const SALES_SHOTS: { id: string; label: string }[] = [
  { id: 'front', label: 'Front' }, { id: 'ns_side', label: 'Nearside' }, { id: 'os_side', label: 'Offside' }, { id: 'rear', label: 'Rear' },
];
export const isSales = (c: Pick<Check, 'line'>) => c.line === 'sales';
/** Checking in newly-purchased stock: a new record, found by C number and chassis, with no STC number yet. */
export const isNewStock = (c: Pick<Check, 'line' | 'direction'>) => c.line === 'sales' && c.direction === 'IN';
/** The trailer has no STC fleet number yet, so head office has to give it one. */
export const noStc = (c: Pick<Check, 'stcNo' | 'flags'>) => /^NOSTC-/.test(c.stcNo) || !!c.flags?.noStcNumber;

/** From the business: the note a bought-back trailer carries on the check sheet, the email and the details file. */
export function reboughtNote(c: Pick<Check, 'rebought'>): string {
  const r = c.rebought;
  if (!r) return '';
  const old = stcLabel(r.oldStc);
  const was = 'Previous STC number was ' + old + (r.soldTo || r.soldOn ? ' (sold' + (r.soldTo ? ' to ' + r.soldTo : '') + (r.soldOn ? ' on ' + dayMonYear(r.soldOn) : '') + ')' : '') + '.';
  if (r.keep) return 'Bought back. ' + was + ' We\u2019re using the same STC number again.';
  if (r.newStc) return 'Bought back. ' + was + ' It now has a new STC number, ' + stcLabel(r.newStc) + '. ' + old + ' isn\u2019t being used any more.';
  return 'STC number needed. Bought back. ' + was + ' It needs a new STC number assigning, as ' + old + ' isn\u2019t being used any more.';
}
/** Photos to be taken later, and still missing. */
export function photosOwed(c: Check, config: Config, photos: PhotoMeta[]): string[] {
  if (!c.photosLater) return [];
  return shotsFor(c, config).filter((s) => !photoFor(photos, s.section, s.id)).map((s) => s.label);
}
/** Sold and heading to the customer: the check out sheet comes with a release note. */
export const isSaleOut = (c: Pick<Check, 'line' | 'direction'>) => c.line === 'sales' && c.direction === 'OUT';
export function shotLabel(config: Config, id: string | null): string {
  return config.shots.find((s) => s.id === id)?.label || SALES_SHOTS.find((s) => s.id === id)?.label || '';
}
/** What the trailer's job is, for the line under each choice (from the business). */
export function lineText(dir: Direction, line: 'sales' | 'rental'): string {
  if (dir === 'IN') return line === 'sales' ? 'Newly-purchased stock' : 'Returning from our customer';
  return line === 'sales' ? 'Sold and heading to the customer' : 'Going on rent to the customer';
}
export const lineName = (line: 'sales' | 'rental') => (line === 'sales' ? 'Trailer sales' : 'Rental');

export function shotsFor(c: Check, config: Config): Shot[] {
  const list: Shot[] = [];
  let n = 0;
  if (isSales(c)) {
    const front = config.shots.find((s) => s.id === 'front');
    return SALES_SHOTS.map((s, i) => ({ id: s.id, label: s.label, title: s.label, guide: s.id === 'front' ? front?.guide || '' : '', frame: undefined, section: 'P' as const, nn: i + 1 }));
  }
  config.shots.forEach((s: ShotDef) => {
    if (!applies(s.types, c.trailerType)) return;
    n++;
    list.push({ id: s.id, label: s.label, title: s.id === 'nsf' ? 'Front corner, nearside' : s.label, guide: s.guide, frame: s.frame, section: 'P', nn: n });
  });
  return list;
}
/** One photo per axle per side, so a tri-axle needs 6 (source/04 S_adapt). */
export function tyreShots(c: Check): Shot[] {
  const axles = c.axles || 0;
  const out: Shot[] = [];
  let n = 0;
  (['NS', 'OS'] as const).forEach((side) => {
    for (let a = 1; a <= axles; a++) {
      n++;
      out.push({ id: 'tyre_' + side.toLowerCase() + '_' + a, label: side + ' ' + a, title: (side === 'NS' ? 'Nearside' : 'Offside') + ' tyre, axle ' + a, guide: '', section: 'T', nn: n });
    }
  });
  return out;
}
export function itemsFor(c: Check, config: Config): ItemDef[] {
  return config.items.filter((i) => !i.hidden && applies(i.types, c.trailerType, i.fitted === 'tail_lift' ? c.tailLift : i.fitted === 'rear_doors' ? c.rearDoors : false));
}
export function readingsFor(c: Check, config: Config): ReadingDef[] {
  return config.readings.filter((r) => applies(r.types, c.trailerType));
}
export const strapsApply = (c: Check, config: Config) => applies(config.strapsTypes, c.trailerType);
export const tyreKeys = (c: Check) => tyreShots(c).map((s) => s.id.replace('tyre_', ''));
/** Tyre photos: none, from the business. A damaged tyre is marked as damage, which needs its close-up. */
export const tyrePhotos = (_c: Check): Shot[] => [];

/* ---------------- Progress ---------------- */

export type StepState = 'done' | 'todo' | 'miss' | 'lock';
export interface StepStatus { id: StepId; name: string; sub: string; state: StepState; missing: { text: string; step: StepId; target?: string }[]; required: boolean;
  /** Gaps that never stop a send (photos, and most of a sale). The step stays to do until it has been opened once. */
  soft: number }

export function photoFor(photos: PhotoMeta[], section: 'P' | 'T' | 'D', refId: string, shot = 1) {
  return photos.find((p) => p.section === section && p.refId === refId && p.shot === shot && !p.removedAt);
}

export function steps(c: Check, config: Config, photos: PhotoMeta[], tried = false): StepStatus[] {
  const out: StepStatus[] = [];
  for (const s of config.steps) {
    if (!s.enabled) continue;
    /* From the business: "Sign now, do the full check later" takes the customer and the signatures only. */
    if (c.signLater === 'signing' && s.id !== 'trailer' && s.id !== 'sign') continue;
    const st: StepStatus = { id: s.id, name: s.name, sub: '', state: 'todo', missing: [], required: true, soft: 0 };
    /* From the business: a sale needs the four photos looked at, damage and the signatures. The rest is filled in if it can be. */
    const soft = isSales(c) && (s.id === 'items' || s.id === 'tyres' || s.id === 'readings' || s.id === 'seals');
    if (s.id === 'trailer') {
      /* The collecting reg is optional both ways (from the business): a customer can drop a trailer off.
         Coming in, say where from; a newly bought one needs no customer. */
      if (!c.line && c.direction === 'IN' && !c.inReason) st.missing.push({ text: 'Trailer sales or rental?', step: 'trailer' });
      if (!(c.direction === 'IN' && c.inReason === 'new') && !c.customer.trim()) st.missing.push({ text: 'No customer', step: 'trailer' });
      st.sub = fleetTag(c) + (c.customer ? ' · ' + c.customer : '');
    } else if (s.id === 'photos') {
      /* From the business: photos never stop a send, so nobody is stuck where one can't be taken. The count still shows. */
      const all = [...shotsFor(c, config), ...tyrePhotos(c)];
      const done = all.filter((x) => photoFor(photos, x.section, x.id));
      st.soft = all.length - done.length;
      st.sub = done.length + ' of ' + all.length + ' taken';
    } else if (s.id === 'damage') {
      const live = c.pins.filter((p) => !p.removedAt);
      if (c.damageAnswer === null) st.missing.push({ text: 'Damage: yes or no', step: 'damage' });
      live.forEach((p) => {
        if (!p.type) st.missing.push({ text: 'Damage ' + p.number + ': what kind', step: 'damage', target: p.id });
        if (!photoFor(photos, 'D', p.id, 1)) st.missing.push({ text: 'Damage ' + p.number + ': close-up', step: 'damage', target: p.id });
      });
      if (c.direction === 'IN') c.oldPins.filter((o) => !o.verdict).forEach((o) => st.missing.push({ text: 'Damage ' + o.letter + ': still there or repaired', step: 'damage', target: o.id }));
      const old = c.oldPins.length;
      st.sub = c.damageAnswer === 'none' && !live.length ? 'No damage' : live.length ? live.length + (live.length === 1 ? ' mark recorded' : ' marks recorded') + (old ? ' · ' + old + ' old' : '') : old ? old + ' on record' : 'Required';
    } else if (s.id === 'items') {
      const items = itemsFor(c, config);
      const answered = items.filter((i) => c.items[i.id]);
      items.forEach((i) => {
        if (i.required && !c.items[i.id]) st.missing.push({ text: i.name, step: 'items', target: i.id });
        if (c.items[i.id] === 'damaged' && i.photoIfDamaged && !c.pins.some((p) => !p.removedAt && p.itemId === i.id))
          st.missing.push({ text: i.name + ': mark the damage', step: 'damage', target: i.id });
      });
      st.sub = answered.length + ' of ' + items.length + ' done';
    } else if (s.id === 'tyres') {
      if (!c.axles) { st.missing.push({ text: 'Tyres: how many axles?', step: 'tyres' }); st.sub = soft ? '' : 'Required'; }
      else {
        const keys = tyreKeys(c);
        keys.filter((k) => c.tyres[k]?.depth == null).forEach((k) => st.missing.push({ text: 'Tyres: ' + (k.startsWith('ns') ? 'nearside' : 'offside') + ' axle ' + k.split('_')[1], step: 'tyres', target: k }));
        const n = keys.filter((k) => c.tyres[k]?.depth != null).length;
        st.sub = n ? n + ' of ' + keys.length + ' readings' : soft ? '' : 'Required';
      }
    } else if (s.id === 'readings') {
      const rs = readingsFor(c, config);
      rs.forEach((r) => { if (r.required && c.readings[r.id] == null) st.missing.push({ text: r.name, step: 'readings', target: r.id }); });
      if (!rs.length && !strapsApply(c, config)) { st.required = false; }
      st.sub = rs.map((r) => r.name).join(', ');
    } else if (s.id === 'seals') {
      if (!c.cleanliness) st.missing.push({ text: 'How clean is it?', step: 'seals' });
      st.sub = c.cleanliness || '';
    }
    if (soft) { st.soft = st.missing.length; st.missing = st.missing.filter((m) => m.step !== s.id); st.soft -= st.missing.length; }
    if (s.id === 'sign' && c.signLater === 'waiting') {
      st.sub = c.signature ? c.userName + ' · ' + (c.signedAt ? new Date(c.signedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '') : 'Your signature. The ' + (c.direction === 'IN' && c.inReason === 'new' ? 'supplier' : 'customer') + ' signed at the start';
    } else if (s.id === 'sign') {
      st.sub = c.signature ? ([c.userName, c.customerNotPresent ? '' : c.customerSignedName].filter(Boolean).join(' and ') + ' · ' + (c.signedAt ? new Date(c.signedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')) : 'Your signature and the ' + (c.direction === 'IN' && c.inReason === 'new' ? 'supplier' : 'customer') + '’s' + (isSaleOut(c) ? ', with the release note' : '');
    }
    out.push(st);
  }
  const before = out.filter((x) => x.id !== 'sign');
  out.forEach((x) => {
    if (x.id === 'sign') x.state = c.signature ? 'done' : before.some((b) => b.missing.length) ? 'lock' : 'todo';
    else x.state = x.missing.length ? (tried ? 'miss' : 'todo') : x.soft && !(c.seen || []).includes(x.id) ? 'todo' : 'done';
  });
  /* A step with nothing yet done shows its own state. Damage with no answer is to do, not done. */
  return out;
}

export function missingAll(st: StepStatus[]) { return st.filter((s) => s.id !== 'sign').flatMap((s) => s.missing); }
export function percent(st: StepStatus[]) {
  const total = st.length;
  const done = st.filter((s) => s.state === 'done').length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}
export function missingText(st: StepStatus[], config: Config) {
  const m = missingAll(st);
  return fill(config.wording.missing || '{n} things left. {list}', { n: m.length, list: m.slice(0, 3).map((x) => x.text).join('. ') + (m.length ? '.' : '') });
}

/* ---------------- The email subject (README, Email and PDF) ---------------- */
/** From the business (18 Dec): what the sheet says about "Sign now, do the full check later". */
export function signLaterNote(c: Check): string {
  if (c.signLater === 'waiting') return 'Signatures only, taken at drop-off. The full check hasn’t been carried out yet and is to follow.';
  if (c.signLater === 'done' && c.dropOff) return 'Signatures taken at drop-off on ' + new Date(c.dropOff.at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + '. Full check now done.';
  return '';
}
export function subjectFor(c: Check, config: Config) {
  if (c.signLater === 'waiting') return 'Signatures only, full check to follow · ' + dirWord(c.direction) + ' · ' + (noStc(c) ? (c.cNo || c.chassisNo || 'No STC number') : 'STC ' + c.stcNo) + (c.customer ? ' · ' + c.customer : '');
  const nd = c.pins.filter((p) => !p.removedAt && p.status === 'new').length;
  /* New stock has no STC number yet, so the subject says it is needed. */
  return fill(config.email.subject, {
    direction: dirWord(c.direction), stc: noStc(c) ? 'number needed' : c.stcNo, c: c.cNo || '', customer: c.customer || (isNewStock(c) ? 'No supplier' : 'No customer'),
    date: new Date(c.signedAt || c.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    damage: nd ? nd + ' new damage' : 'no new damage',
  }).replace(' ()', '');
}

/* From the business: a check in of a trailer the stock sheet still has with the supplier is its delivery, said as good news. */
export const DELIVERY_TITLE = 'Taking delivery from the supplier';
export const DELIVERY_BODY = 'The stock sheet has this trailer with the supplier. This check in records it arriving with us.';

/* ---------------- Damage placed from the checklist ---------------- */

/** Where a general item sits on the trailer drawings, for items that are always in the same place,
    from the business: answering Damaged puts the mark there, asking first which side, or which
    left or right at the rear, where it could be either. Points are on the 640 by 220 drawings
    (nearside; the offside is its mirror) and land on the part as drawn. Items that move about
    (plates, lights and markers along the side, anything inside) are not here: the person taps. */
export type ItemPlace =
  | { ask: 'side'; x: number; y: number; name: string }
  | { ask: 'leftright'; view: 'rear' | 'front'; left: [number, number]; right: [number, number]; name: [string, string] }
  | { ask: null; view: 'rear' | 'front'; x: number; y: number; name: string };
export const ITEM_PLACES: Record<string, ItemPlace> = {
  sideguards: { ask: 'side', x: 0.5, y: 0.786, name: 'sideguard' },
  mud_wings_flaps: { ask: 'side', x: 0.84, y: 0.75, name: 'mud wings' },
  landing_gear: { ask: 'side', x: 0.234, y: 0.8, name: 'landing gear' },
  chassis: { ask: 'side', x: 0.5, y: 0.7, name: 'chassis' },
  body_curtains: { ask: 'side', x: 0.5, y: 0.35, name: 'body / curtains' },
  rear_lights: { ask: 'leftright', view: 'rear', left: [0.418, 0.705], right: [0.581, 0.705], name: ['left lamp', 'right lamp'] },
  rear_doors: { ask: 'leftright', view: 'rear', left: [0.457, 0.39], right: [0.543, 0.39], name: ['left door', 'right door'] },
  rear_under_run: { ask: null, view: 'rear', x: 0.5, y: 0.82, name: 'under run' },
  tail_lift: { ask: null, view: 'rear', x: 0.5, y: 0.74, name: 'tail lift' },
  couplings: { ask: null, view: 'front', x: 0.5, y: 0.8, name: 'couplings' },
  din_plugs: { ask: null, view: 'front', x: 0.5, y: 0.8, name: 'DIN plugs' },
  king_pin_plate: { ask: null, view: 'front', x: 0.5, y: 0.8, name: 'king pin' },
  drawbar_coupling: { ask: null, view: 'front', x: 0.5, y: 0.8, name: 'drawbar coupling' },
};
/** The place for an item, or null where the person should tap: side places only fit the trailer drawing. */
export function itemPlace(itemId: string, drawing: string): ItemPlace | null {
  const p = ITEM_PLACES[itemId];
  if (!p) return null;
  if (p.ask === 'side' && drawing !== 'trailer') return null;
  return p;
}
