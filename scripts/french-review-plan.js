#!/usr/bin/env node

import { discoverCartridgeEntries } from '../lib/cartridge-discovery.js';
import { behavioralCartridgeSha256 } from '../lib/behavioral-cartridge-hash.js';

const rows = discoverCartridgeEntries().map(({ cartridge, source }) => {
  const provenance = Object.entries(cartridge.i18n?.translation_provenance || {});
  const reviewed = provenance.filter(([, record]) => record?.reviewed === true).length;
  return {
    question_id: cartridge.question_id,
    source,
    behavioral_sha256: behavioralCartridgeSha256(cartridge),
    fields: provenance.length,
    reviewed,
    remaining: provenance.length - reviewed,
    fr_complete: cartridge.i18n?.fr_complete === true,
    review_evidence: cartridge.i18n?.review_evidence || null,
  };
});
console.log(JSON.stringify({
  cartridges: rows.length,
  complete: rows.filter(row => row.fr_complete).length,
  fields: rows.reduce((sum, row) => sum + row.fields, 0),
  reviewed: rows.reduce((sum, row) => sum + row.reviewed, 0),
  queue: rows.filter(row => !row.fr_complete),
}, null, 2));
