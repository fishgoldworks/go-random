/* Browser-only public contract checks: no private helper or Node imports. */
window.runBrowserContracts = function (R) {
  var count = 0;
  function check(value, message) {
    count++;
    if (!value) throw new Error(message);
  }
  function equal(a, b) {
    check(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) + ' != ' + JSON.stringify(b));
  }
  function throws(call, name) {
    var error;
    try {
      call();
    } catch (caught) {
      error = caught;
    }
    check(error && error.name === name, 'Expected ' + name);
  }
  function seeded(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var v = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    };
  }
  var aliasNames = {
    int: 'randInt',
    float: 'randFloat',
    bool: 'randBool',
    string: 'randStr',
    date: 'randDate',
    index: 'randIndex',
    pick: 'randPick',
    chance: 'randChance',
    shuffle: 'randShuffle',
    shuffleInPlace: 'randShuffleInPlace',
    sample: 'randSample'
  };
  var aliasCases = {
    int: function () {
      return [[1, 6], 1];
    },
    float: function () {
      return [[1, 2, undefined], 1];
    },
    bool: function () {
      return [[], false];
    },
    string: function () {
      return [[3, 'ab'], 'aaa'];
    },
    date: function () {
      return [[100, 107], new Date(100)];
    },
    index: function () {
      return [[['a', 'b'], null], 0];
    },
    pick: function () {
      return [[['a', 'b'], null], 'a'];
    },
    chance: function () {
      return [[0.5], true];
    },
    shuffle: function () {
      return [[['a', 'b']], ['b', 'a']];
    },
    shuffleInPlace: function () {
      return [[['a', 'b']], ['b', 'a']];
    },
    sample: function () {
      return [[['a', 'b'], 1], ['a']];
    }
  };
  var bound = R.createRandom(function () {
    return 0;
  });
  Object.keys(aliasNames).forEach(function (alias) {
    var name = aliasNames[alias];
    check(typeof R[alias] === 'function' && R[alias] === R[name], 'Namespace alias identity: ' + alias);
    check(typeof bound[alias] === 'function' && bound[alias] === bound[name], 'Bound alias identity: ' + alias);
    check(R[alias] !== bound[alias], 'Separate bound method: ' + alias);
    var spec = aliasCases[alias]();
    equal(
      R[alias].apply(
        null,
        spec[0].concat(function () {
          return 0;
        })
      ),
      spec[1]
    );
    spec = aliasCases[alias]();
    equal(bound[alias].apply(null, spec[0]), spec[1]);
  });
  ['DEFAULT_STRING_LENGTH', 'DEFAULT_STRING_CHARS', 'MAX_STRING_LENGTH'].forEach(function (name) {
    equal(R.string[name], R[name]);
  });
  var other = R.createRandom(function () {
    return 0.75;
  });
  check(bound.int !== other.int, 'Instances retain their own bound methods');
  equal(bound.int(0, 7), 0);
  equal(other.int(0, 7), 6);
  equal(bound.int(0, 7), 0);
  var source = seeded(12);
  equal(
    R.randBool(function () {
      return 0;
    }),
    false
  );
  equal(
    R.randBool(function () {
      return 0.5;
    }),
    true
  );
  equal(
    R.randInt(0, 7, function () {
      return 0.5;
    }),
    4
  );
  equal(R.randInt(8, 8), 8);
  equal(R.randFloat(0.29, 0.29, 2), 0.29);
  equal(
    R.randFloat(0, 1, null, function () {
      return 0.25;
    }),
    0.25
  );
  equal(
    R.randDate(0, 7, function () {
      return 0.5;
    }).getTime(),
    4
  );
  equal(R.randStr(3, '😀'), '😀😀😀');
  equal(
    R.randPick({ a: 'A', b: 'B' }, { b: 1 }, function () {
      return 0;
    }),
    'B'
  );
  equal(
    R.randIndex(['a', 'b'], [0, 1], function () {
      return 0;
    }),
    1
  );
  equal(R.randChance(0), false);
  equal(R.randChance(1), true);
  equal(
    R.randChance(0.5, function () {
      return 0.5;
    }),
    false
  );
  equal(
    R.randShuffle(['a', 'b'], function () {
      return 0;
    }),
    ['b', 'a']
  );
  equal(
    R.randSample(['a', 'b'], 1, function () {
      return 0;
    }),
    ['a']
  );
  var inplace = [1, 2];
  check(
    R.randShuffleInPlace(inplace, function () {
      return 0;
    }) === inplace,
    'in-place identity'
  );
  equal(inplace, [2, 1]);
  equal(R.randShuffle('😀'), ['😀']);
  equal(R.randShuffle(new Set([1])), [1]);
  equal(R.randSample(new Map([['a', 1]]), 1), [['a', 1]]);
  var a = ['a', 'b'],
    w = [0, 1],
    pick = R.createPicker(a, w, function () {
      return 0;
    });
  a[1] = 'c';
  w[1] = 0;
  equal(pick(), 'b');
  equal(R.createPicker([1], [0])(), undefined);
  equal(R.createPicker([])(), undefined);
  var instance = R.createRandom(function () {
    return 0;
  });
  equal(instance.randInt(8), 0);
  equal(instance.randStr(3, 'ab'), 'aaa');
  equal(instance.createPicker([1, 2])(), 1);
  equal(instance.randSample([1, 2], 1), [1]);
  throws(function () {
    R.randChance('0.5');
  }, 'TypeError');
  throws(function () {
    R.randChance(NaN);
  }, 'RangeError');
  throws(function () {
    R.randSample([1], 2);
  }, 'RangeError');
  throws(function () {
    R.randSample([1], '1');
  }, 'TypeError');
  throws(function () {
    R.randFloat(0.11, 0.12, 1);
  }, 'RangeError');
  throws(function () {
    R.randInt(0.1, 0.2);
  }, 'RangeError');
  throws(function () {
    R.randBool(function () {
      return 1;
    });
  }, 'RangeError');
  throws(function () {
    R.randShuffleInPlace(Object.freeze([1, 2]));
  }, 'TypeError');
  for (var n = 1; n <= 32; n++)
    for (var k = 0; k <= n; k++) {
      var items = Array.from({ length: n }, function (_, i) {
        return i;
      });
      var sample = R.randSample(items, k, source),
        shuffled = R.randShuffle(items, source);
      equal(sample.length, k);
      equal(new Set(sample).size, k);
      check(
        sample.every(function (v) {
          return items.indexOf(v) !== -1;
        }),
        'sample membership'
      );
      equal(shuffled.length, n);
      equal(new Set(shuffled).size, n);
      equal(
        items,
        Array.from({ length: n }, function (_, i) {
          return i;
        })
      );
    }
  for (var i = 0; i < 500; i++) {
    var number = R.randInt(-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, source);
    check(Number.isSafeInteger(number), 'safe signed integer');
    check(number >= -Number.MAX_SAFE_INTEGER && number <= Number.MAX_SAFE_INTEGER, 'integer bounds');
    var str = R.randStr(8, 'a😀b', source);
    equal(Array.from(str).length, 8);
  }
  // Review regressions: validate intrinsic boxed text, not custom coercions.
  var boxed = new String('😀a');
  equal(
    R.randPick(boxed, [1, 0], function () {
      return 0;
    }),
    '😀'
  );
  equal(
    R.randIndex(boxed, [0, 1], function () {
      return 0;
    }),
    1
  );
  equal(R.randShuffle(new String('😀')), ['😀']);
  equal(R.randSample(new String('😀'), 1), ['😀']);
  equal(R.createPicker(new String('😀'))(), '😀');
  var malformed = new String('\uD800');
  throws(function () {
    R.randPick(malformed);
  }, 'TypeError');
  throws(function () {
    R.randIndex(malformed);
  }, 'TypeError');
  throws(function () {
    R.randShuffle(malformed);
  }, 'TypeError');
  throws(function () {
    R.randSample(malformed, 1);
  }, 'TypeError');
  throws(function () {
    R.createPicker(malformed);
  }, 'TypeError');
  equal(R.randSample(malformed, 0), []);
  var conversions = 0,
    invalid = {};
  invalid[Symbol.toPrimitive] = function () {
    conversions++;
    return NaN;
  };
  throws(function () {
    R.randDate(invalid, 0);
  }, 'TypeError');
  equal(conversions, 1);
  conversions = 0;
  throws(function () {
    R.createRandom(function () {
      return 0;
    }).randDate(0, invalid);
  }, 'TypeError');
  equal(conversions, 1);
  var wideSource = seeded(734),
    negative = new Set(),
    positive = new Set();
  for (var j = 0; j < 8192; j++) {
    var wide = R.randInt(-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, wideSource);
    (wide < 0 ? negative : positive).add(Math.abs(wide) % 256);
  }
  check(negative.size > 128, 'negative wide integer low-bit diversity');
  check(positive.size > 128, 'positive wide integer low-bit diversity');
  for (var unit of [0, 0.25, 0.5, 0.75]) {
    var position =
      (R.randFloat(-Number.MAX_VALUE, Number.MAX_VALUE, null, function () {
        return unit;
      }) /
        Number.MAX_VALUE +
        1) /
      2;
    check(Math.abs(position - unit) < 1e-14, 'extreme-float interpolation position');
  }
  // Power-of-two boundaries guard the signed 32-bit shift fast path.
  for (var bits of [1, 26, 27, 30, 31, 32, 33, 53]) {
    var endpoint = Math.pow(2, bits) - 1;
    equal(
      R.randInt(0, endpoint, function () {
        return 0;
      }),
      0
    );
    equal(
      R.randInt(0, endpoint, function () {
        return 1 - Number.EPSILON / 2;
      }),
      endpoint
    );
    equal(
      R.randInt(-endpoint, 0, function () {
        return 0;
      }),
      -endpoint
    );
  }
  equal(
    R.randFloat(0.1, 2.9, 0, function () {
      return 0;
    }),
    1
  );
  equal(
    R.randFloat(-2.9, -0.1, 0, function () {
      return 0;
    }),
    -2
  );
  throws(function () {
    R.randFloat(0.1, 0.2, 0);
  }, 'RangeError');
  var overriddenText = Object.assign(new String('a😀'), {
    [Symbol.iterator]: function* () {
      yield 42;
    }
  });
  equal(
    R.randPick(overriddenText, null, function () {
      return 0;
    }),
    'a'
  );
  equal(
    R.randSample(overriddenText, 1, function () {
      return 0;
    }),
    ['a']
  );
  return count;
};
