import Random, {
  randPick,
  randSample,
  randShuffle,
  randShuffleInPlace,
  createPicker,
  createRandom,
  randInt,
  randFloat,
  randStr,
  randChance,
  randIndex,
  randDate,
  type RandomSource
} from 'go-random';
import integer from 'go-random/randInt';
import pick from 'go-random/randPick';
import legacyInteger from 'go-random/src/randInt.js';

const source: RandomSource = () => 0.25;
const numbers = [1, 2, 3] as const;
const choice: 1 | 2 | 3 | undefined = randPick(numbers);
const samples: (1 | 2 | 3)[] = randSample(numbers, 2, source);
const shuffled: (1 | 2 | 3)[] = randShuffle(numbers, source);
const users = [
  { id: 1, name: 'Alice' },
  { id: 2, name: 'Bob' }
] as const;
const user: (typeof users)[number] | undefined = randPick(users, [1, 2]);
const record: { a: string; b: number } = { a: 'a', b: 2 };
const value: string | number | undefined = randPick(record, { b: 2 });
const map = new Map<string, number>([['key', 1]]);
const entry: [string, number] | undefined = randPick(map);
const setValue: number | undefined = randPick(new Set([1]));
const unicode: string | undefined = randPick('😀');
const nothing: undefined = randPick(null);
const count: number = randIndex(users);
const arrLike: ArrayLike<boolean> = { 0: true, length: 1 };
const flag: boolean | undefined = randPick(arrLike);
const picker: () => (typeof users)[number] | undefined = createPicker(users, [1, 2], source);
const binding = createRandom(source);
const boundUser: (typeof users)[number] | undefined = binding.randPick(users);
const boundMap: [string, number] | undefined = binding.createPicker(map)();
const boundSample: (number | undefined)[] = binding.randSample([1, 2], 1);
const list = [1, 2];
const same: (number | undefined)[] = randShuffleInPlace(list);
const chance: boolean = randChance(0.5, source);
const int: number = randInt();
randInt(10);
randInt(1, 6, source);
randInt('1', '6');
randInt({ valueOf: () => 1 }, 6);
randInt(0n, 7n);
randFloat(1);
randFloat(1, 2, 2, source);
randFloat(0, 1, null, source);
randDate();
randDate(new Date());
randDate(0, new Date(), source);
randStr();
randStr(4, ['😀', 'a'] as const, source);
randStr(null, null);
const length: number = randStr.DEFAULT_STRING_LENGTH;
integer(1, 6);
legacyInteger(1, 6);
pick(users);
Random.randInt();
binding.randInt();
binding.randInt(8);
binding.randDate(1000);
binding.randFloat(0, 1, 2);
binding.randShuffle(users);
// @ts-expect-error probabilities are strict numbers, not strings
randChance('0.5');
// @ts-expect-error sample count is required
randSample(users);
// @ts-expect-error counts are not coerced
randSample(users, '1');
// @ts-expect-error this explicit mutating API must reject readonly arrays
randShuffleInPlace(users);
// @ts-expect-error named weights cannot describe indexed arrays
randPick(users, { a: 1 });
// @ts-expect-error named weights must use actual record keys
randPick(record, { unknown: 1 });
// @ts-expect-error source returns a primitive number
createRandom(() => '0.5');
// @ts-expect-error bound methods do not accept a per-call random source
binding.randInt(0, 7, source);
// @ts-expect-error picker returns possible undefined for empty/excluded inputs
const guaranteed: (typeof users)[number] = picker();
// @ts-expect-error no symbols in numeric input declarations
randInt(Symbol('n'));
// @ts-expect-error private helpers are intentionally not package exports
import helper from 'go-random/src/utils/getItems.js';
