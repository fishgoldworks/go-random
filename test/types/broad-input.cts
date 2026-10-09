import R = require('go-random');
import sample = require('go-random/randSample');

// Never allow broad collections to masquerade as known empty collections.
declare const unknownInput: unknown;
declare const objectInput: object;
declare const emptyShape: {};
declare const boxedObject: Object;
declare const unionInput: readonly number[] | object;
declare const mixed: readonly number[] | { name: string } | null;
declare const optionalShape: { item?: string };
declare const symbol: unique symbol;
declare const symbolOnly: { [symbol]: number };
const bound = R.createRandom(() => 0);
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;
const unknownSample = R.randSample(unknownInput, 1);
const unknownShuffle = R.randShuffle(unknownInput);
const objectSample = R.randSample(objectInput, 1);
const unknownPick = R.randPick(unknownInput);
const objectPick = R.randPick(objectInput);
const emptyPick = R.randPick(emptyShape);
const boxedPick = R.randPick(boxedObject);
const unionPick = R.randPick(unionInput);
const symbolPick = R.randPick(symbolOnly);
const optionalPick = R.randPick(optionalShape);
type Checks = [
  Expect<Equal<typeof unknownSample, unknown[]>>,
  Expect<Equal<typeof unknownShuffle, unknown[]>>,
  Expect<Equal<typeof objectSample, unknown[]>>,
  Expect<Equal<typeof unknownPick, unknown>>,
  Expect<Equal<typeof objectPick, unknown>>,
  Expect<Equal<typeof emptyPick, unknown>>,
  Expect<Equal<typeof boxedPick, unknown>>,
  Expect<Equal<typeof unionPick, unknown>>,
  Expect<Equal<typeof symbolPick, unknown>>,
  Expect<Equal<typeof optionalPick, unknown>>
];
// @ts-expect-error unknown contents must not become a string array
const unsafeSample: string[] = R.randSample(unknownInput, 1);
// @ts-expect-error unknown contents must not become a string array
const unsafeShuffle: string[] = R.randShuffle(unknownInput);
// @ts-expect-error object can be a collection containing real values
const unsafeObject: string[] = R.randSample(objectInput, 1);
// @ts-expect-error unknown input is not known to produce undefined
const unsafePick: undefined = R.randPick(unknownInput);
// @ts-expect-error unknown picker is not known to produce undefined
const unsafePicker: () => undefined = R.createPicker(unknownInput);
// @ts-expect-error subpath returns the same safe broad type as the root
const unsafeSubpath: string[] = sample(unknownInput, 1);
// @ts-expect-error bound sample preserves unknown item type
const unsafeBoundSample: string[] = bound.randSample(unknownInput, 1);
// @ts-expect-error bound shuffle preserves unknown item type
const unsafeBoundShuffle: string[] = bound.randShuffle(objectInput);
// @ts-expect-error bound pick cannot promise undefined
const unsafeBoundPick: undefined = bound.randPick(unknownInput);
// @ts-expect-error bound picker cannot promise undefined
const unsafeBoundPicker: () => undefined = bound.createPicker(objectInput);
// @ts-expect-error narrowed union still includes unknown objects
const unsafeUnion: number[] = R.randSample(unionInput, 1);

// Preserve useful inference for actually known collections.
const known = [1, 2] as const;
const knownPick: 1 | 2 | undefined = R.randPick(known);
const knownSamples: (1 | 2)[] = R.randSample(known, 1);
const recordPick: string | number | undefined = R.randPick({ name: 'ok', age: 3 });
const mapPick: [string, number] | undefined = R.randPick(new Map<string, number>());
const setPick: number | undefined = R.randPick(new Set<number>());
const boxedStringPick: string | undefined = R.randPick(new String('ok'));
const typedArrayPick: number | undefined = R.randPick(new Uint8Array(1));
const mixedPick: number | string | undefined = R.randPick(mixed);
const nullPick: undefined = R.randPick(null);
const absentPick: undefined = R.randPick();
const scalarPick: undefined = R.randPick(42);
const knownEmpty: never[] = R.randShuffle([] as const);
// @ts-expect-error precise numeric collections still cannot become strings
const unsafeKnown: string[] = R.randSample([1, 2], 1);
// @ts-expect-error optional known properties are not proof of a closed record
const unsafeOptional: string | undefined = R.randPick(optionalShape);
