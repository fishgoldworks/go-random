'use strict';

function summarizeMutations(results) {
  const counts = Object.fromEntries(
    ['killed', 'survived', 'timeout', 'invalid'].map((status) => [
      status,
      results.filter((result) => result.status === status).length
    ])
  );
  const denominator = counts.killed + counts.survived + counts.timeout;
  const score = denominator ? (100 * counts.killed) / denominator : 0;
  const threshold = 80;
  return { counts, score, threshold, passed: score >= threshold && counts.timeout === 0 && counts.invalid === 0 };
}

module.exports = { summarizeMutations };
