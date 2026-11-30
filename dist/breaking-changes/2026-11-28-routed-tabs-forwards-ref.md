# RoutedTabs forwards its ref on React 18

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `non-standalone/RoutedTabs` (`RoutedTabs`)

## What changed

`RoutedTabs` is `React.memo(React.forwardRef(...))` now. A `ref` passed to it resolves to the
Tabs root, the `div` around the scroll buttons and the tablist, on React 18 too. It used to
stay `null` there, and React logged `Function components cannot be given refs`.

On React 19 nothing changes: the ref already reached the Tabs root there.

## Why

`RoutedTabsProps` includes MUI's `ref` (from `TabsProps`), so passing one compiled. React 18
does not hand a ref to a plain function component, so it was dropped.

## Migration

Nothing to do.
