# FullFormDialog's setOpenInNewLink stores the link it is given

- **Date:** 2026-12-04
- **Kind:** type, behavior
- **Scope:** `backend-components/Form/FormDialog` (`FormDialogDispatch.setOpenInNewLink`)

## What changed

`FormDialogDispatch.setOpenInNewLink` is typed `(link: (() => void) | null) => void` and
stores the function it is given as the link of the "Open in new tab" button, which calls it,
without arguments, when it is activated. `null` removes the link again, as before.

Before, it was a React state setter (`Dispatch<SetStateAction<…>>`): it took a function as
an updater. `setOpenInNewLink(openRecord)` called `openRecord` at once, opening the record,
and stored its return value, so no button showed. Only `setOpenInNewLink(() => openRecord)`
set the link.

## Why

The function to call is the value being set, so the setter takes it as it is, like the
dialog's `openInNewLink` prop.

## Migration

Required for any app that sets the link through an updater, `setOpenInNewLink(() => link)`
or `setOpenInNewLink(() => () => { … })`: pass the link itself. Without the change, the
button shows but does nothing: it calls the updater, which only returns the link. TypeScript
does not report the old form, because a function that returns a function is also a
`() => void`, so search the code for `setOpenInNewLink(() =>`.

```ts
useEffect(() => {
	if (!dispatch || !url) return;
	// was: dispatch.setOpenInNewLink(() => () => window.open(url, "_blank"));
	dispatch.setOpenInNewLink(() => window.open(url, "_blank"));
	return () => dispatch.setOpenInNewLink(null);
}, [dispatch, url]);
```

A test double of `FormDialogDispatch` (`setOpenInNewLink: vi.fn()`) still fits the type.
