import rand, {
  randInt,
  randPick,
  randStr,
  createRandom,
  DEFAULT_STRING_LENGTH,
  DEFAULT_STRING_CHARS,
  MAX_STRING_LENGTH
} from 'go-random';

const source = () => 0;
const bound = rand.createRandom(source);
const value: number = rand.randInt(1, 6, source);
const picked: 'a' | 'b' | undefined = rand.randPick(['a', 'b'] as const, null, source);
if (value !== 1 || picked !== 'a' || bound.randInt(1, 6) !== 1) {
  throw new Error('Default import generation failed');
}
if (
  rand.randInt !== randInt ||
  rand.randPick !== randPick ||
  rand.randStr !== randStr ||
  rand.createRandom !== createRandom
) {
  throw new Error('Default and named exports must share their functions');
}
if (
  rand.DEFAULT_STRING_LENGTH !== DEFAULT_STRING_LENGTH ||
  rand.DEFAULT_STRING_CHARS !== DEFAULT_STRING_CHARS ||
  rand.MAX_STRING_LENGTH !== MAX_STRING_LENGTH ||
  rand.randStr.MAX_STRING_LENGTH !== MAX_STRING_LENGTH
) {
  throw new Error('Default import must retain constants and attached properties');
}

const aliasPairs = [
  ['int', 'randInt'],
  ['float', 'randFloat'],
  ['bool', 'randBool'],
  ['string', 'randStr'],
  ['date', 'randDate'],
  ['index', 'randIndex'],
  ['pick', 'randPick'],
  ['chance', 'randChance'],
  ['shuffle', 'randShuffle'],
  ['shuffleInPlace', 'randShuffleInPlace'],
  ['sample', 'randSample']
] as const;
for (const [alias, canonical] of aliasPairs) {
  if (rand[alias] !== rand[canonical] || bound[alias] !== bound[canonical]) {
    throw new Error('Alias must preserve function identity: ' + alias);
  }
}
const { int, string, pick } = rand;
if (
  int(1, 6, source) !== 1 ||
  string(3, 'ab', source) !== 'aaa' ||
  pick(['a', 'b'] as const, null, source) !== 'a' ||
  rand.float(1, 2, 2, source) !== 1 ||
  rand.bool(source) !== false ||
  rand.date(0, 1000, source).getTime() !== 0 ||
  rand.index(['a'], null, source) !== 0 ||
  rand.chance(0.5, source) !== true ||
  rand.shuffle(['a'] as const, source)[0] !== 'a' ||
  rand.sample(['a'] as const, 1, source)[0] !== 'a'
) {
  throw new Error('Concise default-import methods must preserve behavior');
}
const items = [1];
if (rand.shuffleInPlace(items, source) !== items || items[0] !== 1) {
  throw new Error('The in-place alias must preserve its input array');
}
if (
  string.DEFAULT_STRING_LENGTH !== DEFAULT_STRING_LENGTH ||
  string.DEFAULT_STRING_CHARS !== DEFAULT_STRING_CHARS ||
  string.MAX_STRING_LENGTH !== MAX_STRING_LENGTH
) {
  throw new Error('Destructured string alias must retain attached properties');
}
const { int: boundInt, string: boundString, pick: boundPick } = bound;
if (boundInt(1, 6) !== 1 || boundString(3, 'ab') !== 'aaa' || boundPick(['a', 'b']) !== 'a') {
  throw new Error('Destructured bound aliases must retain their captured source');
}

// These emitted callbacks run under each supported loader and runtime.
function receiverFree(this: undefined): number {
  if (this !== undefined) throw new Error('Sources must be invoked without a receiver');
  return 0.75;
}
function needsReceiver(this: { draw: number }): number {
  return this.draw;
}
const explicitlyBound = needsReceiver.bind({ draw: 0.75 });
for (const callback of [receiverFree, explicitlyBound, () => 0.75]) {
  const seeded = createRandom(callback);
  const { bool } = seeded;
  const picker = seeded.createPicker(['a', 'b'] as const);
  if (!rand.randBool(callback) || !rand.bool(callback) || !bool() || picker() !== 'b') {
    throw new Error('Receiver-free and explicitly bound sources must remain valid');
  }
}
