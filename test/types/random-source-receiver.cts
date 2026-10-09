import R = require('go-random');
// @ts-expect-error standalone UMD files have no declaration entry; use the typed root
import bundle = require('go-random/dist/go-random.js');
// @ts-expect-error minified UMD files are also runtime-only
import minified = require('go-random/dist/go-random.min.js');
import focused_randBool = require('go-random/randBool');
import focused_randInt = require('go-random/randInt');
import focused_randFloat = require('go-random/randFloat');
import focused_randDate = require('go-random/randDate');
import focused_randStr = require('go-random/randStr');
import focused_randIndex = require('go-random/randIndex');
import focused_randPick = require('go-random/randPick');
import focused_createPicker = require('go-random/createPicker');
import focused_randShuffle = require('go-random/randShuffle');
import focused_randShuffleInPlace = require('go-random/randShuffleInPlace');
import focused_randSample = require('go-random/randSample');
import focused_randChance = require('go-random/randChance');
import focused_createRandom = require('go-random/createRandom');

function bad(this: { draw: number }): number {
  return this.draw;
}
// @ts-expect-error random sources are invoked without a receiver
const invalid: R.RandomSource = bad;
// @ts-expect-error primitive receivers are also unavailable
const primitive: R.RandomSource = function (this: number) {
  return this;
};
// @ts-expect-error null is not the receiver passed by the library
const nullable: R.RandomSource = function (this: null) {
  return 0;
};
const contextual: R.RandomSource = function () {
  const receivers: undefined[] = [this];
  // @ts-expect-error contextual this cannot provide user state
  const invalidState = this.draw;
  return 0;
};
const receivers: R.RandomSource[] = [
  () => 0,
  function () {
    return 0;
  },
  function (this: undefined) {
    const receivers: undefined[] = [this];
    return 0;
  },
  function (this: void) {
    return 0;
  },
  function (this: unknown) {
    return 0;
  },
  bad.bind({ draw: 0 }),
  Math.random
];
const args: Parameters<R.RandomSource> = [];
const result: ReturnType<R.RandomSource> = 0;
// @ts-expect-error the source receives no positional arguments
const takesArgument: R.RandomSource = (draw: number) => draw;
// @ts-expect-error source results must be primitive numbers
const boxed: R.RandomSource = () => new Number(0);
// @ts-expect-error promises are not random draws
const asyncSource: R.RandomSource = async () => 0;
for (const source of receivers) {
  const bool: boolean = R.randBool(source);
  const alias: boolean = R.bool(source);
  const focused: boolean = focused_randBool(source);
  const bound = R.createRandom(source);
  const detached: () => boolean = bound.bool;
  const value: boolean = detached();
  const pick = R.createPicker(['a', 'b'] as const, null, source);
  const item: 'a' | 'b' | undefined = pick();
  const boundPick = bound.createPicker(['a', 'b'] as const);
  const boundItem: 'a' | 'b' | undefined = boundPick();
}

// @ts-expect-error randBool cannot supply the callback's required receiver
R.randBool(bad);
// @ts-expect-error focused randBool preserves the receiver constraint
focused_randBool(bad);

// @ts-expect-error randInt cannot supply the callback's required receiver
R.randInt(0, 7, bad);
// @ts-expect-error focused randInt preserves the receiver constraint
focused_randInt(0, 7, bad);

// @ts-expect-error randFloat cannot supply the callback's required receiver
R.randFloat(0, 1, null, bad);
// @ts-expect-error focused randFloat preserves the receiver constraint
focused_randFloat(0, 1, null, bad);

// @ts-expect-error randDate cannot supply the callback's required receiver
R.randDate(0, 7, bad);
// @ts-expect-error focused randDate preserves the receiver constraint
focused_randDate(0, 7, bad);

// @ts-expect-error randStr cannot supply the callback's required receiver
R.randStr(1, 'ab', bad);
// @ts-expect-error focused randStr preserves the receiver constraint
focused_randStr(1, 'ab', bad);

// @ts-expect-error randIndex cannot supply the callback's required receiver
R.randIndex(['a', 'b'], null, bad);
// @ts-expect-error focused randIndex preserves the receiver constraint
focused_randIndex(['a', 'b'], null, bad);

// @ts-expect-error randPick cannot supply the callback's required receiver
R.randPick(['a', 'b'], null, bad);
// @ts-expect-error focused randPick preserves the receiver constraint
focused_randPick(['a', 'b'], null, bad);

// @ts-expect-error createPicker cannot supply the callback's required receiver
R.createPicker(['a', 'b'], null, bad);
// @ts-expect-error focused createPicker preserves the receiver constraint
focused_createPicker(['a', 'b'], null, bad);

// @ts-expect-error randShuffle cannot supply the callback's required receiver
R.randShuffle(['a', 'b'], bad);
// @ts-expect-error focused randShuffle preserves the receiver constraint
focused_randShuffle(['a', 'b'], bad);

// @ts-expect-error randShuffleInPlace cannot supply the callback's required receiver
R.randShuffleInPlace(['a', 'b'], bad);
// @ts-expect-error focused randShuffleInPlace preserves the receiver constraint
focused_randShuffleInPlace(['a', 'b'], bad);

// @ts-expect-error randSample cannot supply the callback's required receiver
R.randSample(['a', 'b'], 1, bad);
// @ts-expect-error focused randSample preserves the receiver constraint
focused_randSample(['a', 'b'], 1, bad);

// @ts-expect-error randChance cannot supply the callback's required receiver
R.randChance(0.5, bad);
// @ts-expect-error focused randChance preserves the receiver constraint
focused_randChance(0.5, bad);

// @ts-expect-error createRandom cannot supply the callback's required receiver
R.createRandom(bad);
// @ts-expect-error focused createRandom preserves the receiver constraint
focused_createRandom(bad);

// @ts-expect-error int shares the canonical source contract
R.int(0, 7, bad);

// @ts-expect-error float shares the canonical source contract
R.float(0, 1, null, bad);

// @ts-expect-error bool shares the canonical source contract
R.bool(bad);

// @ts-expect-error string shares the canonical source contract
R.string(1, 'ab', bad);

// @ts-expect-error date shares the canonical source contract
R.date(0, 7, bad);

// @ts-expect-error index shares the canonical source contract
R.index(['a', 'b'], null, bad);

// @ts-expect-error pick shares the canonical source contract
R.pick(['a', 'b'], null, bad);

// @ts-expect-error chance shares the canonical source contract
R.chance(0.5, bad);

// @ts-expect-error shuffle shares the canonical source contract
R.shuffle(['a', 'b'], bad);

// @ts-expect-error shuffleInPlace shares the canonical source contract
R.shuffleInPlace(['a', 'b'], bad);

// @ts-expect-error sample shares the canonical source contract
R.sample(['a', 'b'], 1, bad);

R.randBool(function () {
  const receivers: undefined[] = [this];
  // @ts-expect-error a contextually typed source cannot use object state
  return this.draw;
});
focused_createRandom(function () {
  const receivers: undefined[] = [this];
  return 0;
});
