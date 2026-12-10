# DataGrid calls no onSelectionChange when it mounts

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (`onSelectionChange`, `selection`), `backend-components/DataGrid` and `CRUD` (`gridProps`)

## What changed

- `onSelectionChange` is no longer called when the grid mounts. It used to be called with
  `(false, [])` on every mount, twice under StrictMode, also when the `selection` prop
  passed a selection, which the grid then showed. A parent that stores what the grid
  reports (`onSelectionChange={(invert, ids) => setSelection([invert, ids])}`) replaced
  its own selection with none.
- The grid starts with the `selection` prop: its first render shows those rows
  selected. It used to render once with no row selected and apply the prop after that.
- Every change after the mount is reported as before: a row click, a row checkbox,
  select all, a delete clearing the selection, a reload or "Reset all" clearing it
  without the `selection` prop.
- `BackendDataGridMultiSelect` works as before: it ignored the grid's first report, which
  was the one of the mount.

## Why

`onSelectionChange` reports a change. Mounting changes no selection: the grid starts with
the selection the parent passes, or with none.

## Migration

Required for any app that ignores the first `onSelectionChange` call after the grid
mounts, to skip the empty selection the mount reported: remove that, or it now ignores
the user's first change instead.

```tsx
// before
const firstReport = useRef(true);
const handleSelectionChange = useCallback((invert: boolean, ids: string[]) => {
	if (firstReport.current) {
		firstReport.current = false;
		return;
	}
	setSelected(ids);
}, []);

// after
const handleSelectionChange = useCallback(
	(invert: boolean, ids: string[]) => setSelected(ids),
	[],
);
```

Required for any app that keeps the reported selection in its own state without passing
it back through `selection`, where the grid can mount again while that state stays: a
new `key`, a CRUD with `disableBackgroundGrid` (the grid unmounts while a record is open),
or a persistence provider whose storage keys change. The mount used to empty that state
through `(false, [])`; now the grid starts again with no row selected while the state
still holds the old ids, so a button that acts on them stays enabled. Pass the state back
as `selection`, so that the grid starts with it:

```tsx
const [selection, setSelection] = useState<[boolean, string[]]>([false, []]);
const handleSelectionChange = useCallback(
	(invert: boolean, ids: string[]) => setSelection([invert, ids]),
	[],
);

<DataGrid
	{...gridProps}
	selection={selection}
	onSelectionChange={handleSelectionChange}
/>;
```

or clear the state yourself where the grid mounts again.

Nothing to do for an app that passes `selection` and stores what `onSelectionChange`
reports, nor for one whose state starts empty together with the grid.
