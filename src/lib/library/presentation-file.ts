import "server-only";
import { LibraryError } from "./access";

// Inspect the ZIP directory without extracting or executing any part of the file.
export function validatePresentation(bytes: Uint8Array) {
  const zip = Buffer.from(bytes);
  const invalid = () => new LibraryError("Выберите обычный файл PPTX без макросов.");
  if (zip.length < 22 || zip.readUInt32LE(0) !== 0x04034b50) throw invalid();
  let end = zip.length - 22;
  const earliest = Math.max(0, end - 65_535);
  while (end >= earliest && (zip.readUInt32LE(end) !== 0x06054b50 || end + 22 + zip.readUInt16LE(end + 20) !== zip.length)) end--;
  if (end < earliest || zip.readUInt32LE(end + 4) !== 0) throw invalid();

  const count = zip.readUInt16LE(end + 10);
  const offset = zip.readUInt32LE(end + 16);
  if (!count || count > 4000 || zip.readUInt16LE(end + 8) !== count || offset + zip.readUInt32LE(end + 12) !== end) throw invalid();

  const names = new Set<string>();
  let cursor = offset;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || zip.readUInt32LE(cursor) !== 0x02014b50 || zip.readUInt16LE(cursor + 8) & 1) throw invalid();
    const nameLength = zip.readUInt16LE(cursor + 28);
    const next = cursor + 46 + nameLength + zip.readUInt16LE(cursor + 30) + zip.readUInt16LE(cursor + 32);
    if (!nameLength || next > end) throw invalid();
    const name = zip.toString("utf8", cursor + 46, cursor + 46 + nameLength).toLowerCase();
    if (names.has(name) || /(?:^|\/)\.\.(?:\/|$)|vbaProject\.bin$/i.test(name) || name.startsWith("/") || name.includes("\\") || name.includes("\0")) throw invalid();
    names.add(name);
    cursor = next;
  }
  if (cursor !== end || !["[content_types].xml", "_rels/.rels", "ppt/presentation.xml"].every(name => names.has(name))) throw invalid();
}
