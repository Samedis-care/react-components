# ImageSelector's profile_picture variant uses name, onBlur and dirty

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `ImageSelector` with `variant="profile_picture"`, also through a `TypeImage`
  field (`RendererImage`) with `variant: "profile_picture"`

## What changed

The avatar's button takes the three props that the normal and modern variants already used:

- `name` is set as the button's `name`.
- `onBlur` is called when the button loses focus. In a form, leaving the avatar marks the
  field touched, as leaving any other field does, so a message that the form shows for
  touched fields can now appear after the user tabs past the picture.
- `dirty` puts the library's dirty marker, the dot that follows the label of every other
  modified field, on the picture's rim at its top right, where MUI's Badge puts a dot on a
  round Avatar, with a ring in the paper colour that keeps it apart from the picture. The
  button's name says it too: "Upload (modified)", or "Take photo (modified)" with capture
  (`standalone.uikit.field-state.dirty`). As for every field, a form sets `dirty` only while
  it shows dirty state (`showDirtyState`, or a `DirtyStateProvider`).

For themes: the new `pfpDirtyMarker` slot of `CcImageSelector` is that dot, and positions
it. It is a `CcDirtyMarker` as well, so a theme that recolours or resizes `CcDirtyMarker`'s
`root` changes it here too.

## Why

The variant ignored all three. Tabbing past the avatar never told the form that the field
was touched, its button had no name for a blur handler to read, and a new, unsaved picture
had no mark while every other modified field of the form had one.

## Migration

Nothing to do for a field rendered from a model: `RendererImage` already passes all three.
An app that renders `ImageSelector` with `variant="profile_picture"` itself and passes
`onBlur` now gets the call. Expect the dot in screenshots of forms that show dirty state.
