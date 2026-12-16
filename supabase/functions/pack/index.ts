// From the business: the Teams card downloads a check straight away on an office PC that isn't
// signed in. Given a check id and its pack_token (supabase/migrations/021_pack_links.sql), this
// returns that one sent check, its checklist version and links to its photos that last ten
// minutes, and records the download. Anything else gets the same "not found", so a wrong token
// says nothing about whether the check exists.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const ALLOWED = ['https://stc-trailer-check.vercel.app', 'http://localhost:5173'];

function cors(origin: string | null) {
  return {
    'Access-Control-Allow-Origin': origin && ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'apikey, content-type, x-client-info, authorization',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Vary': 'Origin',
  };
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  const u = new URL(req.url);
  const id = u.searchParams.get('id') || '';
  const t = u.searchParams.get('t') || '';
  const missing = () => json({ error: 'This link doesn’t open a check. Open it from the Teams card again, or find the check in the app’s History.' }, 404);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{48}$/.test(t)) return missing();

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: c } = await sb.from('checks').select('id, ref, status, sent_at, data, pack_token, deleted_at, config_version').eq('id', id).maybeSingle();
  if (!c || c.deleted_at || c.status !== 'sent' || !same(c.pack_token, t)) return missing();

  const [cfg, ph] = await Promise.all([
    sb.from('config_versions').select('config').eq('number', c.config_version).maybeSingle(),
    sb.from('photos').select('*').eq('check_id', id).is('removed_at', null),
  ]);
  const rows = ph.data || [];
  const signed = rows.length ? await sb.storage.from('checks').createSignedUrls(rows.map((p) => p.path), 600) : { data: [] };
  const urls = new Map((signed.data || []).map((s) => [s.path, s.signedUrl]));
  const photos = rows.map((p) => ({
    id: p.id, checkId: id, section: p.section, refId: p.ref_id, shot: p.shot, fileName: p.file_name, bytes: p.bytes || 0,
    width: p.width || 0, height: p.height || 0, takenAt: p.taken_at, lat: p.lat, lng: p.lng, uploadedAt: p.uploaded_at,
    fromGallery: p.from_gallery, removedAt: null, url: urls.get(p.path) || null,
  }));

  await sb.rpc('mark_check_downloaded_by_link', { p_id: id });
  return json({ check: { ...c.data, ref: c.ref, sentAt: c.sent_at, status: 'sent' }, config: cfg.data?.config || null, photos });
});
