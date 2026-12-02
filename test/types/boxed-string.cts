import R = require('go-random');
import sample = require('go-random/randSample');

// Object.assign preserves the native String brand at runtime, but exposes the
// numeric iterator structurally. Both possibilities must remain in the type.
const text = Object.assign(new String('a😀'), {
  *[Symbol.iterator]() {
    yield 42;
  }
});
const random = R.createRandom(() => 0);
const picked = R.randPick(text);
const shuffled = R.randShuffle(text);
const sampled = R.randSample(text, 1);
const picker = R.createPicker(text);
const subpath = sample(text, 1);
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;
type Checks = [
  Expect<Equal<typeof picked, string | number | undefined>>,
  Expect<Equal<typeof shuffled, (string | number | undefined)[]>>,
  Expect<Equal<typeof sampled, (string | number | undefined)[]>>,
  Expect<Equal<ReturnType<typeof picker>, string | number | undefined>>,
  Expect<Equal<typeof subpath, (string | number | undefined)[]>>
];
// @ts-expect-error genuine boxed text ignores its overridden numeric iterator
const unsafePick: number | undefined = R.randPick(text);
// @ts-expect-error shuffle must account for intrinsic text values
const unsafeShuffle: number[] = R.randShuffle(text);
// @ts-expect-error sample must account for intrinsic text values
const unsafeSample: number[] = R.randSample(text, 1);
// @ts-expect-error reusable pickers may return intrinsic text
const unsafePicker: () => number | undefined = R.createPicker(text);
// @ts-expect-error bound APIs retain the intrinsic-text possibility
const unsafeBoundPick: number | undefined = random.randPick(text);
// @ts-expect-error bound APIs retain the intrinsic-text possibility
const unsafeBoundSample: number[] = random.randSample(text, 1);
// @ts-expect-error bound APIs retain the intrinsic-text possibility
const unsafeBoundShuffle: number[] = random.randShuffle(text);
// @ts-expect-error bound pickers retain the intrinsic-text possibility
const unsafeBoundPicker: () => number | undefined = random.createPicker(text);
// @ts-expect-error public subpaths have the same conservative contract
const unsafeSubpath: number[] = sample(text, 1);
if (picked !== undefined) {
  // @ts-expect-error narrowing undefined does not rule out intrinsic text
  picked.toFixed(0);
  if (typeof picked === 'string') picked.toUpperCase();
  else picked.toFixed(0);
}
const ordinary: (string | undefined)[] = R.randShuffle(new String('abc'));
const primitive: string[] = R.randSample('abc', 1);
const numbers = R.randSample(new Set([1, 2]), 1);
const fakeText: Omit<String, typeof Symbol.iterator> & Iterable<number> = text;
const possiblyText: (string | number | undefined)[] = R.randShuffle(fakeText);
// @ts-expect-error an exposed String-shaped object can still be a native wrapper
const unsafeTextShape: number[] = R.randShuffle(fakeText);
const array = Object.assign([1, 2], {
  *[Symbol.iterator]() {
    yield 'ignored';
  }
});
const indexed: (number | undefined)[] = R.randShuffle(array);
void [picked, shuffled, sampled, picker, subpath, ordinary, primitive, numbers, possiblyText, indexed];
