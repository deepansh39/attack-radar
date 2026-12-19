import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeSpikes } from '../functions/_lib/spikes.js';

const mkSnap = (ts, l7, l3) => ({ ts, l7, l3 });

test('computeSpikes: flags a country up >= 50%', () => {
  const history = [
    mkSnap(1, [{ code: 'US', name: 'United States', value: 2 }], []),
    mkSnap(2, [{ code: 'US', name: 'United States', value: 2 }], [])
  ];
  const now = { l7: [{ code: 'US', name: 'United States', value: 5 }], l3: [] };
  const spikes = computeSpikes(history, now);
  assert.equal(spikes.length, 1);
  assert.equal(spikes[0].code, 'US');
  assert.equal(spikes[0].layer, 'l7');
  assert.equal(spikes[0].base, 2);
  assert.equal(spikes[0].now, 5);
  assert.equal(spikes[0].pct, 150);
});

test('computeSpikes: ignores share below 1%', () => {
  const history = [
    mkSnap(1, [{ code: 'XX', name: 'X', value: 0.5 }], []),
    mkSnap(2, [{ code: 'XX', name: 'X', value: 0.5 }], [])
  ];
  const now = { l7: [{ code: 'XX', name: 'X', value: 0.9 }], l3: [] };
  assert.equal(computeSpikes(history, now).length, 0);
});

test('computeSpikes: does not flag a rise below 50%', () => {
  const history = [
    mkSnap(1, [{ code: 'US', name: 'US', value: 10 }], []),
    mkSnap(2, [{ code: 'US', name: 'US', value: 10 }], [])
  ];
  const now = { l7: [{ code: 'US', name: 'US', value: 12 }], l3: [] };
  assert.equal(computeSpikes(history, now).length, 0);
});

test('computeSpikes: new country (base 0) -> pct null, included if >= 1%', () => {
  const history = [mkSnap(1, [], []), mkSnap(2, [], [])];
  const now = { l7: [{ code: 'BR', name: 'Brazil', value: 3 }], l3: [] };
  const spikes = computeSpikes(history, now);
  assert.equal(spikes.length, 1);
  assert.equal(spikes[0].code, 'BR');
  assert.equal(spikes[0].pct, null);
  assert.equal(spikes[0].base, 0);
});

test('computeSpikes: not enough baseline (<2 snaps) -> empty', () => {
  const history = [mkSnap(1, [{ code: 'US', name: 'US', value: 2 }], [])];
  const now = { l7: [{ code: 'US', name: 'US', value: 10 }], l3: [] };
  assert.equal(computeSpikes(history, now).length, 0);
});

test('computeSpikes: caps at top 10, sorted desc', () => {
  const snaps = [];
  for (let i = 0; i < 6; i++) {
    const l7 = [];
    for (let j = 0; j < 15; j++) l7.push({ code: 'C' + j, name: 'C' + j, value: 1 });
    snaps.push(mkSnap(i, l7, []));
  }
  const now = { l7: [], l3: [] };
  for (let j = 0; j < 15; j++) now.l7.push({ code: 'C' + j, name: 'C' + j, value: 5 });
  const spikes = computeSpikes(snaps, now);
  assert.equal(spikes.length, 10);
  assert.equal(spikes[0].pct, 400);
});
