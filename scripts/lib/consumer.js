'use strict';
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { consumerRoot } = require('../package-layout.js');
// Bare package imports must resolve from an external consumer, never from the
// private development manifest or its dependencies.
exports.createConsumer = function () {
  const source = consumerRoot();
  const consumer = fs.mkdtempSync(path.join(os.tmpdir(), 'go-random-consumer-'));
  const cleanup = () => fs.rmSync(consumer, { recursive: true, force: true });
  try {
    fs.writeFileSync(path.join(consumer, 'package.json'), '{"private":true,"type":"module"}\n');
    const installed = path.join(consumer, 'node_modules/go-random');
    fs.mkdirSync(path.dirname(installed), { recursive: true });
    fs.cpSync(source, installed, { recursive: true });
    return { consumer, installed, cleanup };
  } catch (error) {
    cleanup();
    throw error;
  }
};
