# MatrixCellTile is generic in its item type

- **Date:** 2026-11-28
- **Kind:** type
- **Scope:** `standalone/Matrix`

## What changed

- `MatrixCellTileProps` takes the type of its entries:
  `MatrixCellTileProps<TItem extends MatrixTileItem = MatrixTileItem>`. `items` is `TItem[]`,
  and `onItemClick` and `renderItem` get a `TItem`. `MatrixCellTileProps` without an argument
  is what it was.
- `MatrixCellTile` is typed as a generic function component and infers `TItem` from `items`.
  It is no longer typed as `React.MemoExoticComponent`; at runtime it is still memoized.

## Why

`onItemClick` and `renderItem` hand back the very objects passed in `items`, but they were
typed as plain `MatrixTileItem`s. An app that extends the item with fields of its own (the
record an entry stands for) could not type its handlers with its own item: a typed handler
failed with TS2322, so it had to cast or look its record up by the entry's key.

## Migration

**Required for** any app that passes an empty array literal, `items={[]}`, together with an
`onItemClick` or `renderItem` whose parameter has no type of its own and is read: `TItem` is
inferred from the empty array as `never`, and TypeScript reports the read
(`Property 'key' does not exist on type 'never'`). Name the type of the parameter, of the
array, or of the component:

```tsx
// before
<MatrixCellTile items={[]} onItemClick={(item) => open(item.key)} />
// after, any of
<MatrixCellTile items={[]} onItemClick={(item: MatrixTileItem) => open(item.key)} />
<MatrixCellTile items={[] as MatrixTileItem[]} onItemClick={(item) => open(item.key)} />
<MatrixCellTile<MatrixTileItem> items={[]} onItemClick={(item) => open(item.key)} />
```

**Required for** any app that uses `MatrixCellTile` as a `React.MemoExoticComponent` (reads
its `type` or `compare`, or assigns it to a variable of that type): treat it as a function
component.

Nothing else to do: call sites that pass an array of items, and code that names
`MatrixCellTileProps`, compile as before.

An app that looks its own record up by the entry's key in `onItemClick` or `renderItem` can
carry the record in the entry instead and get it back typed:

```tsx
interface ShiftItem extends MatrixTileItem {
	shift: Shift;
}

<MatrixCellTile
	items={shifts.map((shift): ShiftItem => ({ ...toTileItem(shift), shift }))}
	onItemClick={(item) => openShift(item.shift)}
	renderItem={(item, node) => <DragHandle shift={item.shift}>{node}</DragHandle>}
/>
```
