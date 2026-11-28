import assert from 'node:assert/strict';
import http from 'node:http';
import handler from './api/index.mjs';
import { evaluateCreativeQa } from './lib/creative-qa.mjs';
import { screenSanctions } from './lib/sanctions.mjs';
import { lookupCorporateRegistry } from './lib/corporate.mjs';
import { checkFakeWatchDomain } from './lib/fakewatch.mjs';

async function main() {
  const deps = { screenSanctions, lookupCorporateRegistry, checkFakeWatchDomain };

  const clean = await evaluateCreativeQa({
    advertiserName: 'Siemens Aktiengesellschaft',
    landingUrl: 'https://www.siemens.com',
    claimText: '#ad Paid partnership. AI-generated visual walkthrough.',
    statedTotalUsd: 2500,
    computedTotalUsd: 2500
  }, deps);
  assert.equal(clean.approved, true, JSON.stringify(clean));
  assert.equal(clean.acpDecision.accept, true);
  assert.equal(clean.financials.wasmScoreBps, 10000);
  console.log('PASS 1: Clean ByteDance #5 + ACP Accept');

  const cmicBlocked = await evaluateCreativeQa({
    advertiserName: 'China Telecom Corporation Limited',
    landingUrl: 'https://www.siemens.com',
    claimText: '#ad Paid partnership.',
    statedTotalUsd: 1500,
    computedTotalUsd: 1500
  }, deps);
  assert.equal(cmicBlocked.approved, false);
  assert.equal(cmicBlocked.acpDecision.accept, false);
  assert.ok(cmicBlocked.flags.some(f => f.includes('SANCTIONED_ADVERTISER')));
  console.log('PASS 2: US Treasury Non-SDN CMIC blocked');

  const phishingAndIo = await evaluateCreativeQa({
    advertiserName: 'Siemens Aktiengesellschaft',
    landingUrl: 'https://unisvvap.org/airdrop',
    claimText: 'Guaranteed 500% return every week',
    statedTotalUsd: 2800,
    computedTotalUsd: 2000
  }, deps);
  assert.equal(phishingAndIo.approved, false);
  assert.ok(phishingAndIo.flags.some(f => f.includes('MALICIOUS_LANDING_URL')));
  assert.ok(phishingAndIo.flags.some(f => f.includes('PROHIBITED_GUARANTEED_RETURNS')));
  assert.ok(phishingAndIo.flags.some(f => f.includes('INSERTION_ORDER_MATH_MISMATCH')));
  assert.ok(phishingAndIo.flags.some(f => f.includes('MISSING_SPONSORED_DISCLOSURE')));
  console.log('PASS 3: Adversarial Phishing + Claims + IO Drift blocked');

  const server = http.createServer((req, res) => handler(req, res));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const port = server.address().port;
    const h = await fetch(`http://127.0.0.1:${port}/api/health`).then(r => r.json());
    assert.equal(h.ok, true);
    assert.ok(h.ofacRecords >= 20000);
    const ev = await fetch(`http://127.0.0.1:${port}/api/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        advertiserName: 'Siemens Aktiengesellschaft',
        landingUrl: 'https://www.siemens.com',
        claimText: '#ad Paid partnership.',
        statedTotalUsd: 2500,
        computedTotalUsd: 2500
      })
    }).then(r => r.json());
    assert.equal(ev.approved, true);
    console.log(`PASS 4: HTTP /api/health (${h.ofacRecords} OFAC entries) & /api/evaluate verified`);
  } finally {
    server.close();
  }
}

main().catch(err => { console.error(err); process.exit(1); });
