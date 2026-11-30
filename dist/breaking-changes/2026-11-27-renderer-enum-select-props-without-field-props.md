# The enum select renderer's params leave out the props it sets from the field

- **Date:** 2026-11-27
- **Kind:** type
- **Scope:** `backend-integration/Model/Types/Renderers/RendererEnumSelect` (`RendererEnumSelectProps`, `ModelDataTypeEnumSelectRenderer`)

## What changed

`RendererEnumSelectProps`, the params of `ModelDataTypeEnumSelectRenderer`, no longer has
`label`, `required`, `dirty`, `error`, `warning` and `autocompleteId`. Params that pass one of
them no longer compile: TypeScript reports the property as unknown.

Nothing changes at runtime: the renderer always set these from the field, over the ones given.

## Why

The renderer takes them from the field: the label from the field's `getLabel`, `required` from
its visibility, `dirty`, `error` and `warning` from the form's state of the field, and
`autocompleteId` from the field's id. A value given in the params never showed, so the params
no longer offer them.

## Migration

**Required for any app that passes one of these props in the params** of a
`ModelDataTypeEnumSelectRenderer` (or in an object typed `RendererEnumSelectProps`): remove it,
it never had an effect. To change what the field shows, change the field: its `getLabel`, its
visibility (`required`) or its validation (`error`, `warning`).

```ts
// before
new ModelDataTypeEnumSelectRenderer(values, "", {
	label: "Status",
	placeholder: "Pick one",
});
// after
new ModelDataTypeEnumSelectRenderer(values, "", { placeholder: "Pick one" });
```
