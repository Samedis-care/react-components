# DateInput's openInfo shows the info button

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls`: `DateInput`; the date renderers of the model
  (`RendererDate`, `RendererDateNullable`), which spread their options onto it

## What changed

`DateInput`'s `openInfo` prop takes effect: the field shows a "More information" button after
its calendar button and calls `openInfo` when the button is clicked, as `DateTimeInput` does.
Before, the prop was accepted but ignored, and the field showed no info button.

When both are set, `openInfo` takes the place of `slotProps.textField.openInfo`, which is still
used while `openInfo` is undefined. A text field passed as `slots.textField` gets `openInfo` as
a prop while it is set.

## Why

`DateInputProps` declares `openInfo`, as the other components-care fields do, but `DateInput`
handed it to the picker, which ignores it, instead of to its text field, which renders the
button.

## Migration

Nothing to do for an app that passes no `openInfo` to `DateInput` or to the options of the date
renderers.

**Required for any app that passes `openInfo` to `DateInput`, or in the options of
`RendererDate`/`RendererDateNullable`, without wanting an info button:** remove the prop. The
field shows the button from now on.

**Required for any app that passes `openInfo` together with its own `slots.textField`:** that
text field now receives `openInfo`. Take it out of the props before they reach a DOM element,
or React logs an unknown-prop warning; render an info button from it if one is wanted.

An app that passed `openInfo` through `slotProps.textField` (with a type suppression) can pass
it as `openInfo` instead:

```tsx
// before
<DateInput
	value={value}
	onChange={setValue}
	// @ts-expect-error not in MUI's type of the slot
	slotProps={{ textField: { openInfo: showHelp } }}
/>
// after
<DateInput value={value} onChange={setValue} openInfo={showHelp} />
```
