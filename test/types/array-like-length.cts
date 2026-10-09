import * as R from 'go-random';
import sample from 'go-random/randSample';
const collection: { length: number | string } = { length: 2 };
const indexed: { 0: boolean; length: number | string } = { 0: true, length: 2 };
const optional: { length?: number; label: string } = { length: 2, label: 'record' };
const bound = R.createRandom(() => 0);
const values: (number | string | undefined)[] = R.randShuffle(collection);
const slots: (boolean | number | string | undefined)[] = R.randSample(indexed, 2);
// @ts-expect-error a numeric length can expose missing indexed positions
const unsafeShuffle: (number | string)[] = R.randShuffle(collection);
// @ts-expect-error known index zero does not make every position present
const unsafeSample: (boolean | number | string)[] = R.randSample(indexed, 2);
// @ts-expect-error source-bound methods have the same sparse contract
const unsafeBound: (number | string)[] = bound.randShuffle(collection);
// @ts-expect-error subpath imports retain sparse positions
const unsafeSubpath: (number | string)[] = sample(collection, 2);
// @ts-expect-error source-bound samples retain sparse positions
const unsafeBoundSample: (boolean | number | string)[] = bound.randSample(indexed, 2);
// @ts-expect-error optional numeric length can also select the indexed branch
const unsafeOptional: (number | string)[] = R.randShuffle(optional);
const textLength: string[] = R.randShuffle({ length: 'two', label: 'record' });

// These declared shapes admit a primitive numeric length, including missing slots.
const broadLength: { length: {}; label: string } = { length: 2, label: 'record' };
const objectLength: { length: Object; label: string } = { length: 2, label: 'record' };
const structuralLength: { length: { toFixed(digits?: number): string }; label: string } = {
  length: 2,
  label: 'record'
};
const boxedLength: { length: Number; label: string } = { length: 2, label: 'record' };
const broadValues = R.randShuffle(broadLength);
const objectValues = R.randSample(objectLength, 1);
const structuralValues = bound.sample(structuralLength, 1);
const boxedValues = sample(boxedLength, 1);
type ExpectSparse<T extends true> = T;
type BroadLengthChecks = [
  ExpectSparse<undefined extends R.CollectionItem<typeof broadLength> ? true : false>,
  ExpectSparse<undefined extends (typeof objectValues)[number] ? true : false>,
  ExpectSparse<undefined extends (typeof structuralValues)[number] ? true : false>,
  ExpectSparse<undefined extends (typeof boxedValues)[number] ? true : false>
];
// @ts-expect-error a broad numeric-compatible length can expose undefined slots
const unsafeBroadLength: {}[] = R.randShuffle(broadLength);
// @ts-expect-error Object includes primitive numbers and does not prove dense values
const unsafeObjectLength: Object[] = R.randSample(objectLength, 1);
for (const item of broadValues) {
  // @ts-expect-error undefined must be excluded before dereferencing a slot
  item.toString();
  if (item !== undefined) item.toString();
}
// Object-only lengths cannot select the primitive numeric-length branch.
const nonnumericLength: { length: object; label: string } = { length: {}, label: 'record' };
const recordValues: (object | string)[] = R.randShuffle(nonnumericLength);
