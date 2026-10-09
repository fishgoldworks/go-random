'use strict';
const values32 = Array.from({ length: 32 }, (_, i) => i);
const values8 = values32.slice(0, 8),
  weights8 = [1, 2, 3, 4, 5, 6, 7, 8];
const values1000 = Array.from({ length: 1000 }, (_, i) => i);
const weights1000 = values1000.map((i) => i % 7);
const arrayLike = { length: 1000 };
for (let i = 0; i < 1000; i++) arrayLike[i] = i;
const record2 = { a: 1, b: 2 };
const set2 = new Set([1, 2]);
const text2 = new String('a😀');
const typed32 = new Uint8Array(values32);
const cases = [
  ['randBool', 300000, (R) => (random) => +R.randBool(random)],
  ['randInt 0..100', 100000, (R) => (random) => R.randInt(0, 100, random)],
  ['randInt default full range', 100000, (R) => (random) => R.randInt(undefined, undefined, random)],
  ['randFloat unformatted', 200000, (R) => (random) => R.randFloat(0, 100, null, random)],
  ['randFloat integer precision', 50000, (R) => (random) => R.randFloat(0, 100, 0, random)],
  ['randFloat 2 decimal places', 10000, (R) => (random) => R.randFloat(0, 10, 2, random)],
  ['randDate timestamps', 50000, (R) => (random) => R.randDate(0, 1000000, random).getTime()],
  ['randIndex array 32', 200000, (R) => (random) => R.randIndex(values32, null, random)],
  ['randPick array 32', 200000, (R) => (random) => R.randPick(values32, null, random)],
  ['randPick weighted 8', 50000, (R) => (random) => R.randPick(values8, weights8, random)],
  ['randIndex weighted 1000', 2000, (R) => (random) => R.randIndex(values1000, weights1000, random)],
  ['randStr default length 8', 20000, (R) => (random) => R.randStr(undefined, undefined, random).length],
  ['randStr default length 1024', 500, (R) => (random) => R.randStr(1024, undefined, random).length],
  ['randStr single token length 1024', 3000, (R) => (random) => R.randStr(1024, ['abc'], random).length],
  ['randStr Unicode tokens length 64', 3000, (R) => (random) => R.randStr(64, ['a😀', '😸', 'e\u0301'], random).length],
  ['randPick ordinary record 2', 100000, (R) => (random) => R.randPick(record2, null, random)],
  ['randPick Set 2', 100000, (R) => (random) => R.randPick(set2, null, random)],
  ['randIndex boxed Unicode string', 100000, (R) => (random) => R.randIndex(text2, null, random)],
  ['randPick typed array 32', 50000, (R) => (random) => R.randPick(typed32, null, random)],
  ['randPick array-like 1000', 10000, (R) => (random) => R.randPick(arrayLike, null, random)]
];
module.exports = cases;
