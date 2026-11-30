# A Matrix aggregate row shows no badge for false, true or an empty string

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Matrix` (the badges of `MatrixGrid`'s `extraRows`)

## What changed

An entry of `MatrixExtraRow.badges` that is `false`, `true` or `""` renders no badge, the
same as a missing or `null` entry. It used to render an empty warning-colored pill. `0`
still renders as a badge.

Such a cell now looks and reads like a cell without an entry:

- With `onCellClick`, it shows the "add" hint ("+") on hover, and always on a touch
  device, where the empty pill was.
- A cell whose row and column have no name is named "Add" in the current language. It used
  to be a button without a name.

## Why

`count > 0 && count`, the usual way to show a value only where there is one, gives `false`
for the other columns, and React renders nothing for `false`, `true` or `""`. The grid drew
an empty pill for each of them, and on a clickable row the pill hid the "add" hint.

## Migration

**Required for apps that pass `true` or `""` to draw an empty pill as a marker:** the pill
is gone. Pass visible content instead, such as a count or a symbol:

```tsx
badges: { [day]: "•" },
```

Nothing to do otherwise. Apps that fill `badges` with `count > 0 && count`, or with `""`
for columns without a value, show blank cells there now (with the "+" on hover of a
clickable row): expect that in screenshots.
