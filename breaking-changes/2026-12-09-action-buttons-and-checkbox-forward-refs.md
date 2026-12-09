# ActionButton, SubActionButton and Checkbox forward refs on React 18

- **Date:** 2026-12-09
- **Kind:** type, behavior
- **Scope:** `standalone/UIKit` (`ActionButton`, `SubActionButton`, `Checkbox`)

## What changed

`ActionButton`, `SubActionButton` and `Checkbox` are `React.memo(React.forwardRef(...))` now.
A `ref` passed to `ActionButton` or `SubActionButton` resolves to the `<button>`, also with
`small`, and a `ref` passed to `Checkbox` to its root, the `<span>` around the native
checkbox, as on MUI's `Button` and `Checkbox`, on React 18 too. It used to stay `null`
there, and React logged `Function components cannot be given refs`. A MUI `Tooltip` around
one of them, which needs a ref to its child, now opens on React 18; there it never opened.

On React 19 nothing changes at runtime: the ref already reached the same element there.

`ActionButton`'s default export was declared as a plain function component; its type is
now the memo component's, as for `SubActionButton` and `Checkbox`.

## Why

The three were plain function components inside `React.memo`. Their props types, from MUI's
`ButtonProps` and `CheckboxProps`, include `ref`, so passing one compiled, but React 18 does
not hand a ref to a plain function component.

## Migration

Nothing to do for a ref or a Tooltip. Required for any app that converts a component to
`typeof ActionButton` with `as`, such as `styled(ActionButton)(…) as typeof ActionButton`:
TypeScript now reports that the types do not overlap. Drop the conversion, as `styled()`
keeps ActionButton's props, or convert through `unknown`.

```tsx
// before
const WideButton = styled(ActionButton)({
	minWidth: 200,
}) as typeof ActionButton;
// after
const WideButton = styled(ActionButton)({ minWidth: 200 });
```
