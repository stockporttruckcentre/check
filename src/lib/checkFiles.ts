/* The check as a zip (the PDF, the photos and the details), from this phone or, once the
   phone has cleared it, from the copy the office holds. Used after sending and from History. */
import { db, kvGet, kvSet, type PhotoRow } from './db';
import { supabase } from './supabase';
import { configFor } from './config';
import type { Check } from '../data/types';

async function photosFor(id: string): Promise<PhotoRow[]> {
  const here = (await db.photos.where('checkId').equals(id).toArray()).filter((p) => !p.removedAt);
  if (here.length) return here;
  const { data, error } = await supabase.from('photos').select('*').eq('check_id', id).is('removed_at', null);
  if (error) throw error;
  const out: PhotoRow[] = [];
  for (const p of data || []) {
    const dl = await supabase.storage.from('checks').download(p.path);
    if (dl.error || !dl.data) continue;
    out.push({ id: p.id, checkId: id, section: p.section, refId: p.ref_id, shot: p.shot, fileName: p.file_name, bytes: p.bytes || dl.data.size,
      width: p.width || 0, height: p.height || 0, takenAt: p.taken_at, lat: p.lat, lng: p.lng, uploadedAt: p.uploaded_at, fromGallery: p.from_gallery, removedAt: null, blob: dl.data });
  }
  return out;
}

export async function checkZip(c: Check): Promise<File> {
  const out = await import('./output');
  const photos = await photosFor(c.id);
  const f = await out.outputFiles(c, configFor(c.configVersion), photos, async (p) => photos.find((x) => x.id === p.id)!.blob);
  return f.zip;
}

export async function downloadZip(zip: File, id: string): Promise<void> {
  const out = await import('./output');
  out.downloadFile(zip, zip.name);
  await kvSet('downloaded:' + id, Date.now());
}
export const downloadedAt = (id: string) => kvGet<number>('downloaded:' + id);
