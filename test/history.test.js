import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trimHistory, shouldAppend, buildSnapshot } from '../functions/_lib/history.js';

test('trimHistory: keeps last 168', () => {
  const list = Array.from({ length: 200 }, (_, i) => ({ ts: i }));
  const t = trimHistory(list);
  assert.equal(t.length, 168);
  assert.equal(t[0].ts, 32);
  assert.equal(t[167].ts, 199);
});

test('trimHistory: under max unchanged', () => {
  const list = [{ ts: 1 }, { ts: 2 }];
  assert.equal(trimHistory(list).length, 2);
});

test('trimHistory: non-array -> []', () => {
  assert.deepEqual(trimHistory(null), []);
});

test('shouldAppend: empty -> true', () => {
  assert.equal(shouldAppend([]), true);
});

test('shouldAppend: recent -> false', () => {
  const recent = Date.now() - 10 * 60 * 1000;
  assert.equal(shouldAppend([{ ts: recent }]), false);
});

test('shouldAppend: older than 55min -> true', () => {
  const old = Date.now() - 60 * 60 * 1000;
  assert.equal(shouldAppend([{ ts: old }]), true);
});

test('buildSnapshot: top 25 per layer', () => {
  const l7 = Array.from({ length: 40 }, (_, i) => ({ code: 'C' + i, name: 'C' + i, value: 40 - i }));
  const l3 = Array.from({ length: 3 }, (_, i) => ({ code: 'D' + i, name: 'D' + i, value: 3 - i }));
  const radar = { l7: { countries: l7 }, l3: { countries: l3 } };
  const snap = buildSnapshot(radar, 123);
  assert.equal(snap.ts, 123);
  assert.equal(snap.l7.length, 25);
  assert.equal(snap.l7[0].code, 'C0');
  assert.equal(snap.l3.length, 3);
});
