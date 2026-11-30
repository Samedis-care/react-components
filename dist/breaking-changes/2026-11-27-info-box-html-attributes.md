# InfoBox takes any HTML attribute, `sx` and `ref` for its root

- **Date:** 2026-11-27
- **Kind:** behavior, type
- **Scope:** `standalone/InfoBox`

## What changed

- `InfoBoxProps` extends the new `InfoBoxHTMLProps`, the attributes of a `div` without
  `children` and `onChange`. Every HTML attribute InfoBox does not take itself (`id`,
  `role`, `aria-live`, `aria-label`, `style`, `data-*`, event handlers, …) is set on its
  root, the `<div>` around the header and the message. They used to be dropped.
- `sx` styles the root, after the theme's `styleOverrides.root`.
- InfoBox is `React.memo(React.forwardRef(...))`: a `ref` gets the root, also on React 18.
- `components.CcInfoBox.defaultProps` accepts the same attributes.
- `InfoBoxHTMLProps` is exported from the package root.

## Why

A field could not be described by a box next to it, as the box's `id` was dropped, and a
notice shown after an action (an error below a Save button while the focus stays on the
button) could not be made a live region, so screen readers did not announce it (WCAG 4.1.3
Status Messages).

## Migration

Nothing required. Attributes passed to an InfoBox, e.g. by spreading a props object into
it, now reach the page.

To have a field described by a box, give the box an `id` and point the field's
`aria-describedby` at it: the field is described by the status name, the heading and,
while the box is open, the message. To have a notice announced as it appears, give it
`role="alert"`:

```tsx
<InfoBox id={"name-hint"} heading={t("name.hint")} message={rules} alwaysExpanded />
<TextField label={t("name")} slotProps={{ htmlInput: { "aria-describedby": "name-hint" } }} />
{saveError && (
	<InfoBox role={"alert"} status={"error"} heading={t("save.failed")} message={saveError} alwaysExpanded />
)}
```

`role="status"` is announced politely, but only for content that changes inside a box
already on the page: keep that box rendered and change its heading and message.
