import { evaluateCreativeQa } from '../lib/creative-qa.mjs';
import { screenSanctions, getSanctionsStats } from '../lib/sanctions.mjs';
import { lookupCorporateRegistry } from '../lib/corporate.mjs';
import { checkFakeWatchDomain } from '../lib/fakewatch.mjs';

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data, null, 2));
}

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/api/health') {
    const stats = getSanctionsStats();
    return sendJson(res, 200, {
      ok: true,
      service: 'praman-creative-acp',
      ofacRecords: stats.count,
      wasmEngine: '651B inline',
      as_of: new Date().toISOString()
    });
  }

  if (url.pathname === '/api/evaluate') {
    const body = req.method === 'POST' ? await readJson(req).catch(() => ({})) : Object.fromEntries(url.searchParams.entries());
    const result = await evaluateCreativeQa(body, {
      screenSanctions,
      lookupCorporateRegistry,
      checkFakeWatchDomain
    });
    return sendJson(res, 200, result);
  }

  return sendJson(res, 404, { ok: false, error: 'Not found' });
}
