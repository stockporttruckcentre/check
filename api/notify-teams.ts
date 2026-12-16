/* Tells the office in Teams that a check has been sent. From the business: staff can't have their
   STC email on a personal phone, so the phone doesn't email the check. The database calls this when
   a check becomes sent (supabase/migrations/020_teams_notify.sql), and this posts a card into the
   Teams chat whose workflow link is in Vercel's TEAMS_WEBHOOK_URL. "Download the check" downloads
   the zip and the check sheet straight away without signing in (src/phone/Pack.tsx), using the
   check's own pack_token; "Open in the app" opens it in History.

   The call must carry NOTIFY_KEY, which only the database has. Until TEAMS_WEBHOOK_URL is set,
   nothing is posted and the call still counts as handled, so old checks don't flood the chat later. */
import { timingSafeEqual } from 'node:crypto';

const APP = 'https://stc-trailer-check.vercel.app';

interface Body {
  id?: string; token?: string | null; ref?: string | null; version?: number | null; direction?: string | null; line?: string | null;
  inReason?: string | null; stc?: string | null; cNo?: string | null; chassis?: string | null;
  customer?: string | null; by?: string | null; site?: string | null; sentAt?: string | null;
  newDamage?: number | null; isTest?: boolean | null; reminder?: boolean | null;
}
interface Req { method?: string; headers: Record<string, string | string[] | undefined>; body?: Body }
interface Res { status: (n: number) => Res; json: (b: unknown) => void }

export const config = { maxDuration: 30 };

function sameKey(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const noStc = (b: Body) => !b.stc || b.stc.startsWith('NOSTC-');

/* The words are the app's own: Check in, Check out, Trailer sales, Rental, Customer or Supplier. */
export function card(b: Body) {
  const dir = b.direction === 'OUT' ? 'Check out' : 'Check in';
  const trailer = noStc(b) ? (b.cNo || b.chassis || 'No STC number yet') : 'STC ' + b.stc;
  const party = b.direction === 'IN' && b.line === 'sales' ? 'Supplier' : 'Customer';
  const line = b.line === 'sales' ? 'Trailer sales' : b.line === 'rental' ? 'Rental' : '';
  const when = b.sentAt ? new Date(b.sentAt).toLocaleString('en-GB', { timeZone: 'Europe/London', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  const facts = [
    { title: party, value: b.customer || 'Not given' },
    line ? { title: 'Sales or rental', value: line } : null,
    { title: 'Site', value: b.site || 'Not given' },
    { title: 'Checked by', value: b.by || 'Not given' },
    { title: 'Sent', value: when },
    { title: 'New damage', value: b.newDamage ? String(b.newDamage) : 'None' },
    b.ref ? { title: 'Ref', value: b.ref + (b.version && b.version > 1 ? ', version ' + b.version : '') } : null,
  ].filter(Boolean);
  const body: unknown[] = [];
  /* From the business: a check nobody has downloaded a day after it was sent is posted again,
     marked important (supabase/migrations/022_teams_reminder.sql). */
  if (b.reminder) body.push({ type: 'Container', style: 'attention', bleed: true, items: [
    { type: 'TextBlock', text: 'Important: not downloaded yet', weight: 'Bolder', size: 'Medium', color: 'Attention', wrap: true },
    { type: 'TextBlock', text: 'Sent ' + when + ' and nobody has downloaded it.', wrap: true, spacing: 'None' },
  ] });
  body.push(
    { type: 'TextBlock', text: dir + ' · ' + trailer, weight: 'Bolder', size: 'Large', wrap: true },
    { type: 'FactSet', facts },
  );
  if (noStc(b)) body.push({ type: 'TextBlock', text: 'STC number needed. Head office to give it one.', color: 'Warning', weight: 'Bolder', wrap: true });
  if (b.isTest) body.push({ type: 'TextBlock', text: 'Marked as a test record.', isSubtle: true, wrap: true });
  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      contentUrl: null,
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.4',
        body,
        actions: [
          b.token && /^[0-9a-f]{48}$/.test(b.token)
            ? { type: 'Action.OpenUrl', title: 'Download the check', url: APP + '/pack/' + b.id + '?t=' + b.token, style: 'positive' }
            : null,
          { type: 'Action.OpenUrl', title: 'Open in the app', url: APP + '/history/' + b.id },
        ].filter(Boolean),
      },
    }],
  };
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Send with POST.' });
  const key = process.env.NOTIFY_KEY || '';
  const given = String(req.headers['x-notify-key'] || '');
  if (!key || !given || !sameKey(key, given)) return res.status(401).json({ error: 'Not allowed.' });

  const b = req.body || {};
  if (!b.id || !/^[0-9a-f-]{36}$/i.test(b.id)) return res.status(400).json({ error: 'No check.' });

  const hook = process.env.TEAMS_WEBHOOK_URL;
  if (!hook) return res.status(200).json({ ok: true, skipped: 'TEAMS_WEBHOOK_URL is not set' });

  try {
    const r = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(card(b)) });
    const text = (await r.text()).slice(0, 300);
    if (!r.ok) return res.status(502).json({ error: 'Teams answered ' + r.status, detail: text });
    return res.status(200).json({ ok: true, teams: r.status });
  } catch (e) {
    return res.status(502).json({ error: (e as Error).message || 'Teams could not be reached.' });
  }
}
