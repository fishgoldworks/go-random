'use strict';

// Shared by isolated Node consumers and fresh browser realms. Keep Node 8 syntax.
var scenarios = [
  'native',
  'symbol-missing',
  'symbol-null',
  'iterator-missing',
  'iterator-null',
  'map-missing',
  'set-missing',
  'map-iterator-missing',
  'set-iterator-missing',
  'globalThis-missing',
  'globalThis-null',
  'constructors-missing',
  'iterators-missing'
];

function prepare(realm, scenario) {
  if (scenarios.indexOf(scenario) === -1) throw new Error('Unknown capability scenario: ' + scenario);
  var symbol = realm.Symbol;
  var state = {
    iterator: symbol.iterator,
    toPrimitive: symbol.toPrimitive,
    toStringTag: symbol.toStringTag,
    item: { id: 1 },
    scenario: scenario
  };
  state.map = new realm.Map([['key', state.item]]);
  state.set = new realm.Set([state.item]);
  if (scenario === 'symbol-missing' || scenario === 'constructors-missing') delete realm.Symbol;
  if (scenario === 'symbol-null') realm.Symbol = null;
  if (scenario === 'iterator-missing' || scenario === 'iterator-null' || scenario === 'iterators-missing') {
    // The native well-known property is non-configurable; retain a callable
    // constructor and its other members while removing only the iterator key.
    realm.Symbol = function Symbol(description) {
      return symbol(description);
    };
    Object.getOwnPropertyNames(symbol).forEach(function (key) {
      if (['iterator', 'name', 'length', 'prototype'].indexOf(key) === -1) {
        Object.defineProperty(realm.Symbol, key, Object.getOwnPropertyDescriptor(symbol, key));
      }
    });
    if (scenario === 'iterator-null') realm.Symbol.iterator = null;
  }
  if (scenario === 'map-iterator-missing' || scenario === 'iterators-missing')
    delete realm.Map.prototype[symbol.iterator];
  if (scenario === 'set-iterator-missing' || scenario === 'iterators-missing')
    delete realm.Set.prototype[symbol.iterator];
  if (scenario === 'map-missing' || scenario === 'constructors-missing') delete realm.Map;
  if (scenario === 'set-missing' || scenario === 'constructors-missing') delete realm.Set;
  if (scenario === 'globalThis-missing' || scenario === 'constructors-missing') delete realm.globalThis;
  if (scenario === 'globalThis-null') realm.globalThis = null;
  state.iterable = !!(realm.Symbol && realm.Symbol.iterator);
  state.mapIterable = state.iterable && typeof state.map[state.iterator] === 'function';
  state.setIterable = state.iterable && typeof state.set[state.iterator] === 'function';
  state.realm = realm;
  state.symbolAfter = realm.Symbol;
  state.mapAfter = realm.Map;
  state.setAfter = realm.Set;
  state.globalAfter = realm.globalThis;
  return state;
}

function check(api, state) {
  var count = 0;
  function ok(value, message) {
    count++;
    if (!value) throw new Error(state.scenario + ': ' + message);
  }
  function equal(actual, expected) {
    ok(JSON.stringify(actual) === JSON.stringify(expected), 'Unexpected value: ' + JSON.stringify(actual));
  }
  function throws(call, expected) {
    var caught;
    try {
      call();
    } catch (error) {
      caught = error;
    }
    ok(
      typeof expected === 'string' ? caught && caught.name === expected : caught === expected,
      'Expected error preserved'
    );
  }
  function noRandom() {
    throw new Error('Unexpected random draw');
  }
  var draws = 0;
  function zero() {
    draws++;
    return 0;
  }
  var item = state.item;
  ok(api.randBool(zero) === false, 'boolean');
  ok(api.randInt(0, 7, zero) === 0, 'integer');
  ok(api.randFloat(1, 2, undefined, zero) === 1, 'float');
  ok(api.randDate(0, 7, zero).getTime() === 0, 'date');
  ok(api.randChance(0.5, zero) === true, 'chance');
  ok(draws === 5, 'source called exactly once per draw');
  ok(api.randStr(3, '😀', noRandom) === '😀😀😀', 'Unicode token');
  ok(api.randPick([item], undefined, noRandom) === item, 'array item identity');
  ok(api.randPick({ item: item }, undefined, noRandom) === item, 'record item identity');
  ok(api.randPick({ 0: item, length: 1 }, undefined, noRandom) === item, 'array-like identity');
  ok(api.randPick(new String('😀'), undefined, noRandom) === '😀', 'boxed Unicode');
  ok(api.randIndex({ item: item }, undefined, noRandom) === 0, 'record index');
  ok(api.createPicker({ item: item }, { item: 1 }, zero)() === item, 'named weights');
  ok(api.createPicker([item], undefined, noRandom)() === item, 'picker snapshot identity');
  var shuffled = api.randShuffle([item], noRandom);
  ok(shuffled[0] === item, 'shallow shuffle');
  var mutable = [item];
  ok(api.randShuffleInPlace(mutable, noRandom) === mutable, 'in-place array identity');
  ok(api.randSample([item], 1, noRandom)[0] === item, 'sample item identity');
  var bound = api.createRandom(zero);
  ok(bound.pick === bound.randPick && bound.pick([item]) === item, 'bound aliases and identity');
  ok(!api.pick || api.pick === api.randPick, 'namespace alias identity');
  var sentinel = { failure: true };
  throws(function () {
    api.randBool(function () {
      throw sentinel;
    });
  }, sentinel);
  throws(function () {
    api.createRandom(null);
  }, 'TypeError');
  throws(function () {
    api.randSample([item], -1, zero);
  }, 'RangeError');
  throws(function () {
    api.randPick([item], { item: 1 }, zero);
  }, 'TypeError');
  throws(function () {
    api.randStr(1, '\ud800', zero);
  }, 'TypeError');
  var reads = 0;
  var skipped = {};
  Object.defineProperty(skipped, 'length', {
    get: function () {
      reads++;
      throw sentinel;
    }
  });
  Object.defineProperty(skipped, state.iterator, {
    get: function () {
      reads++;
      throw sentinel;
    }
  });
  equal(api.randSample(skipped, 0, noRandom), []);
  ok(api.randStr(0, skipped, noRandom) === '', 'zero-length bypass');
  ok(reads === 0 && Object.getOwnPropertyDescriptor(skipped, 'length').get, 'bypass leaves input untouched');
  var coercions = 0;
  var numeric = {};
  numeric[state.toPrimitive] = function (hint) {
    ok(hint === 'number', 'numeric hint');
    coercions++;
    return 3;
  };
  ok(api.randInt(numeric, 3, noRandom) === 3 && coercions === 1, 'native coercion independent of Symbol global');
  var spoof = { item: item };
  spoof[state.toStringTag] = 'String';
  ok(api.randPick(spoof, undefined, noRandom) === item, 'string tag cannot spoof brand');
  var iteratorReads = 0,
    starts = 0,
    steps = 0;
  var iterable = { 0: item, length: 1 };
  Object.defineProperty(iterable, state.iterator, {
    get: function () {
      iteratorReads++;
      var start = function () {
        starts++;
        ok(this === iterable, 'iterator receiver');
        var iterator = {
          next: function () {
            ok(this === iterator, 'next receiver');
            steps++;
            return { value: item, done: steps > 1 };
          }
        };
        return iterator;
      };
      start.call = function () {
        throw sentinel;
      };
      return start;
    }
  });
  ok(api.randPick(iterable, undefined, noRandom) === item, 'iterable or array-like fallback');
  ok(
    iteratorReads === (state.iterable ? 1 : 0) &&
      starts === (state.iterable ? 1 : 0) &&
      steps === (state.iterable ? 2 : 0),
    'iterator observed once or skipped'
  );
  if (state.iterable) {
    var failing = {};
    failing[state.iterator] = function () {
      throw sentinel;
    };
    throws(function () {
      api.randPick(failing, undefined, noRandom);
    }, sentinel);
  }
  if (state.iterable) {
    // A user getter may remove an optional global after its protocol key was
    // resolved. Complete that iteration using the acquired key and method.
    var savedSymbol = state.realm.Symbol;
    var boundNoRandom = api.createRandom(noRandom);
    var consume = [
      function (value) {
        return api.randIndex(value, undefined, noRandom) === 0;
      },
      function (value) {
        return api.randPick(value, undefined, noRandom) === item;
      },
      function (value) {
        return api.createPicker(value, undefined, noRandom)() === item;
      },
      function (value) {
        return api.randShuffle(value, noRandom)[0] === item;
      },
      function (value) {
        return api.randSample(value, 1, noRandom)[0] === item;
      },
      function (value) {
        return boundNoRandom.index(value) === 0;
      },
      function (value) {
        return boundNoRandom.pick(value) === item;
      },
      function (value) {
        return boundNoRandom.createPicker(value)() === item;
      },
      function (value) {
        return boundNoRandom.shuffle(value)[0] === item;
      },
      function (value) {
        return boundNoRandom.sample(value, 1)[0] === item;
      }
    ];
    [undefined, null, function Symbol() {}].forEach(function (replacement) {
      consume.forEach(function (operation) {
        var getterCalls = 0,
          methodCalls = 0,
          steps = 0;
        var changing = {};
        Object.defineProperty(changing, state.iterator, {
          get: function () {
            getterCalls++;
            state.realm.Symbol = replacement;
            return function () {
              methodCalls++;
              ok(this === changing, 'captured iterator receiver');
              var iterator = {
                next: function () {
                  ok(this === iterator, 'captured next receiver');
                  steps++;
                  return { value: item, done: steps > 1 };
                }
              };
              return iterator;
            };
          }
        });
        try {
          ok(operation(changing), 'iteration survives optional Symbol changes in its getter');
          ok(getterCalls === 1 && methodCalls === 1 && steps === 2, 'captured iteration runs once');
          ok(state.realm.Symbol === replacement, 'operation leaves the getter global change intact');
          var later = { 0: item, length: 1 };
          Object.defineProperty(later, state.iterator, {
            get: function () {
              throw sentinel;
            }
          });
          ok(api.randPick(later, undefined, noRandom) === item, 'later calls use current optional capability');
        } finally {
          state.realm.Symbol = savedSymbol;
        }
      });
    });
  }
  var pair = api.randPick(state.map, undefined, noRandom);
  ok(
    state.mapIterable ? pair[0] === 'key' && pair[1] === item : pair === undefined,
    'Map protocol independent of constructor'
  );
  ok(
    api.randPick(state.set, undefined, noRandom) === (state.setIterable ? item : undefined),
    'Set protocol independent of constructor'
  );
  if (!state.mapIterable) {
    ok(api.randIndex(state.map, undefined, noRandom) === -1, 'unsupported Map index');
    equal(api.randShuffle(state.map, noRandom), []);
    ok(api.createPicker(state.map, undefined, noRandom)() === undefined, 'empty picker');
    throws(function () {
      api.randSample(state.map, 1, noRandom);
    }, 'RangeError');
  }
  ok(
    state.realm.Symbol === state.symbolAfter &&
      state.realm.Map === state.mapAfter &&
      state.realm.Set === state.setAfter &&
      state.realm.globalThis === state.globalAfter,
    'library must not restore or polyfill globals'
  );
  return count;
}

module.exports = { scenarios: scenarios, prepare: prepare, check: check };
