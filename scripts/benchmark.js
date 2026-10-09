'use strict';

// Run: node scripts/benchmark.js [path/to/baseline-or-entry.js] [--native]
// Measurements are observations, not unit-test thresholds or guarantees.
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const os = require('node:os');
const loadLibrary = require('./lib/load-library.js');
const current = loadLibrary(path.join(__dirname, '..'));
const args = process.argv.slice(2);
const native = args.includes('--native');
const baselinePaths = args.filter((arg) => arg !== '--native');
if (baselinePaths.length > 1 || baselinePaths.some((arg) => arg.startsWith('--'))) {
  throw new Error('Usage: node scripts/benchmark.js [baseline-directory-or-file] [--native]');
}
const baseline = baselinePaths[0] ? loadLibrary(baselinePaths[0]) : null;

const seeded = require('../benchmarks/seeded.js');
const cases = require('../benchmarks/hot-paths.js');

let sink = 0;
function measure(operation, iterations, seed) {
  const random = native ? undefined : seeded(seed);
  const start = performance.now();
  for (let i = 0; i < iterations; i++) sink = (sink + operation(random)) | 0;
  return performance.now() - start;
}
function median(numbers) {
  return [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];
}
const results = [];
for (const [name, iterations, create] of cases) {
  const next = create(current),
    old = baseline && create(baseline);
  for (let round = 0; round < 3; round++) {
    measure(next, Math.min(iterations, 10000), round);
    if (old) measure(old, Math.min(iterations, 10000), round);
  }
  const currentMs = [],
    baselineMs = [];
  for (let round = 0; round < 7; round++) {
    // Alternate ordering to reduce a systematic warm-up/thermal advantage.
    if (old && round % 2 === 0) baselineMs.push(measure(old, iterations, 100 + round));
    currentMs.push(measure(next, iterations, 100 + round));
    if (old && round % 2 === 1) baselineMs.push(measure(old, iterations, 100 + round));
  }
  const currentMedianMs = median(currentMs);
  const baselineMedianMs = old ? median(baselineMs) : null;
  results.push({
    name,
    iterations,
    currentMedianMs,
    baselineMedianMs,
    relativeThroughput: old ? baselineMedianMs / currentMedianMs : null,
    currentSamplesMs: currentMs,
    baselineSamplesMs: baselineMs
  });
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      v8: process.versions.v8,
      source: native ? 'Math.random (native default; not identical draws)' : 'deterministic seeded callback',
      platform: process.platform,
      architecture: process.arch,
      cpu: os.cpus()[0].model,
      rounds: 7,
      sink,
      results,
      notes:
        'Single process, alternating order. Use --native to measure the default source. Runtime/CPU/JIT dependent; no performance assertions. Array-like inputs now materialize arrays by design.'
    },
    null,
    2
  )
);
