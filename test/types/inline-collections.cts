import type { RandomSource } from 'go-random';
import R = require('go-random');
import pick = require('go-random/randPick');

const bound = R.createRandom(() => 0);
const picked = R.randPick({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const pickedNumber: number | undefined = picked;
const indexed: number = R.randIndex({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const shuffled: number[] = R.randShuffle({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const sampled: number[] = R.randSample(
  {
    *[Symbol.iterator]() {
      yield 1;
    }
  },
  1
);
const picker: () => number | undefined = R.createPicker({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const method = R.randPick(
  {
    handler() {
      return 'ok';
    }
  },
  { handler: 1 }
);
const methodValue: (() => string) | undefined = method;
const methodSamples: (() => string)[] = R.randSample(
  {
    handler() {
      return 'ok';
    }
  },
  1
);
const methodShuffle: (() => string)[] = R.randShuffle({
  handler() {
    return 'ok';
  }
});
const methodPicker: () => (() => string) | undefined = R.createPicker({
  handler() {
    return 'ok';
  }
});
const aliasPick: number | undefined = R.pick({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const focusedPick: number | undefined = pick({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const boundPick: number | undefined = bound.pick({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const boundIndex: number = bound.index(
  {
    handler() {
      return 'ok';
    }
  },
  { handler: 1 }
);
const boundSamples: number[] = bound.sample(
  {
    *[Symbol.iterator]() {
      yield 1;
    }
  },
  1
);
const boundShuffle: number[] = bound.shuffle({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const boundPicker: () => number | undefined = bound.createPicker({
  *[Symbol.iterator]() {
    yield 1;
  }
});
const empty: undefined = R.randPick();
const emptyExplicit: undefined = R.randPick(undefined);
const emptyPicker: () => undefined = R.createPicker();
const emptyShuffle: never[] = R.randShuffle();
const boundEmpty: undefined = bound.pick();
const boundEmptyShuffle: never[] = bound.shuffle();
// @ts-expect-error a generator yielding strings cannot produce numeric samples
// prettier-ignore
const unsafeResult: number[] = R.randSample({ *[Symbol.iterator]() { yield 'x'; } }, 1);
// @ts-expect-error iterable inputs cannot accept named record weights
// prettier-ignore
R.randPick({ *[Symbol.iterator]() { yield 1; } }, {handler: 1});
// @ts-expect-error inline methods do not permit unrelated named weight keys
// prettier-ignore
R.createPicker({handler() { return 'ok'; }}, {missing: 1});
// @ts-expect-error method values remain functions, not their return values
// prettier-ignore
const unsafeMethod: string | undefined = R.randPick({handler() { return 'ok'; }});
// @ts-expect-error contextual result type must not override collection item types
const unsafeTuple: string[] = R.randSample([1, 2] as const, 1);
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;
declare const optionalArgs: [collection?: readonly number[], ratios?: readonly number[], random?: RandomSource];
const spreadPick = R.randPick(...optionalArgs);
declare const optionalBoundArgs: [collection?: readonly number[], ratios?: readonly number[]];
const spreadBoundPick = bound.pick(...optionalBoundArgs);
const explicitEmpty = R.randPick<readonly number[]>();
type InferenceChecks = [
  Expect<Equal<typeof picked, number | undefined>>,
  Expect<Equal<typeof method, (() => 'ok') | undefined>>,
  Expect<Equal<typeof spreadPick, number | undefined>>,
  Expect<Equal<typeof spreadBoundPick, number | undefined>>,
  Expect<Equal<typeof explicitEmpty, number | undefined>>
];

const emptyRecord = {};
const broadRecord: object = {};
const symbolic = { [Symbol('hidden')]: 1 };
R.randPick(emptyRecord, {});
R.randIndex(emptyRecord, []);
R.createPicker(broadRecord, null);
// @ts-expect-error empty records still require a weight container
R.randPick(emptyRecord, 42);
// @ts-expect-error strings are not weight containers
R.randIndex({}, 'invalid');
// @ts-expect-error booleans are not weight containers
R.createPicker({}, false);
// @ts-expect-error broad records still require a weight container
bound.pick(broadRecord, true);
// @ts-expect-error symbol-only records still require a weight container
pick(symbolic, 42);

// Positional weights must not erase a generator's inferred this-dependent item type.
const weightedThisPick = R.randPick(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  [1, 1]
);
const nullThisPick = R.randPick(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  null
);
const undefinedThisPick = R.randPick(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  undefined
);
const weightedThisPicker = R.createPicker(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  [1, 1]
);
const weightedThisIndex: number = R.randIndex(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  [1, 1]
);
const boundThisPick = bound.pick(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  [1, 1]
);
const boundThisPicker = bound.createPicker(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  [1, 1]
);
const boundThisIndex: number = bound.index(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  [1, 1]
);
const focusedThisPick = pick(
  {
    values: [1, 2],
    *[Symbol.iterator]() {
      yield* this.values;
    }
  },
  [1, 1]
);
type WeightedInferenceChecks = [
  Expect<Equal<typeof weightedThisPick, number | number[] | undefined>>,
  Expect<Equal<typeof nullThisPick, number | number[] | undefined>>,
  Expect<Equal<typeof undefinedThisPick, number | number[] | undefined>>,
  Expect<Equal<ReturnType<typeof weightedThisPicker>, number | number[] | undefined>>,
  Expect<Equal<typeof boundThisPick, number | number[] | undefined>>,
  Expect<Equal<ReturnType<typeof boundThisPicker>, number | number[] | undefined>>,
  Expect<Equal<typeof focusedThisPick, number | number[] | undefined>>
];
// @ts-expect-error positional weights cannot turn numeric iterator items into text
const invalidWeightedPick: string | undefined = weightedThisPick;
// @ts-expect-error bound pickers preserve the generator's numeric item type
const invalidWeightedPicker: () => string | undefined = boundThisPicker;

// Higher-order consumers must still be able to extract optional collection arguments.
const pickArguments: Parameters<typeof R.randPick> = [];
const pickTextArguments: Parameters<typeof R.randPick> = ['text'];
const indexArguments: Parameters<typeof R.randIndex> = [];
const pickerArguments: Parameters<typeof R.createPicker> = [];
const shuffleArguments: Parameters<typeof R.randShuffle> = ['text'];
const focusedArguments: Parameters<typeof pick> = [];
const boundPickArguments: Parameters<typeof bound.pick> = [];
const boundIndexArguments: Parameters<typeof bound.index> = [];
const boundPickerArguments: Parameters<typeof bound.createPicker> = [];
const boundShuffleArguments: Parameters<typeof bound.shuffle> = ['text'];
