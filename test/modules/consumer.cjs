'use strict';
const assert = require('node:assert/strict');
const { functions, constants, aliases, version } = JSON.parse(process.argv[2]);
(async () => {
  const common = require('go-random'),
    esm = await import('go-random');
  assert.deepEqual(Object.keys(common).sort(), [...functions, ...constants, ...Object.keys(aliases)].sort());
  assert.deepEqual(Object.keys(esm.default).sort(), Object.keys(common).sort());
  assert.deepEqual(Object.keys(esm).sort(), [...functions, ...constants, 'default'].sort());
  for (const name of [...functions, ...constants]) assert.equal(esm.default[name], esm[name]);
  for (const [alias, name] of Object.entries(aliases)) {
    assert.equal(common[alias], common[name]);
    assert.equal(esm.default[alias], esm[name]);
    assert.equal(Object.hasOwn(esm, alias), false, 'Aliases belong to the default API, not named ESM exports');
    const route = 'go-random/' + alias;
    assert.throws(() => require(route), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' }, route);
    await assert.rejects(import(route), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' }, route);
  }
  const { int, string } = esm.default;
  assert.equal(
    int(0, 7, () => 0.5),
    4
  );
  assert.equal(string.MAX_STRING_LENGTH, esm.MAX_STRING_LENGTH);
  for (const name of functions) {
    assert.equal(typeof esm[name], 'function');
    for (const route of ['go-random/' + name, 'go-random/src/' + name + '.js']) {
      assert.equal(require(route), common[name]);
      assert.equal((await import(route)).default, esm[name]);
      assert.equal((await import(route))[name], esm[name]);
    }
  }
  assert.equal(require('go-random/index.js'), common);
  assert.equal((await import('go-random/index.js')).default, esm.default);
  assert.throws(() => require('go-random/src/utils/getItems.js'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
  await assert.rejects(import('go-random/src/utils/getItems.js'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
  assert.equal(require('go-random/package.json').version, version);
  assert.equal(
    esm.randInt(0, 7, () => 0.5),
    4
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
