# A backend selector's onLoadError drops an id only for `null`

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`BackendSingleSelect`, `BackendMultiSelect`,
  `BackendMultipleSelect`, and what is built on them and passes `onLoadError` on:
  `FormBackendSingleSelect`, `FormBackendMultiSelect`, `CrudMultiSelect`, the model
  renderers `RendererBackendSingleSelect` and `RendererBackendMultiSelect`)

## What changed

`onLoadError` decides what a backend selector shows for a selected id whose record fails
to load. Its return value now means:

- `null`: the id is dropped (`onSelect` reports the selection without it).
- A non-empty string: the entry's label.
- `undefined` (no return) or `""`: the default label, "Unknown entry" for a record the
  backend did not return, else "Error while fetching data". The id stays selected.

Before, any falsy value dropped the id. The handler's type is now
`(error: Error, id: string) => string | null | undefined`: it also gets the id whose record
failed to load, so a multi select's handler knows which entry failed.

## Why

A drop removes the reference from the value (a form saves it without the id), so it must
be asked for explicitly. With a falsy check, a label that came back empty, such as a
translation that is missing, removed the id as if the handler had asked for it.

## Migration

**Required for any app whose `onLoadError` returns `""` or `undefined` to drop an id**:
return `null`. Without it, the id stays selected with the default label and is no longer
removed from the value.

```ts
const onLoadError = (error: Error, id: string) => {
	if (isRecordNotFoundError(error)) return null; // drop it
	return undefined; // the default label
};
```

A handler that returns a label for every error, or `null` where it drops, needs no change.
