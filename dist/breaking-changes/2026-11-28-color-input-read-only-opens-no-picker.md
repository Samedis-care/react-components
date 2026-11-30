# A read-only ColorInput opens no color picker, and its palette button is disabled

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (ColorInput)

## What changed

A ColorInput whose input is read-only, through `readOnly` in `slotProps.htmlInput` or in
`slotProps.input` (as an object or as a function), treats its picker as it treats a
disabled field's:

- A click into the field (its input, label, helper text or the space around them) opens no
  picker.
- The palette button ("Choose color") is disabled, as MUI's date pickers disable their
  calendar button while read-only. It leaves the tab order.
- A picker that is open when the field becomes read-only closes, without reporting
  anything. Focus that was in it goes to the input, also when the palette button opened
  it. The picker stays closed when the field is editable again.

The same holds for an input that `disabled` in one of those slots disables while the
field itself is not disabled. A model form's color field is not affected: it shows a
read-only field as `disabled`, which already worked this way.

## Why

The field was announced as read-only, while a click opened the picker and a color chosen
in it was reported through `onChange`, so the value of a read-only field could be
changed.

## Migration

Nothing to do for an app that shows read-only colors as `disabled`, or through a model
form.

**Required for any app that makes the input read-only so that a color can only be
chosen in the picker, not typed:** that field now has no picker. Leave the input editable,
and mark text that is no color with `error` and `helperText`, as a model form's color
field does (`isColor` stands for the app's own check):

```tsx
// before: slotProps={{ htmlInput: { readOnly: true } }}
<ColorInput
	label={label}
	value={color}
	onChange={setColor}
	error={!!color && !isColor(color)}
	helperText={!!color && !isColor(color) ? t("not-a-color") : undefined}
/>
```
