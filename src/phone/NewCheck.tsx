/* Starting a check: source/04 s1 (out or in), source/06 S_stock A to D (which trailer,
   two matches, not your trailer, what the stock sheet flags), source/05 S_states dup
   (duplicate stopped) and S_edge e2 (trailer not found). */
import { Fragment, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { css } from '../kit/css';
import { btn, footer, scroll, topbar, banner, sheet, stepRow, fleet, sg, kv, ic, saveInd } from '../kit/kit';
import { N, W, BL, MU, A, G, N05, PT, MO, A1 } from '../kit/tokens';
import { db, kvGet } from '../lib/db';
import { findExact, findStarting, findClose, repName, isMine, normKey, type Found } from '../lib/trailers';
import { useSession } from '../lib/session';
import { DEFAULT_DEPOT, depots } from '../lib/depots';
import { useConfig, getConfig, signLaterOn } from '../lib/config';
import { DELIVERY_TITLE, DELIVERY_BODY, detectType, typeName, stcLabel, tailLiftFitted, rearDoorsFitted, motExpired, dirWord, steps as stepList, percent, lineName, lineText } from '../lib/check';
import { dayMonYear, time, started } from '../lib/format';
import { fill } from '../data/defaults';
import { uuid } from '../lib/ids';
import type { Check, Direction, Trailer, TrailerTypeId, OldPin } from '../data/types';
import { screen } from './Places';
import { useOnline } from './useCheck';

export function ChooseDirection() {
  const nav = useNavigate();
  const cards: [Direction, string, string, string][] = [['OUT', 'Check out', 'It’s leaving us', 'send'], ['IN', 'Check in', 'It’s coming in to us', 'undo']];
  return (
    <div style={css(screen)}>
      {topbar('New check', { close: true, onBack: () => nav('/') })}
      {scroll(<>
        <div style={css('font-family:' + PT + ';font-weight:800;font-size:26px;letter-spacing:-0.03em')}>Is the trailer going out or coming back?</div>
        <div style={css('display:flex;flex-direction:column;gap:12px')}>
          {cards.map((c) => (
            <button key={c[0]} type="button" className="k-tap k-reset" onClick={() => nav('/new/' + c[0].toLowerCase())}
              style={css('min-height:120px;padding:18px;border-radius:12px;border:2px solid ' + N + ';background:' + W + ';display:flex;align-items:center;gap:16px;width:100%;color:' + N)}>
              <span style={css('width:60px;height:60px;border-radius:10px;background:' + N05 + ';display:flex;align-items:center;justify-content:center')}>{ic(c[3], 32, N)}</span>
              <span><span style={css('display:block;font-family:' + PT + ';font-weight:800;font-size:24px')}>{c[1]}</span><span style={css('font-size:16px;color:' + MU)}>{c[2]}</span></span>
            </button>
          ))}
        </div>
        <div style={css('font-size:15px;color:' + MU + ';line-height:1.45')}>Not sure? If the customer is collecting it, it&rsquo;s a check out.</div>
      </>)}
    </div>
  );
}

/* From the business: straight after check in or check out, trailer sales or rental. Drawn like the cards above. */
export function ChooseLine() {
  const nav = useNavigate();
  const { dir } = useParams();
  const direction: Direction = dir === 'in' ? 'IN' : 'OUT';
  const cards: ['sales' | 'rental', string][] = [['sales', 'truck'], ['rental', 'clock']];
  return (
    <div style={css(screen)}>
      {topbar(dirWord(direction), { onBack: () => nav('/new') })}
      {scroll(<>
        <div style={css('font-family:' + PT + ';font-weight:800;font-size:26px;letter-spacing:-0.03em')}>Trailer sales or rental?</div>
        <div style={css('display:flex;flex-direction:column;gap:12px')}>
          {cards.map((c) => (
            <button key={c[0]} type="button" className="k-tap k-reset" onClick={() => nav('/new/' + (dir === 'in' ? 'in' : 'out') + '/' + c[0])}
              style={css('min-height:120px;padding:18px;border-radius:12px;border:2px solid ' + N + ';background:' + W + ';display:flex;align-items:center;gap:16px;width:100%;color:' + N + ';text-align:left')}>
              <span style={css('flex:none;width:60px;height:60px;border-radius:10px;background:' + N05 + ';display:flex;align-items:center;justify-content:center')}>{ic(c[1], 32, N)}</span>
              <span><span style={css('display:block;font-family:' + PT + ';font-weight:800;font-size:24px')}>{lineName(c[0])}</span><span style={css('font-size:16px;color:' + MU)}>{lineText(direction, c[0])}</span></span>
            </button>
          ))}
        </div>
      </>)}
    </div>
  );
}

/* The match card (source/06 trailerMatch), built from the real stock sheet row. */
export function trailerMatch(f: Found, o: { warn?: boolean; rep?: string | null; mine?: boolean; plain?: boolean } = {}) {
  const t = f.t;
  if (t.no_stc) o = { ...o, warn: true };
  const cfg = getConfig().config;
  const type = detectType(t, cfg);
  const axleWord = t.axle_count === 3 ? 'tri axle' : t.axle_count === 2 ? 'tandem axle' : t.axle_count === 1 ? 'single axle' : '';
  const rows: [string, string, string?][] = [];
  if (t.no_stc) rows.push(['STC number', 'None yet', A]);
  if (t.c_no) rows.push(['C number', t.c_no]);
  if (t.side_aperture) rows.push(['Side aperture', t.side_aperture]);
  if (t.colour) rows.push(['Colour', t.colour]);
  if (t.door_type) rows.push(['Doors', t.door_type]);
  if (t.axle_type || axleWord) rows.push(['Axles', [t.axle_type, axleWord].filter(Boolean).join(', ')]);
  rows.push(['MOT', t.mot_date ? dayMonYear(t.mot_date) : t.mot_text || 'Not on the sheet']);
  if (t.location) rows.push(['Location', t.location]);
  if (o.rep !== undefined && o.rep !== null) rows.push(['Sales rep', o.rep + (o.mine ? ' (you)' : ''), o.mine || o.plain ? '' : A]);
  if (t.on_hire && t.hire_customer) rows.push(['On hire to', t.hire_customer]);
  return (
    <div style={css('border:2px solid ' + (o.warn ? A : G) + ';border-radius:10px;background:' + W + ';padding:16px')}>
      <div style={css('display:flex;justify-content:space-between;align-items:center;gap:10px')}>{fleet(stcLabel(t.stc_no))}{sg(o.warn ? 'warn' : 'done', 30)}</div>
      <div style={css('font-size:13px;color:' + MU + ';margin-top:8px')}>Found by {f.by}</div>
      <div style={css('font-family:' + PT + ';font-weight:800;font-size:20px;margin-top:6px')}>{[t.year, t.make, (t.description && t.description.length < 40 ? t.description : typeName(type, cfg).toLowerCase())].filter(Boolean).join(' ')}</div>
      {kv(rows)}
    </div>
  );
}

/* A typed STC number is kept as the stock sheet keeps it, digits only, so "STC 999123" is not shown as "STC STC 999123". */
const typedNo = (q: string) => { const v = q.trim().toUpperCase().replace(/\s+/g, ' '); return /^STC\s?\d+$/.test(v) ? v.replace(/\D/g, '') : v; };

/** The stock sheet still has the trailer with the supplier: it has never reached us. */
const atSupplier = (t: Trailer) => !!t.location && /supplier/i.test(t.location);

type Stage = 'find' | 'flags' | 'notmine' | 'dup' | 'notfound' | 'nostc' | 'again' | 'soldbefore' | 'newstc' | 'how';
type Gate = 'soldbefore' | 'nostc' | 'again' | 'notmine' | 'flags';
interface Last { at: string; by: string | null; ref: string | null; direction: Direction }

/** The last check that went off for a trailer, from this phone or the office, whichever is newer. */
async function lastDone(key: string): Promise<Last | null> {
  /* "STC 999123", "STC999123" and "999123" are the same trailer. */
  const k = normKey(key.replace(/^NOSTC-/, ''));
  const same = (x: string) => normKey(x.replace(/^NOSTC-/, '')) === k;
  const mine = (await db.checks.filter((c) => same(c.stcNo) && c.status !== 'draft' && !!c.sentAt).toArray())
    .sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || ''))[0];
  const office = (await db.lastChecks.filter((x) => same(x.stc_no)).toArray()).sort((a, b) => b.sent_at.localeCompare(a.sent_at))[0];
  const a: Last | null = mine ? { at: mine.sentAt!, by: mine.userName, ref: mine.ref, direction: mine.direction } : null;
  const b: Last | null = office ? { at: office.sent_at, by: office.person_name || null, ref: office.ref || null, direction: office.direction as Direction } : null;
  if (!a) return b;
  if (!b) return a;
  return a.at >= b.at ? a : b;
}

/* Check out and check in share this screen, so switching between them starts it afresh. */
export function FindTrailer() {
  const { dir, line } = useParams();
  return <Find key={dir + '/' + line} />;
}

function Find() {
  const { dir, line: ln } = useParams();
  const direction: Direction = dir === 'in' ? 'IN' : 'OUT';
  const line: 'sales' | 'rental' = ln === 'sales' ? 'sales' : 'rental';
  const nav = useNavigate();
  const { user } = useSession();
  const { config, number, sites } = useConfig();
  const [depot, setDepot] = useState(DEFAULT_DEPOT);
  const [pickDepot, setPickDepot] = useState(false);
  const [otherDepot, setOtherDepot] = useState<string | null>(null);
  const online = useOnline();
  const [q, setQ] = useState('');
  const [exact, setExact] = useState<Found[] | null>(null);
  const [starting, setStarting] = useState<Found[]>([]);
  const [close, setClose] = useState<Found[]>([]);
  const [pick, setPick] = useState<Found | null>(null);
  const [stage, setStage] = useState<Stage>('find');
  const [dup, setDup] = useState<Check | null>(null);
  const [passed, setPassed] = useState<Gate[]>([]);
  const [last, setLast] = useState<Last | null>(null);
  const [typing, setTyping] = useState(false);
  const [people, setPeople] = useState<{ name: string; aliases: string[] }[]>([]);
  const [count, setCount] = useState<number | null>(null);
  /* From the business: checking in newly-purchased stock makes a new record. It has no STC number yet,
     so it is found, or started, by its chassis number and C number. */
  const newStock = direction === 'IN' && line === 'sales';
  const [chassis, setChassis] = useState('');
  const [cnum, setCnum] = useState('');
  useEffect(() => { if (newStock) setQ(chassis.trim() || cnum.trim()); }, [newStock, chassis, cnum]);
  /* From the business: a trailer we sold, being bought back. Whether its old STC number is kept, or a new one given. */
  const rebuy = useRef<Check['rebought']>(null);
  const [newStc, setNewStc] = useState('');
  const boughtBack = (t: Trailer | undefined | null) => newStock && !!t?.sold;
  useEffect(() => { kvGet<{ name: string; aliases: string[] }[]>('people').then((p) => setPeople(p || [])); db.trailers.count().then(setCount); }, []);

  useEffect(() => {
    let on = true;
    const t = setTimeout(async () => {
      let [e, s] = await Promise.all([findExact(q), findStarting(q)]);
      if (newStock) {
        /* Either number finds it; nothing is suggested from part of a number. */
        const more = cnum.trim() && chassis.trim() ? await findExact(cnum) : [];
        e = [...e, ...more.filter((m) => !e.some((x) => x.t.stc_no === m.t.stc_no))];
        s = [];
      }
      if (!on) return;
      setExact(q.trim() ? e : null); setStarting(s);
      if (e.length === 1) setPick(e[0]); else setPick(null);
      setClose(q.trim() && !e.length && !s.length && !newStock ? await findClose(q) : []);
    }, 150);
    return () => { on = false; clearTimeout(t); };
  }, [q, cnum]); // eslint-disable-line

  if (!user) return null;
  const me = { name: user.name, aliases: user.aliases };
  const site = depot;
  const depotList = depots(sites);
  const isOther = !depotList.some((d) => d.name === depot);

  function person(rep: string) {
    const r = rep.toLowerCase();
    return people.find((x) => x.name.toLowerCase() === r || x.name.split(' ')[0].toLowerCase() === r.split(' ')[0] || x.aliases.some((a) => a.toLowerCase() === r)) || null;
  }
  /* A rep the stock sheet names who is not set up in the app (someone who has left, or not added yet)
     gets no "not your trailer" prompt: there is nobody to tell. */
  const knownRep = (rep: string | null) => !!rep && !!person(rep);
  function fullName(rep: string) {
    const p = person(rep);
    return p ? p.name : rep;
  }

  function flagsFor(t: Trailer) {
    const out: { k: 'err' | 'warn'; title: string; body: string }[] = [];
    /* From the business: a trailer the stock sheet still has with the supplier shouldn't be here to
       check out. The sheet is typed by hand and can be behind, so this warns and never blocks. It also
       asks the confirm-the-trailer question, so that is not asked twice. */
    if (direction === 'OUT' && atSupplier(t)) {
      out.push({ k: 'warn', title: 'Stock sheet says this trailer hasn’t been delivered yet', body: 'It’s still with the supplier on the stock sheet. Check it’s here and this is the correct trailer. Carry on and the office will update the stock sheet.' });
    }
    if (direction === 'OUT' && motExpired(t)) out.push({ k: 'err', title: t.mot_date ? 'MOT ran out on ' + dayMonYear(t.mot_date) : 'MOT has run out', body: 'It can’t go out on hire like this. Tell the workshop.' });
    /* A check in of a trailer still with the supplier is its delivery: expected, so nothing is said.
       Another of our yards is the wrong-site warning. */
    if (atSupplier(t)) {
      /* expected */
    } else if (t.location && !t.location.toLowerCase().includes(site.toLowerCase())) out.push({ k: 'warn', title: 'Stock sheet says ' + t.location, body: 'You’re at ' + site + '. Carry on and the office will update it.' });
    /* From the business: on a sales order, on the Sold List or out on hire, a check out is expected. Otherwise ask. Check ins never ask. */
    if (direction === 'OUT' && !(t.on_sales_order || t.sold || t.on_hire) && !atSupplier(t)) out.push({ k: 'warn', title: config.wording.unexpected_out, body: config.wording.unexpected_out_body });
    return out;
  }

  /* Each question is asked once, in this order, and only if it applies:
     no STC number yet, already done the same way last time, not your trailer, what the stock sheet flags. */
  async function confirm(f: Found | null, pass: Gate[] = []) {
    const key = f ? f.t.stc_no : typedNo(q);
    if (!pass.length) {
      rebuy.current = null; setNewStc('');
      /* Two checks of the same type on one trailer: the second is stopped (source/05 dup). */
      const open = await db.checks.filter((c) => normKey(c.stcNo.replace(/^NOSTC-/, '')) === normKey(key.replace(/^NOSTC-/, '')) && c.status === 'draft' && c.direction === direction).first();
      if (open) { setDup(open); setStage('dup'); return; }
    }
    const done = await lastDone(key);
    const rep = f ? repName(f.t, direction) : null;
    const gates: Gate[] = [];
    const back = boughtBack(f?.t);
    if (back) gates.push('soldbefore');
    if (f?.t.no_stc && !newStock) gates.push('nostc');
    /* From the business: a trailer checked out last time should be checked in next, and the other way round. */
    if (done && done.direction === direction) gates.push('again');
    /* A bought-back trailer's rep and yard on the sheet are from when we last had it: not asked about. */
    if (f && !back && rep && knownRep(rep) && !isMine(rep, me) && config.alerts.notYourTrailer !== false) gates.push('notmine');
    if (f && !back && flagsFor(f.t).length) gates.push('flags');
    const next = gates.find((g) => !pass.includes(g));
    setPassed(pass); setLast(done);
    if (next) { setStage(next); return; }
    if (!f) { setStage('notfound'); return; }
    await start(f.t, null, done);
  }

  /* From the business (18 Dec): while it's switched on, every check in or out first asks whether to do the full check now,
     or take the signatures now and do the full check later. */
  const howFor = useRef<{ t: Trailer | null; typedType: TrailerTypeId | null; done: Last | null } | null>(null);
  async function start(t: Trailer | null, typedType: TrailerTypeId | null, done: Last | null = last) {
    if (signLaterOn()) { howFor.current = { t, typedType, done }; setStage('how'); return; }
    await make(t, typedType, done, false);
  }
  async function make(t: Trailer | null, typedType: TrailerTypeId | null, done: Last | null, later: boolean) {
    const id = uuid();
    const now = new Date().toISOString();
    const type = typedType || detectType(t, config);
    const last = t ? await db.lastChecks.get(t.stc_no) : undefined;
    const oldPins: OldPin[] = (last?.pins || []).map((p, i) => ({ id: p.id, letter: String.fromCharCode(65 + i), view: p.view as OldPin['view'], x: p.x, y: p.y, zone: p.zone, type: p.type, note: p.note, since: p.since }));
    const back = boughtBack(t) ? rebuy.current : null;
    const rep = t && !back ? repName(t, direction) : null;
    const flags: Check['flags'] = {};
    if (t && rep && knownRep(rep) && !isMine(rep, me)) flags.notYourTrailer = fullName(rep);
    if (t && back) {
      /* Bought back: none of the sheet's flags apply, they're from when we last had it. */
      if (!back.keep && !back.newStc) flags.noStcNumber = true;
    } else if (t) {
      const fl = flagsFor(t);
      if (fl.some((x) => x.title.startsWith('MOT'))) flags.motExpired = t.mot_date || t.mot_text || 'expired';
      if (direction === 'OUT' && atSupplier(t)) flags.atSupplier = t.location || '';
      if (direction === 'IN' && atSupplier(t)) flags.delivery = true;
      else if (fl.some((x) => x.title.startsWith('Stock sheet says'))) flags.wrongSite = t.location || '';
      if (direction === 'OUT' && !(t.on_sales_order || t.sold || t.on_hire)) flags.unexpected = true;
    } else flags.notOnSheet = true;
    if (t?.no_stc || (!t && newStock)) flags.noStcNumber = true;
    if (done && done.direction === direction) flags.repeat = done.ref || done.at;
    /* On hire: going out, it goes to that customer; coming in, it comes back from them. */
    const hire = t?.on_hire && t.hire_customer;
    /* From the business: checking in, trailer sales is stock we have bought and rental is coming back from our customer. */
    const inReason: 'return' | 'new' | null = direction !== 'IN' ? null : line === 'sales' ? 'new' : 'return';
    const rent = line === 'rental';
    const c: Check = {
      id, ref: null, userId: user!.personId, userName: user!.name, userRole: user!.roleName, siteId: depotList.find((d) => d.name === site)?.id || '', siteName: site,
      direction, stcNo: back ? (back.keep ? t!.stc_no : back.newStc || 'NOSTC-' + normKey(t!.chassis_no || t!.c_no || chassis || cnum)) : t ? t.stc_no : newStock ? 'NOSTC-' + normKey(chassis || cnum) : typedNo(q), cNo: t?.c_no || (newStock && cnum.trim() ? cnum.trim().toUpperCase() : null),
      chassisNo: t ? t.chassis_no || null : newStock ? chassis.trim().toUpperCase() || null : null, onStockSheet: !!t, trailer: t, trailerType: type,
      axles: t?.axle_count || null, tailLift: tailLiftFitted(t), rearDoors: rearDoorsFitted(t),
      /* Bought back: most likely from the customer we sold it to. */
      customer: back ? t!.customer || '' : (inReason === 'new' ? t?.supplier : rent && hire ? t!.hire_customer : t?.customer) || '',
      customerSource: back ? (t!.customer ? 'stock' : 'typed') : inReason === 'new' ? (t?.supplier ? 'stock' : 'typed') : rent && hire ? 'fleet' : t?.customer ? 'stock' : 'typed',
      collectingReg: '', accountNo: '', orderNo: '',
      /* Hire details are for a trailer going out. Coming in, nothing is filled. */
      ratePerWeek: rent && direction === 'OUT' && hire && t!.hire_rate ? '£' + t!.hire_rate : '', rateSource: rent && direction === 'OUT' && hire && t!.hire_rate ? 'fleet' : 'typed', replacementValue: '',
      inReason: direction === 'IN' ? inReason : null, droppedOff: false, regBy: null, line, seen: [], rebought: back,
      flags, configVersion: number, status: 'draft', version: 1, parentId: null,
      damageAnswer: null, pins: [], oldPins, nextPin: 1, items: {}, tyres: {}, readings: {}, readingNotes: {}, straps: null, seal: '', doorsLock: false, cleanliness: null,
      signature: null, signedAt: null, notes: '', createdAt: now, updatedAt: now, sentAt: null, currentStep: 'trailer', corrections: [],
      signLater: later ? 'signing' : null,
    };
    await db.checks.put(c);
    nav('/check/' + id + '/trailer', { replace: true });
  }

  const match = pick || (exact && exact.length === 1 ? exact[0] : null);
  const bar = topbar('Which trailer?', { sub: dirWord(direction) + ' · ' + lineName(line), save: online ? 'saved' : 'off', onBack: () => (stage === 'find' ? nav('/new/' + dir) : setStage('find')) });
  const big = 'min-height:64px;display:flex;align-items:center;padding:0 16px;border-radius:8px;background:' + W + ';border:3px solid ' + N + ';font-family:' + MO + ';font-weight:800;font-size:24px;letter-spacing:0.04em;color:' + N + ';outline:none;width:100%';
  const field = newStock ? (
    <>
      <div style={css('font-size:15px;color:' + MU + ';line-height:1.45')}>A trailer we&rsquo;ve just bought won&rsquo;t have an STC number yet. Type its chassis number and C number: the office gives it an STC number from this check.</div>
      <label htmlFor="ch" style={css('font-weight:700;font-size:16px')}>Chassis number <span style={css('color:#CF2417')}>*</span></label>
      <input id="ch" autoFocus value={chassis} onChange={(e) => setChassis(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" style={css(big)} />
      <label htmlFor="cn" style={css('font-weight:700;font-size:16px')}>C number</label>
      <input id="cn" value={cnum} onChange={(e) => setCnum(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" placeholder="e.g. C10772" style={css(big)} />
    </>
  ) : (
    <>
      <label htmlFor="tn" style={css('font-weight:700;font-size:16px')}>Trailer number</label>
      <input id="tn" autoFocus value={q} onChange={(e) => setQ(e.target.value)} autoCapitalize="characters" autoComplete="off" inputMode="text" placeholder="e.g. C10772"
        style={css('min-height:64px;display:flex;align-items:center;padding:0 16px;border-radius:8px;background:' + W + ';border:3px solid ' + (exact && !exact.length && !starting.length ? '#CF2417' : N) + ';font-family:' + MO + ';font-weight:800;font-size:26px;letter-spacing:0.04em;color:' + N + ';outline:none;width:100%')} />
      <div style={css('font-size:14px;color:' + MU + ';margin-top:-4px')}>Any number works: STC, C, chassis, ministry or supplier.</div>
    </>
  );

  if (stage === 'dup' && dup) {
    const p = percent(stepList(dup, getConfig().config, []));
    return (
      <div style={css(screen)}>
        {bar}{scroll(<div style={css('height:64px;border-radius:8px;border:3px solid ' + N + ';background:' + W + ';display:flex;align-items:center;padding:0 16px;font-family:' + MO + ';font-weight:800;font-size:26px')}>{q}</div>)}
        {sheet(<>
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px')}>There&rsquo;s already an unfinished {dirWord(direction).toLowerCase()} for {dup.cNo || stcLabel(dup.stcNo)}</div>
          <div style={css('font-size:17px;line-height:1.45')}>Started by {dup.userId === user.personId ? 'you' : dup.userName} {started(dup.createdAt).includes(':') ? 'at' : 'on'} {started(dup.createdAt)}, {p.done} of {p.total} steps done.</div>
          {btn('Carry on with that one', 'p', { onClick: () => nav('/check/' + dup.id, { replace: true }) })}
          {btn('Start again (deletes it)', 'dg', { h: 56, onClick: async () => { await db.checks.delete(dup.id); await db.photos.where('checkId').equals(dup.id).modify({ removedAt: new Date().toISOString() }); setDup(null); setStage('find'); } })}
        </>, { onClose: () => setStage('find') })}
      </div>
    );
  }

  /* From the business: a trailer we sold, being bought back. Say what it was, then ask about its STC number. */
  if ((stage === 'soldbefore' || stage === 'newstc') && match) {
    const t = match.t, old = stcLabel(t.stc_no);
    const head = css('font-family:' + PT + ';font-weight:800;font-size:22px;letter-spacing:-0.02em');
    const para = css('font-size:16px;line-height:1.45');
    const back = (keep: boolean, num: string | null) => {
      rebuy.current = { oldStc: t.stc_no, soldTo: t.customer || '', soldOn: t.sold_date || null, keep, newStc: num };
      confirm(match, [...passed, 'soldbefore']);
    };
    const typed = newStc.replace(/\D/g, '');
    const valid = /^\d{5,7}$/.test(typed);
    return (
      <div style={css(screen)}>
        {bar}
        {scroll(trailerMatch(match, { plain: true }), 'gap:10px')}
        {stage === 'soldbefore' ? sheet(<>
          <div style={head}>We&rsquo;ve sold this trailer before</div>
          <div style={para}>{t.c_no || t.chassis_no || 'It'} was sold{t.customer ? <> to <b>{t.customer}</b></> : null}{t.sold_date ? <> on <b>{dayMonYear(t.sold_date)}</b></> : null}.</div>
          <div style={para}>We had it in stock as <b>{old}</b>.</div>
          <div style={css('font-size:17px;font-weight:700;line-height:1.4')}>Are we keeping {old}, or giving it a new STC number?</div>
          {btn('Keep ' + old, 'p', { onClick: () => back(true, null) })}
          {btn('Give it a new STC number', 's', { onClick: () => { setNewStc(''); setStage('newstc'); } })}
          {btn('Pick another trailer', 'g', { h: 56, onClick: () => { setStage('find'); setPassed([]); } })}
        </>, { onClose: () => { setStage('find'); setPassed([]); }, label: 'Sold before' }) : sheet(<>
          <div style={head}>Do you know the new STC number?</div>
          <div style={para}>If you do, type it in. If not, carry on and the office will give it one. {old} won&rsquo;t be used again.</div>
          <label htmlFor="newstc" style={css('font-weight:700;font-size:16px')}>New STC number</label>
          <input id="newstc" autoFocus value={newStc} onChange={(e) => setNewStc(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="e.g. 146012"
            style={css('min-height:64px;padding:0 16px;border-radius:8px;background:' + W + ';border:3px solid ' + N + ';font-family:' + MO + ';font-weight:800;font-size:24px;letter-spacing:0.04em;color:' + N + ';outline:none;width:100%')} />
          {valid && typed === t.stc_no.replace(/\D/g, '') ? banner('warn', 'That’s the old STC number', 'To keep it, go back and choose Keep ' + old + '.') : null}
          {valid && typed !== t.stc_no.replace(/\D/g, '')
            ? btn('Use STC ' + typed, 'p', { onClick: () => back(false, typed) })
            : btn('Use this number', 'dis', { title: valid ? 'That’s the old STC number' : 'Type the new STC number first, 5 to 7 digits' })}
          {btn('I don’t know it', 's', { onClick: () => back(false, null) })}
          {btn('Back', 'g', { h: 56, onClick: () => setStage('soldbefore') })}
        </>, { onClose: () => setStage('soldbefore'), label: 'New STC number' })}
      </div>
    );
  }

  if (stage === 'how' && howFor.current) {
    const h = howFor.current;
    const label = h.t ? stcLabel(h.t.stc_no) : (cnum.trim() || chassis.trim() || typedNo(q)).toUpperCase();
    return (
      <div style={css(screen)}>
        {bar}
        {scroll(h.t ? trailerMatch({ t: h.t } as Found) : null, 'gap:10px')}
        {sheet(<>
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px;letter-spacing:-0.02em')}>{dirWord(direction)} {label}</div>
          <div style={css('font-size:16px;line-height:1.45')}>Do the full check now, or take the signatures now and come back to do the full check later?</div>
          {btn('Full check now', 'p', { onClick: () => { howFor.current = null; void make(h.t, h.typedType, h.done, false); } })}
          {btn('Sign now, do the full check later', 's', { onClick: () => { howFor.current = null; void make(h.t, h.typedType, h.done, true); } })}
          <div style={css('font-size:14px;color:' + MU + ';line-height:1.45')}>Sign now: the driver and you sign, and the check waits in Unfinished for anyone to finish.</div>
        </>, { onClose: () => { howFor.current = null; setStage('find'); setPassed([]); }, label: 'Full check now or later' })}
      </div>
    );
  }

  if (stage === 'nostc' && match) {
    return (
      <div style={css(screen)}>
        {bar}
        {scroll(trailerMatch(match, { warn: true }), 'gap:10px')}
        {sheet(<>
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px;letter-spacing:-0.02em')}>No STC number yet</div>
          <div style={css('font-size:16px;line-height:1.45')}>The stock sheet has {stcLabel(match.t.stc_no)}{match.t.tab ? ' on ' + match.t.tab : ''} with no STC number. A trailer usually needs its STC number before it&rsquo;s {direction === 'IN' ? 'checked in' : 'checked out'}.</div>
          <div style={css('font-size:16px;line-height:1.45')}>Ask the office to add it to the stock sheet, then search again.</div>
          {btn('Pick another trailer', 'p', { onClick: () => { setStage('find'); setQ(''); setPassed([]); } })}
          {btn('Carry on without one', 's', { h: 56, onClick: () => confirm(match, [...passed, 'nostc']) })}
        </>, { onClose: () => { setStage('find'); setPassed([]); }, label: 'No STC number yet' })}
      </div>
    );
  }

  if (stage === 'again' && last) {
    const shown = match ? (match.t.c_no || stcLabel(match.t.stc_no)) : stcLabel(typedNo(q));
    const other = direction === 'OUT' ? 'checked in' : 'checked out';
    return (
      <div style={css(screen)}>
        {bar}
        {scroll(match ? trailerMatch(match, { warn: true }) : <div style={css('height:64px;border-radius:8px;border:3px solid ' + N + ';background:' + W + ';display:flex;align-items:center;padding:0 16px;font-family:' + MO + ';font-weight:800;font-size:26px')}>{q}</div>, 'gap:10px')}
        {sheet(<>
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px;letter-spacing:-0.02em')}>{shown} was {direction === 'OUT' ? 'checked out' : 'checked in'} on {dayMonYear(last.at)} at {time(last.at)}</div>
          <div style={css('font-size:16px;line-height:1.45')}>{last.by ? 'By ' + (last.by === user.name ? 'you' : last.by) : 'From this app'}{last.ref ? ', ref ' + last.ref : ''}. It hasn&rsquo;t been {other} since.</div>
          <div style={css('font-size:16px;line-height:1.45')}>Carry on only if this is a new {dirWord(direction).toLowerCase()}. The office will see it flagged.</div>
          {btn('Pick another trailer', 'p', { onClick: () => { setStage('find'); setQ(''); setPassed([]); } })}
          {btn('Carry on anyway', 's', { h: 56, onClick: () => confirm(match, [...passed, 'again']) })}
        </>, { onClose: () => { setStage('find'); setPassed([]); }, label: 'Already done' })}
      </div>
    );
  }

  if (stage === 'notfound' || typing) {
    return (
      <div style={css(screen)}>
        {bar}
        {scroll(<>
          <div style={css('height:64px;border-radius:8px;border:3px solid #CF2417;background:' + W + ';display:flex;align-items:center;padding:0 16px;font-family:' + MO + ';font-weight:800;font-size:26px')}>{q}</div>
          {banner('warn', 'Not on the stock sheet', 'The check can still go ahead. The office will see it flagged "Not on stock sheet".')}
        </>)}
        {sheet(<>
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px')}>Trailer type</div>
          {config.trailerTypes.map((t) => (
            <button key={t.id} type="button" className="k-tap k-reset" onClick={() => start(null, t.id)}
              style={css('min-height:60px;display:flex;align-items:center;gap:14px;padding:0 6px;border-bottom:1px solid ' + BL + ';font-size:18px;font-weight:500;background:transparent;border-left:0;border-right:0;border-top:0;width:100%;color:' + N)}>
              <span style={css('width:26px;height:26px;border-radius:50%;border:2px solid #A3A39D')} />{t.name}
            </button>
          ))}
        </>, { onClose: () => { setTyping(false); setStage('find'); }, label: 'Trailer type' })}
      </div>
    );
  }

  if (stage === 'notmine' && match) {
    const rep = repName(match.t, direction)!;
    const full = fullName(rep);
    return (
      <div style={css(screen)}>
        {topbar('Which trailer?', { sub: dirWord(direction), onBack: () => setStage('find') })}
        {scroll(trailerMatch(match, { rep: full, warn: true }), 'gap:10px')}
        {sheet(<>
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px;letter-spacing:-0.02em')}>{fill(config.wording.not_your_trailer, { rep: full })}</div>
          <div style={css('font-size:16px;line-height:1.45;margin-top:8px')}>The stock sheet has {full.split(' ')[0]} as the sales rep for {stcLabel(match.t.stc_no)}. You&rsquo;re signed in as {user.name}.</div>
          <div style={css('font-size:16px;line-height:1.45;margin-top:8px')}>{dirWord(direction).replace('Check', 'Check it')} anyway?</div>
          <div style={css('display:flex;flex-direction:column;gap:10px;margin-top:18px')}>
            {btn('Yes, carry on', 'p', { onClick: () => confirm(match, [...passed, 'notmine']) })}
            {btn('Pick another trailer', 's', { onClick: () => { setStage('find'); setQ(''); setPassed([]); } })}
          </div>
          <div style={css('font-size:13px;color:' + MU + ';margin-top:12px')}>If you carry on, {full.split(' ')[0]} gets a message and it&rsquo;s noted on the record.</div>
        </>, { onClose: () => setStage('find') })}
      </div>
    );
  }

  if (stage === 'flags' && match) {
    return (
      <div style={css(screen)}>
        {bar}
        {scroll(<>{flagsFor(match.t).map((f, i) => <div key={i}>{banner(f.k, f.title, f.body)}</div>)}</>, 'gap:10px')}
        {footer(<>{btn('Carry on anyway', 's', { onClick: () => confirm(match, [...passed, 'flags']) })}{btn('Pick another trailer', 'g', { onClick: () => { setStage('find'); setQ(''); setPassed([]); } })}</>)}
      </div>
    );
  }

  /* Find (A), more than one match (B), not found with close matches (e2). */
  const many = exact && exact.length > 1 ? exact : null;
  const none = !!q.trim() && exact !== null && !exact.length && !starting.length;
  return (
    <div style={css(screen)}>
      {bar}
      {scroll(<>
        <div style={css('display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:56px;padding:0 6px 0 14px;border-radius:8px;background:' + W + ';border:1px solid ' + BL)}>
          <div style={css('font-size:16px')}>Depot: <b>{depot}</b></div>
          <button type="button" className="k-tap k-reset" onClick={() => setPickDepot(true)} aria-label={'Change depot, now ' + depot}
            style={css('min-height:48px;padding:0 12px;background:transparent;border:0;color:' + N + ';font-weight:700;font-size:16px;text-decoration:underline')}>Change</button>
        </div>
        {pickDepot ? sheet(<>
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px')}>Which depot?</div>
          {otherDepot === null ? <>
            {depotList.map((d) => <Fragment key={d.name}>{btn(d.name, depot === d.name ? 'p' : 's', { h: 56, ...(depot === d.name ? { ic: 'tick' } : {}), onClick: () => { setDepot(d.name); setPickDepot(false); } })}</Fragment>)}
            {btn(isOther ? 'Other: ' + depot : 'Other', isOther ? 'p' : 's', { h: 56, ...(isOther ? { ic: 'tick' } : {}), onClick: () => setOtherDepot(isOther ? depot : '') })}
          </> : <>
            <label htmlFor="od" style={css('font-weight:700;font-size:16px')}>Where are you?</label>
            <input id="od" autoFocus value={otherDepot} onChange={(e) => setOtherDepot(e.target.value)} placeholder="Customer's yard, town or address"
              onKeyDown={(e) => { if (e.key === 'Enter' && otherDepot.trim()) { setDepot(otherDepot.trim()); setOtherDepot(null); setPickDepot(false); } }}
              style={css('min-height:56px;padding:0 14px;border-radius:8px;background:' + W + ';border:3px solid ' + N + ';font-size:18px;font-family:inherit;color:' + N + ';outline:none;width:100%')} />
            {btn('Use this place', 'p', { onClick: () => { setDepot(otherDepot.trim()); setOtherDepot(null); setPickDepot(false); }, ...(otherDepot.trim() ? {} : { title: 'Type where you are first' }) })}
            {btn('Back to the list', 'g', { h: 56, onClick: () => setOtherDepot(null) })}
          </>}
        </>, { onClose: () => { setOtherDepot(null); setPickDepot(false); } }) : null}
        {count === 0 ? banner('warn', 'The stock sheet isn’t on this phone yet', online ? 'It’s downloading. Give it a few seconds.' : 'Find signal so it can download. You can still type the trailer in.') : null}
        {field}
        {many ? <>
          <div style={css('font-weight:700;font-size:16px')}>{many.length} trailers match. Which one?</div>
          {many.map((f) => (
            <button key={f.t.stc_no} type="button" className="k-tap k-reset" onClick={() => { setPick(f); }}
              style={css('min-height:72px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:8px;background:' + W + ';border:2px solid ' + (pick === f ? N : BL) + ';font-size:15px;line-height:1.35;width:100%;color:' + N + ';text-align:left')}>
              <span><b>{stcLabel(f.t.stc_no)}</b> &middot; {f.by === 'C number' ? f.matched : f.by.replace(' number', '').replace(/^./, (x) => x.toUpperCase()) + ' ' + f.matched}<br />
                <span style={css('color:' + MU)}>{[f.t.year, f.t.make, f.t.model].filter(Boolean).join(' ')}{f.t.colour ? ' · ' + f.t.colour : ''}</span></span>{ic('chev', 20)}
            </button>
          ))}
          <div style={css('font-size:14px;color:' + MU)}>Each result says which number matched, so a C number and a ministry number that look alike can&rsquo;t be mixed up.</div>
        </> : null}
        {!many && match ? trailerMatch(match, { rep: repName(match.t, direction) ? fullName(repName(match.t, direction)!) : undefined, mine: !!repName(match.t, direction) && isMine(repName(match.t, direction)!, me), plain: !knownRep(repName(match.t, direction)) }) : null}
        {!many && match && direction === 'IN' && atSupplier(match.t) ? banner('ok', DELIVERY_TITLE, DELIVERY_BODY) : null}
        {!many && !match && starting.length ? (
          <div style={css('margin-top:6px;border:1px solid ' + BL + ';border-radius:8px;background:' + W + ';overflow:hidden')}>
            {starting.map((f, i) => {
              const key = q.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
              const shown = f.matched.toUpperCase();
              const at = shown.replace(/[^A-Z0-9]/g, '').indexOf(key.replace(/^(STC|C)(?=\d)/, ''));
              return (
                <button key={f.t.stc_no} type="button" className="k-tap k-reset" onClick={() => setQ(f.matched)}
                  style={css('min-height:64px;display:flex;align-items:center;gap:12px;padding:10px 16px;width:100%;background:transparent;border:0;color:' + N + ';text-align:left;' + (i ? 'border-top:1px solid ' + BL : ''))}>
                  <span style={css('font-family:' + MO + ';font-weight:800;font-size:20px')}>{at >= 0 ? <><b style={css('background:' + A1)}>{shown.slice(0, at + key.replace(/^(STC|C)(?=\d)/, '').length)}</b>{shown.slice(at + key.replace(/^(STC|C)(?=\d)/, '').length)}</> : shown}</span>
                  <span style={css('flex:1;font-size:14px;color:' + MU + ';line-height:1.3')}>{typeName(detectType(f.t, config), config)}{f.t.location ? ' · ' + f.t.location : ''}<br />{f.t.on_hire ? 'Out to ' + (f.t.hire_customer || 'a customer') : stcLabel(f.t.stc_no)}</span>{ic('chev', 22, MU)}
                </button>
              );
            })}
          </div>
        ) : null}
        {none && newStock ? banner('ok', 'New to the stock sheet', 'Carry on and pick the trailer type. Head office will add it to the stock sheet and give it an STC number.') : null}
        {none && !newStock ? <>
          {banner('err', q.trim().toUpperCase() + ' isn’t on the fleet list', 'Check the number on the front of the trailer.' + (close.length ? ' Did you mean one of these?' : ''))}
          {close.map((f) => <div key={f.t.stc_no}>{stepRow(f.matched, typeName(detectType(f.t, config), config) + (f.t.on_hire ? ' · out to ' + (f.t.hire_customer || 'a customer') : f.t.location ? ' · ' + f.t.location : ''), 'todo', { onClick: () => setQ(f.matched) })}</div>)}
        </> : null}
      </>, 'gap:10px')}
      {footer(match
        ? btn('Yes, this is the trailer', 'p', { onClick: () => confirm(match) })
        : newStock
          ? (chassis.trim() ? btn('Carry on: new trailer', 'p', { onClick: () => confirm(null) }) : btn('Type the chassis number', 'p', { title: 'Type the chassis number first', onClick: () => document.getElementById('ch')?.focus() }))
        : none
          ? btn('Trailer not on the list', 's', { h: 56, onClick: () => confirm(null) })
          : btn(many ? 'Pick one of them' : 'Type the trailer number', 'p', { title: 'Type a number first', onClick: () => document.getElementById('tn')?.focus() }))}
    </div>
  );
}
void saveInd;
