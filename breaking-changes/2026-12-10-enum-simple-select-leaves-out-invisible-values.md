# The MUI enum select leaves invisible values out of its menu

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `ModelDataTypeEnumSelectRendererMUI` (`backend-integration`), while the field is editable

## What changed

An enum value with `invisible: true` is no longer a menu item of
`ModelDataTypeEnumSelectRendererMUI` while the field holds another value. While it is the
field's value, the select still shows it, and its menu item is disabled: the user can switch
to another value but not back to it. Before, the menu offered an invisible value like any
other.

The select's read-only view and the grid's filter are unchanged.

## Why

`invisible` marks a value that is no longer picked but that records may still hold. The other
enum renderers with a menu, `ModelDataTypeEnumSelectRenderer` and
`ModelDataTypeEnumMultiSelectRenderer`, already left such a value out unless the field holds
it, and showed it disabled then. The MUI select now does the same.

## Migration

Nothing to do for an enum whose values don't set `invisible`.

Required for any app that passes a value with `invisible: true` to
`ModelDataTypeEnumSelectRendererMUI` and wants users to keep picking it: drop `invisible` from
that value (use `invisibleInGridFilter` if only the grid's filter should leave it out).

```ts
new ModelDataTypeEnumSelectRendererMUI(
	[
		{ value: "active", getLabel: () => t("status.active") },
		// offered in the menu again
		{ value: "archived", getLabel: () => t("status.archived") },
	],
	"active",
);
```
