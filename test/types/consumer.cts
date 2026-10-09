import R = require('go-random');
import randInt = require('go-random/randInt');
import randStr = require('go-random/randStr');
import createPicker = require('go-random/createPicker');
const n: number = randInt(1, 6);
const str: string = randStr(3);
const max: number = randStr.MAX_STRING_LENGTH;
const values = ['a', 'b'] as const;
const value: 'a' | 'b' | undefined = R.randPick(values);
const pick: () => 'a' | 'b' | undefined = createPicker(values);
const date: Date = R.createRandom(() => 0).randDate(1000);
// @ts-expect-error immutable array cannot be shuffled in place
R.randShuffleInPlace(values);
// @ts-expect-error strict probability input
R.randChance(null);
