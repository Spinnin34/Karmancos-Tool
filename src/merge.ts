// Une varios PDF en uno conservando sus páginas.
import { PDFDocument } from "pdf-lib";
export async function merge(parts: { name: string; bytes: Uint8Array }[]) {
  const all = await PDFDocument.create();
  for (const p of parts) {
    const d = await PDFDocument.load(p.bytes).catch(() => { throw new Error(`No se puede unir ${p.name}: está protegido o dañado`); });
    for (const page of await all.copyPages(d, d.getPageIndices())) all.addPage(page);
  }
  return { bytes: await all.save(), pages: all.getPageCount() };
}
