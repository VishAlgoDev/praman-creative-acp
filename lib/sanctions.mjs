import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_PATH = path.resolve(__dirname, '../data/sdn-snapshot.json');

let cachedDb = null;

function normalizeText(str) {
  let s = String(str || '').trim().toLowerCase();
  const evm = s.match(/0x[a-f0-9]{40}/);
  if (evm) return evm[0];
  return s.replace(/[\s\-.,'"]/g, ' ').replace(/\s+/g, ' ').trim();
}

function loadDb() {
  if (cachedDb) return cachedDb;
  const raw = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
  const entries = new Map();
  const aliases = new Map();
  const evmMap = new Map();

  for (const row of raw.entries || []) {
    if (!Array.isArray(row)) continue;
    const [id, name, type, program, alts = [], list = 'SDN'] = row;
    const sid = String(id);
    entries.set(sid, { id: sid, name, type, program, list });
    const norm = normalizeText(name);
    if (norm) aliases.set(norm, { id: sid, original: name });
    for (const alt of alts || []) {
      const na = normalizeText(alt);
      if (na && !aliases.has(na)) aliases.set(na, { id: sid, original: alt });
    }
  }
  for (const pair of raw.evm_addresses || []) {
    if (Array.isArray(pair) && pair.length >= 2) {
      evmMap.set(String(pair[0]).toLowerCase(), String(pair[1]));
    }
  }
  cachedDb = { count: entries.size, entries, aliases, evmMap };
  return cachedDb;
}

export function getSanctionsStats() {
  const db = loadDb();
  return { count: db.count };
}

export async function screenSanctions({ name = '' } = {}) {
  const db = loadDb();
  const q = normalizeText(name);
  if (!q) return { matched: false, near_miss: false, matches: [], potential_matches: [], totalRecords: db.count };

  const evmHit = db.evmMap.get(q);
  if (evmHit) {
    const rec = db.entries.get(evmHit) || { id: evmHit, name: q, list: 'SDN', program: '' };
    return {
      matched: true,
      near_miss: false,
      matches: [{ sdn_uid: rec.id, matched_name: rec.name, list: rec.list, program: rec.program }],
      potential_matches: [],
      totalRecords: db.count
    };
  }

  const exact = db.aliases.get(q);
  if (exact) {
    const rec = db.entries.get(exact.id) || { id: exact.id, name: exact.original, list: 'SDN', program: '' };
    return {
      matched: true,
      near_miss: false,
      matches: [{ sdn_uid: rec.id, matched_name: rec.name, list: rec.list, program: rec.program }],
      potential_matches: [],
      totalRecords: db.count
    };
  }

  const tokens = q.split(' ').filter(t => t.length >= 3);
  if (tokens.length >= 1) {
    for (const [aliasKey, ref] of db.aliases.entries()) {
      if (aliasKey.length < 4) continue;
      if (aliasKey === q || (q.length >= 6 && ((aliasKey.length >= 6 && aliasKey.includes(q)) || (q.includes(aliasKey) && aliasKey.split(' ').length >= 2)))) {
        const rec = db.entries.get(ref.id) || { id: ref.id, name: ref.original, list: 'SDN', program: '' };
        const matched = aliasKey === q || tokens.every(t => aliasKey.includes(t));
        if (matched) {
          return {
            matched: true,
            near_miss: false,
            matches: [{ sdn_uid: rec.id, matched_name: rec.name, list: rec.list, program: rec.program }],
            potential_matches: [],
            totalRecords: db.count
          };
        }
        return {
          matched: false,
          near_miss: true,
          matches: [],
          potential_matches: [{ sdn_uid: rec.id, matched_name: rec.name, list: rec.list }],
          totalRecords: db.count
        };
      }
    }
  }

  return { matched: false, near_miss: false, matches: [], potential_matches: [], totalRecords: db.count };
}
