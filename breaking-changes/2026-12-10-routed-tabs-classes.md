# RoutedTabs applies its `classes`

- **Date:** 2026-12-10
- **Kind:** behavior, type, theme
- **Scope:** `non-standalone/RoutedTabs` (`RoutedTabs`, `RoutedTabsBaseProps`, `RoutedTabsProps`)

## What changed

`RoutedTabs` passes its `classes` prop to MUI's `Tabs`, which puts each class name on its
element, as on MUI's `Tabs`: `root` on the root, `scroller`, `list`, `indicator` and
`scrollButtons` on theirs, and the state keys where MUI sets its own state classes. A theme's
`components.CcRoutedTabs.defaultProps.classes` apply the same way. Both were ignored before.

As on MUI's `Tabs`, `classes` replace the theme's default classes rather than adding to them:
when a `RoutedTabs` gets `classes` (from its props or from
`components.CcRoutedTabs.defaultProps`), `components.MuiTabs.defaultProps.classes` no longer
apply to it.

`classes` has no `centered` key: the bar centers its tabs with the `CcRoutedTabs-centered`
class on its root (see `centered`), so MUI's `centered` class never applies to it. An object
literal with `centered` no longer compiles.

## Why

`RoutedTabsProps` extends MUI's `TabsProps`, but a class name passed to style the indicator,
the scroller or the tablist never reached them, so a `RoutedTabs` could not be styled the way
a MUI `Tabs` is.

## Migration

Nothing to do for code that passes no `classes` to a `RoutedTabs` and a theme without
`components.CcRoutedTabs.defaultProps.classes`.

Where they are set, they take effect now: check those bars. Remove a `centered` key from
them. If the theme also sets `components.MuiTabs.defaultProps.classes`, add the keys those
bars still need to the `classes` they get:

```tsx
<RoutedTabs
	aria-label={t("tabs.label")}
	classes={{ indicator: "my-indicator", scroller: "the-theme-scroller-class" }}
>
	…
</RoutedTabs>
```
