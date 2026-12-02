import rand from 'go-random';
import { createRandom, type Random, type RandomSource } from 'go-random';

const source: RandomSource = () => 0;
const bound = createRandom(source);
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;

// Exact reuse preserves overloads, generic signatures and attached properties.
type AliasChecks = [
  Expect<Equal<typeof rand.int, typeof rand.randInt>>,
  Expect<Equal<typeof bound.int, Random['randInt']>>,
  Expect<Equal<typeof rand.float, typeof rand.randFloat>>,
  Expect<Equal<typeof bound.float, Random['randFloat']>>,
  Expect<Equal<typeof rand.bool, typeof rand.randBool>>,
  Expect<Equal<typeof bound.bool, Random['randBool']>>,
  Expect<Equal<typeof rand.string, typeof rand.randStr>>,
  Expect<Equal<typeof bound.string, Random['randStr']>>,
  Expect<Equal<typeof rand.date, typeof rand.randDate>>,
  Expect<Equal<typeof bound.date, Random['randDate']>>,
  Expect<Equal<typeof rand.index, typeof rand.randIndex>>,
  Expect<Equal<typeof bound.index, Random['randIndex']>>,
  Expect<Equal<typeof rand.pick, typeof rand.randPick>>,
  Expect<Equal<typeof bound.pick, Random['randPick']>>,
  Expect<Equal<typeof rand.chance, typeof rand.randChance>>,
  Expect<Equal<typeof bound.chance, Random['randChance']>>,
  Expect<Equal<typeof rand.shuffle, typeof rand.randShuffle>>,
  Expect<Equal<typeof bound.shuffle, Random['randShuffle']>>,
  Expect<Equal<typeof rand.shuffleInPlace, typeof rand.randShuffleInPlace>>,
  Expect<Equal<typeof bound.shuffleInPlace, Random['randShuffleInPlace']>>,
  Expect<Equal<typeof rand.sample, typeof rand.randSample>>,
  Expect<Equal<typeof bound.sample, Random['randSample']>>
];
const { int, float, bool, string, date, index, pick, chance, shuffle, shuffleInPlace, sample } = rand;
int();
int(6);
int(1, 6);
int(1, 6, source);
int('1', '6', source);
float();
float(1);
float(0, 1);
float(0, 1, 2, source);
bool();
bool(source);
string();
string(3, ['a', '😀'] as const, source);
date();
date(1000);
date(0, new Date(), source);
const stringProperties: [number, string, number] = [
  string.DEFAULT_STRING_LENGTH,
  string.DEFAULT_STRING_CHARS,
  string.MAX_STRING_LENGTH
];
const tuple = ['a', 'b'] as const;
const ordinal: number = index(tuple, [1, 2], source);
const selected: 'a' | 'b' | undefined = pick(tuple, null, source);
const success: boolean = chance(0.5, source);
const shuffledTuple: ('a' | 'b')[] = shuffle(tuple, source);
const sampledTuple: ('a' | 'b')[] = sample(tuple, 1, source);
const changed: (number | undefined)[] = shuffleInPlace([1, 2], source);
const record = { name: 'Alice', age: 30 };
const recordPick: string | number | undefined = pick(record, { name: 1 });
const mapPick = pick(new Map<string, number>());
const setSample = sample(new Set<number>(), 0);
const typedSample: (number | undefined)[] = sample(new Uint8Array(), 0);
const absent: undefined = pick();
const empty: never[] = shuffle([] as const);

const { int: boundInt, float: boundFloat, date: boundDate, pick: boundPick } = bound;
boundInt();
boundInt(6);
boundInt(1, 6);
boundFloat();
boundFloat(1);
boundFloat(0, 1, 2);
boundDate();
boundDate(1000);
boundDate(0, new Date());
const boundSelected: 'a' | 'b' | undefined = boundPick(tuple);
const boundString: string = bound.string(3, 'ab');
const boundSample: ('a' | 'b')[] = bound.sample(tuple, 1);

// The aliases retain conservative inference for every previously fixed shape.
declare const broad: unknown;
declare const broadObject: object;
enum Status {
  Pending,
  Complete
}
declare const optionalIterator: { label: string; [Symbol.iterator]?(): Iterator<number> };
declare const optionalArrayIterator: ArrayLike<string> & { [Symbol.iterator]?(): Iterator<number> };
const boxedText = Object.assign(new String('a😀'), {
  *[Symbol.iterator]() {
    yield 42;
  }
});
const sparse = new Array<string>(1);
const broadPick = pick(broad);
const broadShuffle = shuffle(broadObject);
const broadBoundSample = bound.sample(broad, 1);
const enumPick = pick(Status);
const enumSample = sample(Status, 1);
const enumBoundShuffle = bound.shuffle(Status);
const optionalPick = pick(optionalIterator);
const optionalSample = sample(optionalArrayIterator, 1);
const optionalBoundShuffle = bound.shuffle(optionalIterator);
const boxedPick = pick(boxedText);
const boxedSample = sample(boxedText, 1);
const boxedBoundShuffle = bound.shuffle(boxedText);
const sparseSample = sample(sparse, 1);
const sparseShuffle = shuffle(sparse);
const sparseInPlace = shuffleInPlace(sparse);
const sparseBoundSample = bound.sample(sparse, 1);
type CollectionChecks = [
  Expect<Equal<typeof broadPick, unknown>>,
  Expect<Equal<typeof broadShuffle, unknown[]>>,
  Expect<Equal<typeof broadBoundSample, unknown[]>>,
  Expect<Equal<typeof enumPick, Status | string | undefined>>,
  Expect<Equal<typeof enumSample, (Status | string)[]>>,
  Expect<Equal<typeof enumBoundShuffle, (Status | string)[]>>,
  Expect<Equal<typeof optionalPick, string | number | undefined>>,
  Expect<Equal<typeof optionalSample, (string | number | undefined)[]>>,
  Expect<Equal<typeof optionalBoundShuffle, (string | number)[]>>,
  Expect<Equal<typeof boxedPick, string | number | undefined>>,
  Expect<Equal<typeof boxedSample, (string | number | undefined)[]>>,
  Expect<Equal<typeof boxedBoundShuffle, (string | number | undefined)[]>>,
  Expect<Equal<typeof sparseSample, (string | undefined)[]>>,
  Expect<Equal<typeof sparseShuffle, (string | undefined)[]>>,
  Expect<Equal<typeof sparseInPlace, (string | undefined)[]>>,
  Expect<Equal<typeof sparseBoundSample, (string | undefined)[]>>
];

// @ts-expect-error unknown inputs cannot promise a particular item type
const unsafeBroad: string[] = sample(broad, 1);
// @ts-expect-error numeric enums include reverse-mapping strings
const unsafeEnum: Status[] = bound.sample(Status, 1);
// @ts-expect-error optional iterators can override record contents
const unsafeIterator: string[] = shuffle(optionalIterator);
// @ts-expect-error boxed strings can supply intrinsic text despite numeric iterators
const unsafeBoxed: number[] = bound.shuffle(boxedText);
// @ts-expect-error general indexed arrays may contain holes
const unsafeSparse: string[] = bound.shuffleInPlace(sparse);
// @ts-expect-error named weights must not widen inferred record keys
pick(record, { missing: 1 });
// @ts-expect-error named weights do not apply to indexed tuples
bound.pick(tuple, { a: 1 });
// @ts-expect-error probability inputs remain strict numbers
chance('0.5');
// @ts-expect-error sample count remains required
sample(tuple);
// @ts-expect-error sample count is not coerced
bound.sample(tuple, '1');
// @ts-expect-error immutable arrays cannot be shuffled in place
shuffleInPlace(tuple);
// @ts-expect-error immutable arrays cannot be shuffled in place by bound aliases
bound.shuffleInPlace(tuple);
// @ts-expect-error numeric inputs do not include symbols
int(Symbol('n'));
// @ts-expect-error sources return primitive numbers
bool(() => '0');
// @ts-expect-error the top-level source remains the third integer argument
int(6, source);

// Bound aliases capture their source and reject per-call overrides.
// @ts-expect-error bound integer has no third source argument
bound.int(1, 6, source);
// @ts-expect-error bound float has no fourth source argument
bound.float(0, 1, 2, source);
// @ts-expect-error bound boolean has no source argument
bound.bool(source);
// @ts-expect-error bound string has no third source argument
bound.string(3, 'ab', source);
// @ts-expect-error bound date has no third source argument
bound.date(0, 1000, source);
// @ts-expect-error bound index has no third source argument
bound.index(tuple, null, source);
// @ts-expect-error bound pick has no third source argument
bound.pick(tuple, null, source);
// @ts-expect-error bound chance has no second source argument
bound.chance(0.5, source);
// @ts-expect-error bound shuffle has no second source argument
bound.shuffle(tuple, source);
// @ts-expect-error bound in-place shuffle has no second source argument
bound.shuffleInPlace([1, 2], source);
// @ts-expect-error bound sample has no third source argument
bound.sample(tuple, 1, source);
// @ts-expect-error short names are namespace properties and have no focused path
import shortInteger from 'go-random/int';
// @ts-expect-error no additional string synonym is introduced
rand.str(3);
// @ts-expect-error no additional integer synonym is introduced
rand.integer(1, 6);
// @ts-expect-error no additional boolean synonym is introduced
bound.boolean();

// Native ESM keeps its canonical named exports separate from default aliases.
import * as native from 'go-random';
type ShortName =
  'int' | 'float' | 'bool' | 'string' | 'date' | 'index' | 'pick' | 'chance' | 'shuffle' | 'shuffleInPlace' | 'sample';
type NativeExportCheck = Expect<Equal<Extract<keyof typeof native, ShortName>, never>>;
// @ts-expect-error the concise integer exists only on the default namespace
import { int as namedInt } from 'go-random';
// @ts-expect-error namespace imports do not expose concise aliases
native.pick(tuple);
