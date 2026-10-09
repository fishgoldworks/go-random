import rand = require('go-random');
import { type WeightsFor, createPicker, createRandom, randIndex, randPick } from 'go-random';
import pick = require('go-random/randPick');
import index = require('go-random/randIndex');
import pickerFactory = require('go-random/createPicker');

enum Status {
  Pending,
  Complete
}
enum Mixed {
  Numeric = 3,
  Text = 'text'
}
enum Offset {
  Negative = -2,
  Fraction = 0.5
}
enum Text {
  Pending = 'pending',
  Complete = 'complete'
}
enum LeadingZeroName {
  '01' = 5,
  Other = 6
}
enum DecimalName {
  '1.0' = 7,
  Other = 8
}
enum ExponentialName {
  '1e2' = 9,
  Other = 10
}
const source = () => 0;
const bound = createRandom(source);
const numericKeys: WeightsFor<typeof Status> = { 0: 1, 1: 2 };
const stringifiedKeys: WeightsFor<typeof Offset> = { '-2': 1, '0.5': 2 };
const combinedKeys: WeightsFor<typeof Status> = { [Status.Pending]: 1, Complete: 2 };
const mixedKeys: WeightsFor<typeof Mixed> = { 3: 1, Text: 2 };
const namedKeys: WeightsFor<typeof Text> = { Pending: 1 };

// All supported surfaces accept weights for the enum's real reverse-map keys.
const selected = randPick(Status, { 0: 1 }, source);
const selectedAlias = rand.pick(Status, { '1': 1 }, source);
const selectedSubpath = pick(Status, numericKeys, source);
const position: number = randIndex(Status, combinedKeys, source);
const positionAlias: number = rand.index(Status, { 1: 1 }, source);
const positionSubpath: number = index(Offset, stringifiedKeys, source);
const picker = createPicker(Status, { 0: 1 }, source);
const subpathPicker = pickerFactory(Mixed, mixedKeys, source);
const boundPicker = bound.createPicker(Status, { 1: 1 });
bound.randIndex(Status, { 0: 1 });
bound.index(Status, { 1: 1 });
bound.randPick(Status, { 0: 1 });
bound.pick(Offset, { '-2': 1, '0.5': 1 });
randPick(Status, [1, 1, 1, 1]);
randPick(Status, null);
randPick(Text, namedKeys);

// Numeric-looking member names are names, not explicit numeric record keys.
const leadingZeroSelection = randPick(LeadingZeroName, { 5: 1, 6: 1 }, source);
const decimalSelection = pick(DecimalName, { '7': 1, 8: 1 }, source);
const exponentialPicker = bound.createPicker(ExponentialName, { 9: 1, 10: 1 });

// Weight keys must not widen the collection or alter the returned signature.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;
type Checks = [
  Expect<Equal<typeof selected, Status | string | undefined>>,
  Expect<Equal<typeof selectedAlias, typeof selected>>,
  Expect<Equal<typeof selectedSubpath, typeof selected>>,
  Expect<Equal<ReturnType<typeof picker>, typeof selected>>,
  Expect<Equal<ReturnType<typeof boundPicker>, typeof selected>>,
  Expect<Equal<ReturnType<typeof subpathPicker>, Mixed | string | undefined>>,
  Expect<Equal<typeof leadingZeroSelection, LeadingZeroName | string | undefined>>,
  Expect<Equal<typeof decimalSelection, DecimalName | string | undefined>>,
  Expect<Equal<ReturnType<typeof exponentialPicker>, ExponentialName | string | undefined>>
];
const factories: (() => Status | string | undefined)[] = [picker, boundPicker];
factories.map((next) => {
  const value = next();
  if (value === undefined) return 'empty';
  // @ts-expect-error numeric enum collections may yield reverse-mapping strings
  value.toFixed(0);
  return typeof value === 'string' ? value.toUpperCase() : value.toFixed(0);
});
// @ts-expect-error returned picker does not become number-only because weights are numeric
const unsafePicker: () => Status | undefined = picker;
// @ts-expect-error the factory's source is contextually typed to return a number
createPicker(Status, { 0: 1 }, () => '0');
// @ts-expect-error a bound picker factory has no per-call random-source parameter
bound.createPicker(Status, { 0: 1 }, source);

// Negative controls protect ordinary named keys and finite numeric record keys.
// @ts-expect-error unrelated enum names must remain invalid
randPick(Status, { Missing: 1 });
// @ts-expect-error a known enum does not acquire arbitrary numeric keys
randPick(Status, { 99: 1 });
// @ts-expect-error a string enum has no numeric reverse mapping
randPick(Text, { 0: 1 });
// @ts-expect-error the string-valued member is not a reverse key of a mixed enum
randPick(Mixed, { text: 1 });
// @ts-expect-error ordinary numeric-valued properties do not imply reverse mappings
randPick({ Pending: 0, Complete: 1 }, { 0: 1 });
// @ts-expect-error keys of finite numeric records must not expand to their values
randPick({ 0: 5, 1: 6 }, { 5: 1 });
// @ts-expect-error a finite numeric-key record has no arbitrary number index
randPick({ 0: 'label', field: 5 }, { 5: 1 });
// @ts-expect-error quoted numeric keys do not imply reverse mappings
randPick({ '0': 'label', field: 5 }, { 5: 1 });
// @ts-expect-error numeric-looking enum names do not admit nonexistent reverse keys
randPick(LeadingZeroName, { 99: 1 });
// @ts-expect-error a leading-zero record name does not imply reverse mappings
randPick({ '01': 5, Other: 6 }, { 5: 1 });
// @ts-expect-error a decimal record name does not imply reverse mappings
randPick({ '1.0': 7, Other: 8 }, { 7: 1 });
// @ts-expect-error an exponent record name does not imply reverse mappings
randPick({ '1e2': 9, Other: 10 }, { 9: 1 });
// @ts-expect-error item inference is not rescued by an invalid weight key
randPick({ first: 1, second: 2 }, { 0: 1 });
// @ts-expect-error indexed arrays still reject named weight records
randPick([Status.Pending, Status.Complete], { Pending: 1 });
const finite = { 0: 'a', 1: 'b' } as const;
const finiteValue: 'a' | 'b' | undefined = randPick(finite, { 0: 1, '1': 2 });
const dictionary: Record<number, string> = { 7: 'x' };
const dictionaryValue: string | undefined = randPick(dictionary, { 7: 1 });
const plainValue: number | undefined = randPick({ first: 1, second: 2 }, { first: 1 });
