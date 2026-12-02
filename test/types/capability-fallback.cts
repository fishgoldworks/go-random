import type * as API from 'go-random';
import type sample from 'go-random/randSample';

declare function require(name: 'go-random'): typeof API;
declare function require(name: 'go-random/randSample'): typeof sample;

// Each invocation runs in a fresh process. Type-only imports keep package loading
// after the capability change, while the input retains its original iterator key.
export function checkCapability(iteratorAvailable: boolean): void {
  const indexed: ArrayLike<string> & Iterable<number> = {
    0: 'indexed',
    length: 1,
    *[Symbol.iterator]() {
      yield 42;
    }
  };
  const record = {
    label: 'record',
    *[Symbol.iterator]() {
      yield 42;
    }
  };
  const original = Symbol;
  const indexedMap = Object.assign(new Map([[1, 2]]), { 0: 'map fallback', length: 1 });
  const indexedSet = Object.assign(new Set([42]), { 0: 'set fallback', length: 1 });
  const view: Omit<Uint8Array, typeof Symbol.iterator> & Iterable<string> = Object.assign(new Uint8Array([1]), {
    *[Symbol.iterator]() {
      yield 'iterator';
    }
  });
  const iteratorRecord = {
    label: 'iterator fallback',
    next(): IteratorResult<number> {
      return { done: true, value: 42 };
    },
    *[Symbol.iterator]() {
      yield 42;
    }
  };
  const buffer = new ArrayBuffer(8);
  const viewRecord: ArrayBufferView & Iterable<number> = {
    buffer,
    byteLength: buffer.byteLength,
    byteOffset: 0,
    *[Symbol.iterator]() {
      yield 42;
    }
  };
  const nativeSet = new Set(['set iterator']);
  const setRecord: ReadonlySet<string> = {
    size: nativeSet.size,
    has: nativeSet.has.bind(nativeSet),
    forEach: nativeSet.forEach.bind(nativeSet),
    entries: nativeSet.entries.bind(nativeSet),
    keys: nativeSet.keys.bind(nativeSet),
    values: nativeSet.values.bind(nativeSet),
    [Symbol.iterator]: nativeSet[Symbol.iterator].bind(nativeSet)
  };
  const nativeMap = new Map([['key', 42]]);
  const mapRecord: ReadonlyMap<string, number> = {
    size: nativeMap.size,
    get: nativeMap.get.bind(nativeMap),
    has: nativeMap.has.bind(nativeMap),
    forEach: nativeMap.forEach.bind(nativeMap),
    entries: nativeMap.entries.bind(nativeMap),
    keys: nativeMap.keys.bind(nativeMap),
    values: nativeMap.values.bind(nativeMap),
    [Symbol.iterator]: nativeMap[Symbol.iterator].bind(nativeMap)
  };
  const realm: { Symbol?: SymbolConstructor } = Function('return this')();
  if (!iteratorAvailable && (!Reflect.deleteProperty(realm, 'Symbol') || typeof Symbol !== 'undefined')) {
    throw new Error('Could not remove the iterator capability before loading go-random');
  }
  try {
    const api = require('go-random');
    const focused = require('go-random/randSample');
    const bound = api.createRandom(() => 0);
    const expectedIndexed = iteratorAvailable ? 42 : 'indexed';
    const expectedRecord = iteratorAvailable ? 42 : 'record';
    const indexedResults: (string | number | undefined)[] = [
      ...api.randSample(indexed, 1),
      ...api.randShuffle(indexed),
      api.randPick(indexed),
      api.createPicker(indexed)(),
      ...focused(indexed, 1),
      ...bound.sample(indexed, 1)
    ];
    if (indexedResults.some((item) => item !== expectedIndexed)) throw new Error('Indexed fallback lost');
    const recordResults: (string | number)[] = [
      ...api.randSample(record, 1),
      ...bound.shuffle(record),
      ...focused(record, 1)
    ];
    if (recordResults.some((item) => item !== expectedRecord)) throw new Error('Record fallback lost');
    const mapResult = api.randSample(indexedMap, 1, () => 0);
    const setResult = api.randSample(indexedSet, 1, () => 0);
    const iteratorResult = api.randSample(iteratorRecord, 1, () => 0);
    const viewResult = api.randSample(view, 1, () => 0);
    const viewRecordResult = api.randSample(viewRecord, 1, () => 0);
    const setRecordResult = focused(setRecord, 1, () => 0);
    const mapRecordResult = bound.sample(mapRecord, 1);
    if (JSON.stringify(mapResult) !== JSON.stringify([iteratorAvailable ? [1, 2] : 'map fallback']))
      throw new Error('Map indexed fallback lost');
    if (setResult[0] !== (iteratorAvailable ? 42 : 'set fallback')) throw new Error('Set indexed fallback lost');
    if (iteratorResult[0] !== (iteratorAvailable ? 42 : 'iterator fallback'))
      throw new Error('Iterator record fallback lost');
    if (viewResult[0] !== (iteratorAvailable ? 'iterator' : 1)) throw new Error('Typed-array indexed fallback lost');
    if (viewRecordResult[0] !== (iteratorAvailable ? 42 : buffer)) throw new Error('View-shaped record fallback lost');
    if (setRecordResult[0] !== (iteratorAvailable ? 'set iterator' : 1))
      throw new Error('Set-shaped record fallback lost');
    if (JSON.stringify(mapRecordResult) !== JSON.stringify([iteratorAvailable ? ['key', 42] : 1]))
      throw new Error('Map-shaped record fallback lost');
    if (api.randShuffle(nativeSet).length !== (iteratorAvailable ? 1 : 0))
      throw new Error('Native Set must be empty without iteration');
    if (bound.shuffle(nativeMap).length !== (iteratorAvailable ? 1 : 0))
      throw new Error('Native Map must be empty without iteration');
    if (false) {
      // @ts-expect-error absent iterator capabilities expose indexed strings
      const unsafeIndexed: number[] = api.randSample(indexed, 1);
      // @ts-expect-error absent iterator capabilities expose record strings
      const unsafeRecord: number[] = focused(record, 1);
      // @ts-expect-error bound calls retain the same fallback element types
      const unsafeBound: number[] = bound.sample(indexed, 1);
      // @ts-expect-error a native Map may expose an indexed fallback shape
      const unsafeMap: [number, number][] = api.randSample(indexedMap, 1);
      // @ts-expect-error a native Set may expose an indexed fallback shape
      const unsafeSet: number[] = api.randSample(indexedSet, 1);
      // @ts-expect-error ordinary iterator records retain their enumerable values
      const unsafeIterator: number[] = api.randSample(iteratorRecord, 1);
      // @ts-expect-error native indexed reads survive an unavailable iterator
      const unsafeView: string[] = api.randSample(view, 1);
      // @ts-expect-error a view-shaped record may return its buffer
      const unsafeViewRecord: number[] = api.randSample(viewRecord, 1);
      // @ts-expect-error a Set-shaped record may return its own size
      const unsafeSetRecord: string[] = focused(setRecord, 1);
      // @ts-expect-error a Map-shaped record may return its own size
      const unsafeMapRecord: [string, number][] = bound.sample(mapRecord, 1);
    }
  } finally {
    Object.defineProperty(realm, 'Symbol', { value: original, writable: true, configurable: true });
  }
}
