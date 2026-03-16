import express from 'express';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(__dirname, 'data', 'fha-limits.json'), 'utf-8'));

const app = express();
const PORT = process.env.PORT || 3010;
const MAX_BATCH_SIZE = 50;

app.use(express.json({ limit: '100kb' }));
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '1; mode=block',
  });
  next();
});

// Build lookup indexes
const byFips = new Map(data.counties.map((c) => [c.fips, c]));
const byState = new Map();
data.counties.forEach((c) => {
  const list = byState.get(c.state) || [];
  list.push(c);
  byState.set(c.state, list);
});

const normalize = (str) => str.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();

const findByCountyState = (county, state) => {
  const stateUpper = state.toUpperCase();
  const countyNorm = normalize(county);
  const stateList = byState.get(stateUpper);
  if (!stateList) { return null; }
  return stateList.find((c) => normalize(c.county) === countyNorm) || null;
};

const searchCounties = (query, limit = 25) => {
  const q = normalize(query);
  if (!q) { return []; }
  return data.counties
    .filter((c) => normalize(c.county).includes(q) || normalize(`${c.county} ${c.state}`).includes(q))
    .slice(0, limit);
};

const formatCounty = (c) => ({
  fips: c.fips,
  county: c.county,
  state: c.state,
  limits: {
    oneUnit: c.oneUnit,
    twoUnit: c.twoUnit,
    threeUnit: c.threeUnit,
    fourUnit: c.fourUnit,
  },
  medianSalePrice: c.medianSalePrice,
  year: data.year,
  isHighCost: c.oneUnit > data.baseline.oneUnit,
  isAtCeiling: c.oneUnit === data.ceiling.oneUnit,
});

// Routes

app.get('/', (_req, res) => {
  res.json({
    name: 'FHA Loan Limit Lookup API',
    version: '1.0.0',
    description: 'Look up FHA forward-mortgage limits by FIPS code, county name, or state',
    year: data.year,
    totalCounties: data.totalCounties,
    endpoints: {
      'GET /lookup?fips=06037': 'Look up limits by FIPS code',
      'GET /lookup?county=Los+Angeles&state=CA': 'Look up by county name and state',
      'GET /search?q=san+francisco': 'Search counties by name',
      'GET /state/:state': 'All counties in a state (e.g., /state/CA)',
      'GET /limits': 'Current year baseline and ceiling limits',
      'POST /lookup/batch': 'Batch lookup (body: { fips: ["06037", "36061"] })',
      'GET /data-info': 'Data build date and record count',
      'GET /health': 'Health check',
    },
  });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/data-info', (_req, res) => {
  res.json({
    year: data.year,
    effectiveDate: data.effectiveDate,
    source: data.source,
    sourceUrl: data.sourceUrl,
    buildDate: data.buildDate,
    totalCounties: data.totalCounties,
  });
});

app.get('/limits', (_req, res) => {
  res.json({
    year: data.year,
    baseline: data.baseline,
    ceiling: data.ceiling,
    note: 'Baseline applies to most counties. High-cost areas are set at 115% of area median price, capped at the ceiling.',
  });
});

app.get('/lookup', (req, res) => {
  const { fips, county, state } = req.query;

  if (fips) {
    const padded = String(fips).padStart(5, '0');
    if (!/^\d{5}$/.test(padded)) {
      return res.status(400).json({ error: 'FIPS code must be a 5-digit number (e.g., 06037)' });
    }
    const record = byFips.get(padded);
    if (!record) {
      // Return baseline limits for unknown FIPS codes
      return res.json({
        fips: padded,
        county: null,
        state: null,
        limits: data.baseline,
        medianSalePrice: null,
        year: data.year,
        isHighCost: false,
        isAtCeiling: false,
        note: 'County not in high-cost database. Baseline FHA limits apply.',
      });
    }
    return res.json(formatCounty(record));
  }

  if (county && state) {
    if (state.length !== 2) {
      return res.status(400).json({ error: 'State must be a 2-letter code (e.g., CA, NY)' });
    }
    const record = findByCountyState(county, state);
    if (!record) {
      return res.json({
        fips: null,
        county,
        state: state.toUpperCase(),
        limits: data.baseline,
        medianSalePrice: null,
        year: data.year,
        isHighCost: false,
        isAtCeiling: false,
        note: 'County not in high-cost database. Baseline FHA limits apply.',
      });
    }
    return res.json(formatCounty(record));
  }

  return res.status(400).json({
    error: 'Provide either fips or county+state query parameters',
    examples: [
      '/lookup?fips=06037',
      '/lookup?county=Los+Angeles&state=CA',
    ],
  });
});

app.get('/search', (req, res) => {
  const { q, limit = '25' } = req.query;

  if (!q || typeof q !== 'string' || q.trim().length < 2) {
    return res.status(400).json({ error: 'Query parameter "q" is required (minimum 2 characters)' });
  }

  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
  const results = searchCounties(q, limitNum);

  res.json({
    query: q,
    count: results.length,
    results: results.map(formatCounty),
  });
});

app.get('/state/:state', (req, res) => {
  const stateCode = req.params.state.toUpperCase();

  if (!/^[A-Z]{2}$/.test(stateCode)) {
    return res.status(400).json({ error: 'State must be a 2-letter code (e.g., CA, NY)' });
  }

  const counties = byState.get(stateCode);
  if (!counties || counties.length === 0) {
    return res.json({
      state: stateCode,
      count: 0,
      results: [],
      note: 'No high-cost counties found for this state. All counties use baseline FHA limits.',
      baseline: data.baseline,
    });
  }

  res.json({
    state: stateCode,
    count: counties.length,
    results: counties.map(formatCounty).sort((a, b) => a.county.localeCompare(b.county)),
  });
});

app.post('/lookup/batch', (req, res) => {
  const { fips } = req.body;

  if (!fips || !Array.isArray(fips)) {
    return res.status(400).json({ error: 'Request body must contain a "fips" array' });
  }

  if (fips.length > MAX_BATCH_SIZE) {
    return res.status(400).json({ error: `Maximum ${MAX_BATCH_SIZE} FIPS codes per batch request` });
  }

  const results = fips.map((code) => {
    const padded = String(code).padStart(5, '0');
    const record = byFips.get(padded);
    if (record) {
      return formatCounty(record);
    }
    return {
      fips: padded,
      county: null,
      state: null,
      limits: data.baseline,
      medianSalePrice: null,
      year: data.year,
      isHighCost: false,
      isAtCeiling: false,
      note: 'Baseline limits apply',
    };
  });

  res.json({ total: results.length, results });
});

app.listen(PORT, () => {
  console.log(`FHA Loan Limit API running on port ${PORT}`);
});
