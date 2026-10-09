'use strict';
// Build/package metadata only; runtime modules do not load this file.
exports.functions = [
  'randBool',
  'randInt',
  'randFloat',
  'randStr',
  'randDate',
  'randIndex',
  'randPick',
  'createPicker',
  'randShuffle',
  'randShuffleInPlace',
  'randSample',
  'randChance',
  'createRandom'
];
exports.constants = ['DEFAULT_STRING_LENGTH', 'DEFAULT_STRING_CHARS', 'MAX_STRING_LENGTH'];
exports.aliases = {
  int: 'randInt',
  float: 'randFloat',
  bool: 'randBool',
  string: 'randStr',
  date: 'randDate',
  index: 'randIndex',
  pick: 'randPick',
  chance: 'randChance',
  shuffle: 'randShuffle',
  shuffleInPlace: 'randShuffleInPlace',
  sample: 'randSample'
};
