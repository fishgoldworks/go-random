'use strict';
const path = require('node:path');
const { test } = require('node:test');
const { scenarios, runScenario } = require('./helpers/capabilities.js');
const entry = process.env.GO_RANDOM_ENTRY || path.join(__dirname, '../index.js');
for (const scenario of scenarios) {
  test('fresh optional capabilities: ' + scenario, () => {
    runScenario(entry, scenario);
  });
}
