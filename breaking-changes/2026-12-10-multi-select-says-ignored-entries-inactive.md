# MultiSelect tells screen readers that an entry flagged `ignore` is inactive

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/Selector`: MultiSelectEntry, and so the selected entries of
  `MultiSelect` and of what is built on it: `BackendMultiSelect`, `CrudMultiSelect`, the
  model's multi select renderers and the DataGrid's multi select filters

## What changed

- A selected entry whose data has `ignore: true` has the text ", inactive" after its label, in
  a visually hidden element. Screen readers read it with the label: the entry's text is
  "Cherry, inactive", and a clickable entry's row (`data.onClick`) is named by it.
- Nothing changes on screen: the entry is struck through as before.
- Texts: `standalone.selector.ignored` ("inactive", the word without the comma) is new in
  every locale.
- Theme: the new slot `CcMultiSelectEntry.ignoredText` (class key `ignoredText` of
  `MultiSelectEntryClassKey`) is the hidden text.
- A `selectedEntryRenderer`, the options and the other selectors (`SingleSelect`,
  `MultiSelectWithoutGroup`, `MultiSelectWithTags`) show an ignored entry as before.

## Why

The strike-through was the only sign of the flag, and screen readers don't announce it, so an
inactive entry read like any other.

## Migration

- Nothing required for an app that sets `ignore` on entries that are inactive.
- Required for any app whose tests find a selected entry flagged `ignore` by its whole text or
  by the name of its row: expect ", inactive" after the label, e.g.
  `getByRole("button", { name: /^Cherry\s?, inactive$/ })` (browsers put a space before the
  comma in the name, as the hidden text is a box of its own). A lookup of the label's own text
  (`getByText("Cherry")`) still finds it.
- Required for any app that sets `ignore` for a state that "inactive" does not describe: take
  the text out through the theme, which also takes it out of the row's name, and say the state
  in the entry's label instead.

```tsx
const theme = createTheme({
	components: {
		CcMultiSelectEntry: {
			styleOverrides: { ignoredText: { display: "none" } },
		},
	},
});
```
