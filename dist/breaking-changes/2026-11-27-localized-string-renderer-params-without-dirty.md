# The localized string renderer's params leave out dirty

- **Date:** 2026-11-27
- **Kind:** type
- **Scope:** `backend-integration/Model/Types/Renderers/RendererLocalizedString` (`ModelDataTypeLocalizedStringRendererParams`, `ModelDataTypeLocalizedStringRenderer`)

## What changed

`ModelDataTypeLocalizedStringRendererParams`, the params of
`ModelDataTypeLocalizedStringRenderer`, no longer has `dirty`. Params that pass it no longer
compile: TypeScript reports the property as unknown.

Nothing changes at runtime: the renderer always set `dirty` from the field, over the one given.

## Why

The renderer takes `dirty` from the form's state of the field, like `name`, `values`, `label`,
`disabled`, `required`, `onChange`, `onBlur`, `error`, `warning` and `autoFocus`, which the
params already left out. A value given in the params never showed, so the params no longer
offer it.

## Migration

**Required for any app that passes `dirty` in the params** of a
`ModelDataTypeLocalizedStringRenderer` (or in an object typed
`ModelDataTypeLocalizedStringRendererParams`): remove it, it never had an effect. Whether a
field is marked dirty is decided by the form (`showDirtyState`) or a `DirtyStateProvider`
around it.

```ts
// before
new ModelDataTypeLocalizedStringRenderer({
	enabledLanguages: ["en", "de"],
	dirty: true,
});
// after
new ModelDataTypeLocalizedStringRenderer({ enabledLanguages: ["en", "de"] });
```
