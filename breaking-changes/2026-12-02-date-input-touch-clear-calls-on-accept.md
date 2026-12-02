# DateInput's touch Clear calls `onAccept` with `null`

- **Date:** 2026-12-02
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`DateInput`)

## What changed

On a touch device, the Clear button of `DateInput` now calls `onChange(null)` and then
`onAccept(null, context)`, with the context `{ validationError: null, source: "unknown" }`
that MUI's own clear button of the field reports. Until now it called `onChange(null)` only.

## Why

`onAccept` gets every value `DateInput` reports to `onChange`: a day once the user is done
with it, and `null` once the field is emptied from the keyboard. An app that saves or fetches
in `onAccept` missed only the emptying by the Clear button. `DateTimeInput`'s Clear button
and MUI's own one call both callbacks.

## Migration

Nothing to do for an app that does not pass `onAccept` to `DateInput`. An app that does gets
`null` there when the Clear button empties the field, right after `onChange(null)`. An app
whose `onAccept` cannot take `null` (a day that must not be empty) passes
`disableClearable`, which hides the button.

```tsx
<DateInput value={day} onChange={setDay} onAccept={save} disableClearable />
```
