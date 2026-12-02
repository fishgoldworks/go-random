import R = require('go-random');
import sample = require('go-random/randSample');

// Public consumer contracts: no private helper imports and no casts that bypass safety.
enum Status {
  Pending,
  Complete
}
enum TextStatus {
  Pending = 'pending',
  Complete = 'complete'
}
enum MixedStatus {
  Pending = 0,
  Complete = 'complete'
}
enum NegativeStatus {
  Pending = -1,
  Complete = -2
}
const bound = R.createRandom(() => 0);
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;

const numericPick = R.randPick(Status);
const numericSamples = R.randSample(Status, 1);
const numericShuffle = R.randShuffle(Status);
const numericPicker = R.createPicker(Status);
const numericBound = bound.randPick(Status);
const numericSubpath = sample(Status, 1);
type EnumChecks = [
  Expect<Equal<typeof numericPick, Status | string | undefined>>,
  Expect<Equal<typeof numericSamples, (Status | string)[]>>,
  Expect<Equal<typeof numericShuffle, (Status | string)[]>>,
  Expect<Equal<ReturnType<typeof numericPicker>, Status | string | undefined>>,
  Expect<Equal<typeof numericBound, Status | string | undefined>>,
  Expect<Equal<typeof numericSubpath, (Status | string)[]>>
];
const stringEnum: TextStatus[] = R.randSample(TextStatus, 1);
const mixedEnum: (MixedStatus | string)[] = R.randShuffle(MixedStatus);
const negativeEnum: (NegativeStatus | string)[] = R.randSample(NegativeStatus, 1);
const enumMembers: Status[] = R.randShuffle([Status.Pending, Status.Complete] as const);
// @ts-expect-error numeric enums also have reverse-mapping string values
const unsafeEnumPick: Status | undefined = R.randPick(Status);
// @ts-expect-error numeric enum samples are not all numbers
const unsafeEnumSamples: Status[] = R.randSample(Status, 1);
// @ts-expect-error numeric enum shuffle is not all numbers
const unsafeEnumShuffle: Status[] = R.randShuffle(Status);
// @ts-expect-error reusable picker includes reverse mappings
const unsafeEnumPicker: () => Status | undefined = R.createPicker(Status);
// @ts-expect-error bound picker has the same return contract
const unsafeBoundEnumPicker: () => Status | undefined = bound.createPicker(Status);
// @ts-expect-error bound samples include reverse mappings
const unsafeBoundEnumSamples: Status[] = bound.randSample(Status, 1);
// @ts-expect-error bound shuffle includes reverse mappings
const unsafeBoundEnumShuffle: Status[] = bound.randShuffle(Status);
// @ts-expect-error subpath includes reverse mappings too
const unsafeEnumSubpath: Status[] = sample(Status, 1);
if (numericPick !== undefined) {
  // @ts-expect-error narrowing undefined alone cannot exclude a reverse-mapping string
  numericPick.toFixed(0);
}

interface OptionalRecordIterator {
  label: string;
  [Symbol.iterator]?(): Iterator<number>;
}
interface OptionalArrayLikeIterator extends ArrayLike<string> {
  [Symbol.iterator]?(): Iterator<number>;
}
declare const optionalRecord: OptionalRecordIterator;
declare const optionalArrayLike: OptionalArrayLikeIterator;
declare const requiredIterator: { label: string; [Symbol.iterator](): Iterator<number> };
declare const nullableIterator: { label: string; [Symbol.iterator]: (() => Iterator<number>) | null };
declare const unknownIterator: { label: string; [Symbol.iterator]: unknown };
declare const plainRecord: { label: string };
const optionalPick = R.randPick(optionalRecord);
const optionalSamples = R.randSample(optionalRecord, 1);
const optionalShuffle = R.randShuffle(optionalRecord);
const optionalPicker = R.createPicker(optionalRecord);
const optionalArrayPick = R.randPick(optionalArrayLike);
const optionalArraySamples = R.randSample(optionalArrayLike, 1);
const requiredSamples = R.randSample(requiredIterator, 1);
const nullablePick = R.randPick(nullableIterator);
const unknownIteratorPick = R.randPick(unknownIterator);
type IteratorChecks = [
  Expect<Equal<typeof optionalPick, number | string | undefined>>,
  Expect<Equal<typeof optionalSamples, (number | string)[]>>,
  Expect<Equal<typeof optionalShuffle, (number | string)[]>>,
  Expect<Equal<ReturnType<typeof optionalPicker>, number | string | undefined>>,
  Expect<Equal<typeof optionalArrayPick, number | string | undefined>>,
  Expect<Equal<typeof optionalArraySamples, (number | string | undefined)[]>>,
  Expect<Equal<typeof requiredSamples, (number | string)[]>>,
  Expect<Equal<typeof nullablePick, number | string | undefined>>,
  Expect<Equal<typeof unknownIteratorPick, unknown>>
];
const ordinary: string[] = R.randShuffle(plainRecord);
// @ts-expect-error optional iterator may yield numbers instead of record strings
const unsafeOptionalPick: string | undefined = R.randPick(optionalRecord);
// @ts-expect-error optional iterator may yield numbers instead of record strings
const unsafeOptionalSamples: string[] = R.randSample(optionalRecord, 1);
// @ts-expect-error optional iterator may yield numbers instead of record strings
const unsafeOptionalShuffle: string[] = R.randShuffle(optionalRecord);
// @ts-expect-error reusable picker must include iterator outputs
const unsafeOptionalPicker: () => string | undefined = R.createPicker(optionalRecord);
// @ts-expect-error optional iterator wins over array-like values when present
const unsafeArrayLikeSamples: (string | undefined)[] = R.randSample(optionalArrayLike, 1);
// @ts-expect-error bound calls use the same declaration contract
const unsafeBoundOptionalPick: string | undefined = bound.randPick(optionalRecord);
// @ts-expect-error bound calls use the same declaration contract
const unsafeBoundOptionalSamples: string[] = bound.randSample(optionalRecord, 1);
// @ts-expect-error bound calls use the same declaration contract
const unsafeBoundOptionalShuffle: string[] = bound.randShuffle(optionalRecord);
// @ts-expect-error bound calls use the same declaration contract
const unsafeBoundOptionalPicker: () => string | undefined = bound.createPicker(optionalRecord);
// @ts-expect-error subpaths must not drop optional iterator results
const unsafeOptionalSubpath: string[] = sample(optionalRecord, 1);

// Arrays keep indexed semantics, even when a custom iterator yields another type.
declare const arrayWithIterator: string[] & { [Symbol.iterator](): Iterator<number> };
const arrayPick: string | undefined = R.randPick(arrayWithIterator);
const arraySamples: (string | undefined)[] = R.randSample(arrayWithIterator, 1);
const arrayShuffle: (string | undefined)[] = R.randShuffle(arrayWithIterator);

// General indexed inputs can have holes. Fixed tuples retain known-slot precision.
const holes = new Array<string>(1);
declare const readonlyStrings: readonly string[];
declare const arrayLike: ArrayLike<string>;
const sparseShuffle = R.randShuffle(holes);
const sparseSamples = R.randSample(holes, 1);
const sparseInPlace = R.randShuffleInPlace(holes);
const denseTuple = ['a', 'b'] as const;
const tupleShuffle: ('a' | 'b')[] = R.randShuffle(denseTuple);
const tupleSamples: ('a' | 'b')[] = R.randSample(denseTuple, 1);
const emptyTuple: never[] = R.randShuffle([] as const);
const optionalTuple: [string?] = [];
const optionalTupleResult: (string | undefined)[] = R.randShuffle(optionalTuple);
const setSamples = R.randSample(new Set<string>(), 0);
const typedSamples: (number | undefined)[] = R.randSample(new Uint8Array(), 0);
const readOnlySamples: (string | undefined)[] = R.randSample(readonlyStrings, 0);
const arrayLikeSamples: (string | undefined)[] = R.randSample(arrayLike, 0);
type SparseChecks = [
  Expect<Equal<typeof sparseShuffle, (string | undefined)[]>>,
  Expect<Equal<typeof sparseSamples, (string | undefined)[]>>,
  Expect<Equal<typeof sparseInPlace, (string | undefined)[]>>
];
// @ts-expect-error general arrays can have missing indexed entries
const unsafeSparseShuffle: string[] = R.randShuffle(holes);
// @ts-expect-error general arrays can have missing indexed entries
const unsafeSparseSamples: string[] = R.randSample(holes, 1);
// @ts-expect-error the in-place function's return value also exposes possible holes
const unsafeSparseInPlace: string[] = R.randShuffleInPlace(holes);
// @ts-expect-error readonly does not prove an array is dense
const unsafeReadonly: string[] = R.randShuffle(readonlyStrings);
// @ts-expect-error indexed array-like inputs can have missing entries
const unsafeArrayLike: string[] = R.randShuffle(arrayLike);
// @ts-expect-error bound outputs must account for sparse inputs
const unsafeBoundSparse: string[] = bound.randSample(holes, 1);
// @ts-expect-error bound in-place outputs account for sparse inputs
const unsafeBoundSparseInPlace: string[] = bound.randShuffleInPlace(holes);
for (const value of sparseShuffle) {
  // @ts-expect-error a guard is required even with unchecked indexed access enabled
  value.toUpperCase();
  if (value !== undefined) value.toUpperCase();
}

// An exposed iterator property may hide its call signature without being noncallable.
const callableCollection = {
  label: 'record',
  *[Symbol.iterator]() {
    yield 42;
  }
};
const broadFunction: { label: string; [Symbol.iterator]: Function } = callableCollection;
const broadObject: { label: string; [Symbol.iterator]: object } = callableCollection;
const broadShape: { label: string; [Symbol.iterator]: {} } = callableCollection;
const opaquePick = R.randPick(broadFunction);
const opaqueSamples = R.randSample(broadObject, 1);
const opaqueShuffle = R.randShuffle(broadShape);
const opaquePicker = R.createPicker(broadFunction);
const opaqueBoundPicker = bound.createPicker(broadObject);
const opaqueBoundSamples = bound.sample(broadFunction, 1);
const opaqueSubpath = sample(broadShape, 1);
type OpaqueIteratorChecks = [
  Expect<Equal<typeof opaquePick, unknown>>,
  Expect<Equal<typeof opaqueSamples, unknown[]>>,
  Expect<Equal<typeof opaqueShuffle, unknown[]>>,
  Expect<Equal<ReturnType<typeof opaquePicker>, unknown>>,
  Expect<Equal<ReturnType<typeof opaqueBoundPicker>, unknown>>,
  Expect<Equal<typeof opaqueBoundSamples, unknown[]>>,
  Expect<Equal<typeof opaqueSubpath, unknown[]>>
];
// @ts-expect-error a broad callable may yield numbers rather than record strings
const unsafeOpaqueIterator: string[] = R.randShuffle(broadFunction);
for (const item of opaqueSamples) {
  // @ts-expect-error iterator output must be narrowed before using string methods
  item.toUpperCase();
  if (typeof item === 'string') item.toUpperCase();
  if (typeof item === 'number') item.toFixed(0);
}
// Noncallable primitives still use the record path and retain its precision.
const noncallableIterator: { label: string; [Symbol.iterator]: false | null } = {
  label: 'record',
  [Symbol.iterator]: false
};
const recordStrings: string[] = R.randShuffle(noncallableIterator);
