import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseTimeseries,
  parseAttackTypes,
  parseManagedRules,
  parseCountries,
  parseSummary,
  recentActivity,
  isRadarOk
} from '../functions/_lib/radar.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

test('isRadarOk: true for a successful response', () => {
  assert.equal(isRadarOk(fixture('01-layer7-timeseries.json')), true);
});

test('isRadarOk: false for malformed input', () => {
  assert.equal(isRadarOk(null), false);
  assert.equal(isRadarOk({ success: false, errors: ['x'] }), false);
  assert.equal(isRadarOk({ success: true, errors: ['e'] }), false);
});

test('parseTimeseries: L7 fixture -> points match timestamps, MIN0_MAX, requests', () => {
  const raw = fixture('01-layer7-timeseries.json');
  const expectedLen = raw.result.serie_0.timestamps.length;
  const p = parseTimeseries(raw);
  assert.equal(p.points.length, expectedLen);
  assert.equal(p.normalization, 'MIN0_MAX');
  assert.equal(p.aggInterval, 'FIFTEEN_MINUTES');
  assert.equal(p.unit, 'requests');
  assert.ok(p.lastUpdated);
  assert.equal(typeof p.points[0].v, 'number');
  assert.ok(p.points.every((pt) => pt.v >= 0 && pt.v <= 1));
});

test('parseTimeseries: L3 fixture -> bytes unit', () => {
  const p = parseTimeseries(fixture('06-layer3-timeseries.json'));
  assert.equal(p.unit, 'bytes');
  assert.equal(p.normalization, 'MIN0_MAX');
  assert.ok(p.points.length > 0);
});

test('parseTimeseries: empty/malformed -> no points, no throw', () => {
  assert.equal(parseTimeseries(null).points.length, 0);
  assert.equal(parseTimeseries({}).points.length, 0);
  assert.equal(parseTimeseries({ result: {} }).points.length, 0);
  assert.equal(parseTimeseries({ result: { serie_0: { timestamps: [], values: [] } } }).points.length, 0);
  assert.equal(parseTimeseries({ result: { serie_0: { timestamps: ['x'], values: ['not-a-number'] } } }).points.length, 0);
});

test('parseManagedRules: fixture -> 10 categories, means, OWASP mapping', () => {
  const p = parseManagedRules(fixture('02-layer7-managed-rules-v2.json'));
  assert.equal(p.normalization, 'PERCENTAGE');
  assert.equal(p.categories.length, 10);
  const names = p.categories.map((c) => c.name);
  assert.ok(names.includes('SQLi'));
  assert.ok(names.includes('XSS'));
  for (let i = 1; i < p.categories.length; i++) {
    assert.ok((p.categories[i - 1].mean ?? -1) >= (p.categories[i].mean ?? -1));
  }
  const sqli = p.categories.find((c) => c.name === 'SQLi');
  assert.equal(sqli.owasp, 'A03:2021 – Injection');
  assert.ok(sqli.points.length > 0);
  assert.equal(typeof sqli.mean, 'number');
});

test('parseAttackTypes: adapts to managed-rules timeseries shape', () => {
  const p = parseAttackTypes(fixture('02-layer7-managed-rules-v2.json'));
  assert.equal(p.categories.length, 10);
});

test('parseAttackTypes: adapts to flat summary_0 shape', () => {
  const p = parseAttackTypes({ result: { summary_0: { SYN: '50', UDP: '30' }, meta: { normalization: 'PERCENTAGE' } } });
  assert.equal(p.categories.length, 2);
  assert.equal(p.categories[0].name, 'SYN');
});

test('parseAttackTypes: empty for malformed', () => {
  assert.equal(parseAttackTypes(null).categories.length, 0);
  assert.equal(parseAttackTypes({}).categories.length, 0);
});

test('parseCountries: L7 target -> US first, numeric value, PERCENTAGE', () => {
  const p = parseCountries(fixture('05-layer7-target-countries.json'), 'target');
  assert.equal(p.direction, 'target');
  assert.equal(p.countries.length, 5);
  assert.equal(p.countries[0].code, 'US');
  assert.equal(p.countries[0].name, 'United States');
  assert.equal(typeof p.countries[0].value, 'number');
  assert.equal(p.normalization, 'PERCENTAGE');
});

test('parseCountries: L7 origin -> originCountryAlpha2', () => {
  const p = parseCountries(fixture('04-layer7-origin-countries.json'), 'origin');
  assert.equal(p.countries[0].code, 'US');
  assert.ok(Math.abs(p.countries[0].value - 24.414879) < 1e-6);
});

test('parseCountries: empty/malformed -> no throw', () => {
  assert.equal(parseCountries(null, 'target').countries.length, 0);
  assert.equal(parseCountries({ result: { top_0: [] } }, 'target').countries.length, 0);
  assert.equal(parseCountries({ result: { top_0: [{ value: 'x' }] } }, 'target').countries.length, 0);
});

test('parseSummary: flat summary_0 sorted desc', () => {
  const p = parseSummary({ result: { summary_0: { a: '10', b: '50', c: '30' } } });
  assert.deepEqual(p.items.map((i) => i.name), ['b', 'c', 'a']);
  assert.equal(p.items[0].value, 50);
});

test('parseSummary: empty for malformed', () => {
  assert.equal(parseSummary(null).items.length, 0);
  assert.equal(parseSummary({ result: {} }).items.length, 0);
});

test('recentActivity: latest point + 1h change', () => {
  const p = parseTimeseries(fixture('01-layer7-timeseries.json'));
  const r = recentActivity(p);
  assert.ok(r.latest);
  assert.equal(typeof r.change1h, 'number');
});

test('recentActivity: empty series -> nulls', () => {
  const r = recentActivity({ points: [] });
  assert.equal(r.latest, null);
  assert.equal(r.change1h, null);
});
