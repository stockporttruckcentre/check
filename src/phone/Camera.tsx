/* The camera, from source/04 camUI (portrait shot), source/04 s5 (check the photo),
   source/05 S_camera (blocked, blurry) and source/08 E (labelled damage camera,
   landscape). One loop for every photo: see what's needed, take it, check it, tick. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { css } from '../kit/css';
import { ic, sg, btn, footer, photo, sheet } from '../kit/kit';
import { PT, R } from '../kit/tokens';
import { shrink, fromFile, quality, nearCopy, position, lastPosition, startLocating, stopLocating, buzz, type Shrunk } from '../lib/photo';
import { getConfig } from '../lib/config';

export interface Taken extends Shrunk { takenAt: string; lat: number | null; lng: number | null; hash: string; fromGallery: boolean }

export interface CameraProps {
  title: string;          // "Front corner, nearside"
  n?: string;             // "2 OF 9"
  guide?: string;         // where to stand
  frame?: string;         // "Whole trailer inside the box"
  review?: string;        // "Is the whole corner in?"
  pinTag?: string;        // "PIN 2": the labelled damage camera
  corner?: ReactNode;     // the pin on its drawing, shown in the corner
  lastThumb?: string | null;
  earlier?: { label: string; hash: string }[];  // for "This looks the same as the Front photo"
  onUse: (t: Taken) => void | Promise<void>;
  onClose: () => void;
}

const DIGITAL_MAX = 4;
type IC = new (t: MediaStreamTrack) => { takePhoto: (o?: { fillLightMode?: string }) => Promise<Blob>; getPhotoCapabilities: () => Promise<{ fillLightMode?: string[] }> };
const imageCapture = () => (window as unknown as { ImageCapture?: IC }).ImageCapture || null;
/** Shrinks the photo, keeping only the middle when the zoom is a crop. */
async function cropShrink(src: CanvasImageSource, w: number, h: number, z: number): Promise<Shrunk> {
  if (z <= 1) return shrink(src, w, h, getConfig().settings.photo);
  const cw = Math.round(w / z), ch = Math.round(h / z);
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  cv.getContext('2d')!.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, cw, ch);
  return shrink(cv, cw, ch, getConfig().settings.photo);
}
const zoomWord = (z: number) => (Math.round(z * 10) / 10) + 'x';

function isLandscape() { return typeof window !== 'undefined' && window.matchMedia('(orientation: landscape)').matches; }

export default function Camera(p: CameraProps) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [blocked, setBlocked] = useState(false);
  const [help, setHelp] = useState(false);
  /* Flash: the torch where the phone lets the app use it, and the real flash on the photo where it allows that. */
  const [flash, setFlash] = useState(false);
  const [torchOk, setTorchOk] = useState(false);
  const [flashOk, setFlashOk] = useState(false);
  /* Zoom, from the business: the phone's own zoom where it has one (which also moves between its lenses),
     otherwise the picture is cropped. Below 1x it uses the ultra-wide lens when the phone shows it to the app. */
  const [zoom, setZoomShown] = useState(1);
  const [hw, setHw] = useState<{ min: number; max: number } | null>(null);
  const [wideId, setWideId] = useState<string | null>(null);
  const zoomRef = useRef(1);
  const lens = useRef<'main' | 'wide'>('main');
  const mainId = useRef<string | null>(null);
  const switching = useRef(false);
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const pending = useRef<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [shot, setShot] = useState<(Taken & { url: string; warn: null | 'blurry' | 'dark' | { same: string } }) | null>(null);
  const [land, setLand] = useState(isLandscape());
  const allowGallery = getConfig().config.allowGallery;

  const track = () => stream.current?.getVideoTracks()[0] || null;
  /** Opens one camera. The one running is stopped first: many phones can't run two at once. */
  async function open(deviceId?: string) {
    stream.current?.getTracks().forEach((t) => t.stop());
    const size = { width: { ideal: 4032 }, height: { ideal: 3024 } };
    const s = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId }, ...size } : { facingMode: { ideal: 'environment' }, ...size }, audio: false });
    stream.current = s;
    if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); }
    return s.getVideoTracks()[0];
  }
  /** What this camera lets the app do. Some phones only say once the picture is running, so it is asked twice. */
  async function readCaps(t: MediaStreamTrack) {
    const once = async () => {
      const c = (t.getCapabilities?.() || {}) as MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number } };
      setTorchOk(!!c.torch);
      if (lens.current === 'main') setHw(c.zoom && c.zoom.max > c.zoom.min ? { min: c.zoom.min, max: c.zoom.max } : null);
      const IC = imageCapture();
      if (IC) { try { const pc = await new IC(t).getPhotoCapabilities(); setFlashOk(!!pc.fillLightMode?.includes('flash')); } catch { setFlashOk(false); } }
    };
    await once();
    setTimeout(() => { if (track() === t && t.readyState === 'live') once(); }, 700);
  }
  /** The ultra-wide lens, if the phone lists it: by name on an iPhone, or the other back camera on Android. */
  async function findWide() {
    try {
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.deviceId !== mainId.current);
      const back = cams.filter((d) => /back|rear|environment/i.test(d.label));
      const named = back.find((d) => /ultra/i.test(d.label));
      const android = back.length && back.every((d) => /^camera2? ?\d+/i.test(d.label)) ? back[0] : undefined;
      setWideId((named || android)?.deviceId || null);
    } catch { setWideId(null); }
  }
  async function start() {
    setBlocked(false);
    try {
      lens.current = 'main';
      const t = await open(mainId.current || undefined);
      mainId.current = t.getSettings().deviceId || mainId.current;
      zoomRef.current = 1; setZoomShown(1);
      await readCaps(t);
      if (flash) setLight(t, true);
      findWide();
    } catch {
      setBlocked(true);
    }
  }
  async function setLight(t: MediaStreamTrack, on: boolean) {
    try { await t.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); } catch { /* this camera has no torch */ }
  }
  /** Moves between the main and ultra-wide lenses. */
  async function switchLens(which: 'main' | 'wide') {
    if (lens.current === which || switching.current) return;
    const id = which === 'wide' ? wideId : mainId.current;
    if (!id) return;
    switching.current = true;
    try {
      lens.current = which;
      const t = await open(id);
      await readCaps(t);
      if (flash) setLight(t, true);
    } catch {
      /* That lens wouldn't open: go back to the main one and stop offering it. */
      if (which === 'wide') setWideId(null);
      lens.current = 'main';
      try { await readCaps(await open(mainId.current || undefined)); } catch { setBlocked(true); }
    } finally { switching.current = false; }
  }
  const low = hw && hw.min < 1 ? hw.min : wideId ? 0.5 : 1;
  const high = hw ? Math.min(hw.max, 10) : DIGITAL_MAX;
  /** Sets the zoom. Below 1x, the ultra-wide lens; from 1x up, the main lens zoomed by the phone, or cropped. */
  async function setZoom(z: number) {
    z = Math.max(low, Math.min(high, z));
    if (z < 1 && !(hw && hw.min < 1)) {
      z = 0.5;
      await switchLens('wide');
    } else if (lens.current === 'wide') {
      await switchLens('main');
    }
    zoomRef.current = z; setZoomShown(z);
    const t = track();
    if (t && lens.current === 'main' && hw) {
      pending.current = z;
      requestAnimationFrame(() => {
        const v = pending.current; pending.current = null;
        if (v != null) t.applyConstraints({ advanced: [{ zoom: v } as MediaTrackConstraintSet] }).catch(() => {});
      });
    }
  }
  /* Pinch to zoom, as in the phone's own camera. */
  const dist = (e: React.TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  function touchStart(e: React.TouchEvent) { if (e.touches.length === 2) pinch.current = { d: dist(e), z: zoomRef.current }; }
  function touchMove(e: React.TouchEvent) {
    if (e.touches.length !== 2 || !pinch.current) return;
    const z = pinch.current.z * (dist(e) / pinch.current.d);
    /* Inside one lens the zoom follows the fingers; crossing 1x waits for the pinch to go clearly past it. */
    if (lens.current === 'wide' && z < 1.15) return;
    if (lens.current === 'main' && z < 1 && z > 0.8) { setZoom(1); return; }
    setZoom(z);
  }
  function touchEnd() { pinch.current = null; }
  /** Cropped zoom: the phone can't zoom, so the middle of the picture is used. */
  const digital = lens.current === 'main' && !hw && zoom > 1 ? zoom : 1;
  /* The live view is a new element every time the camera comes back from checking a photo or turns
     sideways, so the running camera is joined to whichever element is on screen. */
  const attach = useCallback((el: HTMLVideoElement | null) => {
    video.current = el;
    const s = stream.current;
    if (el && s && el.srcObject !== s) { el.srcObject = s; el.play().catch(() => {}); }
  }, []);
  useEffect(() => {
    start();
    const mq = window.matchMedia('(orientation: landscape)');
    const on = () => setLand(mq.matches);
    mq.addEventListener('change', on);
    startLocating();
    return () => { mq.removeEventListener('change', on); stream.current?.getTracks().forEach((t) => t.stop()); stopLocating(); };
  }, []);

  async function toggleFlash() {
    if (!torchOk && !flashOk) return;
    const on = !flash;
    setFlash(on);
    const t = track();
    if (t && torchOk) await setLight(t, on);
  }

  async function finish(sh: Shrunk, fromGallery: boolean) {
    /* The location is the latest already known; it never holds the photo up. With none yet, it is
       filled in when one arrives, while the person is still looking at the photo. */
    const q = await quality(sh.blob);
    const pos = lastPosition();
    const same = (p.earlier || []).find((e) => nearCopy(e.hash, q.hash));
    const warn = q.blurry ? 'blurry' as const : q.dark ? 'dark' as const : same ? { same: same.label } : null;
    if (warn) buzz('firm');
    const takenAt = new Date().toISOString();
    setShot({ ...sh, takenAt, lat: pos?.lat ?? null, lng: pos?.lng ?? null, hash: q.hash, fromGallery, url: URL.createObjectURL(sh.blob), warn });
    if (!pos) position().then((l) => { if (l) setShot((s) => (s && s.takenAt === takenAt && s.lat == null ? { ...s, lat: l.lat, lng: l.lng } : s)); });
  }

  async function capture() {
    if (busy || !video.current || Date.now() < quiet.current) return;
    setBusy(true); setErr(null);
    try {
      const v = video.current;
      /* A picture only exists once the camera has sent its first frame. */
      if (!v.videoWidth) await new Promise<void>((res) => { const t = setTimeout(res, 2500); v.addEventListener('loadeddata', () => { clearTimeout(t); res(); }, { once: true }); });
      if (!v.videoWidth) throw new Error('not ready');
      let sh: Shrunk | null = null;
      const t = track();
      const IC = imageCapture();
      if (IC && t) {
        try {
          /* With the flash on, the real flash fires where the phone allows it. Taking a photo can turn the torch off, so it goes back on after. */
          const full = await new IC(t).takePhoto(flash && flashOk && !torchOk ? { fillLightMode: 'flash' } : undefined);
          if (flash && torchOk) setLight(t, true);
          const bmp = await createImageBitmap(full, { imageOrientation: 'from-image' } as ImageBitmapOptions);
          sh = await cropShrink(bmp, bmp.width, bmp.height, digital); bmp.close();
        } catch { sh = null; }
      }
      if (!sh) sh = await cropShrink(v, v.videoWidth, v.videoHeight, digital);
      await finish(sh, false);
    } catch (e) {
      const m = (e as Error).message || '';
      setErr(m.startsWith('Photo') ? m : 'The camera wasn’t ready. Wait a second and take it again.');
    } finally { setBusy(false); }
  }

  async function pickFile(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try { await finish(await fromFile(f, getConfig().settings.photo), true); }
    catch { setErr('That photo couldn’t be opened. Pick another or take one.'); }
    finally { setBusy(false); if (fileInput.current) fileInput.current.value = ''; }
  }

  /* The photo stays on screen, with Use photo showing it's saving, until it's stored. Before, the live
     view came back at once while the photo was still saving, so a second tap could take another
     photo under the old name. After that, taps on the shutter are ignored for a moment, so the
     finger lifting off Use photo can't take a photo by mistake. */
  const [saving, setSaving] = useState(false);
  const quiet = useRef(0);
  async function use() {
    if (!shot || saving) return;
    const s = shot;
    buzz('light');
    setSaving(true);
    try { await p.onUse(s); } finally {
      quiet.current = Date.now() + 700;
      setSaving(false);
      setShot(null);
      URL.revokeObjectURL(s.url);
    }
  }
  function retake() { if (saving) return; if (shot) URL.revokeObjectURL(shot.url); quiet.current = Date.now() + 700; setShot(null); }

  const wrap = 'position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;font-family:\'Inter\',system-ui,sans-serif';

  if (blocked) {
    return (
      <div style={css(wrap + ';background:#111;color:#fff')}>
        <div style={css('flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:28px;text-align:center;background:#111;color:#fff')}>
          {sg('miss', 56)}
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:24px')}>The app can&rsquo;t use the camera</div>
          <div style={css('font-size:17px;line-height:1.5;opacity:0.9')}>Photos are needed for every check. Turn on camera access for STC Checks in your phone settings.</div>
        </div>
        {footer(<>{btn('Try again', 'p', { onClick: start })}{btn('How do I do this?', 'g', { h: 56, onClick: () => setHelp(true) })}{btn('Close', 'g', { h: 56, onClick: p.onClose })}</>)}
        {help ? sheet(<>
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px')}>Turn the camera on</div>
          <div style={css('font-size:17px;line-height:1.45')}><b>iPhone:</b> Settings, Safari, Camera, Allow. If STC Checks is on your home screen, open it again after.</div>
          <div style={css('font-size:17px;line-height:1.45')}><b>Android:</b> tap the lock beside the web address, Permissions, Camera, Allow.</div>
          {btn('Try again', 'p', { onClick: () => { setHelp(false); start(); } })}
        </>, { onClose: () => setHelp(false), label: 'Turn the camera on' }) : null}
      </div>
    );
  }

  /* Check the photo (s5), or the poor photo warning (S_camera b). */
  if (shot) {
    const w = shot.warn;
    const warnTitle = w === 'blurry' ? 'This photo looks blurry' : w === 'dark' ? 'This photo looks too dark' : w ? 'This looks the same as the ' + w.same + ' photo. Retake?' : null;
    return (
      <div style={css(wrap + ';background:#000')}>
        <div style={css('padding:max(12px, env(safe-area-inset-top, 0px)) 16px 12px;color:#fff')}>
          {w ? null : <div style={css('font-size:13px;font-weight:700;opacity:0.85')}>{p.pinTag ? p.pinTag : 'PHOTO ' + (p.n || '')}</div>}
          <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px')}>{warnTitle || p.review || p.title}</div>
          {w === 'blurry' || w === 'dark' ? <div style={css('font-size:16px;opacity:0.9;margin-top:4px')}>The office might not be able to see damage in it.</div> : null}
        </div>
        <div style={css('padding:0 12px;flex:1;min-height:0;display:flex;align-items:flex-start')}>
          <div style={{ width: '100%', maxHeight: '100%' }}>{photo(p.title.split(',')[0] ? labelFor(p) : '', { ar: shot.width + '/' + shot.height, src: shot.url, css: 'max-height:62dvh;margin:0 auto' + (w === 'blurry' ? ';filter:blur(0)' : '') })}</div>
        </div>
        {w
          ? <div style={css('padding:14px 16px max(26px, calc(env(safe-area-inset-bottom, 0px) + 14px));margin-top:auto;display:flex;flex-direction:column;gap:10px')}>
              {btn('Retake', 'p', { ic: 'retake', css: 'background:#fff;color:#000;border-color:#fff', onClick: retake })}
              {btn(saving ? 'Saving' : 'Use it anyway', 'g', { h: 56, css: 'color:#fff;border:2px solid rgba(255,255,255,0.5)', loading: saving, onClick: use })}
            </div>
          : <div style={css('padding:14px 16px max(26px, calc(env(safe-area-inset-bottom, 0px) + 14px));margin-top:auto;display:grid;grid-template-columns:1fr 1.4fr;gap:10px')}>
              {btn('Retake', 's', { ic: 'retake', css: 'background:#111;color:#fff;border-color:#fff', onClick: retake })}
              {btn(saving ? 'Saving' : 'Use photo', 'ok', { ic: saving ? undefined : 'tick', loading: saving, onClick: use })}
            </div>}
      </div>
    );
  }

  const errEl = err ? <div role="alert" style={css('position:absolute;left:16px;right:16px;bottom:200px;z-index:1;padding:12px 14px;border-radius:10px;background:' + R + ';color:#fff;font-size:16px;font-weight:700;text-align:center')}>{err}</div> : null;
  const shutter = (
    <button type="button" className="k-tap k-reset" onClick={capture} aria-label="Take photo" disabled={busy}
      style={{ ...css('width:84px;height:84px;border-radius:50%;border:5px solid #fff;box-shadow:0 0 0 3px rgba(0,0,0,0.4);background:#fff;padding:0;flex:none'), opacity: busy ? 0.6 : 1 }} />
  );
  const galleryBtn = (
    <button type="button" className="k-tap k-reset" onClick={() => allowGallery && fileInput.current?.click()} disabled={!allowGallery} aria-label="Choose from gallery"
      title={allowGallery ? undefined : 'Photos from the gallery are turned off in the office (Lists and wording)'}
      style={{ ...css('width:56px;height:56px;border-radius:8px;border:2px solid rgba(255,255,255,0.6);color:#fff;display:flex;align-items:center;justify-content:center;background:transparent;padding:0'), opacity: allowGallery ? 1 : 0.4 }}>{ic('image', 26, '#fff')}</button>
  );
  const thumb = p.lastThumb
    ? <span style={css('width:56px;height:56px;border-radius:8px;background:#5B6476;border:2px solid #fff;position:relative;background-size:cover;background-position:center;background-image:url(' + p.lastThumb + ')')}><span style={css('position:absolute;right:-8px;top:-8px')}>{sg('done', 22)}</span></span>
    : <span style={css('width:56px;height:56px')} />;
  const videoEl = <video ref={attach} playsInline muted autoPlay style={{ ...css('position:absolute;inset:0;width:100%;height:100%;object-fit:cover'), transform: digital > 1 ? 'scale(' + digital + ')' : undefined }} />;
  /* The zoom stops, as the phone's own camera shows them. The one in use shows the exact zoom. */
  const stops = [low < 1 ? low : null, 1, 2, high >= 3 ? 3 : null, high >= 5 ? 5 : null].filter((x): x is number => x != null);
  const near = stops.reduce((a, b) => (Math.abs(b - zoom) < Math.abs(a - zoom) ? b : a), stops[0]);
  const zoomBar = (
    <div role="group" aria-label="Zoom" style={css('display:flex;gap:8px;justify-content:center;align-items:center')}>
      {stops.map((z) => {
        const on = z === near;
        return <button key={z} type="button" className="k-tap k-reset" onClick={() => setZoom(z)} aria-label={'Zoom ' + zoomWord(z)} aria-pressed={on}
          style={css('min-width:44px;height:44px;padding:0 6px;border-radius:999px;border:0;background:rgba(0,0,0,' + (on ? 0.7 : 0.45) + ');color:' + (on ? '#F7D117' : '#fff') + ';font-weight:800;font-size:' + (on ? 15 : 13) + 'px')}>{on ? zoomWord(zoom) : zoomWord(z)}</button>;
      })}
    </div>
  );
  const flashBtn = (
    <button type="button" className="k-tap k-reset" onClick={toggleFlash} disabled={!torchOk && !flashOk} aria-label="Flash" aria-pressed={flash}
      title={!torchOk && !flashOk ? 'This phone doesn’t let the app use its flash' : undefined}
      style={{ ...css('width:48px;height:48px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;padding:0'), opacity: !torchOk && !flashOk ? 0.4 : 1 }}>{ic('flash', 24, flash ? '#F7D117' : '#fff')}</button>
  );
  const pinchProps = { onTouchStart: touchStart, onTouchMove: touchMove, onTouchEnd: touchEnd, onTouchCancel: touchEnd };
  const input = <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => pickFile(e.target.files?.[0])} />;

  /* Labelled damage camera, landscape (source/08 E). */
  if (p.pinTag && land) {
    return (
      <div {...pinchProps} style={css(wrap + ';background:linear-gradient(180deg,#4A5262,#2A2F38 60%,#1A1D22);color:#fff;touch-action:none;overflow:hidden')}>
        {videoEl}{input}{errEl}
        <div style={css('position:absolute;left:0;right:0;top:0;padding:max(12px, env(safe-area-inset-top, 0px)) 18px 12px;background:linear-gradient(180deg,rgba(0,0,0,0.75),transparent);display:flex;align-items:center;gap:12px')}>
          <button type="button" className="k-tap k-reset" onClick={p.onClose} aria-label="Close" style={css('width:44px;height:44px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;color:#fff')}>{ic('cross', 24, '#fff')}</button>
          <span style={css('font-size:12px;font-weight:800;padding:4px 10px;border-radius:999px;background:' + R)}>{p.pinTag}</span>
          <span style={css('font-weight:800;font-size:16px;flex:1')}>{p.title}</span>
          {flashBtn}
        </div>
        <div style={css('position:absolute;left:120px;right:140px;top:70px;bottom:40px;border:3px dashed rgba(255,255,255,0.8);border-radius:10px;pointer-events:none')} />
        {p.corner ? <div style={css('position:absolute;left:14px;bottom:14px;width:150px;border-radius:8px;background:rgba(255,255,255,0.92);padding:6px')}>{p.corner}</div> : null}
        <div style={css('position:absolute;right:26px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:center;gap:14px')}>{shutter}</div>
        <div style={css('position:absolute;left:180px;right:140px;bottom:10px')}>{zoomBar}</div>
      </div>
    );
  }

  /* The shot (source/04 camUI). */
  return (
    <div {...pinchProps} style={css(wrap + ';background:linear-gradient(180deg,#4A5262,#2A2F38 60%,#1A1D22);touch-action:none;overflow:hidden')}>
      {videoEl}{input}{errEl}
      <div style={css('position:absolute;left:0;right:0;top:0;padding:max(12px, env(safe-area-inset-top, 0px)) 16px 12px;background:linear-gradient(180deg,rgba(0,0,0,0.75),transparent);color:#fff')}>
        <div style={css('display:flex;align-items:center;gap:10px')}>
          <button type="button" className="k-tap k-reset" onClick={p.onClose} aria-label="Close" style={css('width:48px;height:48px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;color:#fff;padding:0')}>{ic('cross', 26, '#fff')}</button>
          <div style={css('flex:1')}>
            <div style={css('font-size:13px;font-weight:700;opacity:0.85')}>{p.pinTag ? p.pinTag : 'PHOTO ' + (p.n || '')}</div>
            <div style={css('font-family:' + PT + ';font-weight:800;font-size:22px')}>{p.title}</div>
          </div>
          {flashBtn}
        </div>
        {p.guide ? <div style={css('font-size:16px;margin-top:4px;padding-left:58px;line-height:1.35')}>{p.guide}</div> : null}
      </div>
      {p.frame
        ? <div style={css('position:absolute;left:24px;right:24px;top:200px;height:240px;border:3px dashed rgba(255,255,255,0.9);border-radius:10px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:10px;pointer-events:none')}><span style={css('padding:6px 10px;border-radius:6px;background:rgba(0,0,0,0.6);color:#fff;font-size:14px;font-weight:700')}>{p.frame}</span></div>
        : <div style={css('position:absolute;left:30px;right:30px;top:190px;height:250px;border:3px dashed rgba(255,255,255,0.85);border-radius:10px;pointer-events:none')} />}
      {p.corner ? <div style={css('position:absolute;left:14px;bottom:190px;width:150px;border-radius:8px;background:rgba(255,255,255,0.92);padding:6px')}>{p.corner}</div> : null}
      <div style={css('margin-top:auto;position:relative;padding:16px 20px max(26px, calc(env(safe-area-inset-bottom, 0px) + 14px));background:linear-gradient(0deg,rgba(0,0,0,0.85),transparent);display:flex;flex-direction:column;gap:14px')}>
        {zoomBar}
        <div style={css('display:flex;align-items:center;justify-content:space-between')}>{thumb}{shutter}{galleryBtn}</div>
      </div>
    </div>
  );
}

function labelFor(p: CameraProps) {
  return p.title.length <= 14 ? p.title : p.title.split(',').reverse().map((s) => s.trim()).join(' ').replace(/^nearside/i, 'NS').replace(/^offside/i, 'OS');
}
