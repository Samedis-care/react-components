# CrudFileUpload and CrudMultiImage throw when their connector changes

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `backend-components/FileUpload` (`CrudFileUpload`, `CrudMultiImage`)

## What changed

Both controls list and write the first connector they get (after `null`, if any) for as long
as they are mounted. Until now a render that passed another connector was ignored: the
control kept listing and writing the first one. Now that render throws, with an error that
names the control and the way out:

> [Components-Care] CrudFileUpload: its connector changed. A CrudFileUpload lists and writes
> one connector for as long as it is mounted: to show another collection, remount it with a
> key per collection (e.g. key={recordId}); otherwise pass the same connector on every
> render (e.g. from useMemo).

Still fine: `null` until the first connector arrives, `null` after it (the control keeps the
first), and the same instance on every render. `FormCrudFileUpload` and `FormCrudMultiImage`
are not affected: their connector comes from the Form and stays the same while it shows a
record.

## Why

Whether a new connector instance is the same collection built again or another record's
collection, only the app knows. Ignoring it, the control went on showing and writing the
first record's files after the app had moved on to another record, without any sign of it.
The error makes the app say which one it means: the same connector on every render, or a
new mount per collection.

## Migration

**Required for any app that creates the connector of a CrudFileUpload or CrudMultiImage
while it renders** (e.g. `getConnector(endpoint)` in the component body, outside a
`useMemo`): memoize it on what identifies the collection, such as the endpoint string.
Without this the control throws on its next render, which can be any render of the
component that builds the connector, also one caused by its own state (e.g. a load that
resolves). Key the memo on values: a `getEndpoint`, `extraParams` or `configureConnector`
written inline is new on every render.

**Required for any app that hands a mounted control another record's connector:** give the
control a `key` per record, so that it mounts again for the new connector. Without it the
control throws when the record changes.

```tsx
const endpoint = recordId ? `v1/records/${recordId}/uploads` : null;
const connector = useMemo(
	() => (endpoint ? new MyConnector(endpoint) : null),
	[endpoint],
);
return (
	<CrudFileUpload key={endpoint ?? ""} connector={connector} {...otherProps} />
);
```

Nothing to do for `FormCrudFileUpload` and `FormCrudMultiImage`.
