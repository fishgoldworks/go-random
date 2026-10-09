'use strict';
const { performance } = require('node:perf_hooks'),
  os = require('node:os');
const cases = require('../benchmarks/features.js');

let sink = 0;
function time(make, count) {
  const op = make(),
    start = performance.now();
  for (let i = 0; i < count; i++) sink = (sink + op()) | 0;
  const duration = performance.now() - start;
  if (typeof op.afterBatch === 'function') sink = (sink + op.afterBatch()) | 0;
  return duration;
}

const samples = cases.map(() => []);
for (const [, count, make] of cases) for (let i = 0; i < 2; i++) time(make, Math.min(count, 500));
for (let round = 0; round < 7; round++) {
  const order = cases.map((_, i) => i);
  if (round % 2) order.reverse();
  for (const i of order) samples[i].push(time(cases[i][2], cases[i][1]));
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      v8: process.versions.v8,
      platform: process.platform,
      arch: process.arch,
      cpu: os.cpus()[0].model,
      rounds: 7,
      sink,
      notes:
        'Seeded inputs, alternating order; medians are observations, not guarantees. Setup is measured separately; final setup results are consumed after timing. No allocation or retained-heap measurement. No timing assertions.',
      results: cases.map(([name, iterations], i) => ({
        name,
        iterations,
        medianMs: [...samples[i]].sort((a, b) => a - b)[3],
        samplesMs: samples[i]
      }))
    },
    null,
    2
  )
);
