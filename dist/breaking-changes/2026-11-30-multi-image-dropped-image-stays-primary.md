# An image dropped on MultiImage's page preview stays primary

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `standalone/FileUpload/MultiImage` (`MultiImage`), `backend-components/FileUpload/CrudMultiImage` (`CrudMultiImage`, `FormCrudMultiImage`)

## What changed

Files dropped on MultiImage's page preview are added, and the first of them is reported as
the primary through `onPrimaryChange`, under its temporary id (`MultiImageNewIdPrefix…`),
right after `onChange`. As before.

- **MultiImage** keeps that id as the primary while `images` do not list it yet. It used to
  treat it as a primary that names no image and report the first image in its place at once,
  so the dropped image ended up primary only for an owner that listed it in the same render.
  The first image is still shown as primary until the image is listed.
- **CrudMultiImage** lists an added image under the id it was created with (with a
  LazyConnector the client-side `fake-id-N`), never under its temporary id. It now reports
  the dropped image again under that id once it is created, or `null` when its upload was
  refused; MultiImage then reports the first image in place of `null`, as for any primary
  that is `null`. The dropped image used to give way to the first listed image, which may be
  one of `additionalImages`.

Unchanged: a primary that is `null` or names no image in `images` is reported as the first
image (`null` without images), on mount too. That repairs a stored reference whose image is
gone.

## Why

A drop on the page preview makes the dropped image primary. An owner that writes a change
before it passes the images back held that primary for a render without the image listed,
and the primary ended as the first image instead: neither the primary from before nor the
dropped image. Behind CrudMultiImage the dropped image never became primary.

## Migration

**Required for any app that renders `MultiImage` itself (not through `CrudMultiImage` or
`FormCrudMultiImage`) and lists an added image under another id than its temporary one**,
e.g. the id the backend created it with: when it replaces that id, it must also replace a
`primary` that is the temporary id, with the new id, or with `null` when it refused the
image. Without it, `primary` keeps the temporary id, which the app may then store, and the
page shows the first image as primary.

```tsx
const handleCreated = (tempId: string, createdId: string | null) => {
	setImages((prev) =>
		createdId === null
			? prev.filter((img) => img.id !== tempId)
			: prev.map((img) => (img.id === tempId ? { ...img, id: createdId } : img)),
	);
	setPrimary((prev) => (prev === tempId ? createdId : prev));
};
```

Apps that use `CrudMultiImage` or `FormCrudMultiImage`: nothing to change, but expect the
dropped image as the stored primary. With a LazyConnector its id is client-side
(`fake-id-N`) as for an image made primary in the edit dialog: `LazyConnector.mapId` gives
the server's id once the queue was written.
