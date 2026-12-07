# IconButtonWithText honours IconButtonProps.size, and the caption of a disabled button does nothing

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `IconButtonWithText` (`IconButtonProps.size`, `IconButtonProps.disabled`, `onClick`)

## What changed

`IconButtonProps.size` sets the size of the button; "large" stays the default when `size` is
left out. Before, the button was always large and `size` was ignored.

A click on the caption of a button disabled with `IconButtonProps.disabled` no longer calls
`onClick`. Before, the button itself was disabled, but a click on its caption still called
`onClick`.

```tsx
<IconButtonWithText
	icon={<HomeIcon />}
	text={t("home")}
	onClick={goHome}
	IconButtonProps={{ size: "small", disabled: !canGoHome }}
/>
// a small button; while it is disabled, neither it nor its caption calls goHome
```

## Why

A prop the component accepts has to take effect, and a disabled button does nothing,
whether the click lands on the button or on its caption.

## Migration

Nothing to do for an app that passes no `size`, or `size: "large"`, in `IconButtonProps`: the
button stays large.

Required for any app that passes another `size` in `IconButtonProps` and wants to keep the
large button: drop `size` from `IconButtonProps`, or the button now renders in that size.
