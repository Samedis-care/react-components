# validatePresence counts 0 as a value

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `validatePresence`, `validatePresenceCustomName`, `validatePresenceOptional`

## What changed

`validatePresence` accepts `0`: a required number field that holds zero is valid. Before, every
falsy value was missing, so a required "Quantity" refused 0 with "The Quantity field is
required". `validatePresenceCustomName` accepts `0` too, and `validatePresenceOptional` gives
no "missing" hint for it.

Both validators now refuse the same values: `null`, `undefined`, `""`, `false`, `NaN`, an empty
array and an invalid date. `validatePresenceCustomName` didn't refuse an empty array before.

| Value                                  | Before   | Now      |
| -------------------------------------- | -------- | -------- |
| `0`, `-0`                              | refused  | accepted |
| `[]` in `validatePresenceCustomName`   | accepted | refused  |

`false` is still refused: a required checkbox or switch must be ticked.

## Why

Zero is a number like any other: a count, a price or a start value may be zero, and a
browser's required number input accepts it too. A boolean field starts as `false`, so it is
never empty: refusing `false` is what makes a required checkbox mean "must be ticked", as a
native required checkbox must be checked. A yes/no field where "no" is an answer always holds a
value and needs no presence check.

## Migration

Nothing to do for a number field where zero is a valid value.

Required for any app whose number field relies on `validatePresence` to refuse 0, such as a
count that must be at least 1, or a validator that hands every falsy value (`!value`) to
`validatePresence` before its own range checks: zero now passes, and skips those checks. Hand
only `null` and `undefined` to `validatePresence`, and check the range yourself:

```ts
validate: (value: number | null, values, field) =>
	value == null
		? validatePresence(value, values, field)
		: value < 1
			? t("quantity.min", { MIN: 1 })
			: null,
```

Required for any app that gives `validatePresenceCustomName` an array that may be empty: an
empty array is now refused. Use a validator of its own for such a field.
