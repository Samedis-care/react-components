# A CRUD select's field lists the entries of its selection

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`CrudMultiSelect`, `CrudMultiSelectWithGroups`,
  `BackendMultiSelect`, `BackendMultipleSelect`, `BackendMultiSelectWithTags`),
  `backend-components/Form/CrudControls` (`FormCrudMultiSelect`)

## What changed

The field of `CrudMultiSelect` and `CrudMultiSelectWithGroups` lists the entries the
selection holds (in a `CrudMultiSelect`, those of `useCrudSelectContext().selected`), as
`deserialize` made them, and a change in the field hands those entries back. It used to make
entries of its own: it deserialized each listed or created row a second time, through
`modelToSelectorData`, and kept the result for as long as it was mounted. So:

- An entry an end adornment changes through the context's `handleSelect` is shown with its
  new data once the update is written. Before, the field kept showing the old data, and the
  next pick or removal in the field wrote that old data back as an update.
- `deserialize` runs once per row: for each row the load lists and for each row a create
  returns, no longer a second time for the field. With an asynchronous `deserialize`, the
  entries no longer read "Loading…" after the load and after each create.
- An entry whose `value` is not the row's `id` is listed as it is. The field no longer looks
  its `value` up in the search model, which does not have it.
- An entry that a `selectedEntryRenderer` changes through `setData` shows its new data once
  the update is written, as a pick is listed and a removed entry leaves the list once their
  writes have settled. With a LazyConnector, which only queues the update, that is at once;
  with another connector, when the backend has answered. Before, the field showed the new
  data at once, and kept showing it when the backend refused the update.
- The props that resolve selected ids (`onLoadError`, and `refreshToken` and `modelFetch` as
  far as the selected entries are concerned) no longer concern the selection of a CRUD
  select, whose entries are never looked up. `refreshToken` still loads the search options
  again, and `modelFetch` still serves the LRU entries.

`BackendMultiSelect`, `BackendMultipleSelect` and `BackendMultiSelectWithTags` have a new
optional prop `selectedEntries`: entries of selected ids that the parent holds itself. An id
of `selected` with an entry there is listed with that entry, as it is, and is neither looked
up nor converted. The CRUD selects pass their selection through it.

## Why

The field and the selection held two copies of each entry, and only a change made in the
field updated the field's copy. An entry changed through the context's `handleSelect` (the
way an end adornment changes the selection) was saved, but the field showed the old data and
handed it back with its next change, so the update was reverted on the server without a word.

## Migration

Required for an app whose `selectedEntryRenderer` lets the user edit an entry of a
`CrudMultiSelect` or `CrudMultiSelectWithGroups` with a connector that writes at once (not
a LazyConnector, as `FormCrudMultiSelect` uses): `setData` no longer shows the new data until
the update is written, so an input bound to the entry's data jumps back while the request
runs. Keep the input's text in the renderer's own state and call `setData` when the edit is
done:

```tsx
const NoteEntry = (props: MultiSelectEntryProps<JoinData>) => {
	const { data, setData } = props;
	const [note, setNote] = useState(data.note ?? "");
	useEffect(() => setNote(data.note ?? ""), [data.note]);
	return (
		<TextField
			value={note}
			onChange={(evt) => setNote(evt.target.value)}
			onBlur={() => setData({ ...data, note })}
		/>
	);
};
```

Nothing else to do. An end adornment that changes entries through `handleSelect` now sees
its change in the field. A test that waits for a CRUD select's entries to read "Loading…"
after the load or a create no longer sees it.
