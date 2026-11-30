# The number inputs forward refs on React 18

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/UIKit/InputControls`

## What changed

`CurrencyInput`, `DecimalInputField` and `IntegerInputField` are
`React.memo(React.forwardRef(...))` now. A `ref` passed to one of them resolves to the
field's root `<div>` (MUI's `FormControl`) on React 18 too, as a `ref` on MUI's `TextField`
does. It used to stay `null` there, and React logged `Function components cannot be given
refs`.

On React 19 nothing changes: the ref already reached the root `<div>` there. `inputRef`
still gets the `<input>` on both versions.

## Why

The inputs were plain function components inside `React.memo`. Their props type, MUI's
`TextFieldProps`, includes `ref`, so passing one compiled, but React 18 does not hand a ref
to a plain function component.

## Migration

Nothing to do for a ref that wants the field's root. Required for any app that passes
`ref` to one of these inputs and uses it as the `<input>` (to focus it, read its value or
place the caret): pass it as `inputRef` instead. The `ref` is the root `<div>` on every
React version, and its type, `Ref<HTMLDivElement>`, also accepts a ref to an
`HTMLInputElement`, so TypeScript does not point at the place.

```tsx
// before
<IntegerInputField ref={inputRef} value={value} onChange={onChange} />
// after
<IntegerInputField inputRef={inputRef} value={value} onChange={onChange} />
```
