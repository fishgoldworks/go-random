'use strict';

// Percentages printed by Node are rounded. Compare exact integer counts instead.
function checkCoverage(summary, sourceFiles) {
  if (!summary || !Array.isArray(summary.files) || summary.files.length === 0 || !summary.totals) {
    throw new Error('Source coverage is missing');
  }
  if (sourceFiles) {
    const expected = new Set(sourceFiles);
    const observed = new Set(summary.files.map((file) => file.path));
    for (const file of expected) {
      if (!observed.has(file)) throw new Error('Missing source coverage: ' + file);
    }
    for (const file of observed) {
      if (!expected.has(file)) throw new Error('Unexpected file in source coverage: ' + file);
    }
  }
  for (const metric of ['Line', 'Branch', 'Function']) {
    const total = summary.totals['total' + metric + 'Count'];
    const covered = summary.totals['covered' + metric + 'Count'];
    if (
      !Number.isSafeInteger(total) ||
      !Number.isSafeInteger(covered) ||
      total < 0 ||
      covered < 0 ||
      covered > total ||
      (total === 0 && metric !== 'Function')
    ) {
      throw new Error('Invalid ' + metric.toLowerCase() + ' coverage counts');
    }
    // BigInt avoids rounding the products even for large safe-integer counts.
    const passes = metric === 'Branch' ? BigInt(covered) * 1000n >= BigInt(total) * 997n : covered === total;
    if (!passes) {
      throw new Error(
        metric.toLowerCase() +
          ' coverage ' +
          covered +
          '/' +
          total +
          ' is below ' +
          (metric === 'Branch' ? '99.7%' : '100%')
      );
    }
  }
}

module.exports = { checkCoverage };
