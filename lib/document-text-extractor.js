import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

function decodeXml(text) {
  return text
    .replace(/<w:tab\/?[^>]*>/g, '\t')
    .replace(/<w:br\/?[^>]*>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function extractDocumentText(source, { firstPage, lastPage } = {}) {
  if (!fs.existsSync(source)) throw new Error(`source file is missing: ${source}`);
  if (/\.pdf$/i.test(source)) {
    const args = ['-layout'];
    if (firstPage) args.push('-f', String(firstPage));
    if (lastPage) args.push('-l', String(lastPage));
    args.push(source, '-');
    return execFileSync('pdftotext', args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }).trim();
  }
  if (/\.docx$/i.test(source)) {
    const xml = execFileSync('unzip', ['-p', source, 'word/document.xml'], {
      encoding: 'utf8', maxBuffer: 20 * 1024 * 1024,
    });
    return decodeXml(xml);
  }
  if (/\.(md|txt)$/i.test(source)) return fs.readFileSync(source, 'utf8').trim();
  throw new Error(`unsupported source format: ${source}; expected PDF, DOCX, MD, or TXT`);
}

export function selectTextWindow(text, match, contextLines = 12) {
  if (!match) return text;
  const lines = text.split('\n');
  const index = lines.findIndex(line => line.toLocaleLowerCase().includes(match.toLocaleLowerCase()));
  if (index < 0) throw new Error(`locator text not found: ${match}`);
  return lines.slice(Math.max(0, index - contextLines), index + contextLines + 1).join('\n').trim();
}
