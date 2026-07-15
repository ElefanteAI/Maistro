import { createHash } from 'node:crypto';
import fs from 'node:fs';

/** Hash tutoring content while excluding review-only i18n bookkeeping. */
export function behavioralCartridgeSha256(cartridgeOrPath) {
  const cartridge = typeof cartridgeOrPath === 'string'
    ? JSON.parse(fs.readFileSync(cartridgeOrPath, 'utf8'))
    : structuredClone(cartridgeOrPath);
  const normalized = structuredClone(cartridge);
  if (normalized.i18n) {
    delete normalized.i18n.fr_complete;
    delete normalized.i18n.translation_provenance;
    delete normalized.i18n.review_evidence;
  }
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}
