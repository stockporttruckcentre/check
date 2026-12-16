/* From the business: the Teams card's "Download the check" opens this on an office PC, which isn't
   signed in to the app. It needs no code or name: the link carries the check's own token, the
   `pack` edge function hands over that one check, and the check sheet and the zip are made here,
   the same way the phone makes them, then downloaded straight away. */
import { useEffect, useRef, useState } from 'react';
import { css } from '../kit/css';
import { btn, scroll, topbar, banner, progbar, footer } from '../kit/kit';
import { MU } from '../kit/tokens';
import { SUPABASE_URL } from '../lib/supabase';
import { DEFAULT_CONFIG } from '../data/defaults';
import { fleetTag, dirWord } from '../lib/check';
import type { Check } from '../data/types';
import type { Config } from '../data/types';
import type { PhotoRow } from '../lib/db';
import { screen } from './Places';

type Got = { check: Check; config: Config | null; photos: (PhotoRow & { url: string | null })[] };
type Files = { pdf: File; zip: File };

export function Pack({ id }: { id: string }) {
  const [state, setState] = useState<'busy' | 'done' | 'error'>('busy');
  const [err, setErr] = useState('');
  const [prog, setProg] = useState({ n: 0, of: 0 });
  const [c, setC] = useState<Check | null>(null);
  const files = useRef<Files | null>(null);
  const started = useRef(false);

  async function save(which: 'zip' | 'pdf') {
    const f = files.current; if (!f) return;
    const out = await import('../lib/output');
    out.downloadFile(f[which], f[which].name);
  }

  useEffect(() => {
    if (started.current) return; started.current = true;
    (async () => {
      try {
        const t = new URLSearchParams(location.search).get('t') || '';
        const r = await fetch(SUPABASE_URL + '/functions/v1/pack?id=' + encodeURIComponent(id) + '&t=' + encodeURIComponent(t), { headers: { apikey: import.meta.env.VITE_SUPABASE_KEY as string } });
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || 'The check couldn’t be fetched. Try again in a moment.');
        const got = body as Got;
        setC(got.check);
        const blobs = new Map<string, Blob>();
        setProg({ n: 0, of: got.photos.length });
        let n = 0;
        await Promise.all(got.photos.map(async (p) => {
          if (p.url) { const res = await fetch(p.url); if (res.ok) blobs.set(p.id, await res.blob()); }
          setProg({ n: ++n, of: got.photos.length });
        }));
        const photos = got.photos.filter((p) => blobs.has(p.id)).map(({ url: _url, ...p }) => p); // eslint-disable-line @typescript-eslint/no-unused-vars
        const out = await import('../lib/output');
        const f = await out.outputFiles(got.check, { ...DEFAULT_CONFIG, ...(got.config || {}) } as Config, photos, async (p) => blobs.get(p.id)!);
        files.current = { pdf: f.pdf, zip: f.zip };
        /* When the app has just been updated, the page reloads itself once a moment after opening.
           Each file is downloaded once per link per minute, so a reload doesn't download it twice. */
        const once = (which: 'zip' | 'pdf') => {
          const k = 'pack:' + id + ':' + which;
          try { const at = Number(sessionStorage.getItem(k) || 0); if (Date.now() - at < 60000) return; sessionStorage.setItem(k, String(Date.now())); } catch { /* private mode */ }
          out.downloadFile(f[which], f[which].name);
        };
        once('zip');
        setTimeout(() => once('pdf'), 600);
        setState('done');
      } catch (e) {
        setErr((e as Error).message || 'Something went wrong.'); setState('error');
      }
    })();
  }, [id]);

  const title = c ? fleetTag(c) + ' · ' + dirWord(c.direction) : 'STC Checks';
  return (
    <div style={css(screen)}>
      {topbar(title, { back: false })}
      {scroll(<>
        {state === 'busy' ? <>
          <div style={css('font-size:18px;font-weight:700')}>Getting the check ready</div>
          {progbar(prog.of ? prog.n / prog.of : 0, prog.of ? 'Photos ' + prog.n + ' of ' + prog.of : 'Fetching the check')}
          <div style={css('font-size:15px;color:' + MU)}>It downloads by itself in a few seconds.</div>
        </> : null}
        {state === 'done' && files.current ? banner('ok', 'Downloaded', <>The zip and the check sheet are in your Downloads folder: <b style={{ overflowWrap: 'anywhere' }}>{files.current.zip.name}</b> and <b style={{ overflowWrap: 'anywhere' }}>{files.current.pdf.name}</b>. If your browser asks to allow more than one download, allow it.</>) : null}
        {state === 'error' ? banner('err', 'This check couldn’t be downloaded', err) : null}
      </>)}
      {state === 'done' ? footer(<>
        {btn('Download the zip again', 'p', { ic: 'down', onClick: () => save('zip') })}
        {btn('Download the check sheet again', 's', { ic: 'down', onClick: () => save('pdf') })}
      </>) : null}
    </div>
  );
}
