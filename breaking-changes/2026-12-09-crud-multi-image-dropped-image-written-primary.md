# CrudMultiImage writes an image dropped on the page preview as the primary one

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `backend-components/FileUpload/CrudMultiImage` (`CrudMultiImage`, `FormCrudMultiImage`)

## What changed

`serialize` gets `primary: true` for the first image dropped on the page preview, which
the drop makes primary. It used to get `primary: false`.

The image's write starts right after the drop, before the owner has rendered the primary
that `onPrimaryChange` reported, and the flag was taken from the `primary` prop alone. It
is now taken from the primary reported to the owner last, while the owner has not passed
that back yet, and from `primary` otherwise. Of several images dropped together, only the
first is written as the primary one.

## Why

`BackendMultiImageImage.primary` says whether the image was the primary one when it was
written. For a dropped image it said `false`, although the drop had just made it the
primary, so a backend that sets the parent record's primary image from it did not.

## Migration

Nothing to change. An app whose `serialize` passes `primary` on to a backend that acts on
it (e.g. one that sets the parent record's primary image on `primary: true`) now gets that
for a dropped image when it is created, with a LazyConnector when the queue is written. An
app that stores the primary itself through `onPrimaryChange` stores the same image as
before.
