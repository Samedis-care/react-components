# A key of initialRecord set to undefined keeps the model's default

- **Date:** 2026-12-04
- **Kind:** behavior
- **Scope:** `Form` (`initialRecord`)

## What changed

A create form (`id={null}`) skips the keys of `initialRecord` that are set to `undefined`, at
the top level and in nested objects (a field in dot notation, `address.city`). Such a field
starts at the model's default and is no change: the form does not open dirty for it. Before,
`undefined` replaced the model's default, and since the form counts the fields
`initialRecord` sets as changes, the untouched form opened dirty (Save enabled, the leave
guard asked, `FormAutoSave` saved it).

```tsx
<Form
	model={ItemModel}
	id={null}
	initialRecord={{ tenant_id: tenantId ?? undefined }}
>
	{ItemFormPage}
</Form>
// no tenant id: tenant_id starts at the model's default, and the form opens clean
```

Keys set to another value, `null` included, pre-fill their fields as before.

## Why

`initialRecord` is a model data record, and as in JSON, a key set to `undefined` is no value:
`field: value ?? undefined` means "pre-fill the field when there is a value". The model's
default is what a new record starts with when nothing is pre-filled.

## Migration

Nothing to do for an app that leaves a key out, or sets it to `undefined`, to not pre-fill a
field.

Required for any app that sets an `initialRecord` key to `undefined` to empty a field whose
model default is something else: the field now starts at that default. Set the field's empty
value instead (`null`, `""`, `[]`, as its type holds it).
