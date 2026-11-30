# HowToBox's labels is required and takes no undefined or null

- **Date:** 2026-11-30
- **Kind:** type
- **Scope:** `standalone/HowToBox` (`HowToBox`, `HowToBoxProps`)

## What changed

`labels` is typed `readonly React.ReactNode[] | NonNullable<React.ReactNode>` instead of
`string[] | React.ReactNode[] | string | React.ReactNode | undefined`. A `HowToBox` without
`labels` no longer compiles (TS2741, "Property 'labels' is missing"), nor does one whose
`labels` is `undefined`, `null` or a value that may be either (TS2322, "Type 'undefined' is
not assignable to type 'NonNullable<ReactNode> | readonly ReactNode[]'").

Arrays, also readonly ones (`as const`), strings, numbers, booleans and elements compile as
before. The entries of an array may still be `undefined` or `null`; they are skipped, as
before. The theme's `CcHowToBox.defaultProps` and the `props` of its `variants` keep `labels`
optional.

Nothing changes at runtime or visually.

## Why

A HowToBox without entries has nothing to show and renders nothing. The type said that
`labels` may be `undefined`, so a box could be placed with a value that may be missing instead
of being left out where there are no entries.

## Migration

**Required for any app that passes `labels` a value that may be `undefined` or `null`**, such
as an optional how-to prop: the app no longer compiles until it renders the box only when the
value is there.

```tsx
// before
<div>
	<HowToBox labels={howTo} />
</div>

// after
<div>
	{howTo && <HowToBox labels={howTo} />}
</div>
```

An app that already renders the box conditionally, or passes an array, a string or an element,
has nothing to change.
