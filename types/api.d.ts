/** Defer collection inference so weights and contextual results cannot widen the input. */
type NoInferCollection<T> = [T][T extends unknown ? 0 : never];

/**
 * A source returning a primitive finite number in `[0, 1)`.
 * Called without arguments or a receiver. Bind methods that require `this` first.
 */
export type RandomSource = (this: undefined) => number;
/** Values accepted by the legacy numeric conversions; validity and range are checked at runtime. */
export type NumericInput =
  | number
  | string
  | boolean
  | bigint
  | null
  | undefined
  | Number
  | readonly unknown[]
  | { valueOf(): number | string | boolean | bigint };
/** Values accepted as date bounds through `new Date(value)` conversion; invalid dates throw. */
export type DateInput = Date | number | string | boolean | null | undefined;
/** A character string, an array of string tokens, or `null` for an empty alphabet. */
export type Alphabet = string | readonly string[] | null;
/** A numeric weight; positive values are eligible, and positive infinities take precedence. */
export type Weight = number | Number;
/**
 * Numeric enum objects have an implicit number index whose string-valued reverse
 * mappings are absent from keyof. Include it without widening ordinary records
 * that merely satisfy a numeric index signature vacuously (inferred unknown).
 */
type NumericRecordItem<C> = C extends { readonly [index: number]: infer T } ? (unknown extends T ? never : T) : never;

type RecordItem<C> = object extends C
  ? unknown
  : [Extract<keyof C, string | number>] extends [never]
    ? unknown
    : C[Extract<keyof C, string | number>] | NumericRecordItem<C>;

/** Broad length types can admit numbers without extending the number type. */
type NumericLengthHole<L> = number extends L ? undefined : Extract<L, number> extends never ? never : undefined;

/** Indexed sequences may contain holes, including optional or broadly typed lengths. */
type NonIterableItem<C> =
  C extends ArrayLike<unknown>
    ? C[number] | undefined
    : C extends object
      ? RecordItem<C> | ('length' extends keyof C ? NumericLengthHole<C['length']> : never)
      : never;

/** Object-shaped iterator properties can hide callable methods with unknown outputs. */
type PossibleIteratorItem<M> = unknown extends M
  ? unknown
  : M extends (...args: never[]) => infer I
    ? I extends Iterator<infer T>
      ? T
      : unknown
    : M extends object
      ? unknown
      : never;

/** Structural interfaces cannot distinguish native instances from ordinary records or sparse indexed objects. */
type IteratorFallbackItem<C> = [Extract<keyof C, string | number>] extends [never] ? never : NonIterableItem<C>;

/** Normal iterable/array-like/record dispatch after primitive strings and arrays. */
type ProtocolItem<C> =
  C extends Iterable<infer T>
    ? T | IteratorFallbackItem<C>
    : typeof Symbol.iterator extends keyof C
      ? PossibleIteratorItem<C[typeof Symbol.iterator]> | NonIterableItem<C>
      : NonIterableItem<C>;

/**
 * String-shaped objects may have a native String brand that ignores their
 * iterator override. Structural types cannot prove that brand, so retain both
 * intrinsic text and protocol values rather than trusting the override alone.
 */
type IntrinsicStringItem<C> = C extends Omit<String, typeof Symbol.iterator> ? string : never;

/**
 * The inferred value type selected from collection `C`.
 *
 * Follows runtime dispatch order: primitive strings, indexed arrays,
 * then intrinsic boxed text or iterable/array-like/record values. Exposed indexed
 * and record data retain fallback types when optional iterator capabilities are
 * absent, including shapes that resemble native collections. General arrays
 * include `undefined` for sparse slots; fixed tuples retain their declared slot types. Numeric enum
 * reverse mappings are included. Broad/open inputs conservatively yield `unknown`.
 * These types describe the exposed structural shape, not arbitrary hidden
 * properties, dishonest casts, or concurrent mutation of a collection.
 */
export type CollectionItem<C> = unknown extends C
  ? unknown
  : C extends string
    ? string
    : C extends readonly unknown[]
      ? C[number] | (number extends C['length'] ? undefined : never)
      : IntrinsicStringItem<C> | ProtocolItem<C>;
/** Numeric property spellings round-trip; names like "01" and "1e2" do not. */
type CanonicalNumericKey<K> = K extends number
  ? K
  : K extends `${infer N extends number}`
    ? `${N}` extends K
      ? K
      : never
    : never;

/**
 * Named weights include numeric enum reverse keys, which are absent from keyof.
 * Only add inferred numeric values for an implicit numeric index; explicit finite
 * numeric keys keep their existing key set instead of acquiring value-as-key entries.
 */
type NamedWeightKeys<C> =
  | Extract<keyof C, string | number>
  | (CanonicalNumericKey<keyof C> extends never
      ? [NumericRecordItem<C>] extends [never]
        ? never
        : Extract<C[keyof C], number>
      : never);

/** Named weights only apply to ordinary records, including numeric enum reverse keys. */
export type WeightsFor<C> = C extends string | readonly unknown[] | Iterable<unknown> | ArrayLike<unknown>
  ? readonly Weight[] | null
  : C extends object
    ? | readonly Weight[]
      | ([NamedWeightKeys<C>] extends [never] ? object : Readonly<Partial<Record<NamedWeightKeys<C>, Weight>>>)
      | null
    : readonly Weight[] | null;
/**
 * Generates a random boolean value.
 *
 * A draw below `0.5` produces `false`; a draw of `0.5` or greater produces `true`. Each
 * call draws once from the source.
 *
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns `true` for a draw of at least `0.5`; otherwise `false`.
 * @throws `TypeError` For a non-function source or a non-number source result.
 * @throws `RangeError` For a non-finite source result or a draw outside `[0, 1)`.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randboolrandom
 */
export function randBool(random?: RandomSource): boolean;
/**
 * Generates a random safe integer within inclusive bounds.
 *
 * One argument sets the bound opposite zero; with no arguments, the bounds are `0` and
 * `Number.MAX_SAFE_INTEGER`. Numeric inputs are coerced, reversed bounds are swapped and
 * fractional bounds are rounded inward. The resulting endpoints must be safe integers,
 * with at least one integer in the interval.
 *
 * A single-value interval returns without inspecting the source. Rejection sampling may
 * use multiple draws; exact sequences and draw counts are not stable guarantees. Uniform
 * mapping assumes independent, uniform power-of-two source buckets.
 *
 * @param [max=Number.MAX_SAFE_INTEGER] The numerically coercible inclusive upper bound.
 * @returns A randomly selected safe integer within the inclusive interval.
 * @throws `TypeError` For `NaN`, invalid numeric conversion or invalid source
 * types/results.
 * @throws `RangeError` For non-finite bounds, unsafe integer endpoints, an empty interval,
 * invalid draws or 128 consecutive rejected candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randintmin-max-random
 */
export function randInt(max?: NumericInput): number;
/**
 * Generates a random safe integer within inclusive bounds.
 *
 * One argument sets the bound opposite zero; with no arguments, the bounds are `0` and
 * `Number.MAX_SAFE_INTEGER`. Numeric inputs are coerced, reversed bounds are swapped and
 * fractional bounds are rounded inward. The resulting endpoints must be safe integers,
 * with at least one integer in the interval.
 *
 * A single-value interval returns without inspecting the source. Rejection sampling may
 * use multiple draws; exact sequences and draw counts are not stable guarantees. Uniform
 * mapping assumes independent, uniform power-of-two source buckets.
 *
 * @param [min=0] The numerically coercible inclusive lower bound.
 * @param [max=Number.MAX_SAFE_INTEGER] The numerically coercible inclusive upper bound.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A randomly selected safe integer within the inclusive interval.
 * @throws `TypeError` For `NaN`, invalid numeric conversion or invalid source
 * types/results.
 * @throws `RangeError` For non-finite bounds, unsafe integer endpoints, an empty interval,
 * invalid draws or 128 consecutive rejected candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randintmin-max-random
 */
export function randInt(min: NumericInput, max: NumericInput, random?: RandomSource): number;
/**
 * Generates a finite random number within inclusive bounds, optionally at a decimal
 * precision.
 *
 * One argument sets the bound opposite zero; the defaults are `0` and `Number.MAX_VALUE`.
 * Numeric inputs are coerced and reversed bounds are swapped. Omitted or `null` precision
 * produces an unformatted sample; floating-point rounding can reach either endpoint.
 *
 * With `decimalPlaces`, selects from decimal steps that fit inside the interval, rather
 * than rounding an unrestricted sample. Precision must be an integer from `0` to `100`;
 * scaled bounds must fit the safe-integer range and contain a valid step. The result is a
 * `number`; use `toFixed()` separately for display. Adjacent steps may produce the same
 * number. This is neither exact decimal arithmetic nor uniform sampling of every
 * representable number.
 *
 * @param [max=Number.MAX_VALUE] The numerically coercible inclusive upper bound.
 * @returns A finite number within the bounds, on a permitted decimal step when precision
 * is supplied.
 * @throws `TypeError` For invalid numeric conversion or invalid source types/results.
 * @throws `RangeError` For non-finite bounds, invalid precision, unsafe scaled bounds, no
 * fitting decimal step, invalid draws or repeated rejections.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randfloatmin-max-decimalplaces-random
 */
export function randFloat(max?: NumericInput): number;
/**
 * Generates a finite random number within inclusive bounds, optionally at a decimal
 * precision.
 *
 * One argument sets the bound opposite zero; the defaults are `0` and `Number.MAX_VALUE`.
 * Numeric inputs are coerced and reversed bounds are swapped. Omitted or `null` precision
 * produces an unformatted sample; floating-point rounding can reach either endpoint.
 *
 * With `decimalPlaces`, selects from decimal steps that fit inside the interval, rather
 * than rounding an unrestricted sample. Precision must be an integer from `0` to `100`;
 * scaled bounds must fit the safe-integer range and contain a valid step. The result is a
 * `number`; use `toFixed()` separately for display. Adjacent steps may produce the same
 * number. This is neither exact decimal arithmetic nor uniform sampling of every
 * representable number.
 *
 * @param [min=0] The numerically coercible inclusive lower bound.
 * @param [max=Number.MAX_VALUE] The numerically coercible inclusive upper bound.
 * @param [decimalPlaces] A numerically coercible integer from `0` to `100`; omitted or
 * `null` disables decimal-step sampling.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A finite number within the bounds, on a permitted decimal step when precision
 * is supplied.
 * @throws `TypeError` For invalid numeric conversion or invalid source types/results.
 * @throws `RangeError` For non-finite bounds, invalid precision, unsafe scaled bounds, no
 * fitting decimal step, invalid draws or repeated rejections.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randfloatmin-max-decimalplaces-random
 */
export function randFloat(
  min: NumericInput,
  max: NumericInput,
  decimalPlaces?: NumericInput,
  random?: RandomSource
): number;
/**
 * Generates a new random `Date` within inclusive timestamp bounds.
 *
 * One argument sets the bound opposite the Unix epoch; the defaults are the epoch and
 * `Date.now()` at the call. Reversed bounds are swapped. Inputs use `new Date(value)`
 * conversion, including timestamp truncation and string parsing. Prefer timestamps or ISO
 * strings with an explicit time zone. Input `Date` objects remain unchanged; all valid
 * `Date` timestamps are supported.
 *
 * @param [max=Date.now()] The inclusive upper date/time bound.
 * @returns A new valid `Date` within the inclusive timestamp interval.
 * @throws `TypeError` For invalid dates or invalid source types/results; errors from date
 * conversion propagate.
 * @throws `RangeError` For invalid draws or repeated rejected integer candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randdatemin-max-random
 */
export function randDate(max?: DateInput): Date;
/**
 * Generates a new random `Date` within inclusive timestamp bounds.
 *
 * One argument sets the bound opposite the Unix epoch; the defaults are the epoch and
 * `Date.now()` at the call. Reversed bounds are swapped. Inputs use `new Date(value)`
 * conversion, including timestamp truncation and string parsing. Prefer timestamps or ISO
 * strings with an explicit time zone. Input `Date` objects remain unchanged; all valid
 * `Date` timestamps are supported.
 *
 * @param [min=0] The inclusive lower date/time bound.
 * @param [max=Date.now()] The inclusive upper date/time bound.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A new valid `Date` within the inclusive timestamp interval.
 * @throws `TypeError` For invalid dates or invalid source types/results; errors from date
 * conversion propagate.
 * @throws `RangeError` For invalid draws or repeated rejected integer candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randdatemin-max-random
 */
export function randDate(min: DateInput, max: DateInput, random?: RandomSource): Date;
/**
 * Generates a random string from characters or tokens, with length measured in Unicode
 * code points.
 *
 * The default is eight ASCII letters or digits. A string alphabet supplies individual code
 * points; an array supplies equally weighted string tokens, excluding empty tokens. The
 * final token is truncated at a code-point boundary. Length does not count UTF-16 code
 * units or grapheme clusters, such as a joined emoji.
 *
 * Zero length bypasses alphabet validation. A `null` or empty alphabet returns `""`; a
 * single usable token needs no random draw. Duplicates retain their weight. This function
 * is not suitable for security tokens.
 *
 * @param [length=8] A numerically coercible integer from `0` to `1,000,000`.
 * @param [chars=DEFAULT_STRING_CHARS] The alphabet or string tokens.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns The generated string, or `""` for zero length or no usable alphabet.
 * @throws `TypeError` For invalid numeric conversion, unsupported alphabets, non-string
 * tokens, malformed Unicode or invalid source types/results.
 * @throws `RangeError` For non-finite, negative, fractional or excessive lengths, invalid
 * draws or repeated rejected draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randstrlength-chars-random
 */
export function randStr(length?: NumericInput, chars?: Alphabet, random?: RandomSource): string;
export namespace randStr {
  /**
   * The default string length: `8` Unicode code points.
   * Changing an exported property does not change the library's defaults or limits.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#default_string_length
   */
  const DEFAULT_STRING_LENGTH: number;
  /**
   * The default string alphabet: the 62 ASCII digits and lowercase and uppercase letters.
   * Changing an exported property does not change the library's defaults or limits.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#default_string_chars
   */
  const DEFAULT_STRING_CHARS: string;
  /**
   * The maximum generated string length: `1,000,000` Unicode code points.
   * Changing an exported property does not change the library's defaults or limits.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#max_string_length
   */
  const MAX_STRING_LENGTH: number;
}
/**
 * The default string length: `8` Unicode code points.
 * Changing an exported property does not change the library's defaults or limits.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#default_string_length
 */
export const DEFAULT_STRING_LENGTH: number;
/**
 * The default string alphabet: the 62 ASCII digits and lowercase and uppercase letters.
 * Changing an exported property does not change the library's defaults or limits.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#default_string_chars
 */
export const DEFAULT_STRING_CHARS: string;
/**
 * The maximum generated string length: `1,000,000` Unicode code points.
 * Changing an exported property does not change the library's defaults or limits.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#max_string_length
 */
export const MAX_STRING_LENGTH: number;
/**
 * Selects a random zero-based position in a collection, optionally using weights.
 *
 * Finite iterables are consumed. Arrays use indexed positions, including holes, without
 * reading their values; strings use Unicode code points. Records use `Object.keys()`
 * order, so the result is a position, not a property name. A `Map` yields entry pairs. Other
 * supported inputs are materialised into arrays.
 *
 * Array weights must match the item count. Named weights apply only to ordinary records:
 * missing own keys have zero weight and extra own enumerable keys throw. Only positive
 * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
 * Numeric strings are excluded.
 *
 * @param collection An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param ratios Positional weights; `undefined` or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns The selected zero-based position, or `-1` when nothing is selectable.
 * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
 * non-record, or invalid source types/results.
 * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
 * invalid draws or repeated rejected draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randindexcollection-ratios-random
 */
export function randIndex<C extends object>(
  collection: C,
  ratios: readonly Weight[] | null | undefined,
  random?: RandomSource
): number;
/**
 * Selects a random zero-based position in a collection, optionally using weights.
 *
 * Finite iterables are consumed. Arrays use indexed positions, including holes, without
 * reading their values; strings use Unicode code points. Records use `Object.keys()`
 * order, so the result is a position, not a property name. A `Map` yields entry pairs. Other
 * supported inputs are materialised into arrays.
 *
 * Array weights must match the item count. Named weights apply only to ordinary records:
 * missing own keys have zero weight and extra own enumerable keys throw. Only positive
 * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
 * Numeric strings are excluded.
 *
 * @param [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns The selected zero-based position, or `-1` when nothing is selectable.
 * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
 * non-record, or invalid source types/results.
 * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
 * invalid draws or repeated rejected draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randindexcollection-ratios-random
 */
export function randIndex<C extends object>(
  collection: C,
  ratios?: WeightsFor<NoInferCollection<C>>,
  random?: RandomSource
): number;
/**
 * Selects a random zero-based position in a collection, optionally using weights.
 *
 * Finite iterables are consumed. Arrays use indexed positions, including holes, without
 * reading their values; strings use Unicode code points. Records use `Object.keys()`
 * order, so the result is a position, not a property name. A `Map` yields entry pairs. Other
 * supported inputs are materialised into arrays.
 *
 * Array weights must match the item count. Named weights apply only to ordinary records:
 * missing own keys have zero weight and extra own enumerable keys throw. Only positive
 * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
 * Numeric strings are excluded.
 *
 * @param [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns The selected zero-based position, or `-1` when nothing is selectable.
 * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
 * non-record, or invalid source types/results.
 * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
 * invalid draws or repeated rejected draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randindexcollection-ratios-random
 */
export function randIndex<C = undefined>(
  collection?: C,
  ratios?: WeightsFor<NoInferCollection<C>>,
  random?: RandomSource
): number;
/**
 * Selects a random item from a collection, optionally using weights.
 *
 * Finite iterables are consumed. Ordinary arrays are not copied and only the selected
 * value is read; other supported collections are materialised into arrays. Strings yield
 * Unicode code points. By default, a `Map` yields `[key, value]` pairs, and a `Set` yields its values. Returned
 * objects retain their identity. The call does not write to the collection or weights.
 *
 * Array weights must match the item count. Named weights apply only to ordinary records:
 * missing own keys have zero weight and extra own enumerable keys throw. Only positive
 * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
 * Numeric strings are excluded.
 *
 * @param collection An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param ratios Positional weights; `undefined` or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns The selected item, or `undefined` when nothing is selectable, the selected indexed position has no value or the selected value is `undefined`.
 * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
 * non-record, or invalid source types/results.
 * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
 * invalid draws or repeated rejected draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randpickcollection-ratios-random
 */
export function randPick<C extends object>(
  collection: C,
  ratios: readonly Weight[] | null | undefined,
  random?: RandomSource
): CollectionItem<NoInferCollection<C>> | undefined;
/**
 * Selects a random item from a collection, optionally using weights.
 *
 * Finite iterables are consumed. Ordinary arrays are not copied and only the selected
 * value is read; other supported collections are materialised into arrays. Strings yield
 * Unicode code points. By default, a `Map` yields `[key, value]` pairs, and a `Set` yields its values. Returned
 * objects retain their identity. The call does not write to the collection or weights.
 *
 * Array weights must match the item count. Named weights apply only to ordinary records:
 * missing own keys have zero weight and extra own enumerable keys throw. Only positive
 * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
 * Numeric strings are excluded.
 *
 * @param [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns The selected item, or `undefined` when nothing is selectable, the selected indexed position has no value or the selected value is `undefined`.
 * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
 * non-record, or invalid source types/results.
 * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
 * invalid draws or repeated rejected draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randpickcollection-ratios-random
 */
export function randPick<C extends object>(
  collection: C,
  ratios?: WeightsFor<NoInferCollection<C>>,
  random?: RandomSource
): CollectionItem<NoInferCollection<C>> | undefined;
/**
 * Selects a random item from a collection, optionally using weights.
 *
 * Finite iterables are consumed. Ordinary arrays are not copied and only the selected
 * value is read; other supported collections are materialised into arrays. Strings yield
 * Unicode code points. By default, a `Map` yields `[key, value]` pairs, and a `Set` yields its values. Returned
 * objects retain their identity. The call does not write to the collection or weights.
 *
 * Array weights must match the item count. Named weights apply only to ordinary records:
 * missing own keys have zero weight and extra own enumerable keys throw. Only positive
 * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
 * Numeric strings are excluded.
 *
 * @param [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns The selected item, or `undefined` when nothing is selectable, the selected indexed position has no value or the selected value is `undefined`.
 * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
 * non-record, or invalid source types/results.
 * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
 * invalid draws or repeated rejected draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randpickcollection-ratios-random
 */
export function randPick<C = undefined>(
  collection?: C,
  ratios?: WeightsFor<NoInferCollection<C>>,
  random?: RandomSource
): CollectionItem<NoInferCollection<C>> | undefined;
/**
 * Creates a reusable function that selects random items from a shallow snapshot of a
 * collection and its weights.
 *
 * Construction consumes finite iterables, snapshots item references and weights, and
 * captures the source without drawing. Later changes to the containers do not affect the
 * picker; mutations to stored objects remain visible. Calling the returned function
 * selects an item using the same collection and weighting rules as `randPick()`.
 *
 * Setup takes O(n) time and storage. Unweighted draws take expected O(1) time and weighted
 * draws O(log n), without rebuilding the item and weight arrays. Source types are checked
 * at construction; source results are checked only when a draw is needed.
 *
 * @param collection An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param ratios Positional weights; `undefined` or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A zero-argument picker. Calling it returns a selected item, or `undefined` when
 * nothing is selectable or an indexed position has no value.
 * @throws `TypeError` At construction for invalid source types, malformed Unicode or
 * invalid weights; later draws reject non-number source results.
 * @throws `RangeError` At construction for invalid array-like lengths, misaligned or extra
 * weights; later draws can reject invalid source values or repeated rejected candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#createpickercollection-ratios-random
 */
export function createPicker<C extends object>(
  collection: C,
  ratios: readonly Weight[] | null | undefined,
  random?: RandomSource
): () => CollectionItem<NoInferCollection<C>> | undefined;
/**
 * Creates a reusable function that selects random items from a shallow snapshot of a
 * collection and its weights.
 *
 * Construction consumes finite iterables, snapshots item references and weights, and
 * captures the source without drawing. Later changes to the containers do not affect the
 * picker; mutations to stored objects remain visible. Calling the returned function
 * selects an item using the same collection and weighting rules as `randPick()`.
 *
 * Setup takes O(n) time and storage. Unweighted draws take expected O(1) time and weighted
 * draws O(log n), without rebuilding the item and weight arrays. Source types are checked
 * at construction; source results are checked only when a draw is needed.
 *
 * @param [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A zero-argument picker. Calling it returns a selected item, or `undefined` when
 * nothing is selectable or an indexed position has no value.
 * @throws `TypeError` At construction for invalid source types, malformed Unicode or
 * invalid weights; later draws reject non-number source results.
 * @throws `RangeError` At construction for invalid array-like lengths, misaligned or extra
 * weights; later draws can reject invalid source values or repeated rejected candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#createpickercollection-ratios-random
 */
export function createPicker<C extends object>(
  collection: C,
  ratios?: WeightsFor<NoInferCollection<C>>,
  random?: RandomSource
): () => CollectionItem<NoInferCollection<C>> | undefined;
/**
 * Creates a reusable function that selects random items from a shallow snapshot of a
 * collection and its weights.
 *
 * Construction consumes finite iterables, snapshots item references and weights, and
 * captures the source without drawing. Later changes to the containers do not affect the
 * picker; mutations to stored objects remain visible. Calling the returned function
 * selects an item using the same collection and weighting rules as `randPick()`.
 *
 * Setup takes O(n) time and storage. Unweighted draws take expected O(1) time and weighted
 * draws O(log n), without rebuilding the item and weight arrays. Source types are checked
 * at construction; source results are checked only when a draw is needed.
 *
 * @param [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A zero-argument picker. Calling it returns a selected item, or `undefined` when
 * nothing is selectable or an indexed position has no value.
 * @throws `TypeError` At construction for invalid source types, malformed Unicode or
 * invalid weights; later draws reject non-number source results.
 * @throws `RangeError` At construction for invalid array-like lengths, misaligned or extra
 * weights; later draws can reject invalid source values or repeated rejected candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#createpickercollection-ratios-random
 */
export function createPicker<C = undefined>(
  collection?: C,
  ratios?: WeightsFor<NoInferCollection<C>>,
  random?: RandomSource
): () => CollectionItem<NoInferCollection<C>> | undefined;
/**
 * Creates a new array containing a collection's entries in random order.
 *
 * Finite iterables are consumed. The call does not write to the input collection, and item
 * objects retain their identities. Each input position appears once, including duplicates;
 * indexed reads include inherited values; missing positions become `undefined` entries. Strings use Unicode code points and a `Map` yields
 * entry pairs. Unsupported inputs produce `[]`.
 *
 * Fisher–Yates shuffling takes expected O(n) time and O(n) output storage. Use
 * `randShuffleInPlace()` only when changing a writable array is intended.
 *
 * @param [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A new dense array of shuffled entries, including for empty and singleton
 * inputs.
 * @throws `TypeError` For malformed collection access, malformed Unicode or invalid source
 * types/results.
 * @throws `RangeError` For invalid array-like lengths, invalid draws or repeated rejected
 * candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshufflecollection-random
 */
export function randShuffle<C extends object>(
  collection: C,
  random?: RandomSource
): CollectionItem<NoInferCollection<C>>[];
/**
 * Creates a new array containing a collection's entries in random order.
 *
 * Finite iterables are consumed. The call does not write to the input collection, and item
 * objects retain their identities. Each input position appears once, including duplicates;
 * indexed reads include inherited values; missing positions become `undefined` entries. Strings use Unicode code points and a `Map` yields
 * entry pairs. Unsupported inputs produce `[]`.
 *
 * Fisher–Yates shuffling takes expected O(n) time and O(n) output storage. Use
 * `randShuffleInPlace()` only when changing a writable array is intended.
 *
 * @param [collection] An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A new dense array of shuffled entries, including for empty and singleton
 * inputs.
 * @throws `TypeError` For malformed collection access, malformed Unicode or invalid source
 * types/results.
 * @throws `RangeError` For invalid array-like lengths, invalid draws or repeated rejected
 * candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshufflecollection-random
 */
export function randShuffle<C = undefined>(
  collection?: C,
  random?: RandomSource
): CollectionItem<NoInferCollection<C>>[];
/**
 * Shuffles a writable array in place and returns the same array.
 *
 * A source, getter, proxy or write failure may leave the array partly shuffled; changes
 * are not rolled back. Use `randShuffle()` for a new array instead. Typed arrays and
 * frozen arrays are not accepted.
 *
 * Fisher–Yates shuffling takes expected O(n) time and O(1) extra storage. The array
 * iterator is not used. Indexed reads include inherited values; missing positions act as `undefined`; swaps may materialise holes.
 *
 * @param items A writable, non-frozen array.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns The supplied array reference after shuffling.
 * @throws `TypeError` For non-arrays, frozen arrays, failed writes or invalid source
 * types/results.
 * @throws `RangeError` For invalid draws or repeated rejected candidates.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshuffleinplaceitems-random
 */
export function randShuffleInPlace<T>(items: T[], random?: RandomSource): (T | undefined)[];
/**
 * Selects entries from `count` distinct collection positions without replacement.
 *
 * The entries are returned in random order. Equal values at different positions can both
 * appear. The call does not write to the input; object identities are preserved and sparse
 * slots produce `undefined` entries. For a positive count, finite iterables are consumed
 * and the collection is materialised.
 *
 * `count` must be a non-negative safe integer no greater than the item count; it is not
 * coerced. Zero returns `[]` without inspecting the collection or source. Expected time is
 * O(n + count), with O(n) working storage plus O(count) output storage; a small sample
 * still requires the initial snapshot.
 *
 * @param collection An array, string, finite iterable, array-like object or ordinary
 * record.
 * @param count The required number of positions, from zero to the item count.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns A new dense array of exactly `count` selected entries.
 * @throws `TypeError` For a non-number count, malformed collection access/Unicode or
 * invalid source types/results.
 * @throws `RangeError` For a non-finite, fractional, negative or excessive count, invalid
 * array-like lengths, invalid draws or repeated rejections.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randsamplecollection-count-random
 */
export function randSample<C>(
  collection: C,
  count: number,
  random?: RandomSource
): CollectionItem<NoInferCollection<C>>[];
/**
 * Generates a random boolean with the supplied probability of `true`.
 *
 * For a uniform source, `0.2` gives a 20% chance of `true`. `probability` must be a finite
 * primitive number from `0` to `1`; it is not coerced. At `0` or `1`, the result is
 * deterministic and the source is neither inspected nor called. Other probabilities
 * compare one draw with the threshold.
 *
 * @param probability The required probability in `[0, 1]`.
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns `true` for probability `1` or a draw below `probability`; otherwise `false`.
 * @throws `TypeError` For a non-number probability or invalid source types/results.
 * @throws `RangeError` For a probability outside `[0, 1]`, `NaN`, infinities or invalid
 * source draws.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randchanceprobability-random
 */
export function randChance(probability: number, random?: RandomSource): boolean;

/**
 * Sampling methods that share the source captured by `createRandom()`.
 * Methods have no per-call source parameter.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#createrandomrandom
 */
export interface Random {
  /**
   * Generates a random safe integer within inclusive bounds.
   *
   * Alias of `randInt`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite zero; with no arguments, the bounds are `0` and
   * `Number.MAX_SAFE_INTEGER`. Numeric inputs are coerced, reversed bounds are swapped and
   * fractional bounds are rounded inward. The resulting endpoints must be safe integers,
   * with at least one integer in the interval.
   *
   * A single-value interval returns without inspecting the source. Rejection sampling may
   * use multiple draws; exact sequences and draw counts are not stable guarantees. Uniform
   * mapping assumes independent, uniform power-of-two source buckets.
   *
   * @param [min=0] The numerically coercible inclusive lower bound.
   * @param [max=Number.MAX_SAFE_INTEGER] The numerically coercible inclusive upper bound.
   * @returns A randomly selected safe integer within the inclusive interval.
   * @throws `TypeError` For `NaN`, invalid numeric conversion or invalid source
   * types/results.
   * @throws `RangeError` For non-finite bounds, unsafe integer endpoints, an empty interval,
   * invalid draws or 128 consecutive rejected candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randintmin-max-random
   */
  int: Random['randInt'];
  /**
   * Generates a finite random number within inclusive bounds, optionally at a decimal
   * precision.
   *
   * Alias of `randFloat`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite zero; the defaults are `0` and `Number.MAX_VALUE`.
   * Numeric inputs are coerced and reversed bounds are swapped. Omitted or `null` precision
   * produces an unformatted sample; floating-point rounding can reach either endpoint.
   *
   * With `decimalPlaces`, selects from decimal steps that fit inside the interval, rather
   * than rounding an unrestricted sample. Precision must be an integer from `0` to `100`;
   * scaled bounds must fit the safe-integer range and contain a valid step. The result is a
   * `number`; use `toFixed()` separately for display. Adjacent steps may produce the same
   * number. This is neither exact decimal arithmetic nor uniform sampling of every
   * representable number.
   *
   * @param [min=0] The numerically coercible inclusive lower bound.
   * @param [max=Number.MAX_VALUE] The numerically coercible inclusive upper bound.
   * @param [decimalPlaces] A numerically coercible integer from `0` to `100`; omitted or
   * `null` disables decimal-step sampling.
   * @returns A finite number within the bounds, on a permitted decimal step when precision
   * is supplied.
   * @throws `TypeError` For invalid numeric conversion or invalid source types/results.
   * @throws `RangeError` For non-finite bounds, invalid precision, unsafe scaled bounds, no
   * fitting decimal step, invalid draws or repeated rejections.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randfloatmin-max-decimalplaces-random
   */
  float: Random['randFloat'];
  /**
   * Generates a random boolean value.
   *
   * Alias of `randBool`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * A draw below `0.5` produces `false`; a draw of `0.5` or greater produces `true`. Each
   * call draws once from the source.
   *
   * @returns `true` for a draw of at least `0.5`; otherwise `false`.
   * @throws `TypeError` For a non-function source or a non-number source result.
   * @throws `RangeError` For a non-finite source result or a draw outside `[0, 1)`.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randboolrandom
   */
  bool: Random['randBool'];
  /**
   * Generates a random string from characters or tokens, with length measured in Unicode
   * code points.
   *
   * Alias of `randStr`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * The default is eight ASCII letters or digits. A string alphabet supplies individual code
   * points; an array supplies equally weighted string tokens, excluding empty tokens. The
   * final token is truncated at a code-point boundary. Length does not count UTF-16 code
   * units or grapheme clusters, such as a joined emoji.
   *
   * Zero length bypasses alphabet validation. A `null` or empty alphabet returns `""`; a
   * single usable token needs no random draw. Duplicates retain their weight. This function
   * is not suitable for security tokens.
   *
   * @param [length=8] A numerically coercible integer from `0` to `1,000,000`.
   * @param [chars=DEFAULT_STRING_CHARS] The alphabet or string tokens.
   * @returns The generated string, or `""` for zero length or no usable alphabet.
   * @throws `TypeError` For invalid numeric conversion, unsupported alphabets, non-string
   * tokens, malformed Unicode or invalid source types/results.
   * @throws `RangeError` For non-finite, negative, fractional or excessive lengths, invalid
   * draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randstrlength-chars-random
   */
  string: Random['randStr'];
  /**
   * Generates a new random `Date` within inclusive timestamp bounds.
   *
   * Alias of `randDate`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite the Unix epoch; the defaults are the epoch and
   * `Date.now()` at the call. Reversed bounds are swapped. Inputs use `new Date(value)`
   * conversion, including timestamp truncation and string parsing. Prefer timestamps or ISO
   * strings with an explicit time zone. Input `Date` objects remain unchanged; all valid
   * `Date` timestamps are supported.
   *
   * @param [min=0] The inclusive lower date/time bound.
   * @param [max=Date.now()] The inclusive upper date/time bound.
   * @returns A new valid `Date` within the inclusive timestamp interval.
   * @throws `TypeError` For invalid dates or invalid source types/results; errors from date
   * conversion propagate.
   * @throws `RangeError` For invalid draws or repeated rejected integer candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randdatemin-max-random
   */
  date: Random['randDate'];
  /**
   * Selects a random zero-based position in a collection, optionally using weights.
   *
   * Alias of `randIndex`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. Arrays use indexed positions, including holes, without
   * reading their values; strings use Unicode code points. Records use `Object.keys()`
   * order, so the result is a position, not a property name. A `Map` yields entry pairs. Other
   * supported inputs are materialised into arrays.
   *
   * Array weights must match the item count. Named weights apply only to ordinary records:
   * missing own keys have zero weight and extra own enumerable keys throw. Only positive
   * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
   * Numeric strings are excluded.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
   * @returns The selected zero-based position, or `-1` when nothing is selectable.
   * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
   * non-record, or invalid source types/results.
   * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
   * invalid draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randindexcollection-ratios-random
   */
  index: Random['randIndex'];
  /**
   * Selects a random item from a collection, optionally using weights.
   *
   * Alias of `randPick`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. Ordinary arrays are not copied and only the selected
   * value is read; other supported collections are materialised into arrays. Strings yield
   * Unicode code points. By default, a `Map` yields `[key, value]` pairs, and a `Set` yields its values. Returned
   * objects retain their identity. The call does not write to the collection or weights.
   *
   * Array weights must match the item count. Named weights apply only to ordinary records:
   * missing own keys have zero weight and extra own enumerable keys throw. Only positive
   * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
   * Numeric strings are excluded.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
   * @returns The selected item, or `undefined` when nothing is selectable, the selected indexed position has no value or the selected value is `undefined`.
   * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
   * non-record, or invalid source types/results.
   * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
   * invalid draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randpickcollection-ratios-random
   */
  pick: Random['randPick'];
  /**
   * Generates a random boolean with the supplied probability of `true`.
   *
   * Alias of `randChance`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * For a uniform source, `0.2` gives a 20% chance of `true`. `probability` must be a finite
   * primitive number from `0` to `1`; it is not coerced. At `0` or `1`, the result is
   * deterministic and the source is neither inspected nor called. Other probabilities
   * compare one draw with the threshold.
   *
   * @param probability The required probability in `[0, 1]`.
   * @returns `true` for probability `1` or a draw below `probability`; otherwise `false`.
   * @throws `TypeError` For a non-number probability or invalid source types/results.
   * @throws `RangeError` For a probability outside `[0, 1]`, `NaN`, infinities or invalid
   * source draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randchanceprobability-random
   */
  chance: Random['randChance'];
  /**
   * Creates a new array containing a collection's entries in random order.
   *
   * Alias of `randShuffle`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. The call does not write to the input collection, and item
   * objects retain their identities. Each input position appears once, including duplicates;
   * indexed reads include inherited values; missing positions become `undefined` entries. Strings use Unicode code points and a `Map` yields
   * entry pairs. Unsupported inputs produce `[]`.
   *
   * Fisher–Yates shuffling takes expected O(n) time and O(n) output storage. Use
   * `randShuffleInPlace()` only when changing a writable array is intended.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @returns A new dense array of shuffled entries, including for empty and singleton
   * inputs.
   * @throws `TypeError` For malformed collection access, malformed Unicode or invalid source
   * types/results.
   * @throws `RangeError` For invalid array-like lengths, invalid draws or repeated rejected
   * candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshufflecollection-random
   */
  shuffle: Random['randShuffle'];
  /**
   * Shuffles a writable array in place and returns the same array.
   *
   * Alias of `randShuffleInPlace`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * A source, getter, proxy or write failure may leave the array partly shuffled; changes
   * are not rolled back. Use `randShuffle()` for a new array instead. Typed arrays and
   * frozen arrays are not accepted.
   *
   * Fisher–Yates shuffling takes expected O(n) time and O(1) extra storage. The array
   * iterator is not used. Indexed reads include inherited values; missing positions act as `undefined`; swaps may materialise holes.
   *
   * @param items A writable, non-frozen array.
   * @returns The supplied array reference after shuffling.
   * @throws `TypeError` For non-arrays, frozen arrays, failed writes or invalid source
   * types/results.
   * @throws `RangeError` For invalid draws or repeated rejected candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshuffleinplaceitems-random
   */
  shuffleInPlace: Random['randShuffleInPlace'];
  /**
   * Selects entries from `count` distinct collection positions without replacement.
   *
   * Alias of `randSample`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * The entries are returned in random order. Equal values at different positions can both
   * appear. The call does not write to the input; object identities are preserved and sparse
   * slots produce `undefined` entries. For a positive count, finite iterables are consumed
   * and the collection is materialised.
   *
   * `count` must be a non-negative safe integer no greater than the item count; it is not
   * coerced. Zero returns `[]` without inspecting the collection or source. Expected time is
   * O(n + count), with O(n) working storage plus O(count) output storage; a small sample
   * still requires the initial snapshot.
   *
   * @param collection An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param count The required number of positions, from zero to the item count.
   * @returns A new dense array of exactly `count` selected entries.
   * @throws `TypeError` For a non-number count, malformed collection access/Unicode or
   * invalid source types/results.
   * @throws `RangeError` For a non-finite, fractional, negative or excessive count, invalid
   * array-like lengths, invalid draws or repeated rejections.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randsamplecollection-count-random
   */
  sample: Random['randSample'];
  /**
   * Generates a random boolean value.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * A draw below `0.5` produces `false`; a draw of `0.5` or greater produces `true`. Each
   * call draws once from the source.
   *
   * @returns `true` for a draw of at least `0.5`; otherwise `false`.
   * @throws `TypeError` For a non-function source or a non-number source result.
   * @throws `RangeError` For a non-finite source result or a draw outside `[0, 1)`.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randboolrandom
   */
  randBool(): boolean;
  /**
   * Generates a random safe integer within inclusive bounds.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite zero; with no arguments, the bounds are `0` and
   * `Number.MAX_SAFE_INTEGER`. Numeric inputs are coerced, reversed bounds are swapped and
   * fractional bounds are rounded inward. The resulting endpoints must be safe integers,
   * with at least one integer in the interval.
   *
   * A single-value interval returns without inspecting the source. Rejection sampling may
   * use multiple draws; exact sequences and draw counts are not stable guarantees. Uniform
   * mapping assumes independent, uniform power-of-two source buckets.
   *
   * @param [max=Number.MAX_SAFE_INTEGER] The numerically coercible inclusive upper bound.
   * @returns A randomly selected safe integer within the inclusive interval.
   * @throws `TypeError` For `NaN`, invalid numeric conversion or invalid source
   * types/results.
   * @throws `RangeError` For non-finite bounds, unsafe integer endpoints, an empty interval,
   * invalid draws or 128 consecutive rejected candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randintmin-max-random
   */
  randInt(max?: NumericInput): number;
  /**
   * Generates a random safe integer within inclusive bounds.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite zero; with no arguments, the bounds are `0` and
   * `Number.MAX_SAFE_INTEGER`. Numeric inputs are coerced, reversed bounds are swapped and
   * fractional bounds are rounded inward. The resulting endpoints must be safe integers,
   * with at least one integer in the interval.
   *
   * A single-value interval returns without inspecting the source. Rejection sampling may
   * use multiple draws; exact sequences and draw counts are not stable guarantees. Uniform
   * mapping assumes independent, uniform power-of-two source buckets.
   *
   * @param [min=0] The numerically coercible inclusive lower bound.
   * @param [max=Number.MAX_SAFE_INTEGER] The numerically coercible inclusive upper bound.
   * @returns A randomly selected safe integer within the inclusive interval.
   * @throws `TypeError` For `NaN`, invalid numeric conversion or invalid source
   * types/results.
   * @throws `RangeError` For non-finite bounds, unsafe integer endpoints, an empty interval,
   * invalid draws or 128 consecutive rejected candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randintmin-max-random
   */
  randInt(min: NumericInput, max: NumericInput): number;
  /**
   * Generates a finite random number within inclusive bounds, optionally at a decimal
   * precision.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite zero; the defaults are `0` and `Number.MAX_VALUE`.
   * Numeric inputs are coerced and reversed bounds are swapped. Omitted or `null` precision
   * produces an unformatted sample; floating-point rounding can reach either endpoint.
   *
   * With `decimalPlaces`, selects from decimal steps that fit inside the interval, rather
   * than rounding an unrestricted sample. Precision must be an integer from `0` to `100`;
   * scaled bounds must fit the safe-integer range and contain a valid step. The result is a
   * `number`; use `toFixed()` separately for display. Adjacent steps may produce the same
   * number. This is neither exact decimal arithmetic nor uniform sampling of every
   * representable number.
   *
   * @param [max=Number.MAX_VALUE] The numerically coercible inclusive upper bound.
   * @returns A finite number within the bounds, on a permitted decimal step when precision
   * is supplied.
   * @throws `TypeError` For invalid numeric conversion or invalid source types/results.
   * @throws `RangeError` For non-finite bounds, invalid precision, unsafe scaled bounds, no
   * fitting decimal step, invalid draws or repeated rejections.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randfloatmin-max-decimalplaces-random
   */
  randFloat(max?: NumericInput): number;
  /**
   * Generates a finite random number within inclusive bounds, optionally at a decimal
   * precision.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite zero; the defaults are `0` and `Number.MAX_VALUE`.
   * Numeric inputs are coerced and reversed bounds are swapped. Omitted or `null` precision
   * produces an unformatted sample; floating-point rounding can reach either endpoint.
   *
   * With `decimalPlaces`, selects from decimal steps that fit inside the interval, rather
   * than rounding an unrestricted sample. Precision must be an integer from `0` to `100`;
   * scaled bounds must fit the safe-integer range and contain a valid step. The result is a
   * `number`; use `toFixed()` separately for display. Adjacent steps may produce the same
   * number. This is neither exact decimal arithmetic nor uniform sampling of every
   * representable number.
   *
   * @param [min=0] The numerically coercible inclusive lower bound.
   * @param [max=Number.MAX_VALUE] The numerically coercible inclusive upper bound.
   * @param [decimalPlaces] A numerically coercible integer from `0` to `100`; omitted or
   * `null` disables decimal-step sampling.
   * @returns A finite number within the bounds, on a permitted decimal step when precision
   * is supplied.
   * @throws `TypeError` For invalid numeric conversion or invalid source types/results.
   * @throws `RangeError` For non-finite bounds, invalid precision, unsafe scaled bounds, no
   * fitting decimal step, invalid draws or repeated rejections.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randfloatmin-max-decimalplaces-random
   */
  randFloat(min: NumericInput, max: NumericInput, decimalPlaces?: NumericInput): number;
  /**
   * Generates a new random `Date` within inclusive timestamp bounds.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite the Unix epoch; the defaults are the epoch and
   * `Date.now()` at the call. Reversed bounds are swapped. Inputs use `new Date(value)`
   * conversion, including timestamp truncation and string parsing. Prefer timestamps or ISO
   * strings with an explicit time zone. Input `Date` objects remain unchanged; all valid
   * `Date` timestamps are supported.
   *
   * @param [max=Date.now()] The inclusive upper date/time bound.
   * @returns A new valid `Date` within the inclusive timestamp interval.
   * @throws `TypeError` For invalid dates or invalid source types/results; errors from date
   * conversion propagate.
   * @throws `RangeError` For invalid draws or repeated rejected integer candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randdatemin-max-random
   */
  randDate(max?: DateInput): Date;
  /**
   * Generates a new random `Date` within inclusive timestamp bounds.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * One argument sets the bound opposite the Unix epoch; the defaults are the epoch and
   * `Date.now()` at the call. Reversed bounds are swapped. Inputs use `new Date(value)`
   * conversion, including timestamp truncation and string parsing. Prefer timestamps or ISO
   * strings with an explicit time zone. Input `Date` objects remain unchanged; all valid
   * `Date` timestamps are supported.
   *
   * @param [min=0] The inclusive lower date/time bound.
   * @param [max=Date.now()] The inclusive upper date/time bound.
   * @returns A new valid `Date` within the inclusive timestamp interval.
   * @throws `TypeError` For invalid dates or invalid source types/results; errors from date
   * conversion propagate.
   * @throws `RangeError` For invalid draws or repeated rejected integer candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randdatemin-max-random
   */
  randDate(min: DateInput, max: DateInput): Date;
  /**
   * Generates a random string from characters or tokens, with length measured in Unicode
   * code points.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * The default is eight ASCII letters or digits. A string alphabet supplies individual code
   * points; an array supplies equally weighted string tokens, excluding empty tokens. The
   * final token is truncated at a code-point boundary. Length does not count UTF-16 code
   * units or grapheme clusters, such as a joined emoji.
   *
   * Zero length bypasses alphabet validation. A `null` or empty alphabet returns `""`; a
   * single usable token needs no random draw. Duplicates retain their weight. This function
   * is not suitable for security tokens.
   *
   * @param [length=8] A numerically coercible integer from `0` to `1,000,000`.
   * @param [chars=DEFAULT_STRING_CHARS] The alphabet or string tokens.
   * @returns The generated string, or `""` for zero length or no usable alphabet.
   * @throws `TypeError` For invalid numeric conversion, unsupported alphabets, non-string
   * tokens, malformed Unicode or invalid source types/results.
   * @throws `RangeError` For non-finite, negative, fractional or excessive lengths, invalid
   * draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randstrlength-chars-random
   */
  randStr(length?: NumericInput, chars?: Alphabet): string;
  /**
   * Selects a random zero-based position in a collection, optionally using weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. Arrays use indexed positions, including holes, without
   * reading their values; strings use Unicode code points. Records use `Object.keys()`
   * order, so the result is a position, not a property name. A `Map` yields entry pairs. Other
   * supported inputs are materialised into arrays.
   *
   * Array weights must match the item count. Named weights apply only to ordinary records:
   * missing own keys have zero weight and extra own enumerable keys throw. Only positive
   * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
   * Numeric strings are excluded.
   *
   * @param collection An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param ratios Positional weights; `undefined` or `null` means equal weighting.
   * @returns The selected zero-based position, or `-1` when nothing is selectable.
   * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
   * non-record, or invalid source types/results.
   * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
   * invalid draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randindexcollection-ratios-random
   */
  randIndex<C extends object>(collection: C, ratios: readonly Weight[] | null | undefined): number;
  /**
   * Selects a random zero-based position in a collection, optionally using weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. Arrays use indexed positions, including holes, without
   * reading their values; strings use Unicode code points. Records use `Object.keys()`
   * order, so the result is a position, not a property name. A `Map` yields entry pairs. Other
   * supported inputs are materialised into arrays.
   *
   * Array weights must match the item count. Named weights apply only to ordinary records:
   * missing own keys have zero weight and extra own enumerable keys throw. Only positive
   * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
   * Numeric strings are excluded.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
   * @returns The selected zero-based position, or `-1` when nothing is selectable.
   * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
   * non-record, or invalid source types/results.
   * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
   * invalid draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randindexcollection-ratios-random
   */
  randIndex<C extends object>(collection: C, ratios?: WeightsFor<NoInferCollection<C>>): number;
  /**
   * Selects a random zero-based position in a collection, optionally using weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. Arrays use indexed positions, including holes, without
   * reading their values; strings use Unicode code points. Records use `Object.keys()`
   * order, so the result is a position, not a property name. A `Map` yields entry pairs. Other
   * supported inputs are materialised into arrays.
   *
   * Array weights must match the item count. Named weights apply only to ordinary records:
   * missing own keys have zero weight and extra own enumerable keys throw. Only positive
   * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
   * Numeric strings are excluded.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
   * @returns The selected zero-based position, or `-1` when nothing is selectable.
   * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
   * non-record, or invalid source types/results.
   * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
   * invalid draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randindexcollection-ratios-random
   */
  randIndex<C = undefined>(collection?: C, ratios?: WeightsFor<NoInferCollection<C>>): number;
  /**
   * Selects a random item from a collection, optionally using weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. Ordinary arrays are not copied and only the selected
   * value is read; other supported collections are materialised into arrays. Strings yield
   * Unicode code points. By default, a `Map` yields `[key, value]` pairs, and a `Set` yields its values. Returned
   * objects retain their identity. The call does not write to the collection or weights.
   *
   * Array weights must match the item count. Named weights apply only to ordinary records:
   * missing own keys have zero weight and extra own enumerable keys throw. Only positive
   * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
   * Numeric strings are excluded.
   *
   * @param collection An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param ratios Positional weights; `undefined` or `null` means equal weighting.
   * @returns The selected item, or `undefined` when nothing is selectable, the selected indexed position has no value or the selected value is `undefined`.
   * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
   * non-record, or invalid source types/results.
   * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
   * invalid draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randpickcollection-ratios-random
   */
  randPick<C extends object>(
    collection: C,
    ratios: readonly Weight[] | null | undefined
  ): CollectionItem<NoInferCollection<C>> | undefined;
  /**
   * Selects a random item from a collection, optionally using weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. Ordinary arrays are not copied and only the selected
   * value is read; other supported collections are materialised into arrays. Strings yield
   * Unicode code points. By default, a `Map` yields `[key, value]` pairs, and a `Set` yields its values. Returned
   * objects retain their identity. The call does not write to the collection or weights.
   *
   * Array weights must match the item count. Named weights apply only to ordinary records:
   * missing own keys have zero weight and extra own enumerable keys throw. Only positive
   * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
   * Numeric strings are excluded.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
   * @returns The selected item, or `undefined` when nothing is selectable, the selected indexed position has no value or the selected value is `undefined`.
   * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
   * non-record, or invalid source types/results.
   * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
   * invalid draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randpickcollection-ratios-random
   */
  randPick<C extends object>(
    collection: C,
    ratios?: WeightsFor<NoInferCollection<C>>
  ): CollectionItem<NoInferCollection<C>> | undefined;
  /**
   * Selects a random item from a collection, optionally using weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. Ordinary arrays are not copied and only the selected
   * value is read; other supported collections are materialised into arrays. Strings yield
   * Unicode code points. By default, a `Map` yields `[key, value]` pairs, and a `Set` yields its values. Returned
   * objects retain their identity. The call does not write to the collection or weights.
   *
   * Array weights must match the item count. Named weights apply only to ordinary records:
   * missing own keys have zero weight and extra own enumerable keys throw. Only positive
   * numbers and genuine boxed numbers are eligible; positive infinities take precedence.
   * Numeric strings are excluded.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
   * @returns The selected item, or `undefined` when nothing is selectable, the selected indexed position has no value or the selected value is `undefined`.
   * @throws `TypeError` For malformed Unicode, invalid weight containers, named weights on a
   * non-record, or invalid source types/results.
   * @throws `RangeError` For invalid array-like lengths, misaligned or extra weights,
   * invalid draws or repeated rejected draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randpickcollection-ratios-random
   */
  randPick<C = undefined>(
    collection?: C,
    ratios?: WeightsFor<NoInferCollection<C>>
  ): CollectionItem<NoInferCollection<C>> | undefined;
  /**
   * Creates a reusable function that selects random items from a shallow snapshot of a
   * collection and its weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Construction consumes finite iterables, snapshots item references and weights, and
   * captures the source without drawing. Later changes to the containers do not affect the
   * picker; mutations to stored objects remain visible. Calling the returned function
   * selects an item using the same collection and weighting rules as `randPick()`.
   *
   * Setup takes O(n) time and storage. Unweighted draws take expected O(1) time and weighted
   * draws O(log n), without rebuilding the item and weight arrays. Source types are checked
   * at construction; source results are checked only when a draw is needed.
   *
   * @param collection An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param ratios Positional weights; `undefined` or `null` means equal weighting.
   * @returns A zero-argument picker. Calling it returns a selected item, or `undefined` when
   * nothing is selectable or an indexed position has no value.
   * @throws `TypeError` At construction for invalid source types, malformed Unicode or
   * invalid weights; later draws reject non-number source results.
   * @throws `RangeError` At construction for invalid array-like lengths, misaligned or extra
   * weights; later draws can reject invalid source values or repeated rejected candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#createpickercollection-ratios-random
   */
  createPicker<C extends object>(
    collection: C,
    ratios: readonly Weight[] | null | undefined
  ): () => CollectionItem<NoInferCollection<C>> | undefined;
  /**
   * Creates a reusable function that selects random items from a shallow snapshot of a
   * collection and its weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Construction consumes finite iterables, snapshots item references and weights, and
   * captures the source without drawing. Later changes to the containers do not affect the
   * picker; mutations to stored objects remain visible. Calling the returned function
   * selects an item using the same collection and weighting rules as `randPick()`.
   *
   * Setup takes O(n) time and storage. Unweighted draws take expected O(1) time and weighted
   * draws O(log n), without rebuilding the item and weight arrays. Source types are checked
   * at construction; source results are checked only when a draw is needed.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
   * @returns A zero-argument picker. Calling it returns a selected item, or `undefined` when
   * nothing is selectable or an indexed position has no value.
   * @throws `TypeError` At construction for invalid source types, malformed Unicode or
   * invalid weights; later draws reject non-number source results.
   * @throws `RangeError` At construction for invalid array-like lengths, misaligned or extra
   * weights; later draws can reject invalid source values or repeated rejected candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#createpickercollection-ratios-random
   */
  createPicker<C extends object>(
    collection: C,
    ratios?: WeightsFor<NoInferCollection<C>>
  ): () => CollectionItem<NoInferCollection<C>> | undefined;
  /**
   * Creates a reusable function that selects random items from a shallow snapshot of a
   * collection and its weights.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Construction consumes finite iterables, snapshots item references and weights, and
   * captures the source without drawing. Later changes to the containers do not affect the
   * picker; mutations to stored objects remain visible. Calling the returned function
   * selects an item using the same collection and weighting rules as `randPick()`.
   *
   * Setup takes O(n) time and storage. Unweighted draws take expected O(1) time and weighted
   * draws O(log n), without rebuilding the item and weight arrays. Source types are checked
   * at construction; source results are checked only when a draw is needed.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param [ratios] Positional or named weights; omitted or `null` means equal weighting.
   * @returns A zero-argument picker. Calling it returns a selected item, or `undefined` when
   * nothing is selectable or an indexed position has no value.
   * @throws `TypeError` At construction for invalid source types, malformed Unicode or
   * invalid weights; later draws reject non-number source results.
   * @throws `RangeError` At construction for invalid array-like lengths, misaligned or extra
   * weights; later draws can reject invalid source values or repeated rejected candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#createpickercollection-ratios-random
   */
  createPicker<C = undefined>(
    collection?: C,
    ratios?: WeightsFor<NoInferCollection<C>>
  ): () => CollectionItem<NoInferCollection<C>> | undefined;
  /**
   * Creates a new array containing a collection's entries in random order.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. The call does not write to the input collection, and item
   * objects retain their identities. Each input position appears once, including duplicates;
   * indexed reads include inherited values; missing positions become `undefined` entries. Strings use Unicode code points and a `Map` yields
   * entry pairs. Unsupported inputs produce `[]`.
   *
   * Fisher–Yates shuffling takes expected O(n) time and O(n) output storage. Use
   * `randShuffleInPlace()` only when changing a writable array is intended.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @returns A new dense array of shuffled entries, including for empty and singleton
   * inputs.
   * @throws `TypeError` For malformed collection access, malformed Unicode or invalid source
   * types/results.
   * @throws `RangeError` For invalid array-like lengths, invalid draws or repeated rejected
   * candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshufflecollection-random
   */
  randShuffle<C extends object>(collection: C): CollectionItem<NoInferCollection<C>>[];
  /**
   * Creates a new array containing a collection's entries in random order.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * Finite iterables are consumed. The call does not write to the input collection, and item
   * objects retain their identities. Each input position appears once, including duplicates;
   * indexed reads include inherited values; missing positions become `undefined` entries. Strings use Unicode code points and a `Map` yields
   * entry pairs. Unsupported inputs produce `[]`.
   *
   * Fisher–Yates shuffling takes expected O(n) time and O(n) output storage. Use
   * `randShuffleInPlace()` only when changing a writable array is intended.
   *
   * @param [collection] An array, string, finite iterable, array-like object or ordinary
   * record.
   * @returns A new dense array of shuffled entries, including for empty and singleton
   * inputs.
   * @throws `TypeError` For malformed collection access, malformed Unicode or invalid source
   * types/results.
   * @throws `RangeError` For invalid array-like lengths, invalid draws or repeated rejected
   * candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshufflecollection-random
   */
  randShuffle<C = undefined>(collection?: C): CollectionItem<NoInferCollection<C>>[];
  /**
   * Shuffles a writable array in place and returns the same array.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * A source, getter, proxy or write failure may leave the array partly shuffled; changes
   * are not rolled back. Use `randShuffle()` for a new array instead. Typed arrays and
   * frozen arrays are not accepted.
   *
   * Fisher–Yates shuffling takes expected O(n) time and O(1) extra storage. The array
   * iterator is not used. Indexed reads include inherited values; missing positions act as `undefined`; swaps may materialise holes.
   *
   * @param items A writable, non-frozen array.
   * @returns The supplied array reference after shuffling.
   * @throws `TypeError` For non-arrays, frozen arrays, failed writes or invalid source
   * types/results.
   * @throws `RangeError` For invalid draws or repeated rejected candidates.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randshuffleinplaceitems-random
   */
  randShuffleInPlace<T>(items: T[]): (T | undefined)[];
  /**
   * Selects entries from `count` distinct collection positions without replacement.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * The entries are returned in random order. Equal values at different positions can both
   * appear. The call does not write to the input; object identities are preserved and sparse
   * slots produce `undefined` entries. For a positive count, finite iterables are consumed
   * and the collection is materialised.
   *
   * `count` must be a non-negative safe integer no greater than the item count; it is not
   * coerced. Zero returns `[]` without inspecting the collection or source. Expected time is
   * O(n + count), with O(n) working storage plus O(count) output storage; a small sample
   * still requires the initial snapshot.
   *
   * @param collection An array, string, finite iterable, array-like object or ordinary
   * record.
   * @param count The required number of positions, from zero to the item count.
   * @returns A new dense array of exactly `count` selected entries.
   * @throws `TypeError` For a non-number count, malformed collection access/Unicode or
   * invalid source types/results.
   * @throws `RangeError` For a non-finite, fractional, negative or excessive count, invalid
   * array-like lengths, invalid draws or repeated rejections.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randsamplecollection-count-random
   */
  randSample<C>(collection: C, count: number): CollectionItem<NoInferCollection<C>>[];
  /**
   * Generates a random boolean with the supplied probability of `true`.
   *
   * Uses the source captured by `createRandom()`; there is no per-call source argument.
   *
   * For a uniform source, `0.2` gives a 20% chance of `true`. `probability` must be a finite
   * primitive number from `0` to `1`; it is not coerced. At `0` or `1`, the result is
   * deterministic and the source is neither inspected nor called. Other probabilities
   * compare one draw with the threshold.
   *
   * @param probability The required probability in `[0, 1]`.
   * @returns `true` for probability `1` or a draw below `probability`; otherwise `false`.
   * @throws `TypeError` For a non-number probability or invalid source types/results.
   * @throws `RangeError` For a probability outside `[0, 1]`, `NaN`, infinities or invalid
   * source draws.
   * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#randchanceprobability-random
   */
  randChance(probability: number): boolean;
}
/**
 * Creates an object whose sampling methods share a captured random source.
 *
 * Creation captures the supplied callback, or the current `Math.random`, without drawing
 * or changing global settings. Methods retain their usual overloads, omit the final source
 * argument and can be detached. `createPicker()` captures the same source; concise aliases
 * reference the corresponding bound methods.
 *
 * No seeded generator is created. Supplying the same stateful callback to two objects
 * shares its state; separate streams need separate callbacks. Exact sequences and draw
 * counts are not guaranteed across upgrades.
 *
 * @param [random=Math.random] A source returning a primitive finite
 * number in `[0, 1)`.
 * @returns An object containing sampling methods, their aliases and `createPicker()`, all
 * using the captured source.
 * @throws `TypeError` At construction if the source is not a function. Source results and
 * other arguments are validated when the sampling methods need them.
 * @see https://github.com/fishgoldworks/go-random/blob/HEAD/docs/API.md#createrandomrandom
 */
export function createRandom(random?: RandomSource): Random;
