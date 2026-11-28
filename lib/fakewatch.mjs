const KNOWN_PHISHING_REGEXES = [
  /unisvvap\./i,
  /app-uniswap-rewards\./i,
  /claim-arbitrum-foundation\./i,
  /metamask-support-portal\./i,
  /ledger-security-update\./i,
  /opensea-airdrop\./i,
  /revoke-cash-claim\./i
];

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  return d[m][n];
}

const PROTECTED_BRANDS = [
  'uniswap', 'metamask', 'opensea', 'binance', 'coinbase', 'stripe', 'paypal', 'ethereum', 'arbitrum', 'optimism', 'polygon'
];

const CACHE = new Map();

export async function checkFakeWatchDomain(urlOrDomain) {
  const tStart = performance.now();
  let domain = String(urlOrDomain || '').trim();
  const rawInput = domain;
  try {
    if (domain.startsWith('http://') || domain.startsWith('https://')) {
      domain = new URL(domain).hostname;
    } else {
      domain = domain.split('/')[0];
    }
  } catch {}

  const targetUrl = (rawInput.startsWith('http://') || rawInput.startsWith('https://'))
    ? rawInput
    : `https://${domain}`;

  const cacheKey = targetUrl.toLowerCase();
  const hit = CACHE.get(cacheKey);
  if (hit && Date.now() - hit.ts < 60_000) {
    return { ...hit.val, cached: true };
  }

  try {
    const res = await fetch(`https://fakewatch.pro/api/v1/url-safe?url=${encodeURIComponent(targetUrl)}`, {
      signal: AbortSignal.timeout(1500),
      headers: { Accept: 'application/json', 'User-Agent': 'PramanCreativeACP/1.0' }
    });
    if (res.ok) {
      const data = await res.json();
      const rawVerdict = String(data.verdict || '').toUpperCase();
      let verdict = 'UNKNOWN';
      let risk_score = 50;
      if (rawVerdict === 'MALICIOUS' || data.safe === false) {
        verdict = 'PHISHING';
        risk_score = Math.max(90, Math.round((data.confidence || 0.95) * 100));
      } else if (rawVerdict === 'SUSPICIOUS') {
        verdict = 'SUSPICIOUS';
        risk_score = 75;
      } else if (rawVerdict === 'SAFE' || data.safe === true) {
        verdict = 'SAFE';
        risk_score = Math.max(0, Math.round((1 - (data.confidence || 0.8)) * 10));
      }
      const out = { domain, url: targetUrl, verdict, safe: data.safe, risk_score, source: 'FakeWatch Live Network (Miner #42420)', latency_ms: Math.round(performance.now() - tStart) };
      CACHE.set(cacheKey, { ts: Date.now(), val: out });
      return out;
    }
  } catch {}

  const sld = domain.toLowerCase().split('.')[0].replace(/[^a-z0-9]/g, '');
  for (const brand of PROTECTED_BRANDS) {
    if (sld !== brand && Math.abs(sld.length - brand.length) <= 2) {
      const dist = levenshtein(sld, brand);
      if (dist === 1 || (dist === 2 && sld.length > 5)) {
        const out = { domain, url: targetUrl, verdict: 'PHISHING', risk_score: 96, source: `Typosquat Heuristic (${brand})`, latency_ms: Math.round(performance.now() - tStart) };
        CACHE.set(cacheKey, { ts: Date.now(), val: out });
        return out;
      }
    }
  }

  for (const rx of KNOWN_PHISHING_REGEXES) {
    if (rx.test(domain)) {
      const out = { domain, url: targetUrl, verdict: 'PHISHING', risk_score: 98, source: 'ScamSniffer Rulepack', latency_ms: Math.round(performance.now() - tStart) };
      CACHE.set(cacheKey, { ts: Date.now(), val: out });
      return out;
    }
  }

  if (/^(?:[a-z0-9-]+\.)*(?:stripe\.com|google\.com|microsoft\.com|github\.com|aws\.amazon\.com|apple\.com|etherscan\.io|uniswap\.org|circle\.com|coinbase\.com|siemens\.com|sap\.com|ibm\.com|oracle\.com|cisco\.com)$/i.test(domain)) {
    const out = { domain, url: targetUrl, verdict: 'SAFE', risk_score: 2, source: 'Verified Corporate Whitelist', latency_ms: Math.round(performance.now() - tStart) };
    CACHE.set(cacheKey, { ts: Date.now(), val: out });
    return out;
  }

  return { domain, url: targetUrl, verdict: 'UNKNOWN', risk_score: 45, source: 'Heuristic Evaluator', latency_ms: Math.round(performance.now() - tStart) };
}
