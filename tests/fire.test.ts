import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOUSE, TRENCHES, TREE, cleanPlan, dailyValley, outcome, simulate, stars } from '../src/shared/fire.ts';

const days = Array.from({ length: 90 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10));

test('the same date always gives the same valley', () => {
  const a = dailyValley('2026-12-09');
  const b = dailyValley('2026-12-09');
  assert.deepEqual(a.valley.tiles, b.valley.tiles);
  assert.equal(a.valley.wind, b.valley.wind);
  assert.notDeepEqual(dailyValley('2026-12-10').valley.tiles, a.valley.tiles);
});

test('every day for 90 days is a fair puzzle', () => {
  for (const day of days) {
    const { valley, par, parSaved, baseline } = dailyValley(day);
    const none = outcome(valley, new Set());
    const best = outcome(valley, new Set(par));
    assert.ok(par.length <= TRENCHES, `${day}: par uses too many cuts`);
    assert.ok(none.housesSaved <= valley.houses * 0.34, `${day}: village is not threatened`);
    assert.ok(best.housesSaved >= Math.ceil(valley.houses * 0.6), `${day}: par cannot save the village`);
    assert.ok(parSaved - baseline >= 25, `${day}: cuts barely matter`);
  }
});

test('stumps never burn and fire only spreads through trees and houses', () => {
  const { valley, par } = dailyValley('2026-12-09');
  const cuts = new Set(par);
  const burn = simulate(valley, cuts);
  for (let i = 0; i < valley.tiles.length; i++) {
    if (!burn.burned[i]) continue;
    assert.ok(!cuts.has(i));
    assert.ok(valley.tiles[i] === TREE || valley.tiles[i] === HOUSE);
  }
});

test('the server rejects bad plans', () => {
  const { valley, par } = dailyValley('2026-12-09');
  assert.ok(cleanPlan(valley, par));
  assert.equal(cleanPlan(valley, 'x'), null);
  assert.equal(cleanPlan(valley, [...par, 0, 1, 2, 3, 4, 5, 6]), null);
  assert.equal(cleanPlan(valley, [valley.sparks[0]]), null);
  const house = valley.tiles.findIndex((t) => t === HOUSE);
  assert.equal(cleanPlan(valley, [house]), null);
});

test('stars are relative to par', () => {
  assert.equal(stars(80, 80), 3);
  assert.equal(stars(73, 80), 2);
  assert.equal(stars(61, 80), 1);
  assert.equal(stars(40, 80), 0);
});
