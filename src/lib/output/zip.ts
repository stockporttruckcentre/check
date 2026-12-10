/* The zip, as the tree in source/08 S_output:
     {zipName}
       {reportName}
       {detailsName}
       {todoName}             only when there is something for head office to do
       Photos/                section P
       Damage/                section D
       Tyres and readings/    sections T and R
   From the business: names are plain words with no codes or underscores. A photo keeps its
   capture name on the server; in the zip it is named for what it shows. Photos are already
   compressed JPEGs, so they are stored, not compressed again. */
import JSZip from 'jszip';
import type { Check, Config, PhotoMeta, PhotoSection } from '../../data/types';
import { reportName, detailsName, todoName, plainPhotoName } from '../check';
import { officeTodoText } from './email';
import { buildCsv } from './csv';
import { buildPdf } from './pdf';

export const FOLDERS: Record<PhotoSection, string> = { P: 'Photos', D: 'Damage', T: 'Tyres and readings', R: 'Tyres and readings' };

export async function buildZip(
  c: Check, config: Config, photos: PhotoMeta[], getBlob: (p: PhotoMeta) => Promise<Blob>, pdf?: Blob,
): Promise<Blob> {
  const zip = new JSZip();
  const live = photos.filter((p) => !p.removedAt);
  const report = pdf || (await buildPdf(c, config, { photos: live, getBlob }));
  zip.file(reportName(c), report, { compression: 'DEFLATE' });
  zip.file(detailsName(c), buildCsv(c, config), { compression: 'DEFLATE' });
  /* The office's to-do list, only when the check raised something for them to do. */
  const todo = officeTodoText(c);
  if (todo) zip.file(todoName(c), todo, { compression: 'DEFLATE' });
  /* The three folders are always there, so the office always sees the same tree. */
  for (const name of new Set(Object.values(FOLDERS))) zip.folder(name);
  const used = new Set<string>();
  for (const p of live) {
    const blob = await getBlob(p);
    let name = FOLDERS[p.section] + '/' + plainPhotoName(c, config, p);
    for (let i = 2; used.has(name); i++) name = name.replace(/( \(\d+\))?\.jpg$/, ' (' + i + ').jpg');
    used.add(name);
    zip.file(name, blob, {
      compression: 'STORE',
      date: new Date(p.takenAt),
      binary: true,
    });
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}
