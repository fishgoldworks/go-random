'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkCoverage } = require('../../scripts/lib/coverage.js');

function summary(totals = {}) {
  return {
    files: [{ path: 'src/fixture.js' }],
    totals: {
      totalLineCount: 1,
      coveredLineCount: 1,
      totalFunctionCount: 1,
      coveredFunctionCount: 1,
      totalBranchCount: 1000,
      coveredBranchCount: 997,
      coveredLinePercent: 100,
      coveredFunctionPercent: 100,
      coveredBranchPercent: 99.7,
      ...totals
    }
  };
}

test('coverage gate uses counts even when rounded percentages meet the floor', () => {
  assert.throws(() => checkCoverage(summary({ totalBranchCount: 998, coveredBranchCount: 995 })), /branch coverage/i);
  assert.doesNotThrow(() => checkCoverage(summary({ coveredBranchPercent: 0 })));
});

test('coverage gate compares large safe counts without product rounding', () => {
  assert.doesNotThrow(() =>
    checkCoverage(summary({ totalBranchCount: 9007199254740991, coveredBranchCount: 8980177656976769 }))
  );
  assert.throws(
    () => checkCoverage(summary({ totalBranchCount: 9007199254740991, coveredBranchCount: 8980177656976768 })),
    /branch coverage/i
  );
});

test('coverage gate applies line and function floors to raw counts', () => {
  assert.throws(() => checkCoverage(summary({ totalLineCount: 100000, coveredLineCount: 99999 })), /line coverage/i);
  assert.throws(
    () => checkCoverage(summary({ totalFunctionCount: 100000, coveredFunctionCount: 99999 })),
    /function coverage/i
  );
});

test('coverage gate rejects absent and malformed coverage', () => {
  for (const value of [undefined, null, {}, { files: [], totals: summary().totals }, { files: summary().files }]) {
    assert.throws(() => checkCoverage(value), /coverage/i);
  }
  for (const metric of ['Line', 'Branch', 'Function']) {
    for (const count of [-1, 0.5, NaN, Infinity, '1', null, undefined, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => checkCoverage(summary({ ['total' + metric + 'Count']: count })), /coverage/i);
      assert.throws(() => checkCoverage(summary({ ['covered' + metric + 'Count']: count })), /coverage/i);
    }
    assert.throws(() => checkCoverage(summary({ ['covered' + metric + 'Count']: 1001 })), /coverage/i);
  }
  assert.throws(() => checkCoverage(summary({ totalLineCount: 0, coveredLineCount: 0 })), /coverage/i);
  assert.throws(() => checkCoverage(summary({ totalBranchCount: 0, coveredBranchCount: 0 })), /coverage/i);
});

test('coverage of executable source without functions is valid', () => {
  assert.doesNotThrow(() => checkCoverage(summary({ totalFunctionCount: 0, coveredFunctionCount: 0 })));
});
