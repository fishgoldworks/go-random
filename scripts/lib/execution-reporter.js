'use strict';

// Worker summaries are emitted after the harness finishes. A synthetic passing
// file test after process.exit(0) does not supply this completion evidence.
module.exports = async function* executionReporter(events) {
  const files = {};
  const workers = new Set();
  let summary;

  for await (const event of events) {
    if (event.type === 'test:enqueue' && event.data.file === event.data.name) {
      workers.add(event.data.file);
    }

    if (event.type === 'test:summary') {
      if (event.data.file) {
        files[event.data.file] = event.data.counts;
      } else {
        summary = event.data.counts;
      }
    }
  }

  yield JSON.stringify({ files, workers: [...workers], summary }) + '\n';
};
