# Checkbox, ComponentWithLabel, the UiKit inputs and the date fields' text field apply their `classes`

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/UIKit` (`Checkbox`, `ComponentWithLabel`, `UiKitInput`,
  `UiKitInputOutlined`, `UiKitPickersTextField` and `PickersTextFieldWithHelp`, the text field
  of `DateInput` and `DateTimeInput`)

## What changed

A `classes` prop passed to these components reaches the MUI component they wrap, which puts
the class names on its elements as it does without the wrapper:

- `<Checkbox checked classes={{ root: "my-box", checked: "my-box-checked" }} />` puts
  `my-box` on the checkbox's root element and `my-box-checked` on it while it is checked.
- `UiKitInput` and `UiKitInputOutlined` pass `classes` on to MUI's `Input` and
  `OutlinedInput`: `<UiKitInput classes={{ input: "my-input" }} />` puts `my-input` on the
  `<input>`.
- The text field of `DateInput` and `DateTimeInput` passes `classes` on to MUI X's
  `PickersTextField`: `slotProps={{ textField: { classes: { root: "my-date" } } }}` puts
  `my-date` on the field's root element.
- `ComponentWithLabel` with a plain `label` passes `classes` on to MUI's `FormControlLabel`,
  so `label`, `disabled`, `asterisk` and its other keys apply. With `labelText`, `classes.label`
  stays on the caption alone, and `classes.root` is on the `<label>` as before.

Class names that a theme sets through `defaultProps.classes` of `CcCheckbox` or
`CcComponentWithLabel` apply as well.

Before, these components dropped `classes` although TypeScript accepted them; `className` and
`sx` already reached the MUI component. `ComponentWithLabel` kept only `classes.root` (and
`classes.label` with `labelText`).

## Why

These components take the props of the MUI components they wrap, `classes` included, so a
class name passed to them has to reach that component, as it does on MUI's own.

## Migration

Nothing required. Code that passes `classes` to one of these components, through
`slotProps.textField` of `DateInput` or `DateTimeInput`, or through a theme's
`defaultProps.classes` of `CcCheckbox` or `CcComponentWithLabel`, gets those class names, and
the styles that target them, now: check that these controls look as intended.
